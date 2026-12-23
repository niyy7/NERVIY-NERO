package com.nexus.axiom;

import android.content.ClipData;
import android.content.ClipboardManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.net.Uri;
import android.os.BatteryManager;
import android.os.Build;
import android.view.Display;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import org.json.JSONArray;
import org.json.JSONObject;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;

public class NexusAndroidBridge {

    private final MainActivity activity;
    private final HapticFeedbackHelper hapticHelper;

    public NexusAndroidBridge(MainActivity activity) {
        this.activity = activity;
        this.hapticHelper = new HapticFeedbackHelper(activity);
    }

    @JavascriptInterface
    public boolean isAndroidNative() {
        return true;
    }

    @JavascriptInterface
    public boolean isBundledLocalUi() {
        return true;
    }

    @JavascriptInterface
    public String getAppVersion() {
        try {
            android.content.pm.PackageInfo info = activity.getPackageManager()
                    .getPackageInfo(activity.getPackageName(), 0);
            return info.versionName != null ? info.versionName : "unknown";
        } catch (Exception ignored) {
            return "unknown";
        }
    }

    @JavascriptInterface
    public String getLocalWifiServerUrl() {
        NexusLocalWifiServer srv = activity.getLocalWifiServer();
        return srv != null ? srv.getWifiUrl() : "http://127.0.0.1:3000";
    }

    @JavascriptInterface
    public String getLocalLoopbackUrl() {
        NexusLocalWifiServer srv = activity.getLocalWifiServer();
        return srv != null ? srv.getLoopbackUrl() : "http://127.0.0.1:3000";
    }

    @JavascriptInterface
    public String getLocalWifiServerInfoJson() {
        NexusLocalWifiServer srv = activity.getLocalWifiServer();
        if (srv == null) return "{\"ok\":false}";
        return srv.buildServerInfoJson().toString();
    }

    @JavascriptInterface
    public String getNetworkStatusJson() {
        JSONObject out = new JSONObject();
        try {
            NexusLocalWifiServer srv = activity.getLocalWifiServer();
            boolean internet = srv != null && srv.hasActiveInternetConnection();
            out.put("ok", true);
            out.put("onlineInternet", internet);
            out.put("configuredServerUrl", activity.getConfiguredBaseUrl());
            out.put("loopbackUrl", getLocalLoopbackUrl());
            out.put("wifiUrl", getLocalWifiServerUrl());
            return out.toString();
        } catch (Exception ignored) {
            return "{\"ok\":false,\"onlineInternet\":false}";
        }
    }

    @JavascriptInterface
    public String setLocalWifiServerConfig(boolean wifiEnabled, boolean requirePairing, boolean rotatePin) {
        NexusLocalWifiServer srv = activity.getLocalWifiServer();
        if (srv == null) return "{\"ok\":false}";
        srv.updateWifiConfig(wifiEnabled, requirePairing, rotatePin);
        return srv.buildServerInfoJson().toString();
    }

    @JavascriptInterface
    public String getStorageQuotaJson() {
        NexusLocalWifiServer srv = activity.getLocalWifiServer();
        if (srv == null) return "{\"ok\":false,\"maxCapGb\":28}";
        return srv.buildStorageQuotaJson().toString();
    }

