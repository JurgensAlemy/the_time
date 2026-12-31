package com.kalheb.thetime;

import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.content.pm.PackageManager;
import android.os.Build;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.ArrayList;
import java.util.Locale;

@CapacitorPlugin(name = "TheTimeBrand")
public class TheTimeBrandPlugin extends Plugin {
    private static final String[] COLORS = { "#8b7cf6", "#f472b6", "#60a5fa", "#34d399", "#fbbf24", "#fb7185", "#2dd4bf", "#fb923c" };
    private static final String[] SUFFIXES = { "Lavanda", "Rosa", "Azul", "Verde", "Dorado", "Coral", "Turquesa", "Naranja" };

    private boolean isEnabled(PackageManager pm, ComponentName component, int index) {
        int state = pm.getComponentEnabledSetting(component);
        return state == PackageManager.COMPONENT_ENABLED_STATE_ENABLED
            || (state == PackageManager.COMPONENT_ENABLED_STATE_DEFAULT && index == 0);
    }

    // Only open a release asset of this project in the system browser.
    @PluginMethod
    public void openUpdateDownload(PluginCall call) {
        String version = call.getString("version", "");
        if (!version.matches("[0-9]+\\.[0-9]+\\.[0-9]+")) {
            call.reject("Versión de actualización no válida.");
            return;
        }
        String url = "https://github.com/JurgensAlemy/the_time/releases/download/v"
            + version + "/TheTime-" + version + ".apk";
        try {
            Intent intent = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
            intent.addCategory(Intent.CATEGORY_BROWSABLE);
            getActivity().startActivity(intent);
            call.resolve();
        } catch (Exception e) {
            call.reject("No se pudo abrir la descarga en el navegador.", e);
        }
    }

    @PluginMethod
    public synchronized void setLauncherColor(PluginCall call) {
        String requested = call.getString("color", COLORS[0]).toLowerCase(Locale.ROOT);
        int target = 0;
        for (int i = 0; i < COLORS.length; i++) {
            if (COLORS[i].equals(requested)) { target = i; break; }
        }
        Context context = getContext();
        PackageManager pm = context.getPackageManager();
        ComponentName[] components = new ComponentName[COLORS.length];
        try {
            boolean changed = false;
            for (int i = 0; i < components.length; i++) {
                components[i] = new ComponentName(context.getPackageName(),
                    context.getPackageName() + ".TheTimeLauncher" + SUFFIXES[i]);
                // Detect missing aliases before changing any enabled state.
                pm.getActivityInfo(components[i], PackageManager.MATCH_DISABLED_COMPONENTS);
                changed |= isEnabled(pm, components[i], i) != (i == target);
            }
            if (changed) {
                if (Build.VERSION.SDK_INT >= 33) {
                    ArrayList<PackageManager.ComponentEnabledSetting> updates = new ArrayList<>();
                    for (int i = 0; i < components.length; i++) {
                        if (isEnabled(pm, components[i], i) != (i == target)) {
                            updates.add(new PackageManager.ComponentEnabledSetting(components[i],
                                i == target ? PackageManager.COMPONENT_ENABLED_STATE_ENABLED
                                    : PackageManager.COMPONENT_ENABLED_STATE_DISABLED,
                                PackageManager.DONT_KILL_APP));
                        }
                    }
                    if (!updates.isEmpty()) pm.setComponentEnabledSettings(updates);
                } else {
                    // Keep an accessible launcher at every stage on Android 8–12.
                    if (!isEnabled(pm, components[target], target)) {
                        pm.setComponentEnabledSetting(components[target],
                            PackageManager.COMPONENT_ENABLED_STATE_ENABLED, PackageManager.DONT_KILL_APP);
                    }
                    for (int i = 0; i < components.length; i++) {
                        if (i != target && isEnabled(pm, components[i], i)) {
                            pm.setComponentEnabledSetting(components[i],
                                PackageManager.COMPONENT_ENABLED_STATE_DISABLED, PackageManager.DONT_KILL_APP);
                        }
                    }
                }
            }
            JSObject result = new JSObject();
            result.put("color", COLORS[target]);
            result.put("changed", changed);
            call.resolve(result);
        } catch (Exception e) {
            call.reject("No se pudo actualizar el icono de The Time", e);
        }
    }
}
