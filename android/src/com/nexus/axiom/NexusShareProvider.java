package com.nexus.axiom;

import android.content.ContentProvider;
import android.content.ContentValues;
import android.content.Context;
import android.database.Cursor;
import android.database.MatrixCursor;
import android.net.Uri;
import android.os.ParcelFileDescriptor;
import android.provider.OpenableColumns;
import java.io.File;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.util.Locale;

public class NexusShareProvider extends ContentProvider {

    public static final String AUTHORITY = "com.nexus.axiom.share";

    private static final String[] DEFAULT_PROJECTION = new String[] {
        OpenableColumns.DISPLAY_NAME,
        OpenableColumns.SIZE
    };

    public static File getSharedDir(Context context) {
        File dir = new File(context.getFilesDir(), "shared_bridge");
        if (!dir.exists()) {
            dir.mkdirs();
        }
        return dir;
    }

    public static String sanitizeFilename(String rawName, String fallbackName) {
        String clean = rawName == null ? "" : rawName.trim().replaceAll("[^a-zA-Z0-9._-]", "_");
        while (clean.startsWith(".")) {
            clean = clean.substring(1);
        }
        if (clean.isEmpty()) {
            return fallbackName != null ? fallbackName : "nexus_bridge_file.txt";
        }
        return clean;
    }

    public static Uri getUriForFileName(String fileName) {
        return new Uri.Builder()
            .scheme("content")
            .authority(AUTHORITY)
            .appendPath(fileName)
            .build();
    }

    private File resolveSafeFile(Uri uri) throws FileNotFoundException {
        Context ctx = getContext();
        if (ctx == null || uri == null) {
            throw new FileNotFoundException("Contexto ou URI inválido.");
        }
        String segment = uri.getLastPathSegment();
        if (segment == null || segment.trim().isEmpty()) {
            throw new FileNotFoundException("Nome de arquivo ausente na URI.");
        }
        String safeName = sanitizeFilename(segment, "");
        if (safeName.isEmpty()) {
            throw new FileNotFoundException("Nome de arquivo inválido.");
        }
        File baseDir = getSharedDir(ctx);
        File target = new File(baseDir, safeName);
        try {
            String baseCanonical = baseDir.getCanonicalPath();
            String targetCanonical = target.getCanonicalPath();
            if (!targetCanonical.startsWith(baseCanonical + File.separator)) {
                throw new FileNotFoundException("Acesso fora do diretório compartilhado bloqueado.");
            }
        } catch (IOException e) {
            throw new FileNotFoundException("Falha ao resolver caminho do arquivo.");
        }
        return target;
    }

    @Override
    public boolean onCreate() {
        return true;
    }

    @Override
    public String getType(Uri uri) {
        String name = uri != null && uri.getLastPathSegment() != null
            ? uri.getLastPathSegment().toLowerCase(Locale.ROOT)
            : "";
        if (name.endsWith(".py")) return "text/x-python";
        if (name.endsWith(".glb")) return "model/gltf-binary";
        if (name.endsWith(".gltf")) return "model/gltf+json";
        if (name.endsWith(".json")) return "application/json";
        if (name.endsWith(".txt") || name.endsWith(".md")) return "text/plain";
        return "application/octet-stream";
    }

    @Override
    public Cursor query(Uri uri, String[] projection, String selection, String[] selectionArgs, String sortOrder) {
        try {
            File file = resolveSafeFile(uri);
            String[] cols = (projection != null && projection.length > 0) ? projection : DEFAULT_PROJECTION;
            MatrixCursor cursor = new MatrixCursor(cols, 1);
            Object[] row = new Object[cols.length];
            for (int i = 0; i < cols.length; i++) {
                String col = cols[i];
                if (OpenableColumns.DISPLAY_NAME.equals(col)) {
                    row[i] = file.getName();
                } else if (OpenableColumns.SIZE.equals(col)) {
                    row[i] = file.exists() ? file.length() : 0L;
                }
            }
            cursor.addRow(row);
            return cursor;
        } catch (FileNotFoundException e) {
            return new MatrixCursor(DEFAULT_PROJECTION, 0);
        }
    }

    @Override
    public ParcelFileDescriptor openFile(Uri uri, String mode) throws FileNotFoundException {
        File file = resolveSafeFile(uri);
        if (!file.exists() || !file.isFile()) {
            throw new FileNotFoundException("Arquivo compartilhado não encontrado.");
        }
        return ParcelFileDescriptor.open(file, ParcelFileDescriptor.MODE_READ_ONLY);
    }

    @Override
    public Uri insert(Uri uri, ContentValues values) {
        return null;
    }

    @Override
    public int delete(Uri uri, String selection, String[] selectionArgs) {
        return 0;
    }

    @Override
    public int update(Uri uri, ContentValues values, String selection, String[] selectionArgs) {
        return 0;
    }
}