    @JavascriptInterface
    public String clearLocalDeviceCache(String scope) {
        NexusLocalWifiServer srv = activity.getLocalWifiServer();
        if (srv == null) return "{\"ok\":false}";
        srv.clearCacheBucket(scope);
        if ("all".equalsIgnoreCase(scope) || "webview".equalsIgnoreCase(scope)) {
            activity.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    try {
                        android.webkit.WebView wv = (android.webkit.WebView) activity.findViewById(R.id.webview);
                        if (wv != null) wv.clearCache(true);
                    } catch (Exception ignored) {}
                }
            });
        }
        return srv.buildStorageQuotaJson().toString();
    }

    private java.io.File getCache3dDir() {
        java.io.File dir = new java.io.File(new java.io.File(activity.getFilesDir(), "nexus_local_data"), "cache_3d");
        if (!dir.exists()) dir.mkdirs();
        return dir;
    }

    private long computeDirSize(java.io.File f) {
        if (f == null || !f.exists()) return 0L;
        if (f.isFile()) return f.length();
        long sum = 0L;
        java.io.File[] children = f.listFiles();
        if (children != null) {
            for (java.io.File c : children) sum += computeDirSize(c);
        }
        return sum;
    }

    @JavascriptInterface
    public boolean saveHdCacheChunk(String key, int chunkIndex, boolean resetFile, String base64Data) {
        try {
            if (key == null || base64Data == null) return false;
            String safeKey = key.replaceAll("[^a-zA-Z0-9._-]", "_");
            if (safeKey.isEmpty()) return false;
            java.io.File dir = getCache3dDir();
            if (computeDirSize(dir) >= NexusLocalWifiServer.MAX_STORAGE_CAP_BYTES) {
                return false;
            }
            byte[] decoded = android.util.Base64.decode(base64Data, android.util.Base64.DEFAULT);
            java.io.File target = new java.io.File(dir, safeKey + ".bin");
            boolean append = !resetFile && chunkIndex > 0 && target.exists();
            java.io.FileOutputStream fos = new java.io.FileOutputStream(target, append);
            fos.write(decoded);
            fos.close();
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @JavascriptInterface
    public String getHdCacheChunk(String key, int offsetBytes, int lengthBytes) {
        try {
            if (key == null) return "";
            String safeKey = key.replaceAll("[^a-zA-Z0-9._-]", "_");
            java.io.File target = new java.io.File(getCache3dDir(), safeKey + ".bin");
            if (!target.exists() || offsetBytes >= target.length()) return "";
            int maxRead = Math.min(262144, Math.max(1024, lengthBytes));
            java.io.RandomAccessFile raf = new java.io.RandomAccessFile(target, "r");
            raf.seek(Math.max(0, offsetBytes));
            byte[] buf = new byte[(int) Math.min(maxRead, target.length() - offsetBytes)];
            int n = raf.read(buf);
            raf.close();
            if (n <= 0) return "";
            return android.util.Base64.encodeToString(buf, 0, n, android.util.Base64.NO_WRAP);
        } catch (Exception ignored) {
            return "";
        }
    }

    @JavascriptInterface
    public String getHdCacheInfoJson() {
        try {
            java.io.File dir = getCache3dDir();
            java.io.File[] list = dir.listFiles();
            int count = list != null ? list.length : 0;
            long total = computeDirSize(dir);
            JSONObject obj = new JSONObject();
            obj.put("ok", true);
            obj.put("files", count);
            obj.put("totalBytes", total);
            obj.put("maxCapGb", 28);
            return obj.toString();
        } catch (Exception ignored) {
            return "{\"ok\":false,\"files\":0,\"totalBytes\":0,\"maxCapGb\":28}";
        }
    }

    @JavascriptInterface
    public boolean setBrandEmblemDataUrl(final String dataUrl) {
        try {
            java.io.File emblemFile = new java.io.File(activity.getFilesDir(), "nexus_brand_emblem.txt");
            if (dataUrl == null || dataUrl.trim().isEmpty()) {
                if (emblemFile.exists()) emblemFile.delete();
            } else {
                java.io.FileOutputStream fos = new java.io.FileOutputStream(emblemFile);
                fos.write(dataUrl.trim().getBytes(java.nio.charset.StandardCharsets.UTF_8));
                fos.close();
            }
            activity.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    activity.applySavedBrandEmblemToSplash();
                }
            });
            return true;
        } catch (Exception ignored) {
            return false;
        }
    }

    @JavascriptInterface
    public String getBrandEmblemDataUrl() {
        try {
            java.io.File emblemFile = new java.io.File(activity.getFilesDir(), "nexus_brand_emblem.txt");
            if (!emblemFile.exists()) return "";
            java.io.FileInputStream fis = new java.io.FileInputStream(emblemFile);
            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            while ((n = fis.read(buf)) != -1) bos.write(buf, 0, n);
            fis.close();
            return bos.toString("UTF-8").trim();
        } catch (Exception ignored) {
            return "";
        }
    }

    @JavascriptInterface
    public String processOnDeviceTask(String kind, String payloadJson) {
        try {
            long start = System.nanoTime();
            Runtime rt = Runtime.getRuntime();
            JSONObject out = new JSONObject();
            String safeKind = kind == null ? "telemetry" : kind.trim().toLowerCase(Locale.ROOT);
            String payload = payloadJson == null ? "" : payloadJson;
            java.security.MessageDigest md = java.security.MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(payload.getBytes(java.nio.charset.StandardCharsets.UTF_8));
            StringBuilder hex = new StringBuilder();
            for (byte b : digest) hex.append(String.format(Locale.ROOT, "%02x", b));
            long elapsedUs = Math.max(1L, (System.nanoTime() - start) / 1000L);
            out.put("ok", true);
            out.put("kind", safeKind);
            out.put("digest", hex.toString());
            out.put("payloadBytes", payload.length());
            out.put("cpuCores", rt.availableProcessors());
            out.put("elapsedUs", elapsedUs);
            return out.toString();
        } catch (Exception e) {
            return "{\"ok\":false}";
        }
    }

    @JavascriptInterface
    public String getDeviceModel() {
        return Build.MANUFACTURER + " " + Build.MODEL;
    }

    @JavascriptInterface
    public boolean isGalaxyM55() {
        String model = (Build.MODEL + " " + Build.PRODUCT + " " + Build.DEVICE).toLowerCase();
        return model.contains("m55") || model.contains("sm-m556");
    }

    @JavascriptInterface
    public boolean isRedMagic12() {
        String model = (Build.MODEL + " " + Build.MANUFACTURER + " " + Build.PRODUCT).toLowerCase();
        return model.contains("redmagic") || model.contains("nubia") || model.contains("nx7");
    }

    @JavascriptInterface
    public float getDisplayRefreshRate() {
        try {
            WindowManager wm = (WindowManager) activity.getSystemService(Context.WINDOW_SERVICE);
            if (wm != null) {
                Display display = wm.getDefaultDisplay();
                return display.getRefreshRate();
            }
        } catch (Exception ignored) {
        }
        return 60.0f;
    }

    @JavascriptInterface
    public float getMaxSupportedRefreshRate() {
        float maxHz = 60.0f;
        try {
            WindowManager wm = (WindowManager) activity.getSystemService(Context.WINDOW_SERVICE);
            if (wm != null) {
                Display display = wm.getDefaultDisplay();
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    Display.Mode[] modes = display.getSupportedModes();
                    for (Display.Mode mode : modes) {
                        if (mode.getRefreshRate() > maxHz) {
                            maxHz = mode.getRefreshRate();
                        }
                    }
                } else {
                    maxHz = display.getRefreshRate();
                }
            }
        } catch (Exception ignored) {
        }
        return maxHz;
    }

    @JavascriptInterface
    public boolean setPreferredRefreshRate(final float targetHz) {
        try {
            activity.runOnUiThread(new Runnable() {
                @Override
                public void run() {
                    activity.applyPreferredRefreshRate(targetHz);
                }
            });
            return true;
        } catch (Exception e) {
            return false;
        }
    }

    @JavascriptInterface
    public void triggerHaptic(String type) {
        if (hapticHelper != null) {
            hapticHelper.trigger(type);
        }
    }

    @JavascriptInterface
    public void setKeepScreenOn(final boolean keepOn) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (keepOn) {
                    activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                } else {
                    activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
                }
            }
        });
    }

    @JavascriptInterface
    public void shareInviteLink(String url, String message) {
        try {
            Intent sendIntent = new Intent();
            sendIntent.setAction(Intent.ACTION_SEND);
            sendIntent.putExtra(Intent.EXTRA_TEXT, message + "\n" + url);
            sendIntent.setType("text/plain");
            Intent shareIntent = Intent.createChooser(sendIntent, "Compartilhar NEXUS AXIOM");
            activity.startActivity(shareIntent);
        } catch (Exception ignored) {
        }
    }

    @JavascriptInterface
    public void copyToClipboard(String text) {
        try {
            ClipboardManager clipboard = (ClipboardManager) activity.getSystemService(Context.CLIPBOARD_SERVICE);
            ClipData clip = ClipData.newPlainText("NEXUS AXIOM", text);
            if (clipboard != null) {
                clipboard.setPrimaryClip(clip);
            }
            if (hapticHelper != null) {
                hapticHelper.trigger("light");
            }
        } catch (Exception ignored) {
        }
    }

    @JavascriptInterface
    public int getBatteryLevel() {
        try {
            IntentFilter ifilter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
            Intent batteryStatus = activity.registerReceiver(null, ifilter);
            if (batteryStatus != null) {
                int level = batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1);
                int scale = batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, -1);
                if (level >= 0 && scale > 0) {
                    return Math.round(((float) level / (float) scale) * 100.0f);
                }
            }
        } catch (Exception ignored) {
        }
        return 100;
    }

    @JavascriptInterface
    public String getServerUrl() {
        return activity.getConfiguredBaseUrl();
    }

    @JavascriptInterface
    public boolean setServerUrl(final String url) {
        if (url == null) return false;
        final String clean = url.trim();
        if (clean.isEmpty()) {
            activity.saveConfiguredBaseUrl("");
            return true;
        }
        if ((!clean.startsWith("http://") && !clean.startsWith("https://")) || MainActivity.isDisallowedServerHost(clean)) {
            return false;
        }
        activity.saveConfiguredBaseUrl(clean);
        return true;
    }

    @JavascriptInterface
    public void retryConnection() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.loadConfiguredHome();
            }
        });
    }

    @JavascriptInterface
    public String detectInstalledAppsJson() {
        JSONArray results = new JSONArray();
        try {
            PackageManager pm = activity.getPackageManager();
            Set<String> seen = new HashSet<>();
            String[] knownAi = new String[] {
                "com.openai.chatgpt",
                "ai.x.grok",
                "com.twitter.android",
                "com.anthropic.claude",
                "com.google.android.apps.bard",
                "ai.perplexity.app.android",
                "com.microsoft.copilot",
                "com.deepseek.chat"
            };
            Set<String> aiPkgSet = new HashSet<>();
            for (String p : knownAi) aiPkgSet.add(p);

            Intent mainIntent = new Intent(Intent.ACTION_MAIN, null);
            mainIntent.addCategory(Intent.CATEGORY_LAUNCHER);
            List<ResolveInfo> resolved = pm.queryIntentActivities(mainIntent, 0);
            if (resolved != null) {
                for (ResolveInfo ri : resolved) {
                    if (ri == null || ri.activityInfo == null) continue;
                    String pkg = ri.activityInfo.packageName;
                    if (pkg == null || seen.contains(pkg)) continue;
                    CharSequence lblCs = ri.loadLabel(pm);
                    String label = lblCs != null ? lblCs.toString().trim() : pkg;
                    String pkgLow = pkg.toLowerCase(Locale.ROOT);
                    String lblLow = label.toLowerCase(Locale.ROOT);

                    String kind = null;
                    if ("io.github.rippelz.rustudio".equals(pkgLow)) {
                        kind = "rustudio";
                    } else if (pkgLow.contains("blender") || lblLow.contains("blender")) {
                        kind = "blender";
                    } else if (aiPkgSet.contains(pkgLow)) {
                        kind = "ai";
                    }
                    if (kind != null) {
                        seen.add(pkg);
                        JSONObject obj = new JSONObject();
                        obj.put("packageName", pkg);
                        obj.put("label", label);
                        obj.put("kind", kind);
                        results.put(obj);
                    }
                }
            }
        } catch (Exception ignored) {
        }
        return results.toString();
    }

    @JavascriptInterface
    public boolean launchAppPackage(String packageName) {
        return openExternalApp(packageName);
    }

    @JavascriptInterface
    public boolean openExternalApp(String packageName) {
        try {
            if (packageName == null || packageName.trim().isEmpty()) return false;
            Intent launch = activity.getPackageManager().getLaunchIntentForPackage(packageName.trim());
            if (launch != null) {
                launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(launch);
                return true;
            }
        } catch (Exception ignored) {
        }
        return false;
    }

    private static final String RUSTUDIO_PACKAGE = "io.github.rippelz.rustudio";
    private static final long RUSTUDIO_MAX_IMPORT_BYTES = 24L * 1024L * 1024L;

    @JavascriptInterface
    public boolean isRustudioInstalled() {
        try {
            return activity.getPackageManager().getLaunchIntentForPackage(RUSTUDIO_PACKAGE) != null;
        } catch (Exception ignored) {
            return false;
        }
    }

    @JavascriptInterface
    public boolean openRustudio() {
        return openExternalApp(RUSTUDIO_PACKAGE);
    }

    @JavascriptInterface
    public String shareProjectToRustudio(String filename, String base64Content) {
        JSONObject out = new JSONObject();
        try {
            String safeName = NexusShareProvider.sanitizeFilename(filename, "nerviy-project.rbxlx");
            String lowerName = safeName.toLowerCase(Locale.ROOT);
            if (!(lowerName.endsWith(".rbxl") || lowerName.endsWith(".rbxlx")
                    || lowerName.endsWith(".rbxm") || lowerName.endsWith(".rbxmx"))) {
                out.put("ok", false);
                out.put("code", "UNSUPPORTED_PROJECT_FORMAT");
                out.put("error", "Rustudio aceita projetos .rbxl, .rbxlx, .rbxm ou .rbxmx nesta integração.");
                return out.toString();
            }
            if (base64Content == null || base64Content.trim().isEmpty()) {
                out.put("ok", false);
                out.put("code", "EMPTY_FILE");
                out.put("error", "O arquivo selecionado está vazio.");
                return out.toString();
            }
            long estimatedBytes = ((long) base64Content.length() * 3L) / 4L;
            if (estimatedBytes > RUSTUDIO_MAX_IMPORT_BYTES) {
                out.put("ok", false);
                out.put("code", "FILE_TOO_LARGE");
                out.put("error", "O limite de importação direta é 24 MB. Abra arquivos maiores pelo seletor de arquivos do Rustudio.");
                return out.toString();
            }
            if (!isRustudioInstalled()) {
                out.put("ok", false);
                out.put("code", "RUSTUDIO_NOT_INSTALLED");
                out.put("error", "Rustudio não foi encontrado instalado neste aparelho.");
                return out.toString();
            }
            return shareFileToPackage(
                    RUSTUDIO_PACKAGE,
                    safeName,
                    base64Content,
                    "application/octet-stream",
                    true,
                    "view"
            );
        } catch (Exception e) {
            try {
                out.put("ok", false);
                out.put("code", "RUSTUDIO_IMPORT_FAILED");
                out.put("error", e.getMessage() != null ? e.getMessage() : "Não foi possível abrir o projeto no Rustudio.");
            } catch (Exception ignored) {}
            return out.toString();
        }
    }

    @JavascriptInterface
    public String getThermalStatusJson() {
        JSONObject out = new JSONObject();
        try {
            if (Build.VERSION.SDK_INT >= 29) {
                android.os.PowerManager pm = (android.os.PowerManager) activity.getSystemService(Context.POWER_SERVICE);
                if (pm != null) {
                    int status = ((Integer) pm.getClass().getMethod("getCurrentThermalStatus").invoke(pm)).intValue();
                    String label = "NONE";
                    switch (status) {
                        case 1: label = "LIGHT"; break;
                        case 2: label = "MODERATE"; break;
                        case 3: label = "SEVERE"; break;
                        case 4: label = "CRITICAL"; break;
                        case 5: label = "EMERGENCY"; break;
                        case 6: label = "SHUTDOWN"; break;
                        default: label = "NONE"; break;
                    }
                    out.put("supported", true);
                    out.put("statusCode", status);
                    out.put("label", label);
                    return out.toString();
                }
            }
            out.put("supported", false);
            out.put("label", "NOT_SUPPORTED");
        } catch (Exception ignored) {
            try {
                out.put("supported", false);
                out.put("label", "NOT_SUPPORTED");
            } catch (Exception ignored2) {}
        }
        return out.toString();
    }

    @JavascriptInterface
    public boolean hasDndPermission() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                android.app.NotificationManager nm = (android.app.NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
                return nm != null && nm.isNotificationPolicyAccessGranted();
            }
        } catch (Exception ignored) {}
        return false;
    }

    @JavascriptInterface
    public boolean requestDndPermission() {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Intent intent = new Intent(android.provider.Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS);
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(intent);
                return true;
            }
        } catch (Exception ignored) {}
        return false;
    }

    @JavascriptInterface
    public boolean setDndEnabled(boolean enabled) {
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                android.app.NotificationManager nm = (android.app.NotificationManager) activity.getSystemService(Context.NOTIFICATION_SERVICE);
                if (nm == null || !nm.isNotificationPolicyAccessGranted()) {
                    return false;
                }
                nm.setInterruptionFilter(
                    enabled
                        ? android.app.NotificationManager.INTERRUPTION_FILTER_PRIORITY
                        : android.app.NotificationManager.INTERRUPTION_FILTER_ALL
                );
                return true;
            }
        } catch (Exception ignored) {}
        return false;
    }

    @JavascriptInterface
    public String checkLocalBridgeReachability(String urlStr) {
        JSONObject out = new JSONObject();
        try {
            if (urlStr == null) {
                out.put("ok", false);
                out.put("error", "URL vazia.");
                return out.toString();
            }
            String clean = urlStr.trim();
            java.net.URL parsed = new java.net.URL(clean);
            String host = parsed.getHost() == null ? "" : parsed.getHost().toLowerCase(Locale.ROOT);
            if (!"127.0.0.1".equals(host) && !"localhost".equals(host)) {
                out.put("ok", false);
                out.put("error", "Por seguranca, apenas 127.0.0.1 ou localhost e permitido.");
                return out.toString();
            }
            java.net.HttpURLConnection conn = (java.net.HttpURLConnection) parsed.openConnection();
            conn.setRequestMethod("GET");
            conn.setConnectTimeout(1800);
            conn.setReadTimeout(1800);
            int code = conn.getResponseCode();
            conn.disconnect();
            out.put("ok", code >= 200 && code < 500);
            out.put("statusCode", code);
            return out.toString();
        } catch (Exception e) {
            try {
                out.put("ok", false);
                out.put("error", e.getMessage() != null ? e.getMessage() : "Offline");
            } catch (Exception ignored2) {}
            return out.toString();
        }
    }

    @JavascriptInterface
    public String shareTextToPackage(String packageName, String subject, String text) {
        JSONObject out = new JSONObject();
        try {
            String safeText = text == null ? "" : text;
            if (safeText.trim().isEmpty()) {
                out.put("ok", false);
                out.put("error", "Texto vazio para compartilhamento.");
                return out.toString();
            }
            String cleanPkg = packageName == null ? "" : packageName.trim();
            Intent sendIntent = new Intent(Intent.ACTION_SEND);
            sendIntent.setType("text/plain");
            if (subject != null && !subject.trim().isEmpty()) {
                sendIntent.putExtra(Intent.EXTRA_SUBJECT, subject.trim());
            }
            sendIntent.putExtra(Intent.EXTRA_TEXT, safeText);
            sendIntent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);

            PackageManager pm = activity.getPackageManager();
            boolean targeted = false;
            if (!cleanPkg.isEmpty()) {
                sendIntent.setPackage(cleanPkg);
                List<ResolveInfo> handlers = pm.queryIntentActivities(sendIntent, 0);
                if (handlers != null && !handlers.isEmpty()) {
                    targeted = true;
                    activity.startActivity(sendIntent);
                } else {
                    sendIntent.setPackage(null);
                }
            }
            if (!targeted) {
                Intent chooser = Intent.createChooser(sendIntent, subject != null && !subject.trim().isEmpty() ? subject : "Enviar contexto NEXUS");
                chooser.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(chooser);
            }
            out.put("ok", true);
            out.put("targeted", targeted);
            out.put("packageName", cleanPkg);
            out.put("fallbackChooser", !targeted);
            return out.toString();
        } catch (Exception e) {
            try {
                out.put("ok", false);
                out.put("error", e.getMessage() != null ? e.getMessage() : "Falha ao compartilhar texto no Android.");
            } catch (Exception ignored) {}
            return out.toString();
        }
    }

    @JavascriptInterface
    public String shareFileToPackage(String packageName, String filename, String contentOrBase64, String mimeType, boolean isBase64, String actionMode) {
        JSONObject out = new JSONObject();
        try {
            String safeName = NexusShareProvider.sanitizeFilename(filename, "nexus_scene_script.py");
            String safeMime = (mimeType != null && !mimeType.trim().isEmpty()) ? mimeType.trim() : "text/x-python";
            byte[] bytes;
            if (isBase64) {
                bytes = android.util.Base64.decode(contentOrBase64 == null ? "" : contentOrBase64, android.util.Base64.DEFAULT);
            } else {
                bytes = (contentOrBase64 == null ? "" : contentOrBase64).getBytes(java.nio.charset.StandardCharsets.UTF_8);
            }
            java.io.File outFile = new java.io.File(NexusShareProvider.getSharedDir(activity), safeName);
            java.io.FileOutputStream fos = new java.io.FileOutputStream(outFile);
            try {
                fos.write(bytes);
            } finally {
                fos.close();
            }

            Uri uri = NexusShareProvider.getUriForFileName(safeName);
            String cleanPkg = packageName == null ? "" : packageName.trim();
            boolean useView = "view".equalsIgnoreCase(actionMode);
            Intent intent = new Intent(useView ? Intent.ACTION_VIEW : Intent.ACTION_SEND);
            if (useView) {
                intent.setDataAndType(uri, safeMime);
            } else {
                intent.setType(safeMime);
                intent.putExtra(Intent.EXTRA_STREAM, uri);
                intent.putExtra(Intent.EXTRA_SUBJECT, safeName);
            }
            intent.setClipData(ClipData.newUri(activity.getContentResolver(), safeName, uri));
            intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);

            PackageManager pm = activity.getPackageManager();
            boolean targeted = false;
            if (!cleanPkg.isEmpty()) {
                intent.setPackage(cleanPkg);
                List<ResolveInfo> handlers = pm.queryIntentActivities(intent, 0);
                if (handlers != null && !handlers.isEmpty()) {
                    try {
                        activity.grantUriPermission(cleanPkg, uri, Intent.FLAG_GRANT_READ_URI_PERMISSION);
                    } catch (Exception ignored) {}
                    targeted = true;
                    activity.startActivity(intent);
                } else {
                    intent.setPackage(null);
                }
            }
            if (!targeted) {
                Intent chooser = Intent.createChooser(intent, "Abrir " + safeName + " com");
                chooser.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
                activity.startActivity(chooser);
            }
            out.put("ok", true);
            out.put("uri", uri.toString());
            out.put("filename", safeName);
            out.put("bytes", bytes.length);
            out.put("targeted", targeted);
            out.put("packageName", cleanPkg);
            out.put("fallbackChooser", !targeted);
            return out.toString();
        } catch (Exception e) {
            try {
                out.put("ok", false);
                out.put("error", e.getMessage() != null ? e.getMessage() : "Falha ao compartilhar arquivo no Android.");
            } catch (Exception ignored) {}
            return out.toString();
        }
    }

    @JavascriptInterface
    public String probeLocalBlenderPortsJson() {
        final int[] ports = new int[] { 8765, 8766, 9876, 5300 };
        final JSONObject[] items = new JSONObject[ports.length];
        java.util.concurrent.ExecutorService pool = java.util.concurrent.Executors.newFixedThreadPool(ports.length);
        final java.util.concurrent.CountDownLatch latch = new java.util.concurrent.CountDownLatch(ports.length);
        for (int idx = 0; idx < ports.length; idx++) {
            final int i = idx;
            final int port = ports[idx];
            pool.execute(new Runnable() {
                @Override
                public void run() {
                    JSONObject item = new JSONObject();
                    java.net.HttpURLConnection conn = null;
                    try {
                        item.put("port", port);
                        item.put("url", "http://127.0.0.1:" + port);
                        java.net.URL url = new java.net.URL("http://127.0.0.1:" + port + "/health");
                        conn = (java.net.HttpURLConnection) url.openConnection();
                        conn.setRequestMethod("GET");
                        conn.setConnectTimeout(550);
                        conn.setReadTimeout(650);
                        int code = conn.getResponseCode();
                        item.put("statusCode", code);
                        item.put("ok", code >= 200 && code < 500);
                        java.io.InputStream is = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
                        if (is != null) {
                            java.io.ByteArrayOutputStream bos = new java.io.ByteArrayOutputStream();
                            byte[] buf = new byte[1024];
                            int n;
                            int total = 0;
                            while ((n = is.read(buf)) != -1 && total < 4096) {
                                bos.write(buf, 0, n);
                                total += n;
                            }
                            is.close();
                            String bodyStr = new String(bos.toByteArray(), java.nio.charset.StandardCharsets.UTF_8).trim();
                            if (bodyStr.startsWith("{")) {
                                JSONObject parsed = new JSONObject(bodyStr);
                                item.put("bridge", parsed.optString("bridge", ""));
                                item.put("blenderVersion", parsed.optString("blenderVersion", ""));
                                item.put("supportsBatch", parsed.optBoolean("supportsBatch", false));
                                item.put("requiresToken", parsed.optBoolean("requiresToken", false));
                                item.put("authorized", parsed.optBoolean("authorized", false));
                            }
                        }
                    } catch (Exception e) {
                        try {
                            item.put("ok", false);
                            item.put("statusCode", 0);
                            item.put("error", e.getMessage() != null ? e.getMessage() : "Offline");
                        } catch (Exception ignored) {}
                    } finally {
                        if (conn != null) {
                            try { conn.disconnect(); } catch (Exception ignored) {}
                        }
                        items[i] = item;
                        latch.countDown();
                    }
                }
            });
        }
        try {
            latch.await(1500, java.util.concurrent.TimeUnit.MILLISECONDS);
        } catch (InterruptedException ignored) {
        } finally {
            pool.shutdownNow();
        }
        JSONArray results = new JSONArray();
        for (int i = 0; i < ports.length; i++) {
            if (items[i] != null) results.put(items[i]);
        }
        return results.toString();
    }

    @JavascriptInterface
    public String getLocalMcpInfoJson() {
        try {
            NexusLocalWifiServer srv = activity.getLocalWifiServer();
            if (srv == null) return "{\"ok\":false}";
            return srv.buildLocalMcpInfoJson().toString();
        } catch (Exception ignored) {
            return "{\"ok\":false}";
        }
    }

    @JavascriptInterface
    public void forceUpdateCheck() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                android.widget.Toast.makeText(activity, "Verificando atualização do NEXUS AXIOM...", android.widget.Toast.LENGTH_SHORT).show();
            }
        });
    }

    @JavascriptInterface
    public void blenderConnectAsync(String url, String token, boolean autoReconnect) {
        NexusBlenderConnector c = activity.getBlenderConnector();
        if (c != null) c.connectAsync(url, token, autoReconnect);
    }

    @JavascriptInterface
    public void blenderDisconnect() {
        NexusBlenderConnector c = activity.getBlenderConnector();
        if (c != null) c.disconnect();
    }

    @JavascriptInterface
    public void blenderInspectSceneAsync(String requestId) {
        NexusBlenderConnector c = activity.getBlenderConnector();
        if (c != null) c.inspectSceneAsync(requestId);
    }

    @JavascriptInterface
    public void blenderSendCommandAsync(String requestId, String commandJson) {
        NexusBlenderConnector c = activity.getBlenderConnector();
        if (c != null) c.sendCommandAsync(requestId, commandJson);
    }

    @JavascriptInterface
    public void blenderSendBatchAsync(String requestId, String batchJson) {
        NexusBlenderConnector c = activity.getBlenderConnector();
        if (c != null) c.sendBatchAsync(requestId, batchJson);
    }

    @JavascriptInterface
    public String getBlenderBridgeStatusJson() {
        NexusBlenderConnector c = activity.getBlenderConnector();
        if (c == null) return "{\"ok\":false,\"state\":\"OFFLINE\"}";
        return c.buildStatusJsonString();
    }

    @JavascriptInterface
    public String pinCustomHomeShortcut(final String customLabel, final String iconDataUrl) {
        JSONObject out = new JSONObject();
        try {
            final String safeLabel = (customLabel != null && !customLabel.trim().isEmpty())
                    ? customLabel.trim().substring(0, Math.min(28, customLabel.trim().length()))
                    : "NEXUS AXIOM";
            android.graphics.Bitmap decodedBmp = null;
            if (iconDataUrl != null && iconDataUrl.startsWith("data:image/")) {
                int comma = iconDataUrl.indexOf(',');
                if (comma > 0) {
                    byte[] raw = android.util.Base64.decode(iconDataUrl.substring(comma + 1), android.util.Base64.DEFAULT);
                    decodedBmp = android.graphics.BitmapFactory.decodeByteArray(raw, 0, raw.length);
                }
            }
            if (decodedBmp == null) {
                decodedBmp = android.graphics.BitmapFactory.decodeResource(activity.getResources(), R.mipmap.ic_launcher);
            }
            final android.graphics.Bitmap finalBmp = decodedBmp;

            Intent launchIntent = new Intent(activity, MainActivity.class);
            launchIntent.setAction(Intent.ACTION_MAIN);
            launchIntent.addCategory(Intent.CATEGORY_LAUNCHER);

            if (Build.VERSION.SDK_INT >= 26) {
                Object shortcutMgr = activity.getSystemService("shortcut");
                if (shortcutMgr != null) {
                    Class<?> mgrClass = Class.forName("android.content.pm.ShortcutManager");
                    boolean supported = (Boolean) mgrClass.getMethod("isRequestPinShortcutSupported").invoke(shortcutMgr);
                    if (supported) {
                        Class<?> builderClass = Class.forName("android.content.pm.ShortcutInfo$Builder");
                        Object builder = builderClass.getConstructor(Context.class, String.class)
                                .newInstance(activity, "nexus-creator-brand-shortcut");
                        builderClass.getMethod("setShortLabel", CharSequence.class).invoke(builder, safeLabel);
                        builderClass.getMethod("setLongLabel", CharSequence.class).invoke(builder, safeLabel);
                        builderClass.getMethod("setIntent", Intent.class).invoke(builder, launchIntent);
                        if (finalBmp != null) {
                            Class<?> iconClass = Class.forName("android.graphics.drawable.Icon");
                            Object iconObj = iconClass.getMethod("createWithBitmap", android.graphics.Bitmap.class)
                                    .invoke(null, finalBmp);
                            builderClass.getMethod("setIcon", iconClass).invoke(builder, iconObj);
                        }
                        Object shortcutInfo = builderClass.getMethod("build").invoke(builder);
                        Class<?> infoClass = Class.forName("android.content.pm.ShortcutInfo");
                        mgrClass.getMethod("requestPinShortcut", infoClass, android.content.IntentSender.class)
                                .invoke(shortcutMgr, shortcutInfo, null);
                        out.put("ok", true);
                        out.put("mode", "android-o-pin-shortcut");
                        out.put("label", safeLabel);
                        return out.toString();
                    }
                }
            }

            Intent addIntent = new Intent("com.android.launcher.action.INSTALL_SHORTCUT");
            addIntent.putExtra(Intent.EXTRA_SHORTCUT_INTENT, launchIntent);
            addIntent.putExtra(Intent.EXTRA_SHORTCUT_NAME, safeLabel);
            if (finalBmp != null) {
                addIntent.putExtra(Intent.EXTRA_SHORTCUT_ICON, finalBmp);
            }
            addIntent.putExtra("duplicate", false);
            activity.sendBroadcast(addIntent);
            out.put("ok", true);
            out.put("mode", "legacy-install-shortcut");
            out.put("label", safeLabel);
            return out.toString();
        } catch (Exception e) {
            try {
                out.put("ok", false);
                out.put("error", e.getMessage() != null ? e.getMessage() : "Não foi possível criar atalho na tela inicial.");
            } catch (Exception ignored) {}
            return out.toString();
        }
    }

    @JavascriptInterface
    public void showToast(final String message) {
        if (message == null || message.trim().isEmpty()) return;
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                android.widget.Toast.makeText(activity, message, android.widget.Toast.LENGTH_SHORT).show();
            }
        });
    }
}
