package com.nexus.axiom;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.Activity;
import android.app.DownloadManager;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.view.Display;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.InputStream;
import java.lang.reflect.Field;
import java.util.HashMap;
import java.util.Map;

public class MainActivity extends Activity {

    public static final String LOCAL_APP_ORIGIN = "https://nexus-axiom.local";
    public static final String LOCAL_ENTRY_URL = "https://nexus-axiom.local/index.html";
    private static final String PREFS_NAME = "nexus_android_prefs";
    private static final String KEY_SERVER_URL = "server_url";

    private WebView webView;
    private View splashOverlay;
    private WebChromeClient customWebChromeClient;
    private FrameLayout customViewContainer;
    private View customView;
    private WebChromeClient.CustomViewCallback customViewCallback;

    private ValueCallback<Uri[]> filePathCallback;
    private static final int FILE_CHOOSER_REQUEST_CODE = 1001;
    private static final int AUDIO_PERMISSION_REQUEST_CODE = 1002;
    private PermissionRequest pendingWebPermissionRequest;

    private long lastBackPressTime = 0;
    private boolean splashDismissed = false;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private NexusAndroidBridge bridge;
    private NexusLocalWifiServer localWifiServer;
    private NexusBlenderConnector blenderConnector;

    @Override
    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);

        requestWindowFeature(Window.FEATURE_NO_TITLE);
        configureWindowAppearance();

        setContentView(R.layout.activity_main);

        webView = (WebView) findViewById(R.id.webview);
        customViewContainer = (FrameLayout) findViewById(R.id.custom_view_container);
        splashOverlay = findViewById(R.id.splash_overlay);
        applySavedBrandEmblemToSplash();

        localWifiServer = new NexusLocalWifiServer(this);
        localWifiServer.start();

        blenderConnector = new NexusBlenderConnector(this);

        applyHighestRefreshRate();
        initWebView();
        handleIncomingIntent(getIntent());

        // Safety timer: never leave native splash stuck even if network/JS stalls
        mainHandler.postDelayed(new Runnable() {
            @Override
            public void run() {
                dismissSplashOverlay();
            }
        }, 1600);
    }

    public NexusLocalWifiServer getLocalWifiServer() {
        return localWifiServer;
    }

    public NexusBlenderConnector getBlenderConnector() {
        return blenderConnector;
    }

    public void applySavedBrandEmblemToSplash() {
        try {
            android.widget.ImageView splashLogo = (android.widget.ImageView) findViewById(R.id.splash_logo);
            if (splashLogo == null) return;
            java.io.File emblemFile = new java.io.File(getFilesDir(), "nexus_brand_emblem.txt");
            if (!emblemFile.exists() || emblemFile.length() == 0) {
                splashLogo.setImageResource(R.mipmap.ic_launcher);
                return;
            }
            java.io.FileInputStream fis = new java.io.FileInputStream(emblemFile);
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = fis.read(buf)) != -1) bos.write(buf, 0, n);
            fis.close();
            String dataUrl = bos.toString("UTF-8").trim();
            int commaIdx = dataUrl.indexOf(',');
            if (commaIdx > 0 && dataUrl.startsWith("data:image/")) {
                String b64 = dataUrl.substring(commaIdx + 1);
                byte[] decoded = android.util.Base64.decode(b64, android.util.Base64.DEFAULT);
                Bitmap bmp = android.graphics.BitmapFactory.decodeByteArray(decoded, 0, decoded.length);
                if (bmp != null) {
                    splashLogo.setImageBitmap(bmp);
                }
            }
        } catch (Exception ignored) {
        }
    }

    private void configureWindowAppearance() {
        Window window = getWindow();
        if (window == null) return;
        window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            window.addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS);
            window.clearFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN | WindowManager.LayoutParams.FLAG_TRANSLUCENT_STATUS);
            window.setStatusBarColor(Color.parseColor("#030812"));
            window.setNavigationBarColor(Color.parseColor("#030812"));
        }

        // Explicitly keep native Android status bar visible at all times
        window.getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_VISIBLE);

        // Use default cutout behavior so content stays below the visible status bar via fitsSystemWindows
        if (Build.VERSION.SDK_INT >= 28) {
            try {
                WindowManager.LayoutParams lp = window.getAttributes();
                Field cutoutField = WindowManager.LayoutParams.class.getField("layoutInDisplayCutoutMode");
                cutoutField.setInt(lp, 0); // LAYOUT_IN_DISPLAY_CUTOUT_MODE_DEFAULT
                window.setAttributes(lp);
            } catch (Exception ignored) {
            }
        }
    }

    public void dismissSplashOverlay() {
        if (splashDismissed || splashOverlay == null) return;
        splashDismissed = true;
        splashOverlay.animate()
                .alpha(0f)
                .setDuration(260)
                .withEndAction(new Runnable() {
                    @Override
                    public void run() {
                        if (splashOverlay != null) {
                            splashOverlay.setVisibility(View.GONE);
                        }
                    }
                })
                .start();
    }

    private boolean isExactLocalAppUrl(String rawUrl) {
        if (rawUrl == null) return false;
        try {
            Uri uri = Uri.parse(rawUrl);
            String scheme = uri.getScheme();
            String host = uri.getHost();
            return "https".equalsIgnoreCase(scheme)
                    && "nexus-axiom.local".equalsIgnoreCase(host)
                    && (uri.getPort() == -1 || uri.getPort() == 443)
                    && uri.getUserInfo() == null;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isOwnLocalServerUrl(String rawUrl) {
        if (rawUrl == null || localWifiServer == null) return false;
        try {
            Uri uri = Uri.parse(rawUrl);
            if (!"http".equalsIgnoreCase(uri.getScheme()) || uri.getUserInfo() != null
                    || uri.getPort() != localWifiServer.getActivePort()) return false;
            String host = uri.getHost();
            if ("127.0.0.1".equalsIgnoreCase(host) || "localhost".equalsIgnoreCase(host)) return true;
            for (Map<String, String> address : localWifiServer.discoverLanAddresses()) {
                if (host != null && host.equalsIgnoreCase(address.get("ip"))) return true;
            }
            return false;
        } catch (Exception ignored) {
            return false;
        }
    }

    private boolean isInternalWebViewUrl(String rawUrl) {
        return isExactLocalAppUrl(rawUrl) || isOwnLocalServerUrl(rawUrl);
    }

    private boolean handleWebViewNavigation(String rawUrl) {
        if (rawUrl == null) return true;
        Uri uri;
        try { uri = Uri.parse(rawUrl); } catch (Exception ignored) { return true; }

        if ("nexus".equalsIgnoreCase(uri.getScheme())) {
            handleDeepLinkUri(uri);
            return true;
        }
        if (isInternalWebViewUrl(rawUrl)) return false;
        if (isDisallowedServerHost(rawUrl)) {
            loadBundledHome("");
            return true;
        }
        String scheme = uri.getScheme();
        if ("http".equalsIgnoreCase(scheme) || "https".equalsIgnoreCase(scheme)) {
            try {
                Intent intent = new Intent(Intent.ACTION_VIEW, uri);
                startActivity(intent);
                return true;
            } catch (Exception e) {
                return false;
            }
        }
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, uri);
            startActivity(intent);
            return true;
        } catch (Exception e) {
            return true;
        }
    }

    public static boolean isDisallowedServerHost(String urlOrHost) {
        if (urlOrHost == null) return true;
        String lower = urlOrHost.trim().toLowerCase();
        if (lower.isEmpty()) return true;
        return lower.contains("nexus-axiom.app")
                || lower.contains("nexus-axiom.local")
                || lower.contains("appassets.androidplatform.net")
                || lower.contains("ais-dev-")
                || lower.contains("ais-dev.run.app")
                || lower.contains("ais-pre-");
    }

    public static boolean isPrivateLanUrlOrIp(String raw) {
        if (raw == null) return false;
        String lower = raw.trim().toLowerCase();
        return lower.contains("://192.168.") || lower.contains("://10.")
                || lower.matches("^https?://172\\.(?:1[6-9]|2\\d|3[01])\\..*");
    }

    public String getBuildDefaultServerUrl() {
        try {
            String raw = getString(R.string.nexus_server_url);
            if (raw != null) {
                String trimmed = raw.trim();
                while (trimmed.endsWith("/")) {
                    trimmed = trimmed.substring(0, trimmed.length() - 1);
                }
                if ((trimmed.startsWith("http://") || trimmed.startsWith("https://"))
                        && !isDisallowedServerHost(trimmed)
                        && !isPrivateLanUrlOrIp(trimmed)) {
                    return trimmed;
                }
            }
        } catch (Exception ignored) {
        }
        return localWifiServer != null ? localWifiServer.getLoopbackUrl() : "http://127.0.0.1:3000";
    }

    public String getConfiguredBaseUrl() {
        String buildDefault = getBuildDefaultServerUrl();
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        String saved = prefs.getString(KEY_SERVER_URL, "");
        if (saved == null || saved.trim().isEmpty()) {
            return buildDefault;
        }
        String trimmed = saved.trim();
        while (trimmed.endsWith("/")) {
            trimmed = trimmed.substring(0, trimmed.length() - 1);
        }
        if (isDisallowedServerHost(trimmed)) {
            return buildDefault;
        }
        if (!trimmed.startsWith("http://") && !trimmed.startsWith("https://")) {
            return buildDefault;
        }
        return trimmed;
    }

    public void saveConfiguredBaseUrl(String rawUrl) {
        if (rawUrl == null) return;
        String clean = rawUrl.trim();
        while (clean.endsWith("/")) {
            clean = clean.substring(0, clean.length() - 1);
        }
        if (clean.isEmpty()) {
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .remove(KEY_SERVER_URL)
                    .apply();
            return;
        }
        if ((clean.startsWith("http://") || clean.startsWith("https://")) && !isDisallowedServerHost(clean)) {
            getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_SERVER_URL, clean)
                    .apply();
        }
    }

    public void loadConfiguredHome() {
        loadBundledHome("");
    }

    public void loadBundledHome(String querySuffix) {
        if (webView == null) return;
        String target = LOCAL_ENTRY_URL;
        if (querySuffix != null && !querySuffix.isEmpty()) {
            target += querySuffix.startsWith("?") ? querySuffix : ("?" + querySuffix);
        }
        webView.loadUrl(target);
    }

    private void applyHighestRefreshRate() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
                if (wm != null) {
                    Display display = wm.getDefaultDisplay();
                    Display.Mode[] modes = display.getSupportedModes();
                    Display.Mode bestMode = null;
                    float maxRate = 60.0f;
                    for (Display.Mode mode : modes) {
                        if (mode.getRefreshRate() > maxRate) {
                            maxRate = mode.getRefreshRate();
                            bestMode = mode;
                        }
                    }
                    if (bestMode != null) {
                        WindowManager.LayoutParams params = getWindow().getAttributes();
                        params.preferredDisplayModeId = bestMode.getModeId();
                        getWindow().setAttributes(params);
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    public void applyPreferredRefreshRate(float targetHz) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                WindowManager wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
                if (wm != null) {
                    Display display = wm.getDefaultDisplay();
                    Display.Mode[] modes = display.getSupportedModes();
                    Display.Mode matched = null;
                    float closestDiff = Float.MAX_VALUE;
                    for (Display.Mode mode : modes) {
                        float diff = Math.abs(mode.getRefreshRate() - targetHz);
                        if (diff < closestDiff) {
                            closestDiff = diff;
                            matched = mode;
                        }
                    }
                    if (matched != null) {
                        WindowManager.LayoutParams params = getWindow().getAttributes();
                        params.preferredDisplayModeId = matched.getModeId();
                        getWindow().setAttributes(params);
                    }
                }
            }
        } catch (Exception ignored) {
        }
    }

    private boolean hasAudioPermission() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true;
        return checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
    }

    private String guessMimeType(String assetPath) {
        String lower = assetPath.toLowerCase();
        if (lower.endsWith(".html")) return "text/html";
        if (lower.endsWith(".css")) return "text/css";
        if (lower.endsWith(".js") || lower.endsWith(".mjs")) return "application/javascript";
        if (lower.endsWith(".json") || lower.endsWith(".webmanifest")) return "application/json";
        if (lower.endsWith(".svg")) return "image/svg+xml";
        if (lower.endsWith(".png")) return "image/png";
        if (lower.endsWith(".jpg") || lower.endsWith(".jpeg")) return "image/jpeg";
        if (lower.endsWith(".webp")) return "image/webp";
        if (lower.endsWith(".woff2")) return "font/woff2";
        if (lower.endsWith(".woff")) return "font/woff";
        return "application/octet-stream";
    }

    private WebResourceResponse serveBundledAsset(String urlStr) {
        try {
            Uri uri = Uri.parse(urlStr);
            String path = uri.getPath();
            if (path == null || path.isEmpty() || "/".equals(path) || "/beta".equals(path) || "/beta/".equals(path)
                    || "/niy".equals(path) || "/niy/".equals(path) || "/niyy".equals(path) || "/niyy/".equals(path)) {
                path = "/index.html";
            } else if ("/download".equals(path) || "/download/".equals(path)
                    || "/download/nexus".equals(path) || "/download/nexus/".equals(path)) {
                path = "/download.html";
            }
            if (path.contains("..")) {
                return null;
            }
            String cleanRel = path.startsWith("/") ? path.substring(1) : path;
            String assetPath = "www/" + cleanRel;
            InputStream stream = getAssets().open(assetPath);
            String mime = guessMimeType(assetPath);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                Map<String, String> headers = new HashMap<String, String>();
                headers.put("Access-Control-Allow-Origin", "*");
                headers.put("Cache-Control", "no-cache");
                return new WebResourceResponse(mime, "UTF-8", 200, "OK", headers, stream);
            }
            return new WebResourceResponse(mime, "UTF-8", stream);
        } catch (Exception ignored) {
            return null;
        }
    }

    @SuppressLint({"SetJavaScriptEnabled", "JavascriptInterface"})
    private void initWebView() {
        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setSupportZoom(false);
        settings.setBuiltInZoomControls(false);
        settings.setDisplayZoomControls(false);
        settings.setMediaPlaybackRequiresUserGesture(false);

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            settings.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
            CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);
        }
        CookieManager.getInstance().setAcceptCookie(true);

        String defaultUa = settings.getUserAgentString();
        settings.setUserAgentString(defaultUa + " NexusAxiomAndroid/2.0.3 (Linux; Android; Standalone)");

        webView.setBackgroundColor(Color.parseColor("#030812"));
        webView.setLayerType(View.LAYER_TYPE_HARDWARE, null);
        webView.setScrollBarStyle(View.SCROLLBARS_INSIDE_OVERLAY);
        webView.setOverScrollMode(View.OVER_SCROLL_NEVER);
        webView.setHorizontalScrollBarEnabled(false);

        // Static app labels should behave like native controls, not browser-selectable web text.
        // Editable fields keep their selection behavior through the explicit CSS exceptions.
        webView.setLongClickable(false);

        bridge = new NexusAndroidBridge(this);
        webView.addJavascriptInterface(bridge, "NexusAndroid");

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimetype, long contentLength) {
                try {
                    if (url != null && !url.startsWith("http://") && !url.startsWith("https://")) {
                        String serverBase = getConfiguredBaseUrl();
                        url = serverBase + (url.startsWith("/") ? url : "/" + url);
                    }
                    if ((mimetype == null || mimetype.isEmpty() || mimetype.equals("application/octet-stream")) && url != null && url.contains(".apk")) {
                        mimetype = "application/vnd.android.package-archive";
                    }
                    DownloadManager.Request request = new DownloadManager.Request(Uri.parse(url));
                    if (mimetype != null) request.setMimeType(mimetype);
                    String cookies = CookieManager.getInstance().getCookie(url);
                    if (cookies != null) request.addRequestHeader("Cookie", cookies);
                    if (userAgent != null) request.addRequestHeader("User-Agent", userAgent);
                    String fileName = URLUtil.guessFileName(url, contentDisposition, mimetype);
                    if (fileName == null || fileName.isEmpty()) fileName = "nexus-axiom-update.apk";
                    request.setTitle(fileName);
                    request.setDescription("Baixando atualização do NEXUS AXIOM...");
                    request.allowScanningByMediaScanner();
                    request.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    request.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName);
                    DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                    if (dm != null) {
                        final long downloadId = dm.enqueue(request);
                        Toast.makeText(MainActivity.this, "Baixando pacote: " + fileName, Toast.LENGTH_LONG).show();
                        try {
                            registerReceiver(new BroadcastReceiver() {
                                @Override
                                public void onReceive(Context ctx, Intent intent) {
                                    long completedId = intent.getLongExtra(DownloadManager.EXTRA_DOWNLOAD_ID, -1);
                                    if (completedId == downloadId) {
                                        try {
                                            unregisterReceiver(this);
                                        } catch (Exception ignored) {}
                                        try {
                                            Uri apkUri = dm.getUriForDownloadedFile(downloadId);
                                            if (apkUri != null) {
                                                Intent installIntent = new Intent(Intent.ACTION_VIEW);
                                                installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
                                                installIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_GRANT_READ_URI_PERMISSION);
                                                startActivity(installIntent);
                                                return;
                                            }
                                        } catch (Exception ignored) {}
                                        try {
                                            Intent dlIntent = new Intent(DownloadManager.ACTION_VIEW_DOWNLOADS);
                                            dlIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                                            startActivity(dlIntent);
                                        } catch (Exception ignored) {}
                                    }
                                }
                            }, new IntentFilter(DownloadManager.ACTION_DOWNLOAD_COMPLETE));
                        } catch (Exception ignored) {}
                        return;
                    }
                } catch (Exception e) {
                    android.util.Log.e("NexusAxiom", "Download failed", e);
                }
                try {
                    Intent viewIntent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
                    viewIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                    startActivity(viewIntent);
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "Erro ao iniciar download: " + e.getMessage(), Toast.LENGTH_SHORT).show();
                }
            }
        });

        customWebChromeClient = new WebChromeClient() {
            @Override
            public void onPermissionRequest(final PermissionRequest request) {
                if (request == null || !isExactLocalAppUrl(request.getOrigin() != null ? request.getOrigin().toString() : null)) {
                    if (request != null) request.deny();
                    return;
                }
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    boolean needsAudio = false;
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) {
                            needsAudio = true;
                        }
                    }
                    if (needsAudio && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !hasAudioPermission()) {
                        pendingWebPermissionRequest = request;
                        requestPermissions(new String[]{Manifest.permission.RECORD_AUDIO}, AUDIO_PERMISSION_REQUEST_CODE);
                        return;
                    }
                    request.grant(request.getResources());
                }
            }

            @Override
            public boolean onShowFileChooser(WebView webView, ValueCallback<Uri[]> filePathCallback, FileChooserParams fileChooserParams) {
                if (!isExactLocalAppUrl(webView != null ? webView.getUrl() : null)) {
                    filePathCallback.onReceiveValue(null);
                    return false;
                }
                if (MainActivity.this.filePathCallback != null) {
                    MainActivity.this.filePathCallback.onReceiveValue(null);
                }
                MainActivity.this.filePathCallback = filePathCallback;

                Intent intent;
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                    intent = fileChooserParams.createIntent();
                } else {
                    intent = new Intent(Intent.ACTION_GET_CONTENT);
                    intent.addCategory(Intent.CATEGORY_OPENABLE);
                    intent.setType("*/*");
                }
                try {
                    startActivityForResult(intent, FILE_CHOOSER_REQUEST_CODE);
                    return true;
                } catch (Exception e) {
                    MainActivity.this.filePathCallback = null;
                    return false;
                }
            }

            @Override
            public void onShowCustomView(View view, CustomViewCallback callback) {
                if (customView != null) {
                    callback.onCustomViewHidden();
                    return;
                }
                customView = view;
                customViewCallback = callback;
                customViewContainer.addView(view);
                customViewContainer.setVisibility(View.VISIBLE);
                webView.setVisibility(View.GONE);
            }

            @Override
            public void onHideCustomView() {
                if (customView == null) return;
                customViewContainer.removeView(customView);
                customView = null;
                customViewContainer.setVisibility(View.GONE);
                webView.setVisibility(View.VISIBLE);
                configureWindowAppearance();
                if (customViewCallback != null) {
                    customViewCallback.onCustomViewHidden();
                    customViewCallback = null;
                }
            }
        };
        webView.setWebChromeClient(customWebChromeClient);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP && request != null && request.getUrl() != null) {
                    String u = request.getUrl().toString();
                    if (isExactLocalAppUrl(u)) {
                        WebResourceResponse res = serveBundledAsset(u);
                        if (res != null) return res;
                    }
                }
                return super.shouldInterceptRequest(view, request);
            }

            @Override
            @SuppressWarnings("deprecation")
            public WebResourceResponse shouldInterceptRequest(WebView view, String url) {
                if (isExactLocalAppUrl(url)) {
                    WebResourceResponse res = serveBundledAsset(url);
                    if (res != null) return res;
                }
                return super.shouldInterceptRequest(view, url);
            }

            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return handleWebViewNavigation(request != null && request.getUrl() != null ? request.getUrl().toString() : null);
            }

            @Override
            @SuppressWarnings("deprecation")
            public boolean shouldOverrideUrlLoading(WebView view, String url) {
                return handleWebViewNavigation(url);
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                CookieManager.getInstance().flush();
                dismissSplashOverlay();
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && request != null && request.isForMainFrame()) {
                    dismissSplashOverlay();
                    String url = request.getUrl() != null ? request.getUrl().toString() : "";
                    if (!isExactLocalAppUrl(url)) {
                        loadBundledHome("");
                    }
                }
            }

            @Override
            @SuppressWarnings("deprecation")
            public void onReceivedError(WebView view, int errorCode, String description, String failingUrl) {
                super.onReceivedError(view, errorCode, description, failingUrl);
                if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M && failingUrl != null && !isExactLocalAppUrl(failingUrl)) {
                    dismissSplashOverlay();
                    loadBundledHome("");
                }
            }
        });
    }

    private void handleIncomingIntent(Intent intent) {
        if (intent != null && Intent.ACTION_VIEW.equals(intent.getAction())) {
            Uri data = intent.getData();
            if (data != null) {
                handleDeepLinkUri(data);
                return;
            }
        }
        loadConfiguredHome();
    }

    private void handleDeepLinkUri(Uri uri) {
        if (uri == null) return;
        String inviteToken = uri.getQueryParameter("invite");
        if (inviteToken != null && !inviteToken.isEmpty()) {
            loadBundledHome("invite=" + Uri.encode(inviteToken));
        } else {
            loadBundledHome("");
        }
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        handleIncomingIntent(intent);
    }

    @Override
    public void onRequestPermissionsResult(int requestCode, String[] permissions, int[] grantResults) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults);
        if (requestCode == AUDIO_PERMISSION_REQUEST_CODE && pendingWebPermissionRequest != null) {
            boolean stillTrustedOrigin = isExactLocalAppUrl(
                    pendingWebPermissionRequest.getOrigin() != null ? pendingWebPermissionRequest.getOrigin().toString() : null);
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
                if (stillTrustedOrigin && grantResults.length > 0 && grantResults[0] == PackageManager.PERMISSION_GRANTED) {
                    pendingWebPermissionRequest.grant(pendingWebPermissionRequest.getResources());
                } else {
                    pendingWebPermissionRequest.deny();
                }
            }
            pendingWebPermissionRequest = null;
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        if (requestCode == FILE_CHOOSER_REQUEST_CODE) {
            if (filePathCallback == null) return;
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                String dataString = data.getDataString();
                if (dataString != null) {
                    results = new Uri[]{Uri.parse(dataString)};
                } else if (data.getClipData() != null) {
                    int count = data.getClipData().getItemCount();
                    results = new Uri[count];
                    for (int i = 0; i < count; i++) {
                        results[i] = data.getClipData().getItemAt(i).getUri();
                    }
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
            return;
        }
        super.onActivityResult(requestCode, resultCode, data);
    }

    private void handleFallbackExitBack() {
        long now = System.currentTimeMillis();
        if (now - lastBackPressTime < 2000) {
            finish();
        } else {
            lastBackPressTime = now;
            Toast.makeText(this, "Pressione voltar novamente para sair do NEXUS", Toast.LENGTH_SHORT).show();
        }
    }

    @Override
    public void onBackPressed() {
        if (customView != null && customWebChromeClient != null) {
            customWebChromeClient.onHideCustomView();
            return;
        }
        if (webView != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
            webView.evaluateJavascript(
                    "(function(){ try { return window.NexusHandleAndroidBack ? window.NexusHandleAndroidBack() : 'EXIT'; } catch(e) { return 'EXIT'; } })()",
                    new ValueCallback<String>() {
                        @Override
                        public void onReceiveValue(String value) {
                            if (value != null && value.contains("HANDLED")) {
                                return;
                            }
                            if (webView != null && webView.canGoBack()) {
                                String cur = webView.getUrl();
                                if (cur != null && !isExactLocalAppUrl(cur)) {
                                    webView.goBack();
                                    return;
                                }
                            }
                            handleFallbackExitBack();
                        }
                    }
            );
            return;
        }
        handleFallbackExitBack();
    }

    @Override
    protected void onResume() {
        super.onResume();
        configureWindowAppearance();
        if (localWifiServer != null && !localWifiServer.isRunning()) {
            localWifiServer.start();
        }
        if (blenderConnector != null) {
            blenderConnector.onAppResume();
        }
        if (webView != null) {
            webView.onResume();
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.KITKAT) {
                webView.evaluateJavascript("window.NexusOnAppResume && window.NexusOnAppResume()", null);
            }
        }
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onPause() {
        super.onPause();
        if (blenderConnector != null) {
            blenderConnector.onAppPause();
        }
        if (webView != null) webView.onPause();
        CookieManager.getInstance().flush();
    }

    @Override
    protected void onDestroy() {
        CookieManager.getInstance().flush();
        if (blenderConnector != null) {
            blenderConnector.shutdown();
        }
        if (localWifiServer != null) {
            localWifiServer.stop();
        }
        if (webView != null) {
            webView.destroy();
        }
        super.onDestroy();
    }
}
