package com.kalheb.thetime;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.JSObject;

@CapacitorPlugin(name = "TheTimeWidget")
public class TheTimeWidgetPlugin extends Plugin {

    @PluginMethod
    public void updateData(PluginCall call) {

        try {
            SharedPreferences prefs = getContext()
                    .getSharedPreferences(
                            TheTimeWidget.PREFS_NAME,
                            Context.MODE_PRIVATE);

            prefs.edit()
                    .putString("date", call.getString("date", ""))
                    .putString("name", call.getString("name", ""))
                    .putString("accent", call.getString("accent", "#8B7CF6"))
                    .putString("theme", call.getString("theme", "dark"))
                    .putString("greeting", call.getString("greeting", "Hola"))
                    .putString("message", call.getString("message", "Cada pequeño paso cuenta"))
                    .putInt("progress", call.getInt("progress", 0))
                    .putInt("pending", call.getInt("pending", 0))
                    .putInt("completed", call.getInt("completed", 0))
                    .putInt("overdue", call.getInt("overdue", 0))
                    .putString("activities", call.getString("activities", ""))
                    .putString("eventsJson", call.getString("eventsJson", "[]"))
                    .putInt("classesCount", call.getInt("classesCount", 0))
                    .putString("academicJson", call.getString("academicJson", ""))
                    .apply();

            TheTimeWidget.updateAllWidgets(getContext());

            call.resolve();

        } catch (Exception e) {
            call.reject("No se pudo actualizar el widget", e);
        }
    }

    @PluginMethod
    public void getPendingTarget(PluginCall call) {

        MainActivity activity = (MainActivity) getActivity();

        String target = activity.consumeWidgetTarget();

        JSObject result = new JSObject();

        result.put("target", target == null ? "" : target);

        call.resolve(result);
    }
}