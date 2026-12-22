package com.nexus.axiom;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.Handler;
import android.os.Looper;
import android.webkit.WebView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.io.InputStreamReader;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Native Android connector for Blender Android 5.3.0-release.
 * Enforces 127.0.0.1 loopback-only communication (HTTP/JSON primary + TCP JSON-lines fallback),
 * non-blocking background execution, real state transitions, and auto-reconnect on app resume.
 */
public class NexusBlenderConnector {

    public static final String STATE_STANDBY = "STANDBY";
    public static final String STATE_CONNECTING = "CONNECTING";
    public static final String STATE_CONNECTED = "CONNECTED";
    public static final String STATE_PROCESSING = "PROCESSING";
    public static final String STATE_ERROR = "ERROR";
    public static final String STATE_OFFLINE = "OFFLINE";

    private static final String PREFS_NAME = "nexus_blender_bridge_prefs";
    private static final String KEY_ENDPOINT_URL = "endpoint_url";
    private static final String KEY_TCP_PORT = "tcp_port";
    private static final String KEY_TOKEN = "bridge_token";
    private static final String KEY_AUTO_RECONNECT = "auto_reconnect";

    private final MainActivity activity;
    private final ExecutorService ioExecutor = Executors.newSingleThreadExecutor();
    private final Handler mainHandler = new Handler(Looper.getMainLooper());

    private volatile String state = STATE_STANDBY;
    private volatile String transport = "http";
    private volatile String endpointUrl = "http://127.0.0.1:8765";
    private volatile int tcpPort = 8766;
    private volatile String token = "";
    private volatile boolean authorized = false;
    private volatile boolean autoReconnect = true;
    private volatile boolean wasConnectedBeforePause = false;
    private volatile boolean userDisconnected = false;

    private volatile String blenderVersion = "";
    private volatile String projectName = "";
    private volatile String projectPath = "";
    private volatile boolean projectDirty = false;
    private volatile int lastPingMs = -1;
    private volatile String lastError = "";
    private volatile String lastSceneJson = "";
    private volatile long lastSyncAt = 0L;

    public NexusBlenderConnector(MainActivity activity) {
        this.activity = activity;
        loadSavedPrefs();
    }

    private void loadSavedPrefs() {
        try {
            SharedPreferences prefs = activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String savedUrl = prefs.getString(KEY_ENDPOINT_URL, "http://127.0.0.1:8765");
            if (isSafeLoopbackUrl(savedUrl)) {
                this.endpointUrl = normalizeUrl(savedUrl);
            }
            int savedTcp = prefs.getInt(KEY_TCP_PORT, 8766);
            if (savedTcp >= 1024 && savedTcp <= 65535) {
                this.tcpPort = savedTcp;
            }
            this.token = prefs.getString(KEY_TOKEN, "");
            this.autoReconnect = prefs.getBoolean(KEY_AUTO_RECONNECT, true);
        } catch (Exception ignored) {
        }
    }

    private void savePrefs() {
        try {
            activity.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                    .edit()
                    .putString(KEY_ENDPOINT_URL, endpointUrl)
                    .putInt(KEY_TCP_PORT, tcpPort)
                    .putString(KEY_TOKEN, token)
                    .putBoolean(KEY_AUTO_RECONNECT, autoReconnect)
                    .apply();
        } catch (Exception ignored) {
        }
    }

    public static String normalizeUrl(String raw) {
        if (raw == null) return "http://127.0.0.1:8765";
        String clean = raw.trim();
        while (clean.endsWith("/")) {
            clean = clean.substring(0, clean.length() - 1);
        }
        return clean;
    }

    public static boolean isSafeLoopbackUrl(String rawUrl) {
        if (rawUrl == null || rawUrl.trim().isEmpty()) return false;
        try {
            URL u = new URL(rawUrl.trim());
            String proto = u.getProtocol() == null ? "" : u.getProtocol().toLowerCase(Locale.ROOT);
            String host = u.getHost() == null ? "" : u.getHost().toLowerCase(Locale.ROOT);
            return "http".equals(proto) && ("127.0.0.1".equals(host) || "localhost".equals(host));
        } catch (Exception ignored) {
            return false;
        }
    }

