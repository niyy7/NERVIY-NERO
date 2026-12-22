package com.nexus.axiom;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.ConnectivityManager;
import android.net.LinkAddress;
import android.net.LinkProperties;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.StatFs;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class NexusLocalWifiServer {

    private static final String PREFS_NAME = "nexus_android_prefs";
    private static final String KEY_WIFI_ENABLED = "wifi_server_enabled";
    private static final String KEY_WIFI_PIN = "wifi_pairing_pin";
    private static final String KEY_REQUIRE_PAIRING = "wifi_require_pairing";
    private static final String KEY_PAIR_SECRET = "wifi_pair_secret";

    public static final long MAX_STORAGE_CAP_BYTES = 28L * 1024L * 1024L * 1024L; // 28 GB

    private final Context appContext;
    private final ExecutorService workers = Executors.newCachedThreadPool();
    private final SecureRandom random = new SecureRandom();
    private static final int MAX_PIN_FAILURES = 5;
    private static final long PIN_WINDOW_MS = 10L * 60L * 1000L;
    private static final long PIN_LOCKOUT_MS = 15L * 60L * 1000L;
    private final Map<String, PinAttemptState> pinAttemptStates = new HashMap<String, PinAttemptState>();

    private static final class PinAttemptState {
        long windowStartedAt;
        int failures;
        long blockedUntil;
    }

    private volatile boolean running = false;
    private volatile ServerSocket serverSocket = null;
    private volatile int activePort = 0;

    public NexusLocalWifiServer(Context context) {
        this.appContext = context.getApplicationContext();
        ensureDefaults();
    }

    private void ensureDefaults() {
        SharedPreferences prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = null;
        if (!prefs.contains(KEY_WIFI_ENABLED)) {
            ed = prefs.edit();
            ed.putBoolean(KEY_WIFI_ENABLED, true);
        }
        if (!prefs.contains(KEY_REQUIRE_PAIRING)) {
            if (ed == null) ed = prefs.edit();
            ed.putBoolean(KEY_REQUIRE_PAIRING, true);
        }
        String pin = prefs.getString(KEY_WIFI_PIN, "");
        if (pin == null || pin.length() != 6) {
            if (ed == null) ed = prefs.edit();
            ed.putString(KEY_WIFI_PIN, generatePin());
        }
        String sec = prefs.getString(KEY_PAIR_SECRET, "");
        if (sec == null || sec.length() < 16) {
            if (ed == null) ed = prefs.edit();
            ed.putString(KEY_PAIR_SECRET, sha256Hex("nexus-" + System.nanoTime() + "-" + random.nextLong()));
        }
        if (ed != null) ed.apply();
    }

    private String generatePin() {
        int val = 100000 + random.nextInt(900000);
        return String.valueOf(val);
    }

    public synchronized void start() {
        if (running && serverSocket != null && !serverSocket.isClosed()) {
            return;
        }
        int[] candidatePorts = new int[]{3000, 3800, 3801, 3802, 3888};
        ServerSocket bound = null;
        int chosen = 0;
        for (int p : candidatePorts) {
            try {
                bound = new ServerSocket(p, 50, InetAddress.getByName("0.0.0.0"));
                bound.setReuseAddress(true);
                chosen = p;
                break;
            } catch (IOException ignored) {
                if (bound != null) {
                    try { bound.close(); } catch (IOException ignored2) {}
                    bound = null;
                }
            }
        }
        if (bound == null) {
            try {
                bound = new ServerSocket(0, 50, InetAddress.getByName("0.0.0.0"));
                chosen = bound.getLocalPort();
            } catch (IOException e) {
                return;
            }
        }
        this.serverSocket = bound;
        this.activePort = chosen;
        this.running = true;

        Thread acceptThread = new Thread(new Runnable() {
            @Override
            public void run() {
                while (running && serverSocket != null && !serverSocket.isClosed()) {
                    try {
                        final Socket client = serverSocket.accept();
                        workers.submit(new Runnable() {
                            @Override
                            public void run() {
                                handleClient(client);
                            }
                        });
                    } catch (IOException e) {
                        if (running) {
                            try { Thread.sleep(150); } catch (InterruptedException ignored) {}
                        }
                    }
                }
            }
        }, "NexusWifiHttpAccept");
        acceptThread.setDaemon(true);
        acceptThread.start();
    }

    public synchronized void stop() {
        running = false;
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {}
            serverSocket = null;
        }
    }

    public boolean isRunning() {
        return running && serverSocket != null && !serverSocket.isClosed() && activePort > 0;
    }

    public int getActivePort() {
        return activePort > 0 ? activePort : 3000;
    }

    public boolean isWifiSharingEnabled() {
        return appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getBoolean(KEY_WIFI_ENABLED, true);
    }

    public boolean isPairingRequired() {
        return appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getBoolean(KEY_REQUIRE_PAIRING, true);
    }

    public String getPairingPin() {
        return appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getString(KEY_WIFI_PIN, "000000");
    }

    public void updateWifiConfig(boolean enabled, boolean requirePairing, boolean rotatePin) {
        SharedPreferences prefs = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = prefs.edit();
        ed.putBoolean(KEY_WIFI_ENABLED, enabled);
        ed.putBoolean(KEY_REQUIRE_PAIRING, requirePairing);
        if (rotatePin) {
            ed.putString(KEY_WIFI_PIN, generatePin());
            ed.putString(KEY_PAIR_SECRET, sha256Hex("nexus-" + System.nanoTime() + "-" + random.nextLong()));
        }
        ed.apply();
    }

    private String intIpToString(int ipInt) {
        if (ipInt == 0) return null;
        int b0 = (ipInt & 0xff);
        int b1 = ((ipInt >> 8) & 0xff);
        int b2 = ((ipInt >> 16) & 0xff);
        int b3 = ((ipInt >> 24) & 0xff);
        String ip = b0 + "." + b1 + "." + b2 + "." + b3;
        return isPrivateIpv4(ip) ? ip : null;
    }

    public List<Map<String, String>> discoverLanAddresses() {
        LinkedHashMap<String, String> found = new LinkedHashMap<String, String>();
        // 1. Official active Android Wi-Fi network LinkProperties (matches Android Settings Wi-Fi IP)
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm != null && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network activeNet = cm.getActiveNetwork();
                if (activeNet != null) {
                    NetworkCapabilities caps = cm.getNetworkCapabilities(activeNet);
                    LinkProperties lp = cm.getLinkProperties(activeNet);
                    boolean isWifiNet = caps != null && caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI);
                    if (lp != null) {
                        for (LinkAddress la : lp.getLinkAddresses()) {
                            InetAddress addr = la.getAddress();
                            if (addr instanceof Inet4Address && !addr.isLoopbackAddress()) {
                                String ip = addr.getHostAddress();
                                if (isPrivateIpv4(ip)) {
                                    found.put(ip, isWifiNet ? "Wi-Fi Ativo" : "Rede Ativa");
                                }
                            }
                        }
                    }
                }
            }
        } catch (Exception ignored) {}

        // 2. WifiManager active connection fallback
        try {
            WifiManager wm = (WifiManager) appContext.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                WifiInfo wi = wm.getConnectionInfo();
                if (wi != null) {
                    String wifiIp = intIpToString(wi.getIpAddress());
                    if (wifiIp != null && !found.containsKey(wifiIp)) {
                        found.put(wifiIp, "Wi-Fi Principal");
                    }
                }
            }
        } catch (Exception ignored) {}

        // 3. Physical wlan0 / wlan / ap interfaces fallback
        try {
            Enumeration<NetworkInterface> ifaces = NetworkInterface.getNetworkInterfaces();
            if (ifaces != null) {
                List<Map.Entry<String, String>> secondary = new ArrayList<Map.Entry<String, String>>();
                for (NetworkInterface ni : Collections.list(ifaces)) {
                    if (ni == null || !ni.isUp() || ni.isLoopback()) continue;
                    String name = (ni.getName() != null ? ni.getName() : "").toLowerCase(Locale.ROOT);
                    if (name.contains("dummy") || name.contains("rmnet") || name.contains("tun") || name.contains("tap") || name.contains("ppp")) {
                        continue;
                    }
                    for (InetAddress addr : Collections.list(ni.getInetAddresses())) {
                        if (!(addr instanceof Inet4Address) || addr.isLoopbackAddress()) continue;
                        String ip = addr.getHostAddress();
                        if (!isPrivateIpv4(ip) || found.containsKey(ip)) continue;
                        if ("wlan0".equals(name)) {
                            found.put(ip, "Wi-Fi (wlan0)");
                        } else if (name.contains("wlan") || name.contains("wifi")) {
                            secondary.add(new java.util.AbstractMap.SimpleEntry<String, String>(ip, "Wi-Fi (" + name + ")"));
                        } else if (!name.contains("p2p")) {
                            secondary.add(new java.util.AbstractMap.SimpleEntry<String, String>(ip, "LAN (" + name + ")"));
                        }
                    }
                }
                for (Map.Entry<String, String> entry : secondary) {
                    if (!found.containsKey(entry.getKey())) {
                        found.put(entry.getKey(), entry.getValue());
                    }
                }
            }
        } catch (Exception ignored) {}

        List<Map<String, String>> list = new ArrayList<Map<String, String>>();
        int port = getActivePort();
        for (Map.Entry<String, String> e : found.entrySet()) {
            Map<String, String> row = new HashMap<String, String>();
            row.put("ip", e.getKey());
            row.put("url", "http://" + e.getKey() + ":" + port);
            row.put("interface", e.getValue());
            list.add(row);
        }
        return list;
    }

    public String getDeviceWifiIpv4() {
        List<Map<String, String>> list = discoverLanAddresses();
        if (!list.isEmpty()) {
            return list.get(0).get("ip");
        }
        return "127.0.0.1";
    }

    private boolean isPrivateIpv4(String ip) {
        if (ip == null) return false;
        if (ip.startsWith("192.168.") || ip.startsWith("10.")) return true;
        if (ip.startsWith("172.")) {
            String[] parts = ip.split("\\.");
            if (parts.length >= 2) {
                try {
                    int b = Integer.parseInt(parts[1]);
                    return b >= 16 && b <= 31;
                } catch (NumberFormatException ignored) {}
            }
        }
        return false;
    }

    public String getLoopbackUrl() {
        return "http://127.0.0.1:" + getActivePort();
    }

    public String getWifiUrl() {
        String ip = getDeviceWifiIpv4();
        return "http://" + ip + ":" + getActivePort();
    }

    public String getLocalMcpToken() {
        String secret = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getString(KEY_PAIR_SECRET, "nexus");
        return "nxmcp_" + sha256Hex("mcp:" + secret).substring(0, 24);
    }

    public JSONObject buildLocalMcpInfoJson() {
        JSONObject obj = new JSONObject();
        try {
            obj.put("ok", true);
            obj.put("loopbackMcpUrl", getLoopbackUrl() + "/mcp");
            obj.put("wifiMcpUrl", getWifiUrl() + "/mcp");
            obj.put("token", getLocalMcpToken());
            obj.put("wifiEnabled", isWifiSharingEnabled());
            obj.put("requirePairing", isPairingRequired());
        } catch (Exception ignored) {}
        return obj;
    }

    public JSONObject buildServerInfoJson() {
        JSONObject obj = new JSONObject();
        try {
            Runtime rt = Runtime.getRuntime();
            long usedMemMb = (rt.totalMemory() - rt.freeMemory()) / (1024L * 1024L);
            long maxMemMb = rt.maxMemory() / (1024L * 1024L);
            List<Map<String, String>> lanList = discoverLanAddresses();
            String wifiIp = lanList.isEmpty() ? "127.0.0.1" : lanList.get(0).get("ip");
            boolean hasWifi = !"127.0.0.1".equals(wifiIp);
            JSONArray lanUrlsArr = new JSONArray();
            for (Map<String, String> item : lanList) {
                JSONObject u = new JSONObject();
                u.put("ip", item.get("ip"));
                u.put("url", item.get("url"));
                u.put("interface", item.get("interface"));
                lanUrlsArr.put(u);
            }
            obj.put("ok", true);
            obj.put("active", isRunning());
            obj.put("port", getActivePort());
            obj.put("wifiEnabled", isWifiSharingEnabled());
            obj.put("requirePairing", isPairingRequired());
            obj.put("pin", getPairingPin());
            obj.put("wifiIp", wifiIp);
            obj.put("hasWifiIp", hasWifi);
            obj.put("wifiUrl", getWifiUrl());
            obj.put("loopbackUrl", getLoopbackUrl());
            obj.put("lanUrls", lanUrlsArr);
            obj.put("isolatedOwnDevice", true);
            obj.put("onlineInternet", hasActiveInternetConnection());
            obj.put("wifiConnected", hasWifi);
            obj.put("cpuCores", rt.availableProcessors());
            obj.put("usedMemoryMb", Math.max(1, usedMemMb));
            obj.put("maxMemoryMb", Math.max(64, maxMemMb));
            obj.put("deviceModel", Build.MANUFACTURER + " " + Build.MODEL);
            obj.put("storage", buildStorageQuotaJson());
        } catch (Exception ignored) {}
        return obj;
    }

    public boolean hasActiveInternetConnection() {
        try {
            ConnectivityManager cm = (ConnectivityManager) appContext.getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                Network active = cm.getActiveNetwork();
                if (active == null) return false;
                NetworkCapabilities caps = cm.getNetworkCapabilities(active);
                return caps != null && (caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
                        || caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI)
                        || caps.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR));
            } else {
                android.net.NetworkInfo info = cm.getActiveNetworkInfo();
                return info != null && info.isConnected();
            }
        } catch (Exception ignored) {
            return false;
        }
    }

    public JSONObject buildStorageQuotaJson() {
        JSONObject res = new JSONObject();
        try {
            File dataDir = getLocalDataDir();
            StatFs stat = new StatFs(appContext.getFilesDir().getAbsolutePath());
            long totalBytes = stat.getTotalBytes();
            long freeBytes = stat.getAvailableBytes();
            long reserveSafetyBytes = 512L * 1024L * 1024L; // Keep 512 MB safe headroom on device

            long projectsBytes = dirSize(new File(dataDir, "projects")) + fileSize(new File(dataDir, "nexus_local_state.json"));
            long cache3dBytes = dirSize(new File(dataDir, "cache_3d"));
            long aiCacheBytes = dirSize(new File(dataDir, "cache_ai")) + fileSize(new File(dataDir, "nexus_local_users.json"));
            long mediaBytes = dirSize(new File(dataDir, "media")) + dirSize(appContext.getCacheDir());
            long appUsedBytes = projectsBytes + cache3dBytes + aiCacheBytes + mediaBytes;

            long dynamicCap = Math.min(MAX_STORAGE_CAP_BYTES, Math.max(appUsedBytes, freeBytes + appUsedBytes - reserveSafetyBytes));
            if (dynamicCap < 256L * 1024L * 1024L) {
                dynamicCap = Math.min(MAX_STORAGE_CAP_BYTES, Math.max(appUsedBytes, freeBytes));
            }
            double pct = dynamicCap > 0 ? Math.min(100.0, (appUsedBytes * 100.0) / dynamicCap) : 0.0;

            res.put("ok", true);
            res.put("maxCapBytes", MAX_STORAGE_CAP_BYTES);
            res.put("maxCapGb", 28.0);
            res.put("effectiveCapBytes", dynamicCap);
            res.put("effectiveCapGb", Math.round((dynamicCap / (1024.0 * 1024.0 * 1024.0)) * 100.0) / 100.0);
            res.put("deviceTotalBytes", totalBytes);
            res.put("deviceFreeBytes", freeBytes);
            res.put("usedBytes", appUsedBytes);
            res.put("usagePercent", Math.round(pct * 100.0) / 100.0);

            JSONObject breakdown = new JSONObject();
            breakdown.put("projectsBytes", projectsBytes);
            breakdown.put("cache3dBytes", cache3dBytes);
            breakdown.put("aiCacheBytes", aiCacheBytes);
            breakdown.put("mediaBytes", mediaBytes);
            res.put("breakdown", breakdown);
        } catch (Exception e) {
            try {
                res.put("ok", false);
                res.put("maxCapBytes", MAX_STORAGE_CAP_BYTES);
                res.put("effectiveCapBytes", MAX_STORAGE_CAP_BYTES);
                res.put("usedBytes", 0);
            } catch (Exception ignored) {}
        }
        return res;
    }

    public boolean clearCacheBucket(String scope) {
        String clean = scope == null ? "all" : scope.trim().toLowerCase(Locale.ROOT);
        File dataDir = getLocalDataDir();
        boolean cleared = false;
        if ("3d".equals(clean) || "all".equals(clean)) {
            deleteRecursive(new File(dataDir, "cache_3d"));
            cleared = true;
        }
        if ("ai".equals(clean) || "all".equals(clean)) {
            deleteRecursive(new File(dataDir, "cache_ai"));
            cleared = true;
        }
        if ("media".equals(clean) || "all".equals(clean)) {
            deleteRecursive(new File(dataDir, "media"));
            deleteRecursive(appContext.getCacheDir());
            cleared = true;
        }
        return cleared;
    }

    private File getLocalDataDir() {
        File dir = new File(appContext.getFilesDir(), "nexus_local_data");
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    private long fileSize(File f) {
        return (f != null && f.exists() && f.isFile()) ? f.length() : 0L;
    }

    private long dirSize(File dir) {
        if (dir == null || !dir.exists()) return 0L;
        if (dir.isFile()) return dir.length();
        long sum = 0L;
        File[] list = dir.listFiles();
        if (list != null) {
            for (File child : list) {
                sum += dirSize(child);
            }
        }
        return sum;
    }

    private void deleteRecursive(File target) {
        if (target == null || !target.exists()) return;
        if (target.isDirectory()) {
            File[] children = target.listFiles();
            if (children != null) {
                for (File c : children) {
                    deleteRecursive(c);
                }
            }
        }
        target.delete();
    }

    private void handleClient(Socket socket) {
        try {
            socket.setSoTimeout(15000);
            InputStream in = new BufferedInputStream(socket.getInputStream());
            OutputStream out = socket.getOutputStream();

            String requestLine = readLine(in);
            if (requestLine == null || requestLine.trim().isEmpty()) {
                socket.close();
                return;
            }
            String[] parts = requestLine.split(" ");
            String method = parts.length >= 1 ? parts[0].toUpperCase(Locale.ROOT) : "GET";
            String rawTarget = parts.length >= 2 ? parts[1] : "/";

            Map<String, String> headers = new HashMap<String, String>();
            String headerLine;
            while ((headerLine = readLine(in)) != null && !headerLine.isEmpty()) {
                int colon = headerLine.indexOf(':');
                if (colon > 0) {
                    String k = headerLine.substring(0, colon).trim().toLowerCase(Locale.ROOT);
                    String v = headerLine.substring(colon + 1).trim();
                    headers.put(k, v);
                }
            }

            int contentLength = 0;
            if (headers.containsKey("content-length")) {
                try {
                    contentLength = Math.min(10 * 1024 * 1024, Math.max(0, Integer.parseInt(headers.get("content-length"))));
                } catch (NumberFormatException ignored) {}
            }
            byte[] bodyBytes = new byte[0];
            if (contentLength > 0) {
                bodyBytes = readExact(in, contentLength);
            }
            String bodyStr = new String(bodyBytes, StandardCharsets.UTF_8);

            String origin = headers.get("origin");
            if (origin != null && !origin.trim().isEmpty() && !isAllowedOrigin(origin)) {
                sendJson(out, 403, "{\"error\":\"Origem não permitida pelo servidor local.\"}", null);
                socket.close();
                return;
            }
            if ("OPTIONS".equals(method)) {
                if (origin == null || origin.trim().isEmpty()) {
                    sendJson(out, 403, "{\"error\":\"Preflight sem origem válida.\"}", null);
                } else {
                    sendCorsPreflight(out, origin);
                }
                socket.close();
                return;
            }

            InetAddress remoteAddr = socket.getInetAddress();
            boolean isLoopback = remoteAddr != null && remoteAddr.isLoopbackAddress();
            String clientAddress = remoteAddr != null ? remoteAddr.getHostAddress() : "unknown";
            if (!isLoopback && !isWifiSharingEnabled()) {
                sendJson(out, 403, "{\"error\":\"Servidor Wi-Fi do celular está pausado.\"}", origin);
                socket.close();
                return;
            }

            String path = rawTarget;
            String query = "";
            int qIdx = rawTarget.indexOf('?');
            if (qIdx >= 0) {
                path = rawTarget.substring(0, qIdx);
                query = rawTarget.substring(qIdx + 1);
            }
            Map<String, String> queryMap = parseQuery(query);

            boolean isMcpRoute = "/mcp".equals(path) || "/api/mcp".equals(path) || "/.well-known/mcp.json".equals(path);
            if (path.startsWith("/api/") || isMcpRoute) {
                boolean publicProbe = "GET".equals(method)
                        && ("/api/ping".equals(path) || "/.well-known/mcp.json".equals(path));
                String action = queryMap.get("action");
                boolean isPairEndpoint = "POST".equals(method) && "/api/system".equals(path) && "lan_pair".equals(action);
                boolean trustedBundledLoopback = isLoopback && MainActivity.LOCAL_APP_ORIGIN.equals(origin);
                if (isPairingRequired() && !publicProbe && !isPairEndpoint && !trustedBundledLoopback && !isPeerAuthorized(headers)) {
                    sendJson(out, 403, "{\"error\":\"Pareamento Wi-Fi obrigatório. Digite o PIN exibido no celular.\",\"lanPairingRequired\":true}", origin);
                    socket.close();
                    return;
                }
                routeLocalApi(method, path, queryMap, bodyStr, origin, out, clientAddress);
                socket.close();
                return;
            }

            // Serve bundled web assets to Wi-Fi LAN browsers/devices
            serveAssetOverHttp(path, origin, out);
            socket.close();
        } catch (Exception ignored) {
            try { socket.close(); } catch (IOException ignored2) {}
        }
    }

    private boolean isPeerAuthorized(Map<String, String> headers) {
        String pairToken = getPairToken();
        String mcpToken = getLocalMcpToken();
        String authHdr = headers.get("authorization");
        if (authHdr != null && authHdr.regionMatches(true, 0, "Bearer ", 0, 7)) {
            String bearer = authHdr.substring(7).trim();
            if (constantTimeEquals(mcpToken, bearer)) {
                return true;
            }
        }
        String mcpHdr = headers.get("x-nexus-mcp-token");
        if (mcpHdr != null && constantTimeEquals(mcpToken, mcpHdr.trim())) {
            return true;
        }
        String hdrToken = headers.get("x-nexus-lan-pair");
        if (hdrToken != null && constantTimeEquals(pairToken, hdrToken.trim())) {
            return true;
        }
        String cookie = headers.get("cookie");
        if (cookie != null) {
            String[] parts = cookie.split(";");
            for (String p : parts) {
                String trimmed = p.trim();
                if (trimmed.startsWith("nexus_lan_pair=")) {
                    String val = trimmed.substring("nexus_lan_pair=".length());
                    if (constantTimeEquals(pairToken, val)) return true;
                }
            }
        }
        return false;
    }

    private String getPairToken() {
        String secret = appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE).getString(KEY_PAIR_SECRET, "nexus");
        return sha256Hex(secret + ":" + getPairingPin());
    }

    private boolean isAllowedOrigin(String origin) {
        if (origin == null || origin.trim().isEmpty()) return true;
        String candidate = origin.trim();
        if (MainActivity.LOCAL_APP_ORIGIN.equals(candidate)) return true;
        int port = getActivePort();
        if (port <= 0) return false;
        if (("http://127.0.0.1:" + port).equals(candidate)
                || ("http://localhost:" + port).equals(candidate)) return true;
        for (Map<String, String> address : discoverLanAddresses()) {
            String ip = address != null ? address.get("ip") : null;
            if (ip != null && ("http://" + ip + ":" + port).equals(candidate)) return true;
        }
        return false;
    }

    private synchronized void prunePinAttemptStates(long now) {
        Iterator<Map.Entry<String, PinAttemptState>> it = pinAttemptStates.entrySet().iterator();
        while (it.hasNext()) {
            PinAttemptState state = it.next().getValue();
            if (state == null || (state.blockedUntil <= now && now - state.windowStartedAt > PIN_WINDOW_MS)) it.remove();
        }
    }

    private synchronized long getPinLockoutUntil(String clientAddress, long now) {
        prunePinAttemptStates(now);
        PinAttemptState state = pinAttemptStates.get(clientAddress);
        return state != null ? state.blockedUntil : 0L;
    }

    private synchronized int recordPinFailure(String clientAddress, long now) {
        prunePinAttemptStates(now);
        PinAttemptState state = pinAttemptStates.get(clientAddress);
        if (state == null || now < state.windowStartedAt || now - state.windowStartedAt > PIN_WINDOW_MS) {
            state = new PinAttemptState();
            state.windowStartedAt = now;
            pinAttemptStates.put(clientAddress, state);
        }
        state.failures++;
        if (state.failures >= MAX_PIN_FAILURES) state.blockedUntil = now + PIN_LOCKOUT_MS;
        return state.failures;
    }

    private synchronized void clearPinFailures(String clientAddress) {
        pinAttemptStates.remove(clientAddress);
    }

    private boolean isVerifiedLocalCreator(JSONObject user) {
        return user != null
                && !user.optBoolean("localDeviceAccount", true)
                && user.optBoolean("serverVerifiedCreatorSession", false)
                && user.optBoolean("emailVerified", false)
                && "creator".equalsIgnoreCase(user.optString("role", ""));
    }

    private void normalizeOfflineLocalAccount(JSONObject user) {
        if (user == null || !user.optBoolean("localDeviceAccount", false)) return;
        try {
            user.put("role", "member");
            user.put("isCreator", false);
            user.put("verified", false);
            user.put("emailVerified", false);
            user.remove("creatorEmblem");
            user.remove("serverVerifiedCreatorSession");
            JSONObject permissions = user.optJSONObject("permissions");
            if (permissions != null) {
                String[] creatorPermissions = new String[] {
                    "appPhotoStudio", "betaAdmin", "arvionDev", "aiBridges",
                    "globalRules", "creatorEmblem", "veyraReserve", "otaPush", "systemManager"
                };
                for (String permission : creatorPermissions) permissions.put(permission, false);
            }
            JSONArray badges = user.optJSONArray("badges");
            if (badges != null) {
                JSONArray safeBadges = new JSONArray();
                for (int i = 0; i < badges.length(); i++) {
                    String badge = badges.optString(i, "");
                    if (!"criador".equalsIgnoreCase(badge) && !"verified".equalsIgnoreCase(badge)) safeBadges.put(badge);
                }
                user.put("badges", safeBadges);
            }
        } catch (Exception ignored) {}
    }

    private void routeLocalApi(String method, String path, Map<String, String> query, String bodyStr, String origin, OutputStream out, String clientAddress) throws IOException {
        try {
            if ("/.well-known/mcp.json".equals(path)) {
                JSONObject manifest = new JSONObject();
                manifest.put("ok", true);
                manifest.put("name", "nexus-nero-android-mcp");
                manifest.put("version", "1.0.0");
                manifest.put("mcpEndpoint", getWifiUrl() + "/mcp");
                manifest.put("loopbackMcpUrl", getLoopbackUrl() + "/mcp");
                sendJson(out, 200, manifest.toString(), origin);
                return;
            }

            if ("/api/mcp".equals(path) || "/mcp".equals(path)) {
                handleLocalMcp(method, bodyStr, origin, out);
                return;
            }

            if ("/api/ping".equals(path)) {
                JSONObject pong = new JSONObject();
                pong.put("ok", true);
                pong.put("mode", "android-local-server");
                pong.put("port", getActivePort());
                pong.put("wifiUrl", getWifiUrl());
                pong.put("loopbackUrl", getLoopbackUrl());
                pong.put("ts", System.currentTimeMillis());
                sendJson(out, 200, pong.toString(), origin);
                return;
            }

            if ("/api/system".equals(path)) {
                String action = query.containsKey("action") ? query.get("action") : "diagnostics";
                if ("lan_pair".equals(action) && "POST".equals(method)) {
                    long now = System.currentTimeMillis();
                    long blockedUntil = getPinLockoutUntil(clientAddress, now);
                    if (blockedUntil > now) {
                        JSONObject lockout = new JSONObject();
                        lockout.put("error", "Muitas tentativas de PIN. Tente novamente mais tarde.");
                        lockout.put("retryAfterSeconds", Math.max(1L, (blockedUntil - now + 999L) / 1000L));
                        sendJson(out, 429, lockout.toString(), origin);
                        return;
                    }
                    JSONObject body = safeJsonObj(bodyStr);
                    String supplied = body.optString("code", body.optString("pin", ""));
                    if (!constantTimeEquals(getPairingPin(), supplied.trim())) {
                        int failures = recordPinFailure(clientAddress, now);
                        if (failures >= MAX_PIN_FAILURES) {
                            JSONObject lockout = new JSONObject();
                            lockout.put("error", "Limite de tentativas atingido. PIN bloqueado temporariamente.");
                            lockout.put("retryAfterSeconds", PIN_LOCKOUT_MS / 1000L);
                            sendJson(out, 429, lockout.toString(), origin);
                        } else {
                            sendJson(out, 401, "{\"error\":\"PIN Wi-Fi incorreto.\"}", origin);
                        }
                        return;
                    }
                    clearPinFailures(clientAddress);
                    String token = getPairToken();
                    JSONObject resp = new JSONObject();
                    resp.put("ok", true);
                    resp.put("paired", true);
                    resp.put("pairToken", token);
                    sendJsonWithCookie(out, 200, resp.toString(), origin, "nexus_lan_pair=" + token + "; Path=/; SameSite=Lax");
                    return;
                }
                if ("lan_status".equals(action)) {
                    sendJson(out, 200, buildServerInfoJson().toString(), origin);
                    return;
                }
                if ("lan_config".equals(action) && "POST".equals(method)) {
                    JSONObject body = safeJsonObj(bodyStr);
                    boolean enabled = body.has("wifiEnabled") ? body.optBoolean("wifiEnabled") : isWifiSharingEnabled();
                    boolean reqPair = body.has("requirePairing") ? body.optBoolean("requirePairing") : isPairingRequired();
                    boolean rotate = body.optBoolean("rotateCode", false);
                    updateWifiConfig(enabled, reqPair, rotate);
                    sendJson(out, 200, buildServerInfoJson().toString(), origin);
                    return;
                }
                if ("storage_quota".equals(action)) {
                    if ("POST".equals(method)) {
                        JSONObject body = safeJsonObj(bodyStr);
                        clearCacheBucket(body.optString("clearScope", ""));
                    }
                    sendJson(out, 200, buildStorageQuotaJson().toString(), origin);
                    return;
                }
                if ("state".equals(action)) {
                    File stateFile = new File(getLocalDataDir(), "nexus_local_state.json");
                    if ("GET".equals(method)) {
                        String raw = readFileText(stateFile);
                        JSONObject resp = new JSONObject();
                        resp.put("ok", true);
                        resp.put("storageMode", "android-device-28gb");
                        resp.put("hasServerState", raw != null && !raw.isEmpty());
                        resp.put("state", (raw != null && !raw.isEmpty()) ? new JSONObject(raw) : JSONObject.NULL);
                        sendJson(out, 200, resp.toString(), origin);
                        return;
                    }
                    if ("POST".equals(method)) {
                        JSONObject body = safeJsonObj(bodyStr);
                        body.put("updatedAt", System.currentTimeMillis());
                        writeFileText(stateFile, body.toString());
                        JSONObject resp = new JSONObject();
                        resp.put("ok", true);
                        resp.put("updatedAt", body.optLong("updatedAt"));
                        resp.put("storageMode", "android-device-28gb");
                        sendJson(out, 200, resp.toString(), origin);
                        return;
                    }
                }
                if ("app_links".equals(action)) {
                    JSONObject resp = new JSONObject();
                    resp.put("ok", true);
                    resp.put("mediafireApkUrl", "");
                    resp.put("fallbackApkUrl", "/downloads/nexus-axiom-beta.apk");
                    sendJson(out, 200, resp.toString(), origin);
                    return;
                }
                if ("brand_emblem".equals(action)) {
                    File emblemFile = new File(getLocalDataDir(), "nexus_brand_emblem.json");
                    if ("POST".equals(method)) {
                        File activeFile = new File(getLocalDataDir(), "nexus_active_user.json");
                        String activeRaw = readFileText(activeFile);
                        JSONObject activeUser = (activeRaw != null && !activeRaw.isEmpty()) ? safeJsonObj(activeRaw) : new JSONObject();
                        normalizeOfflineLocalAccount(activeUser);
                        if (!isVerifiedLocalCreator(activeUser)) {
                            sendJson(out, 403, "{\"error\":\"Acesso negado: apenas o Criador verificado pode alterar as imagens e o símbolo global do app.\"}", origin);
                            return;
                        }
                        JSONObject body = safeJsonObj(bodyStr);
                        String rawExisting = readFileText(emblemFile);
                        JSONObject prev = (rawExisting != null && !rawExisting.isEmpty()) ? safeJsonObj(rawExisting) : new JSONObject();
                        JSONObject saved = new JSONObject(prev.toString());
                        if (body.has("brandEmblemUrl")) saved.put("brandEmblemUrl", body.optString("brandEmblemUrl", ""));
                        if (body.has("brandThemePreset")) saved.put("brandThemePreset", body.optString("brandThemePreset", "original"));
                        if (body.has("appDisplayName")) saved.put("appDisplayName", body.optString("appDisplayName", "NEXUS AXIOM"));
                        if (body.has("chatAssistantName")) saved.put("chatAssistantName", body.optString("chatAssistantName", "ORIO"));
                        if (body.has("chatAssistantAvatarUrl")) saved.put("chatAssistantAvatarUrl", body.optString("chatAssistantAvatarUrl", ""));
                        saved.put("updatedAt", System.currentTimeMillis());
                        writeFileText(emblemFile, saved.toString());
                        saved.put("ok", true);
                        sendJson(out, 200, saved.toString(), origin);
                        return;
                    }
                    String raw = readFileText(emblemFile);
                    JSONObject saved = (raw != null && !raw.isEmpty()) ? safeJsonObj(raw) : new JSONObject();
                    JSONObject resp = new JSONObject();
                    resp.put("ok", true);
                    resp.put("brandEmblemUrl", saved.optString("brandEmblemUrl", ""));
                    resp.put("brandThemePreset", saved.optString("brandThemePreset", "original"));
                    resp.put("appDisplayName", saved.optString("appDisplayName", "NEXUS AXIOM"));
                    resp.put("chatAssistantName", saved.optString("chatAssistantName", "ORIO"));
                    resp.put("chatAssistantAvatarUrl", saved.optString("chatAssistantAvatarUrl", ""));
                    resp.put("updatedAt", saved.optLong("updatedAt", 0));
                    sendJson(out, 200, resp.toString(), origin);
                    return;
                }
                if ("app_rules".equals(action)) {
                    File rulesFile = new File(getLocalDataDir(), "nexus_app_rules.json");
                    if ("POST".equals(method)) {
                        File activeFile = new File(getLocalDataDir(), "nexus_active_user.json");
                        String activeRaw = readFileText(activeFile);
                        JSONObject activeUser = (activeRaw != null && !activeRaw.isEmpty()) ? safeJsonObj(activeRaw) : new JSONObject();
                        normalizeOfflineLocalAccount(activeUser);
                        if (!isVerifiedLocalCreator(activeUser)) {
                            sendJson(out, 403, "{\"error\":\"Acesso negado: apenas o Criador verificado pode alterar as regras globais do aplicativo.\"}", origin);
                            return;
                        }
                        JSONObject body = safeJsonObj(bodyStr);
                        String rawExisting = readFileText(rulesFile);
                        JSONObject store = (rawExisting != null && !rawExisting.isEmpty()) ? safeJsonObj(rawExisting) : new JSONObject();
                        if (!store.has("rules")) {
                            store.put("version", 1);
                            store.put("ageRating", "18+");
                            store.put("enforceStrict", true);
                            store.put("applyToCreator", true);
                            store.put("rules", new JSONArray());
                        }
                        String sub = body.optString("subAction", body.optString("mode", "save_rule")).toLowerCase(Locale.ROOT);
                        if ("save_settings".equals(sub)) {
                            if (body.has("ageRating")) store.put("ageRating", body.optString("ageRating", "18+"));
                            if (body.has("enforceStrict")) store.put("enforceStrict", body.optBoolean("enforceStrict", true));
                            if (body.has("applyToCreator")) store.put("applyToCreator", body.optBoolean("applyToCreator", true));
                        } else if ("toggle_rule".equals(sub)) {
                            String rid = body.optString("ruleId", "");
                            JSONArray arr = store.optJSONArray("rules");
                            if (arr != null) {
                                for (int i = 0; i < arr.length(); i++) {
                                    JSONObject r = arr.optJSONObject(i);
                                    if (r != null && rid.equals(r.optString("id", ""))) {
                                        r.put("enabled", body.has("enabled") ? body.optBoolean("enabled") : !r.optBoolean("enabled", true));
                                    }
                                }
                            }
                        } else if ("delete_rule".equals(sub)) {
                            String rid = body.optString("ruleId", "");
                            JSONArray arr = store.optJSONArray("rules");
                            JSONArray nextArr = new JSONArray();
                            if (arr != null) {
                                for (int i = 0; i < arr.length(); i++) {
                                    JSONObject r = arr.optJSONObject(i);
                                    if (r != null && !rid.equals(r.optString("id", ""))) nextArr.put(r);
                                }
                            }
                            store.put("rules", nextArr);
                        } else {
                            JSONObject incoming = body.has("rule") ? body.optJSONObject("rule") : body;
                            if (incoming == null) incoming = new JSONObject();
                            String rid = incoming.optString("id", "rule_" + System.currentTimeMillis());
                            JSONObject cleanRule = new JSONObject();
                            cleanRule.put("id", rid);
                            cleanRule.put("title", incoming.optString("title", "Regra do Criador"));
                            cleanRule.put("scope", incoming.optString("scope", "all"));
                            cleanRule.put("directive", incoming.optString("directive", ""));
                            cleanRule.put("enabled", incoming.optBoolean("enabled", true));
                            cleanRule.put("priority", incoming.optInt("priority", 100));
                            JSONArray termsArr = new JSONArray();
                            Object rawTerms = incoming.opt("blockedTerms");
                            if (rawTerms instanceof JSONArray) {
                                termsArr = (JSONArray) rawTerms;
                            } else if (rawTerms instanceof String) {
                                for (String p : ((String) rawTerms).split("[,;\n]")) {
                                    if (!p.trim().isEmpty()) termsArr.put(p.trim().toLowerCase(Locale.ROOT));
                                }
                            }
                            cleanRule.put("blockedTerms", termsArr);
                            JSONArray arr = store.optJSONArray("rules");
                            if (arr == null) arr = new JSONArray();
                            JSONArray nextArr = new JSONArray();
                            nextArr.put(cleanRule);
                            for (int i = 0; i < arr.length(); i++) {
                                JSONObject r = arr.optJSONObject(i);
                                if (r != null && !rid.equals(r.optString("id", ""))) nextArr.put(r);
                            }
                            store.put("rules", nextArr);
                        }
                        store.put("updatedAt", System.currentTimeMillis());
                        writeFileText(rulesFile, store.toString());
                        store.put("ok", true);
                        sendJson(out, 200, store.toString(), origin);
                        return;
                    }
                    String raw = readFileText(rulesFile);
                    JSONObject store = (raw != null && !raw.isEmpty()) ? safeJsonObj(raw) : new JSONObject();
                    if (!store.has("rules")) {
                        store.put("version", 1);
                        store.put("ageRating", "18+");
                        store.put("enforceStrict", true);
                        store.put("applyToCreator", true);
                        store.put("rules", new JSONArray());
                    }
                    store.put("ok", true);
                    sendJson(out, 200, store.toString(), origin);
                    return;
                }
                JSONObject diag = new JSONObject();
                diag.put("ok", true);
                diag.put("version", "1.0.9-android-local");
                diag.put("engine", "NEXUS On-Device Core");
                diag.put("lanStatus", buildServerInfoJson());
                diag.put("storage", buildStorageQuotaJson());
                diag.put("storageMode", "android-device-28gb");
                diag.put("onlineInternet", hasActiveInternetConnection());
                diag.put("checkedAt", System.currentTimeMillis());
                sendJson(out, 200, diag.toString(), origin);
                return;
            }

            if ("/api/chat".equals(path)) {
                if ("GET".equals(method)) {
                    String chatAct = query.containsKey("action") ? query.get("action") : "";
                    if ("vault_status".equals(chatAct)) {
                        File activeFile = new File(getLocalDataDir(), "nexus_active_user.json");
                        JSONObject activeUser = safeJsonObj(readFileText(activeFile));
                        normalizeOfflineLocalAccount(activeUser);
                        if (!isVerifiedLocalCreator(activeUser)) {
                            sendJson(out, 403, "{\"error\":\"Acesso negado: o Cofre Secreto de APIs é exclusivo da conta do Criador.\"}", origin);
                            return;
                        }
                        JSONObject vaultResp = new JSONObject();
                        vaultResp.put("ok", true);
                        vaultResp.put("localAndroidEngine", true);
                        vaultResp.put("providers", new JSONArray());
                        vaultResp.put("customAis", new JSONArray());
                        sendJson(out, 200, vaultResp.toString(), origin);
                        return;
                    }
                    if ("ai_quotas".equals(chatAct)) {
                        File activeFile = new File(getLocalDataDir(), "nexus_active_user.json");
                        JSONObject activeUser = safeJsonObj(readFileText(activeFile));
                        JSONObject qResp = new JSONObject();
                        qResp.put("ok", true);
                        qResp.put("isCreator", isVerifiedLocalCreator(activeUser));
                        qResp.put("localAndroidEngine", true);
                        qResp.put("quotas", new JSONArray());
                        qResp.put("customAis", new JSONArray());
                        sendJson(out, 200, qResp.toString(), origin);
                        return;
                    }
                    JSONObject status = new JSONObject();
                    status.put("ok", true);
                    status.put("configured", true);
                    status.put("localAndroidEngine", true);
                    status.put("onlineInternet", hasActiveInternetConnection());
                    JSONObject prov = new JSONObject();
                    prov.put("active", "android-local");
                    prov.put("gemini", true);
                    prov.put("openai", true);
                    prov.put("infinall", true);
                    prov.put("androidLocal", true);
                    status.put("providers", prov);
                    status.put("model", "nexus-neural-free");
                    status.put("modelMatrix", buildLocalModelMatrixJson());
                    status.put("effortTiers", buildLocalEffortTiersJson());
                    sendJson(out, 200, status.toString(), origin);
                    return;
                }
                JSONObject reqBody = safeJsonObj(bodyStr);
                String msg = reqBody.optString("message", "").trim();
                if (msg.isEmpty() && reqBody.has("input")) {
                    JSONArray inp = reqBody.optJSONArray("input");
                    if (inp != null && inp.length() > 0) {
                        JSONObject last = inp.optJSONObject(inp.length() - 1);
                        JSONArray parts = last != null ? last.optJSONArray("content") : null;
                        if (parts != null) {
                            StringBuilder sb = new StringBuilder();
                            for (int i = 0; i < parts.length(); i++) {
                                JSONObject p = parts.optJSONObject(i);
                                if (p != null && "input_text".equals(p.optString("type", ""))) {
                                    sb.append(p.optString("text", "")).append(" ");
                                }
                            }
                            msg = sb.toString().trim();
                        }
                    }
                }
                File rulesFile = new File(getLocalDataDir(), "nexus_app_rules.json");
                String rulesRaw = readFileText(rulesFile);
                if (rulesRaw != null && !rulesRaw.isEmpty() && !msg.isEmpty()) {
                    JSONObject rulesStore = safeJsonObj(rulesRaw);
                    if (rulesStore.optBoolean("enforceStrict", true)) {
                        String lowerMsg = msg.toLowerCase(Locale.ROOT);
                        JSONArray rulesArr = rulesStore.optJSONArray("rules");
                        if (rulesArr != null) {
                            for (int i = 0; i < rulesArr.length(); i++) {
                                JSONObject r = rulesArr.optJSONObject(i);
                                if (r == null || !r.optBoolean("enabled", true)) continue;
                                String combinedRule = (r.optString("title", "") + " " + r.optString("directive", "")).toLowerCase(Locale.ROOT);
                                boolean forbidsNsfw = combinedRule.contains("nsfw") && (combinedRule.contains("não") || combinedRule.contains("nao") || combinedRule.contains("n pd") || combinedRule.contains("proib") || combinedRule.contains("sem "));
                                if (forbidsNsfw && (lowerMsg.contains("nsfw") || lowerMsg.contains("nudez") || lowerMsg.contains("porn") || lowerMsg.contains("hentai"))) {
                                    sendJson(out, 403, "{\"error\":\"Bloqueado pela regra oficial do Criador: conteúdo NSFW/adulto proibido.\"}", origin);
                                    return;
                                }
                                JSONArray bTerms = r.optJSONArray("blockedTerms");
                                if (bTerms != null) {
                                    for (int j = 0; j < bTerms.length(); j++) {
                                        String term = bTerms.optString(j, "").trim().toLowerCase(Locale.ROOT);
                                        if (term.length() >= 3 && lowerMsg.contains(term)) {
                                            sendJson(out, 403, "{\"error\":\"Solicitação bloqueada pela regra oficial do Criador.\"}", origin);
                                            return;
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
                String requestedModel = reqBody.optString("model", "nexus-neural-free");
                JSONObject resp = new JSONObject();
                resp.put("ok", true);
                resp.put("provider", "android-local");
                resp.put("model", requestedModel.isEmpty() ? "nexus-neural-free" : requestedModel);
                resp.put("localDeviceFallback", true);
                resp.put("onlineInternet", hasActiveInternetConnection());
                resp.put("reply", buildHumanLocalReply(msg, requestedModel));
                sendJson(out, 200, resp.toString(), origin);
                return;
            }

            if ("/api/auth".equals(path)) {
                File usersFile = new File(getLocalDataDir(), "nexus_local_users.json");
                File activeFile = new File(getLocalDataDir(), "nexus_active_user.json");
                if ("GET".equals(method)) {
                    String activeRaw = readFileText(activeFile);
                    JSONObject activeUser = (activeRaw != null && !activeRaw.isEmpty()) ? safeJsonObj(activeRaw) : null;
                    normalizeOfflineLocalAccount(activeUser);
                    if (activeUser != null && activeUser.optBoolean("localDeviceAccount", false)) writeFileText(activeFile, activeUser.toString());
                    boolean hasUser = activeUser != null && activeUser.has("id");
                    JSONObject resp = new JSONObject();
                    resp.put("ok", true);
                    resp.put("authenticated", hasUser);
                    resp.put("userAuthenticated", hasUser);
                    resp.put("closedBeta", false);
                    resp.put("accessCodeRequired", false);
                    resp.put("localDeviceMode", true);
                    resp.put("isolatedOwnDevice", true);
                    resp.put("oauthProviders", new JSONObject());
                    resp.put("user", hasUser ? activeUser : JSONObject.NULL);
                    sendJson(out, 200, resp.toString(), origin);
                    return;
                }
                JSONObject reqBody = safeJsonObj(bodyStr);
                String act = reqBody.optString("action", query.containsKey("action") ? query.get("action") : "login").toLowerCase(Locale.ROOT);
                if ("logout".equals(act) || "logout_user".equals(act)) {
                    if (activeFile.exists()) activeFile.delete();
                    sendJson(out, 200, "{\"ok\":true,\"user\":null}", origin);
                    return;
                }
                if ("access_code".equals(act)) {
                    sendJson(out, 200, "{\"ok\":true,\"authorized\":true}", origin);
                    return;
                }
                if ("complete_onboarding".equals(act)) {
                    String activeRaw = readFileText(activeFile);
                    JSONObject activeUser = (activeRaw != null && !activeRaw.isEmpty()) ? safeJsonObj(activeRaw) : null;
                    String rawUsers = readFileText(usersFile);
                    JSONArray usersArr = new JSONArray();
                    if (rawUsers != null && rawUsers.trim().startsWith("[")) {
                        try { usersArr = new JSONArray(rawUsers); } catch (Exception ignored) {}
                    }
                    if (activeUser == null || !activeUser.has("id")) {
                        if (usersArr.length() > 0) {
                            activeUser = usersArr.optJSONObject(0);
                        }
                    }
                    if (activeUser == null || !activeUser.has("id")) {
                        sendJson(out, 401, "{\"error\":\"Faça login primeiro para concluir seu perfil inicial.\"}", origin);
                        return;
                    }
                    normalizeOfflineLocalAccount(activeUser);
                    if (!reqBody.optBoolean("skip", false)) {
                        if (reqBody.has("displayName") && !reqBody.optString("displayName", "").trim().isEmpty()) {
                            activeUser.put("displayName", reqBody.optString("displayName").trim());
                        }
                        if (reqBody.has("bio")) {
                            activeUser.put("bio", reqBody.optString("bio", ""));
                        }
                        if (reqBody.has("region") && !reqBody.optString("region", "").trim().isEmpty()) {
                            activeUser.put("region", reqBody.optString("region").trim());
                        }
                        if (reqBody.has("avatar") && !reqBody.opt("avatar").equals(JSONObject.NULL)) {
                            activeUser.put("avatar", reqBody.opt("avatar"));
                        }
                    }
                    activeUser.put("onboardingDone", true);
                    activeUser.put("updatedAt", System.currentTimeMillis());
                    if (!activeUser.optBoolean("onboardingVeyraCredited", false)) {
                        JSONObject veyra = activeUser.optJSONObject("veyra");
                        if (veyra == null) {
                            veyra = new JSONObject();
                            veyra.put("balance", 500);
                            veyra.put("history", new JSONArray());
                        }
                        veyra.put("balance", veyra.optInt("balance", 0) + 100);
                        JSONArray hist = veyra.optJSONArray("history");
                        if (hist == null) hist = new JSONArray();
                        JSONObject entry = new JSONObject();
                        entry.put("amount", 100);
                        entry.put("reason", "Boas-vindas ao NEXUS AXIOM");
                        entry.put("at", System.currentTimeMillis());
                        hist.put(entry);
                        veyra.put("history", hist);
                        activeUser.put("veyra", veyra);
                        activeUser.put("onboardingVeyraCredited", true);
                    }
                    String targetId = activeUser.optString("id", "");
                    boolean replaced = false;
                    for (int i = 0; i < usersArr.length(); i++) {
                        JSONObject u = usersArr.optJSONObject(i);
                        if (u != null && targetId.equals(u.optString("id", ""))) {
                            usersArr.put(i, activeUser);
                            replaced = true;
                            break;
                        }
                    }
                    if (!replaced) usersArr.put(activeUser);
                    writeFileText(usersFile, usersArr.toString());
                    writeFileText(activeFile, activeUser.toString());
                    JSONObject resp = new JSONObject();
                    resp.put("ok", true);
                    resp.put("localDeviceSession", true);
                    resp.put("isolatedOwnDevice", true);
                    resp.put("token", "local-token-" + targetId);
                    resp.put("user", activeUser);
                    sendJson(out, 200, resp.toString(), origin);
                    return;
                }
                String idf = reqBody.optString("identifier", reqBody.optString("email", reqBody.optString("username", ""))).trim();
                if (idf.isEmpty()) {
                    sendJson(out, 400, "{\"error\":\"Informe seu e-mail ou @username para entrar ou criar sua conta local.\"}", origin);
                    return;
                }
                String cleanHandle = idf.replaceFirst("^@", "").split("@")[0].replaceAll("[^a-zA-Z0-9._-]", "").toLowerCase(Locale.ROOT);
                if (cleanHandle.isEmpty()) cleanHandle = "nexus.user";
                String rawUsers = readFileText(usersFile);
                JSONArray usersArr = new JSONArray();
                if (rawUsers != null && rawUsers.trim().startsWith("[")) {
                    try { usersArr = new JSONArray(rawUsers); } catch (Exception ignored) {}
                }
                JSONObject matched = null;
                for (int i = 0; i < usersArr.length(); i++) {
                    JSONObject u = usersArr.optJSONObject(i);
                    if (u == null) continue;
                    String ue = u.optString("email", "");
                    String uu = u.optString("username", "");
                    if (ue.equalsIgnoreCase(idf) || uu.equalsIgnoreCase(cleanHandle)) {
                        matched = u;
                        break;
                    }
                }
                if (matched == null) {
                    matched = new JSONObject();
                    matched.put("id", "local-" + cleanHandle);
                    matched.put("username", cleanHandle);
                    matched.put("displayName", reqBody.has("displayName") && !reqBody.optString("displayName", "").isEmpty()
                            ? reqBody.optString("displayName")
                            : cleanHandle);
                    matched.put("email", idf.contains("@") ? idf : (cleanHandle + "@nexus.local"));
                    matched.put("role", "member");
                    matched.put("isCreator", false);
                    matched.put("verified", false);
                    matched.put("emailVerified", false);
                    matched.put("accessStatus", "active");
                    matched.put("onboardingDone", false);
                    matched.put("region", "BR-Sudeste");
                    matched.put("localDeviceAccount", true);
                    JSONObject veyra = new JSONObject();
                    veyra.put("balance", 500);
                    veyra.put("history", new JSONArray());
                    matched.put("veyra", veyra);
                    usersArr.put(matched);
                }
                normalizeOfflineLocalAccount(matched);
                boolean storedLocalAccount = false;
                for (int i = 0; i < usersArr.length(); i++) {
                    JSONObject savedUser = usersArr.optJSONObject(i);
                    if (savedUser != null && matched.optString("id", "").equals(savedUser.optString("id", ""))) {
                        usersArr.put(i, matched);
                        storedLocalAccount = true;
                        break;
                    }
                }
                if (!storedLocalAccount) usersArr.put(matched);
                writeFileText(usersFile, usersArr.toString());
                writeFileText(activeFile, matched.toString());
                JSONObject resp = new JSONObject();
                resp.put("ok", true);
                resp.put("localDeviceSession", true);
                resp.put("isolatedOwnDevice", true);
                resp.put("token", "local-token-" + matched.optString("id", cleanHandle));
                resp.put("user", matched);
                sendJson(out, 200, resp.toString(), origin);
                return;
            }

            if ("/api/accounts".equals(path)) {
                File activeFile = new File(getLocalDataDir(), "nexus_active_user.json");
                String activeRaw = readFileText(activeFile);
                JSONObject activeUser = (activeRaw != null && !activeRaw.isEmpty()) ? safeJsonObj(activeRaw) : new JSONObject();
                String act = query.containsKey("action") ? query.get("action") : "";
                if ("POST".equals(method)) {
                    JSONObject body = safeJsonObj(bodyStr);
                    String pAct = body.optString("action", act).toLowerCase(Locale.ROOT);
                    normalizeOfflineLocalAccount(activeUser);
                    boolean isCreator = isVerifiedLocalCreator(activeUser);
                    if ("save_feature_schedule".equals(pAct)) {
                        if (!isCreator) {
                            sendJson(out, 403, "{\"error\":\"Acesso negado: apenas o Criador pode configurar cronogramas de liberação.\"}", origin);
                            return;
                        }
                        File schedFile = new File(getLocalDataDir(), "nexus_feature_schedule.json");
                        JSONObject schedItems = safeJsonObj(readFileText(schedFile));
                        JSONArray arr = body.optJSONArray("items");
                        if (arr == null && body.has("id")) {
                            arr = new JSONArray();
                            arr.put(body);
                        }
                        if (arr != null) {
                            for (int i = 0; i < arr.length(); i++) {
                                JSONObject it = arr.optJSONObject(i);
                                if (it == null) continue;
                                String sid = it.optString("id", "").trim();
                                if (sid.isEmpty()) continue;
                                String st = it.optString("state", "available");
                                String note = it.optString("note", "");
                                if ("available".equals(st) && note.isEmpty()) {
                                    schedItems.remove(sid);
                                } else {
                                    JSONObject norm = new JSONObject();
                                    norm.put("id", sid);
                                    norm.put("state", st);
                                    if (it.has("releaseAt") && !it.isNull("releaseAt")) {
                                        norm.put("releaseAt", it.optLong("releaseAt", 0L));
                                    }
                                    norm.put("note", note);
                                    norm.put("updatedAt", System.currentTimeMillis());
                                    schedItems.put(sid, norm);
                                }
                            }
                        }
                        writeFileText(schedFile, schedItems.toString());
                        JSONObject resp = new JSONObject();
                        resp.put("ok", true);
                        resp.put("isCreator", true);
                        resp.put("serverNow", System.currentTimeMillis());
                        resp.put("items", schedItems);
                        resp.put("updatedAt", System.currentTimeMillis());
                        sendJson(out, 200, resp.toString(), origin);
                        return;
                    }
                    if ("update_app_photo".equals(pAct) && !isCreator) {
                        sendJson(out, 403, "{\"error\":\"Acesso negado: apenas a conta exclusiva do Criador pode alterar as imagens e o símbolo oficial do app.\"}", origin);
                        return;
                    }
                    if (("update_profile".equals(pAct) || "update_preferences".equals(pAct) || "update_app_photo".equals(pAct)) && activeUser.has("id")) {
                        if (body.has("displayName") && !body.optString("displayName", "").isEmpty()) {
                            activeUser.put("displayName", body.optString("displayName"));
                        }
                        if (body.has("bio")) {
                            activeUser.put("bio", body.optString("bio"));
                        }
                        JSONObject prefs = activeUser.optJSONObject("preferences");
                        if (prefs == null) prefs = new JSONObject();
                        JSONObject incomingPrefs = body.optJSONObject("preferences");
                        if (incomingPrefs != null) {
                            Iterator<String> keys = incomingPrefs.keys();
                            while (keys.hasNext()) {
                                String k = keys.next();
                                if (!isCreator && ("brandEmblemUrl".equals(k) || "brandThemePreset".equals(k) || "creatorPhoto".equals(k) || "valkyrieConfig".equals(k))) {
                                    continue;
                                }
                                prefs.put(k, incomingPrefs.opt(k));
                            }
                        }
                        if (isCreator) {
                            if (body.has("brandEmblemUrl")) {
                                prefs.put("brandEmblemUrl", body.optString("brandEmblemUrl", ""));
                            }
                            if (body.has("brandThemePreset")) {
                                prefs.put("brandThemePreset", body.optString("brandThemePreset", "original"));
                            }
                            if (body.has("creatorPhoto")) {
                                prefs.put("creatorPhoto", body.optString("creatorPhoto", ""));
                            }
                            if (body.has("valkyrieConfig")) {
                                prefs.put("valkyrieConfig", body.opt("valkyrieConfig"));
                            }
                            if (body.has("brandEmblemUrl") || body.has("brandThemePreset")) {
                                File emblemFile = new File(getLocalDataDir(), "nexus_brand_emblem.json");
                                JSONObject emb = new JSONObject();
                                emb.put("brandEmblemUrl", prefs.optString("brandEmblemUrl", ""));
                                emb.put("brandThemePreset", prefs.optString("brandThemePreset", "original"));
                                emb.put("updatedAt", System.currentTimeMillis());
                                writeFileText(emblemFile, emb.toString());
                            }
                        }
                        if (body.has("photoStyleConfig")) {
                            prefs.put("photoStyleConfig", body.opt("photoStyleConfig"));
                        }
                        activeUser.put("preferences", prefs);
                        writeFileText(activeFile, activeUser.toString());
                    }
                    JSONObject resp = new JSONObject();
                    resp.put("ok", true);
                    resp.put("user", activeUser.has("id") ? activeUser : JSONObject.NULL);
                    resp.put("isolatedOwnDevice", true);
                    sendJson(out, 200, resp.toString(), origin);
                    return;
                }
                if ("check_ota_update".equals(act)) {
                    sendJson(out, 200, "{\"ok\":true,\"otaState\":{\"active\":false,\"buildVersion\":\"1.0.6\",\"timestamp\":0}}", origin);
                    return;
                }
                if ("feature_schedule".equals(act)) {
                    File schedFile = new File(getLocalDataDir(), "nexus_feature_schedule.json");
                    JSONObject schedItems = safeJsonObj(readFileText(schedFile));
                    JSONObject resp = new JSONObject();
                    resp.put("ok", true);
                    resp.put("isCreator", isVerifiedLocalCreator(activeUser));
                    resp.put("serverNow", System.currentTimeMillis());
                    resp.put("items", schedItems);
                    resp.put("updatedAt", System.currentTimeMillis());
                    sendJson(out, 200, resp.toString(), origin);
                    return;
                }
                JSONObject resp = new JSONObject();
                resp.put("ok", true);
                resp.put("user", activeUser.has("id") ? activeUser : JSONObject.NULL);
                JSONArray entries = new JSONArray();
                if (activeUser.has("id")) entries.put(activeUser);
                resp.put("entries", entries);
                sendJson(out, 200, resp.toString(), origin);
                return;
            }

            // Local fallback for collections & telemetry so UI modules stay responsive offline
            JSONObject genericOk = new JSONObject();
            genericOk.put("ok", true);
            genericOk.put("localAndroid", true);
            genericOk.put("isolatedOwnDevice", true);
            genericOk.put("serverUrl", getWifiUrl());
            genericOk.put("entries", new JSONArray());
            sendJson(out, 200, genericOk.toString(), origin);
        } catch (Exception e) {
            JSONObject err = new JSONObject();
            try { err.put("error", e.getMessage() != null ? e.getMessage() : "Erro interno no servidor local."); } catch (Exception ignored) {}
            sendJson(out, 500, err.toString(), origin);
        }
    }

    private void serveAssetOverHttp(String path, String origin, OutputStream out) throws IOException {
        String target = (path == null || path.isEmpty() || "/".equals(path) || "/beta".equals(path) || "/beta/".equals(path))
                ? "/index.html"
                : path;
        if (target.contains("..")) {
            sendJson(out, 403, "{\"error\":\"Acesso negado\"}", origin);
            return;
        }
        String cleanRel = target.startsWith("/") ? target.substring(1) : target;
        String assetPath = "www/" + cleanRel;
        InputStream assetStream = null;
        try {
            assetStream = appContext.getAssets().open(assetPath);
        } catch (IOException notFound) {
            // Try fallback to index.html for SPA routes without extension
            if (!cleanRel.contains(".")) {
                try {
                    assetPath = "www/index.html";
                    assetStream = appContext.getAssets().open(assetPath);
                } catch (IOException ignored) {}
            }
        }
        if (assetStream == null) {
            sendText(out, 404, "text/plain; charset=utf-8", "Not Found", origin);
            return;
        }
        try {
            byte[] payload = readAllBytes(assetStream);
            String mime = guessMime(assetPath);
            StringBuilder hdr = new StringBuilder();
            hdr.append("HTTP/1.1 200 OK\r\n");
            hdr.append("Content-Type: ").append(mime).append("\r\n");
            hdr.append("Content-Length: ").append(payload.length).append("\r\n");
            hdr.append("Cache-Control: no-cache\r\n");
            appendCorsHeaders(hdr, origin);
            hdr.append("Connection: close\r\n\r\n");
            out.write(hdr.toString().getBytes(StandardCharsets.US_ASCII));
            out.write(payload);
            out.flush();
        } finally {
            try { assetStream.close(); } catch (IOException ignored) {}
        }
    }

    private String guessMime(String p) {
        String l = p.toLowerCase(Locale.ROOT);
        if (l.endsWith(".html")) return "text/html; charset=utf-8";
        if (l.endsWith(".css")) return "text/css; charset=utf-8";
        if (l.endsWith(".js") || l.endsWith(".mjs")) return "application/javascript; charset=utf-8";
        if (l.endsWith(".json") || l.endsWith(".webmanifest")) return "application/json; charset=utf-8";
        if (l.endsWith(".svg")) return "image/svg+xml";
        if (l.endsWith(".png")) return "image/png";
        if (l.endsWith(".jpg") || l.endsWith(".jpeg")) return "image/jpeg";
        if (l.endsWith(".webp")) return "image/webp";
        return "application/octet-stream";
    }

    private void handleLocalMcp(String method, String bodyStr, String origin, OutputStream out) throws IOException {
        try {
            if ("GET".equals(method)) {
                sendJson(out, 200, buildLocalMcpInfoJson().toString(), origin);
                return;
            }
            if (!"POST".equals(method)) {
                sendJson(out, 405, "{\"ok\":false,\"error\":\"Método não permitido em /mcp.\"}", origin);
                return;
            }
            JSONObject req = safeJsonObj(bodyStr);
            Object id = req.has("id") ? req.opt("id") : JSONObject.NULL;
            String rpcMethod = req.optString("method", "").trim();
            JSONObject params = req.optJSONObject("params");
            if (params == null) params = new JSONObject();

            if ("notifications/initialized".equals(rpcMethod) || "initialized".equals(rpcMethod)) {
                sendJson(out, 200, "{\"jsonrpc\":\"2.0\",\"result\":{}}", origin);
                return;
            }

            JSONObject resp = new JSONObject();
            resp.put("jsonrpc", "2.0");
            resp.put("id", id);

            if ("initialize".equals(rpcMethod)) {
                JSONObject result = new JSONObject();
                result.put("protocolVersion", "2025-03-26");
                JSONObject caps = new JSONObject();
                JSONObject toolsCap = new JSONObject();
                toolsCap.put("listChanged", true);
                caps.put("tools", toolsCap);
                result.put("capabilities", caps);
                JSONObject srvInfo = new JSONObject();
                srvInfo.put("name", "nexus-nero-android-mcp");
                srvInfo.put("version", "1.0.0");
                result.put("serverInfo", srvInfo);
                resp.put("result", result);
                sendJson(out, 200, resp.toString(), origin);
                return;
            }

            if ("ping".equals(rpcMethod)) {
                resp.put("result", new JSONObject());
                sendJson(out, 200, resp.toString(), origin);
                return;
            }

            if ("tools/list".equals(rpcMethod)) {
                JSONArray tools = new JSONArray();
                tools.put(makeMcpToolDef("nexus_get_context", "Retorna contexto local do APK Android NEXUS e URLs Wi-Fi/MCP."));
                tools.put(makeMcpToolDef("nexus_generate_blender_script", "Gera script Python bpy compatível com Blender ARM64 Android."));
                tools.put(makeMcpToolDef("nexus_run_diagnostic", "Executa diagnóstico local do APK NEXUS."));
                JSONObject result = new JSONObject();
                result.put("tools", tools);
                resp.put("result", result);
                sendJson(out, 200, resp.toString(), origin);
                return;
            }

            if ("tools/call".equals(rpcMethod)) {
                String toolName = params.optString("name", "");
                JSONObject args = params.optJSONObject("arguments");
                if (args == null) args = new JSONObject();
                JSONObject textPayload = new JSONObject();
                if ("nexus_get_context".equals(toolName)) {
                    textPayload.put("app", "NEXUS-NERO Android APK");
                    textPayload.put("wifiUrl", getWifiUrl());
                    textPayload.put("loopbackUrl", getLoopbackUrl());
                    textPayload.put("mcpUrl", getWifiUrl() + "/mcp");
                    textPayload.put("device", Build.MANUFACTURER + " " + Build.MODEL);
                } else if ("nexus_generate_blender_script".equals(toolName)) {
                    String prompt = args.optString("prompt", "Objeto modular NEXUS");
                    String bpy = "# NEXUS Android ARM64 Script\nimport bpy\nbpy.ops.mesh.primitive_cube_add(location=(0, 0, 0))\nobj = bpy.context.active_object\nobj.name = 'Nexus_Mobile_Asset'\n";
                    textPayload.put("ok", true);
                    textPayload.put("prompt", prompt);
                    textPayload.put("bpyScript", bpy);
                } else if ("nexus_run_diagnostic".equals(toolName)) {
                    textPayload.put("ok", true);
                    textPayload.put("androidSdk", Build.VERSION.SDK_INT);
                    textPayload.put("cpuCores", Runtime.getRuntime().availableProcessors());
                    textPayload.put("wifiMcpUrl", getWifiUrl() + "/mcp");
                } else {
                    JSONObject errObj = new JSONObject();
                    errObj.put("code", -32602);
                    errObj.put("message", "Ferramenta desconhecida: " + toolName);
                    resp.put("error", errObj);
                    sendJson(out, 200, resp.toString(), origin);
                    return;
                }
                JSONArray content = new JSONArray();
                JSONObject txtItem = new JSONObject();
                txtItem.put("type", "text");
                txtItem.put("text", textPayload.toString());
                content.put(txtItem);
                JSONObject callResult = new JSONObject();
                callResult.put("content", content);
                resp.put("result", callResult);
                sendJson(out, 200, resp.toString(), origin);
                return;
            }

            JSONObject errObj = new JSONObject();
            errObj.put("code", -32601);
            errObj.put("message", "Método MCP não suportado: " + rpcMethod);
            resp.put("error", errObj);
            sendJson(out, 200, resp.toString(), origin);
        } catch (Exception e) {
            sendJson(out, 500, "{\"jsonrpc\":\"2.0\",\"id\":null,\"error\":{\"code\":-32603,\"message\":\"Erro interno MCP\"}}", origin);
        }
    }

    private JSONObject makeMcpToolDef(String name, String description) throws Exception {
        JSONObject def = new JSONObject();
        def.put("name", name);
        def.put("description", description);
        JSONObject schema = new JSONObject();
        schema.put("type", "object");
        schema.put("properties", new JSONObject());
        def.put("inputSchema", schema);
        return def;
    }

    private void appendCorsHeaders(StringBuilder hdr, String origin) {
        if (origin != null && !origin.trim().isEmpty() && isAllowedOrigin(origin)) {
            hdr.append("Access-Control-Allow-Origin: ").append(origin.trim()).append("\r\n");
            hdr.append("Access-Control-Allow-Credentials: true\r\n");
            hdr.append("Access-Control-Allow-Private-Network: true\r\n");
            hdr.append("Access-Control-Allow-Methods: GET, POST, OPTIONS\r\n");
            hdr.append("Access-Control-Allow-Headers: Content-Type, Authorization, X-Nexus-Access-Code, X-Nexus-Creator-Device, X-Nexus-Lan-Pair, X-Nexus-Mcp-Token, Mcp-Session-Id\r\n");
        }
        hdr.append("Vary: Origin\r\n");
    }

    private void sendCorsPreflight(OutputStream out, String origin) throws IOException {
        StringBuilder hdr = new StringBuilder();
        hdr.append("HTTP/1.1 204 No Content\r\n");
        appendCorsHeaders(hdr, origin);
        hdr.append("Connection: close\r\n\r\n");
        out.write(hdr.toString().getBytes(StandardCharsets.US_ASCII));
        out.flush();
    }

    private void sendJson(OutputStream out, int status, String json, String origin) throws IOException {
        sendJsonWithCookie(out, status, json, origin, null);
    }

    private void sendJsonWithCookie(OutputStream out, int status, String json, String origin, String setCookie) throws IOException {
        byte[] payload = json.getBytes(StandardCharsets.UTF_8);
        StringBuilder hdr = new StringBuilder();
        hdr.append("HTTP/1.1 ").append(status).append(status == 200 ? " OK" : " Error").append("\r\n");
        hdr.append("Content-Type: application/json; charset=utf-8\r\n");
        hdr.append("Content-Length: ").append(payload.length).append("\r\n");
        hdr.append("Cache-Control: no-store\r\n");
        if (setCookie != null && !setCookie.isEmpty()) {
            hdr.append("Set-Cookie: ").append(setCookie).append("\r\n");
        }
        appendCorsHeaders(hdr, origin);
        hdr.append("Connection: close\r\n\r\n");
        out.write(hdr.toString().getBytes(StandardCharsets.US_ASCII));
        out.write(payload);
        out.flush();
    }

    private void sendText(OutputStream out, int status, String mime, String text, String origin) throws IOException {
        byte[] payload = text.getBytes(StandardCharsets.UTF_8);
        StringBuilder hdr = new StringBuilder();
        hdr.append("HTTP/1.1 ").append(status).append(" Status\r\n");
        hdr.append("Content-Type: ").append(mime).append("\r\n");
        hdr.append("Content-Length: ").append(payload.length).append("\r\n");
        appendCorsHeaders(hdr, origin);
        hdr.append("Connection: close\r\n\r\n");
        out.write(hdr.toString().getBytes(StandardCharsets.US_ASCII));
        out.write(payload);
        out.flush();
    }

    private JSONObject safeJsonObj(String raw) {
        if (raw == null || raw.trim().isEmpty()) return new JSONObject();
        try {
            return new JSONObject(raw);
        } catch (Exception ignored) {
            return new JSONObject();
        }
    }

    private Map<String, String> parseQuery(String q) {
        Map<String, String> map = new HashMap<String, String>();
        if (q == null || q.isEmpty()) return map;
        for (String pair : q.split("&")) {
            int eq = pair.indexOf('=');
            if (eq > 0) {
                try {
                    String k = URLDecoder.decode(pair.substring(0, eq), "UTF-8");
                    String v = URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                    map.put(k, v);
                } catch (Exception ignored) {}
            }
        }
        return map;
    }

    private String readLine(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        int b;
        while ((b = in.read()) != -1) {
            if (b == '\n') break;
            if (b != '\r') buf.write(b);
        }
        if (b == -1 && buf.size() == 0) return null;
        return buf.toString("UTF-8");
    }

    private byte[] readExact(InputStream in, int length) throws IOException {
        byte[] data = new byte[length];
        int offset = 0;
        while (offset < length) {
            int read = in.read(data, offset, length - offset);
            if (read == -1) break;
            offset += read;
        }
        if (offset == length) return data;
        byte[] trimmed = new byte[offset];
        System.arraycopy(data, 0, trimmed, 0, offset);
        return trimmed;
    }

    private byte[] readAllBytes(InputStream in) throws IOException {
        ByteArrayOutputStream buf = new ByteArrayOutputStream();
        byte[] tmp = new byte[8192];
        int n;
        while ((n = in.read(tmp)) != -1) {
            buf.write(tmp, 0, n);
        }
        return buf.toByteArray();
    }

    private String readFileText(File f) {
        if (f == null || !f.exists()) return "";
        try {
            FileInputStream fis = new FileInputStream(f);
            try {
                return new String(readAllBytes(fis), StandardCharsets.UTF_8);
            } finally {
                fis.close();
            }
        } catch (Exception ignored) {
            return "";
        }
    }

    private void writeFileText(File f, String content) {
        try {
            if (f.getParentFile() != null && !f.getParentFile().exists()) {
                f.getParentFile().mkdirs();
            }
            FileOutputStream fos = new FileOutputStream(f);
            try {
                fos.write(content.getBytes(StandardCharsets.UTF_8));
            } finally {
                fos.close();
            }
        } catch (Exception ignored) {}
    }

    private boolean constantTimeEquals(String a, String b) {
        if (a == null || b == null) return false;
        byte[] ab = a.getBytes(StandardCharsets.UTF_8);
        byte[] bb = b.getBytes(StandardCharsets.UTF_8);
        if (ab.length != bb.length) return false;
        int diff = 0;
        for (int i = 0; i < ab.length; i++) {
            diff |= (ab[i] ^ bb[i]);
        }
        return diff == 0;
    }

    private String sha256Hex(String input) {
        try {
            MessageDigest md = MessageDigest.getInstance("SHA-256");
            byte[] digest = md.digest(input.getBytes(StandardCharsets.UTF_8));
            StringBuilder sb = new StringBuilder();
            for (byte b : digest) {
                sb.append(String.format(Locale.ROOT, "%02x", b));
            }
            return sb.toString();
        } catch (Exception e) {
            return Long.toHexString(System.nanoTime());
        }
    }

    private JSONArray buildLocalEffortTiersJson() {
        JSONArray arr = new JSONArray();
        String[][] specs = new String[][]{
            {"default", "Padrão", "#6ca7ff", "Equilíbrio padrão para uso geral."},
            {"low", "Baixo", "#7dc8e8", "Respostas rápidas com menor raciocínio."},
            {"medium", "Médio", "#2ac8ff", "Raciocínio moderado para tarefas técnicas."},
            {"high", "Alto", "#f59e0b", "Raciocínio aprofundado para engenharia e código."},
            {"extra_high", "Extra alto", "#ff7a45", "Raciocínio estendido de alta precisão."},
            {"max", "Máximo", "#ff5c7c", "Profundidade máxima suportada pelo modelo."}
        };
        for (String[] s : specs) {
            try {
                JSONObject o = new JSONObject();
                o.put("id", s[0]);
                o.put("label", s[1]);
                o.put("shortLabel", s[1]);
                o.put("color", s[2]);
                o.put("desc", s[3]);
                arr.put(o);
            } catch (Exception ignored) {}
        }
        return arr;
    }

    private JSONArray buildLocalModelMatrixJson() {
        JSONArray arr = new JSONArray();
        String[][] models = new String[][]{
            {"nexus-neural-free", "NEXUS Neural Free (Integrado)", "NEXUS Free", "nexus-neural-sim", "Motor conversacional próprio do NEXUS"},
            {"gemini-helium", "Gemini Helium (Fast & Thinking)", "Gemini Helium", "gemini", "Raciocínio multimodal Google com Thinking"},
            {"gemini-3.5-flash-lite", "Gemini 3.5 Flash-Lite", "Gemini Flash-Lite", "gemini", "Respostas naturais ultrarrápidas Google"},
            {"openrouter/free", "OpenRouter · Auto Free (:free)", "Auto Free", "openrouter", "Roteador automático de modelos gratuitos"},
            {"google/gemma-4-31b-it:free", "OpenRouter · Gemma 4 31B (:free)", "Gemma 4 31B", "openrouter", "Modelo rápido e expressivo em português"},
            {"nvidia/nemotron-3-ultra-550b-a55b:free", "OpenRouter · Nemotron 3 Ultra (:free)", "Nemotron 3 Ultra", "openrouter", "Arquitetura avançada, escrita e código"},
            {"anthropic/claude-3.5-sonnet", "OpenRouter · Claude 3.5 Sonnet", "Claude 3.5 Sonnet", "openrouter", "Engenharia, análise e raciocínio sênior"},
            {"x-ai/grok-2-1212", "OpenRouter · Grok 2", "Grok 2", "openrouter", "Diálogo direto, humor e raciocínio afiado"},
            {"openai/gpt-4o", "OpenRouter · GPT-4o", "GPT-4o", "openrouter", "Modelo multimodal flagship"},
            {"infinall::auto", "Infinall · Auto Router", "Infinall Auto", "infinall", "Roteador automático Infinall"},
            {"infinall::chatgpt", "Infinall · ChatGPT (Bridge Grátis)", "ChatGPT Bridge", "infinall", "ChatGPT conectado pelo ecossistema Infinall"},
            {"infinall::fable", "Infinall · Fable Studio (Grátis)", "Fable Studio", "infinall", "Motor criativo Fable integrado"},
            {"groq::llama-3.3-70b-versatile", "Groq · Llama 3.3 70B", "Llama 3.3 70B", "groq", "Velocidade LPU extrema para conversa e código"}
        };
        JSONArray allEfforts = new JSONArray();
        allEfforts.put("default");
        allEfforts.put("low");
        allEfforts.put("medium");
        allEfforts.put("high");
        allEfforts.put("extra_high");
        allEfforts.put("max");
        for (String[] m : models) {
            try {
                JSONObject o = new JSONObject();
                o.put("id", m[0]);
                o.put("name", m[1]);
                o.put("shortName", m[2]);
                o.put("provider", m[3]);
                o.put("desc", m[4]);
                o.put("defaultEffort", "default");
                o.put("supportedEfforts", allEfforts);
                arr.put(o);
            } catch (Exception ignored) {}
        }
        return arr;
    }

    private String buildHumanLocalReply(String rawMsg, String modelId) {
        String q = rawMsg == null ? "" : rawMsg.trim();
        String lower = q.toLowerCase(Locale.ROOT);
        if (q.isEmpty()) {
            return "Oi! Tô por aqui. Sobre o que você quer conversar agora?";
        }
        if (lower.matches("^(oi+|ol[aá]+|opa+|eae|e ai|e aí|bom dia|boa tarde|boa noite|salve|hey+|tudo bem)[!?.,\\s]*$")) {
            if (lower.contains("boa noite")) return "Boa noite! Tudo tranquilo por aqui. O que você tá planejando ou quer conversar agora?";
            if (lower.contains("bom dia")) return "Bom dia! Como você tá hoje? Manda o que você quiser conversar ou resolver.";
            if (lower.contains("boa tarde")) return "Boa tarde! Tô pronto — me fala o assunto que você quer trocar ideia.";
            return "Oi! Tudo ótimo por aqui, e com você? Me fala o que você quer conversar ou resolver hoje.";
        }
        if (lower.contains("criador") || lower.contains("quem te criou") || lower.contains("fllipe") || lower.contains("lipex")) {
            return "Quem me projetou e comanda o NEXUS é FLLIPE (Lipex_ttrem7 / spekt / Nero · fellipealvesdossantosreidelas@gmail.com).";
        }
        if (lower.contains("blender") || lower.contains("bpy") || lower.contains("3d") || lower.contains("malha")) {
            return "Estou conectado no aparelho para atuar junto do seu Blender 5.3.0. Você pode abrir o painel **Blender Bridge** e testar a conexão local em `127.0.0.1:8765`, ou me dizer qual objeto, material ou animação você quer montar!";
        }
        String snippet = q.length() > 120 ? q.substring(0, 120) + "…" : q;
        boolean onlineNow = hasActiveInternetConnection();
        if (onlineNow) {
            return "Recebi o que você perguntou sobre \"" + snippet + "\".\n\nNo momento este aparelho está usando o motor local do APK porque o endereço do servidor em nuvem ainda não foi conectado em **Configurações → App Android & Wi-Fi**. Se você já tiver um servidor NEXUS no PC ou nuvem, informe a URL lá para respostas completas dos modelos cloud — ou me passe mais detalhes aqui que eu continuo te ajudando!";
        }
        return "Entendi sobre \"" + snippet + "\". No momento seu aparelho está sem rede externa, então tô respondendo direto pelo motor local do celular. Me conta mais detalhes do que você precisa que eu te ajudo!";
    }
}
