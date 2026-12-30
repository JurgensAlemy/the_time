package com.kalheb.thetime;

import android.content.Context;
import android.content.res.AssetFileDescriptor;
import android.content.res.AssetManager;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.IOException;
import java.util.Arrays;

/** Instala exclusivamente el GGUF incluido en la APK, sin red ni reemplazar modelos existentes. */
final class JKBundledModel {
    private static final String DIR = "jk-model";
    private static final long MIN_BYTES = 1024L * 1024L;
    private static final byte[] MAGIC = {'G','G','U','F'};
    private JKBundledModel() {}

    static boolean isValid(File file) {
        if (!file.isFile() || file.length() < MIN_BYTES) return false;
        try (InputStream in = new FileInputStream(file)) {
            byte[] header = new byte[4];
            int read = 0;
            while (read < header.length) {
                int n = in.read(header, read, header.length - read);
                if (n < 0) return false;
                read += n;
            }
            return Arrays.equals(header, MAGIC);
        } catch (IOException e) { return false; }
    }

    static synchronized void installIfMissing(Context context) throws IOException {
        File directory = new File(context.getFilesDir(), "jk");
        // Nunca sobreescribir un modelo existente; el dueño puede haber elegido otro compatible.
        if (new File(directory, "model-qwen35.gguf").exists() ||
            new File(directory, "model.gguf").exists()) return;
        AssetManager assets = context.getAssets();
        String[] names = assets.list(DIR);
        if (names == null) return;
        String name = Arrays.asList(names).contains("model-qwen35.gguf") ? "model-qwen35.gguf" :
                      Arrays.asList(names).contains("model.gguf") ? "model.gguf" : null;
        if (name == null) return;
        if (!directory.isDirectory() && !directory.mkdirs())
            throw new IOException("No se pudo crear la carpeta local del modelo.");
        String asset = DIR + "/" + name;
        long expected;
        try (AssetFileDescriptor fd = assets.openFd(asset)) { expected = fd.getLength(); }
        if (expected < MIN_BYTES) throw new IOException("El GGUF de la APK está incompleto.");
        if (directory.getUsableSpace() < expected + 128L * 1024L * 1024L)
            throw new IOException("Libera espacio para preparar el modelo local de JK.");
        File target = new File(directory, name);
        File partial = new File(directory, name + ".part");
        if (partial.exists() && !partial.delete())
            throw new IOException("No se pudo limpiar la preparación anterior.");
        try {
            long total = 0;
            try (InputStream in = assets.open(asset, AssetManager.ACCESS_STREAMING);
                 FileOutputStream out = new FileOutputStream(partial)) {
                byte[] buffer = new byte[1024 * 1024];
                int n;
                while ((n = in.read(buffer)) != -1) {
                    out.write(buffer, 0, n);
                    total += n;
                }
                out.getFD().sync();
            }
            if (total != expected || !isValid(partial))
                throw new IOException("El archivo GGUF no coincide con el incluido en la APK.");
            if (target.exists()) return;
            if (!partial.renameTo(target))
                throw new IOException("No se pudo finalizar la preparación del modelo.");
        } finally {
            if (partial.exists()) partial.delete();
        }
    }
}