    private static int extractPort(String urlStr, int fallback) {
        try {
            URL u = new URL(urlStr);
            int p = u.getPort();
            return p > 0 ? p : fallback;
        } catch (Exception ignored) {
            return fallback;
        }
    }

    public void connectAsync(final String candidateUrl, final String candidateToken, final boolean autoRec) {
        this.userDisconnected = false;
        this.autoReconnect = autoRec;
        final String targetUrl = (candidateUrl != null && !candidateUrl.trim().isEmpty())
                ? normalizeUrl(candidateUrl)
                : this.endpointUrl;
        final String targetToken = candidateToken != null ? candidateToken.trim() : this.token;

        if (!isSafeLoopbackUrl(targetUrl)) {
            this.state = STATE_ERROR;
            this.authorized = false;
            this.lastError = "Bloqueado por seguranca: somente loopback 127.0.0.1 ou localhost e permitido.";
            emitStateToWebView();
            return;
        }

        this.endpointUrl = targetUrl;
        this.token = targetToken;
        this.tcpPort = Math.min(65535, extractPort(targetUrl, 8765) + 1);
        savePrefs();

        this.state = STATE_CONNECTING;
        this.lastError = "";
        emitStateToWebView();

        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                performDiscoveryAndHandshake();
            }
        });
    }

    public void disconnect() {
        this.userDisconnected = true;
        this.wasConnectedBeforePause = false;
        this.authorized = false;
        this.state = STATE_STANDBY;
        this.lastError = "";
        this.lastPingMs = -1;
        emitStateToWebView();
    }

    public void inspectSceneAsync(final String requestId) {
        JSONObject cmd = new JSONObject();
        try {
            cmd.put("action", "inspect_scene");
        } catch (Exception ignored) {}
        sendCommandAsync(requestId, cmd.toString());
    }

    public void sendCommandAsync(final String requestId, final String commandJson) {
        if (!STATE_CONNECTED.equals(state) && !STATE_PROCESSING.equals(state)) {
            JSONObject err = new JSONObject();
            try {
                err.put("ok", false);
                err.put("status", 503);
                err.put("error", "Blender Bridge nao esta conectado (estado atual: " + state + ").");
            } catch (Exception ignored) {}
            emitCommandResultToWebView(requestId, err.toString());
            return;
        }

        final String prevState = this.state;
        this.state = STATE_PROCESSING;
        emitStateToWebView();

        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                JSONObject result = new JSONObject();
                try {
                    JSONObject cmdObj = new JSONObject(commandJson == null ? "{}" : commandJson);
                    if ("tcp".equals(transport)) {
                        result = executeTcpCommand("command", cmdObj);
                    } else {
                        try {
                            result = executeHttpPost("/command", cmdObj);
                        } catch (Exception httpEx) {
                            // Automatic TCP JSON-lines fallback if HTTP loopback fails
                            JSONObject tcpTry = executeTcpCommand("command", cmdObj);
                            if (tcpTry.optBoolean("ok", false) || tcpTry.optInt("status", 0) > 0) {
                                transport = "tcp";
                                result = tcpTry;
                            } else {
                                throw httpEx;
                            }
                        }
                    }

                    int code = result.optInt("status", result.optBoolean("ok", false) ? 200 : 400);
                    if (code == 401) {
                        authorized = false;
                        state = STATE_ERROR;
                        lastError = result.optString("error", "Token de pareamento rejeitado pelo Blender.");
                    } else if (result.optBoolean("ok", false)) {
                        state = STATE_CONNECTED;
                        lastError = "";
                        lastSyncAt = System.currentTimeMillis();
                        if ("inspect_scene".equals(cmdObj.optString("action"))) {
                            updateCachedSceneFromResponse(result);
                        }
                    } else {
                        state = STATE_CONNECTED.equals(prevState) ? STATE_CONNECTED : STATE_ERROR;
                        lastError = result.optString("error", "Falha ao executar comando no Blender.");
                    }
                } catch (Exception e) {
                    state = STATE_OFFLINE;
                    authorized = false;
                    lastError = e.getMessage() != null ? e.getMessage() : "Conexao perdida com o Blender.";
                    try {
                        result.put("ok", false);
                        result.put("status", 0);
                        result.put("disconnected", true);
                        result.put("error", lastError);
                    } catch (Exception ignored) {}
                }
                emitStateToWebView();
                emitCommandResultToWebView(requestId, result.toString());
            }
        });
    }

    public void sendBatchAsync(final String requestId, final String batchJson) {
        if (!STATE_CONNECTED.equals(state) && !STATE_PROCESSING.equals(state)) {
            JSONObject err = new JSONObject();
            try {
                err.put("ok", false);
                err.put("status", 503);
                err.put("error", "Blender Bridge nao esta conectado (estado atual: " + state + ").");
            } catch (Exception ignored) {}
            emitCommandResultToWebView(requestId, err.toString());
            return;
        }

        final String prevState = this.state;
        this.state = STATE_PROCESSING;
        emitStateToWebView();

        ioExecutor.execute(new Runnable() {
            @Override
            public void run() {
                JSONObject result = new JSONObject();
                try {
                    JSONObject batchObj = new JSONObject(batchJson == null ? "{}" : batchJson);
                    if ("tcp".equals(transport)) {
                        result = executeTcpCommand("batch", batchObj);
                    } else {
                        try {
                            result = executeHttpPost("/batch", batchObj);
                            // Graceful fallback for older Blender Bridge v1.0/v1.1 add-ons without /batch
                            if (result.optInt("status", 200) == 404) {
                                result = executeSequentialBatchFallback(batchObj);
                            }
                        } catch (Exception httpEx) {
                            JSONObject tcpTry = executeTcpCommand("batch", batchObj);
                            if (tcpTry.optBoolean("ok", false) || tcpTry.optInt("status", 0) > 0) {
                                transport = "tcp";
                                result = tcpTry;
                            } else {
                                throw httpEx;
                            }
                        }
                    }

                    int code = result.optInt("status", result.optBoolean("ok", false) ? 200 : 400);
                    if (code == 401) {
                        authorized = false;
                        state = STATE_ERROR;
                        lastError = result.optString("error", "Token de pareamento rejeitado pelo Blender.");
                    } else if (result.optBoolean("ok", false)) {
                        state = STATE_CONNECTED;
                        lastError = "";
                        lastSyncAt = System.currentTimeMillis();
                        JSONObject snap = result.optJSONObject("sceneSnapshot");
                        if (snap != null) {
                            updateCachedSceneFromResponse(snap);
                        }
                    } else {
                        state = STATE_CONNECTED.equals(prevState) ? STATE_CONNECTED : STATE_ERROR;
                        lastError = result.optString("error", "Falha ao executar lote no Blender.");
                    }
                } catch (Exception e) {
                    state = STATE_OFFLINE;
                    authorized = false;
                    lastError = e.getMessage() != null ? e.getMessage() : "Conexao perdida com o Blender.";
                    try {
                        result.put("ok", false);
                        result.put("status", 0);
                        result.put("disconnected", true);
                        result.put("error", lastError);
                    } catch (Exception ignored) {}
                }
                emitStateToWebView();
                emitCommandResultToWebView(requestId, result.toString());
            }
        });
    }

    private JSONObject executeSequentialBatchFallback(JSONObject batchObj) throws Exception {
        JSONArray commands = batchObj.optJSONArray("commands");
        if (commands == null || commands.length() == 0) {
            JSONObject empty = new JSONObject();
            empty.put("ok", false);
            empty.put("status", 400);
            empty.put("error", "Lote vazio.");
            return empty;
        }
        long t0 = System.nanoTime();
        JSONArray results = new JSONArray();
        boolean batchConfirm = batchObj.optBoolean("confirmDestructive", false);
        for (int i = 0; i < commands.length(); i++) {
            JSONObject sub = commands.optJSONObject(i);
            if (sub == null) continue;
            if (batchConfirm && !sub.has("confirmDestructive")) {
                sub.put("confirmDestructive", true);
            }
            JSONObject r = executeHttpPost("/command", sub);
            results.put(r);
            if (!r.optBoolean("ok", false)) {
                r.put("failedIndex", i);
                r.put("executedCount", results.length());
                r.put("totalCount", commands.length());
                return r;
            }
        }
        JSONObject out = new JSONObject();
        out.put("ok", true);
        out.put("action", "batch_commands");
        out.put("executedCount", results.length());
        out.put("totalCount", commands.length());
        out.put("elapsedMs", Math.max(1, (int) ((System.nanoTime() - t0) / 1_000_000L)));
        out.put("results", results);
        if (batchObj.optBoolean("inspectAfter", true)) {
            JSONObject inspect = executeHttpGet(endpointUrl + "/inspect");
            if (inspect.optBoolean("ok", false)) out.put("sceneSnapshot", inspect);
        }
        return out;
    }

    public void onAppPause() {
        this.wasConnectedBeforePause = STATE_CONNECTED.equals(state) || STATE_PROCESSING.equals(state);
    }

    public void onAppResume() {
        if (!userDisconnected && autoReconnect && (wasConnectedBeforePause || STATE_ERROR.equals(state) || STATE_OFFLINE.equals(state))) {
            this.state = STATE_CONNECTING;
            emitStateToWebView();
            ioExecutor.execute(new Runnable() {
                @Override
                public void run() {
                    performDiscoveryAndHandshake();
                }
            });
        }
    }

    public void shutdown() {
        try {
            ioExecutor.shutdownNow();
        } catch (Exception ignored) {
        }
    }

    private void performDiscoveryAndHandshake() {
        long startNs = System.nanoTime();
        List<String> candidateUrls = buildCandidateUrls();
        boolean foundReachableServer = false;
        String authError = "";

        // 1. Try Loopback HTTP/JSON discovery
        for (String base : candidateUrls) {
            try {
                JSONObject health = executeHttpGet(base + "/health");
                if (health.optBoolean("ok", false)) {
                    foundReachableServer = true;
                    this.endpointUrl = base;
                    this.tcpPort = health.optInt("tcpPort", extractPort(base, 8765) + 1);
                    this.blenderVersion = health.optString("blenderVersion", "Blender 5.3.0");
                    updateProjectFromJson(health.optJSONObject("project"));
                    if (health.optBoolean("authorized", false)) {
                        this.transport = "http";
                        this.authorized = true;
                        this.lastPingMs = Math.max(1, (int) ((System.nanoTime() - startNs) / 1_000_000L));
                        JSONObject inspect = executeHttpGet(base + "/inspect");
                        if (inspect.optBoolean("ok", false)) {
                            updateCachedSceneFromResponse(inspect);
                        }
                        this.state = STATE_CONNECTED;
                        this.lastError = "";
                        this.lastSyncAt = System.currentTimeMillis();
                        savePrefs();
                        emitStateToWebView();
                        return;
                    } else {
                        authError = "Blender Bridge respondeu em " + base + ", mas o token nao confere.";
                    }
                }
            } catch (Exception ignored) {
            }
        }

        // 2. Fallback to Raw Loopback TCP JSON-Lines discovery
        List<Integer> tcpCandidates = buildTcpCandidatePorts();
        for (int port : tcpCandidates) {
            try {
                JSONObject health = executeTcpHealth(port);
                if (health.optBoolean("ok", false)) {
                    foundReachableServer = true;
                    this.tcpPort = port;
                    this.blenderVersion = health.optString("blenderVersion", "Blender 5.3.0");
                    updateProjectFromJson(health.optJSONObject("project"));
                    if (health.optBoolean("authorized", false)) {
                        this.transport = "tcp";
                        this.authorized = true;
                        this.lastPingMs = Math.max(1, (int) ((System.nanoTime() - startNs) / 1_000_000L));
                        JSONObject inspect = executeTcpCommand("inspect", new JSONObject());
                        if (inspect.optBoolean("ok", false)) {
                            updateCachedSceneFromResponse(inspect);
                        }
                        this.state = STATE_CONNECTED;
                        this.lastError = "";
                        this.lastSyncAt = System.currentTimeMillis();
                        savePrefs();
                        emitStateToWebView();
                        return;
                    } else {
                        authError = "Blender Bridge TCP respondeu na porta " + port + ", mas o token nao confere.";
                    }
                }
            } catch (Exception ignored) {
            }
        }

        this.authorized = false;
        this.lastPingMs = -1;
        if (foundReachableServer) {
            this.state = STATE_ERROR;
            this.lastError = authError.isEmpty() ? "Falha de autenticacao no Blender Bridge." : authError;
        } else {
            this.state = STATE_OFFLINE;
            this.lastError = "Nenhuma sessao do Blender Bridge encontrada em 127.0.0.1 (HTTP/TCP). Ative o add-on NEXUS Bridge no Blender Android 5.3.0.";
        }
        emitStateToWebView();
    }

    private List<String> buildCandidateUrls() {
        List<String> list = new ArrayList<>();
        if (isSafeLoopbackUrl(endpointUrl)) {
            list.add(normalizeUrl(endpointUrl));
        }
        int[] defaults = new int[]{8765, 8766, 9876, 5300};
        for (int p : defaults) {
            String u = "http://127.0.0.1:" + p;
            if (!list.contains(u)) list.add(u);
        }
        return list;
    }

    private List<Integer> buildTcpCandidatePorts() {
        List<Integer> list = new ArrayList<>();
        if (tcpPort >= 1024 && tcpPort <= 65535) list.add(tcpPort);
        int[] defaults = new int[]{8766, 8767, 9877, 5301};
        for (int p : defaults) {
            if (!list.contains(p)) list.add(p);
        }
        return list;
    }

    private void updateProjectFromJson(JSONObject proj) {
        if (proj == null) return;
        this.projectName = proj.optString("projectName", this.projectName);
        this.projectPath = proj.optString("projectPath", this.projectPath);
        this.projectDirty = proj.optBoolean("isDirty", this.projectDirty);
    }

    private void updateCachedSceneFromResponse(JSONObject inspect) {
        if (inspect == null) return;
        if (inspect.has("blenderVersion")) {
            this.blenderVersion = inspect.optString("blenderVersion", this.blenderVersion);
        }
        updateProjectFromJson(inspect.optJSONObject("project"));
        this.lastSceneJson = inspect.toString();
    }

    private JSONObject executeHttpGet(String fullUrl) throws Exception {
        URL u = new URL(fullUrl);
        HttpURLConnection conn = (HttpURLConnection) u.openConnection();
        conn.setRequestMethod("GET");
        conn.setConnectTimeout(1500);
        conn.setReadTimeout(4500);
        if (token != null && !token.isEmpty()) {
            conn.setRequestProperty("X-Nexus-Bridge-Token", token);
        }
        try {
            int code = conn.getResponseCode();
            InputStream is = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
            String body = readStreamLimited(is, 2 * 1024 * 1024);
            JSONObject json = body.startsWith("{") ? new JSONObject(body) : new JSONObject();
            if (!json.has("status")) json.put("status", code);
            return json;
        } finally {
            conn.disconnect();
        }
    }

    private JSONObject executeHttpPost(String path, JSONObject payload) throws Exception {
        URL u = new URL(endpointUrl + path);
        HttpURLConnection conn = (HttpURLConnection) u.openConnection();
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setConnectTimeout(2000);
        conn.setReadTimeout(12000);
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        if (token != null && !token.isEmpty()) {
            conn.setRequestProperty("X-Nexus-Bridge-Token", token);
        }
        byte[] bytes = payload.toString().getBytes(StandardCharsets.UTF_8);
        OutputStream os = conn.getOutputStream();
        os.write(bytes);
        os.flush();
        os.close();
        try {
            int code = conn.getResponseCode();
            InputStream is = (code >= 200 && code < 400) ? conn.getInputStream() : conn.getErrorStream();
            String body = readStreamLimited(is, 8 * 1024 * 1024);
            JSONObject json = body.startsWith("{") ? new JSONObject(body) : new JSONObject();
            if (!json.has("status")) json.put("status", code);
            return json;
        } finally {
            conn.disconnect();
        }
    }

    private JSONObject executeTcpHealth(int port) throws Exception {
        JSONObject req = new JSONObject();
        req.put("id", "health_" + System.currentTimeMillis());
        req.put("type", "health");
        req.put("token", token == null ? "" : token);
        return sendTcpJsonLine(port, req);
    }

    private JSONObject executeTcpCommand(String type, JSONObject payload) throws Exception {
        JSONObject req = new JSONObject();
        req.put("id", "cmd_" + System.currentTimeMillis());
        req.put("type", type);
        req.put("token", token == null ? "" : token);
        req.put("payload", payload);
        return sendTcpJsonLine(this.tcpPort, req);
    }

    private JSONObject sendTcpJsonLine(int port, JSONObject req) throws Exception {
        Socket sock = new Socket();
        try {
            sock.connect(new InetSocketAddress("127.0.0.1", port), 1200);
            sock.setTcpNoDelay(true);
            sock.setSoTimeout(12000);
            OutputStream os = sock.getOutputStream();
            os.write((req.toString() + "\n").getBytes(StandardCharsets.UTF_8));
            os.flush();
            BufferedReader reader = new BufferedReader(new InputStreamReader(sock.getInputStream(), StandardCharsets.UTF_8));
            String line = reader.readLine();
            if (line == null || line.trim().isEmpty()) {
                throw new IllegalStateException("Resposta vazia do socket TCP do Blender.");
            }
            return new JSONObject(line);
        } finally {
            try { sock.close(); } catch (Exception ignored) {}
        }
    }

    private static String readStreamLimited(InputStream is, int maxBytes) throws Exception {
        if (is == null) return "{}";
        try {
            ByteArrayOutputStream bos = new ByteArrayOutputStream();
            byte[] buf = new byte[4096];
            int n;
            int total = 0;
            while ((n = is.read(buf)) != -1) {
                if (total + n > maxBytes) {
                    bos.write(buf, 0, Math.max(0, maxBytes - total));
                    break;
                }
                bos.write(buf, 0, n);
                total += n;
            }
            return new String(bos.toByteArray(), StandardCharsets.UTF_8).trim();
        } finally {
            try { is.close(); } catch (Exception ignored) {}
        }
    }

    public String buildStatusJsonString() {
        JSONObject out = new JSONObject();
        try {
            out.put("ok", STATE_CONNECTED.equals(state) || STATE_PROCESSING.equals(state));
            out.put("state", state);
            out.put("transport", transport);
            out.put("endpointUrl", endpointUrl);
            out.put("tcpPort", tcpPort);
            out.put("authorized", authorized);
            out.put("autoReconnect", autoReconnect);
            out.put("blenderVersion", blenderVersion);
            out.put("projectName", projectName);
            out.put("projectPath", projectPath);
            out.put("projectDirty", projectDirty);
            out.put("lastPingMs", lastPingMs >= 0 ? lastPingMs : JSONObject.NULL);
            out.put("lastError", lastError);
            out.put("lastSyncAt", lastSyncAt);
            if (lastSceneJson != null && lastSceneJson.startsWith("{")) {
                out.put("sceneSnapshot", new JSONObject(lastSceneJson));
            }
        } catch (Exception ignored) {
        }
        return out.toString();
    }

    private void emitStateToWebView() {
        final String payload = buildStatusJsonString();
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    WebView wv = (WebView) activity.findViewById(R.id.webview);
                    if (wv != null) {
                        String quoted = JSONObject.quote(payload);
                        wv.evaluateJavascript("window.NexusBlenderEvents && window.NexusBlenderEvents.onState(" + quoted + ")", null);
                    }
                } catch (Exception ignored) {
                }
            }
        });
    }

    private void emitCommandResultToWebView(final String requestId, final String resultJson) {
        mainHandler.post(new Runnable() {
            @Override
            public void run() {
                try {
                    WebView wv = (WebView) activity.findViewById(R.id.webview);
                    if (wv != null) {
                        String qId = JSONObject.quote(requestId == null ? "" : requestId);
                        String qRes = JSONObject.quote(resultJson == null ? "{}" : resultJson);
                        wv.evaluateJavascript("window.NexusBlenderEvents && window.NexusBlenderEvents.onCommandResult(" + qId + "," + qRes + ")", null);
                    }
                } catch (Exception ignored) {
                }
            }
        });
    }
}
