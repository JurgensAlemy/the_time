package com.kalheb.thetime;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import android.util.Base64;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.*;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(name = "BackupFiles")
public class BackupFilesPlugin extends Plugin {
    private static final int LIMIT = 64 * 1024 * 1024 + 53;
    private static final int BLOCK = 96 * 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private InputStream source;
    private OutputStream target;
    private int total;
    private void release() {
        try { if (source != null) source.close(); } catch (IOException ignored) {}
        try { if (target != null) target.close(); } catch (IOException ignored) {}
        source = null;
        target = null;
        total = 0;
    }

    @PluginMethod public void choose(PluginCall call) {
        String name = call.getString("name");
        boolean save = name != null;
        if (save && !name.matches("[a-zA-Z0-9._-]{1,120}[.]thetime")) {
            call.reject("Nombre de copia inválido."); return;
        }
        Intent intent = new Intent(save ? Intent.ACTION_CREATE_DOCUMENT : Intent.ACTION_OPEN_DOCUMENT);
        intent.addCategory(Intent.CATEGORY_OPENABLE);
        intent.setType(save ? "application/octet-stream" : "*/*");
        intent.putExtra(Intent.EXTRA_LOCAL_ONLY, true);
        if (save) intent.putExtra(Intent.EXTRA_TITLE, name);
        try { startActivityForResult(call, intent, "chosen"); }
        catch (Exception e) { call.reject("No se pudo abrir el selector de Android."); }
    }

    @ActivityCallback private void chosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        if (result.getResultCode() != Activity.RESULT_OK || data == null || data.getData() == null) {
            JSObject out = new JSObject();
            out.put("cancelled",true); call.resolve(out); return;
        }
        Uri uri = data.getData();
        if (!"content".equals(uri.getScheme())) { call.reject("Elige un documento local."); return; }
        worker.execute(() -> {
            release();
            try {
                if (call.getString("name") == null) {
                    source = getContext().getContentResolver().openInputStream(uri);
                    if (source == null) throw new IOException();
                } else {
                    target = getContext().getContentResolver().openOutputStream(uri,"w");
                    if (target == null) throw new IOException();
                }
                JSObject out = new JSObject();
                out.put("cancelled",false); call.resolve(out);
            } catch (Exception e) { release(); call.reject("No se pudo abrir el archivo local."); }
        });
    }

    @PluginMethod public void writePart(PluginCall call) {
        worker.execute(() -> {
            try {
                String text = call.getString("data");
                if (target == null || text == null || text.length() > BLOCK * 4 / 3) throw new IOException();
                byte[] bytes = Base64.decode(text, Base64.NO_WRAP);
                if (total + bytes.length > LIMIT) throw new IOException();
                target.write(bytes);
                total += bytes.length;
                call.resolve();
            } catch (Exception e) { release(); call.reject("No se terminó de guardar. Descarta el archivo incompleto."); }
        });
    }

    @PluginMethod public void readPart(PluginCall call) {
        worker.execute(() -> {
            try {
                if (source == null) throw new IOException();
                byte[] bytes = new byte[BLOCK];
                int count = source.read(bytes);
                if (count > 0) total += count;
                if (total > LIMIT || count == 0) throw new IOException();
                JSObject out = new JSObject();
                out.put("data", count < 0 ? "" : Base64.encodeToString(bytes,0,count,Base64.NO_WRAP));
                call.resolve(out);
            } catch (Exception e) { release(); call.reject("Error de lectura o copia mayor al límite de 64 MiB."); }
        });
    }

    @PluginMethod public void finishFile(PluginCall call) {
        worker.execute(() -> {
            try {
                if (target != null) { target.flush(); target.close(); target = null; }
                call.resolve();
            } catch (Exception e) { call.reject("No se completó la escritura. Guarda otra copia."); }
            finally { release(); }
        });
    }
    @Override protected void handleOnDestroy() {
        worker.execute(this::release);
        worker.shutdown();
        super.handleOnDestroy();
    }
}
