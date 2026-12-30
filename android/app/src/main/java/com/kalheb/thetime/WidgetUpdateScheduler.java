package com.kalheb.thetime;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.Calendar;

public class WidgetUpdateScheduler {

    public static final String ACTION_UPDATE = "com.kalheb.thetime.WIDGET_AUTO_UPDATE";

    private static PendingIntent getPendingIntent(Context context) {

        Intent intent = new Intent(
                context,
                TheTimeWidget.class);

        intent.setAction(ACTION_UPDATE);

        return PendingIntent.getBroadcast(
                context,
                8001,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT |
                        PendingIntent.FLAG_IMMUTABLE);
    }

    public static void scheduleNext(Context context) {

        AlarmManager alarmManager = (AlarmManager) context.getSystemService(
                Context.ALARM_SERVICE);

        if (alarmManager == null)
            return;

        SharedPreferences prefs = context.getSharedPreferences(
                TheTimeWidget.PREFS_NAME,
                Context.MODE_PRIVATE);

        long now = System.currentTimeMillis();

        Calendar midnight = Calendar.getInstance();

        midnight.add(Calendar.DAY_OF_YEAR, 1);
        midnight.set(Calendar.HOUR_OF_DAY, 0);
        midnight.set(Calendar.MINUTE, 0);
        midnight.set(Calendar.SECOND, 0);
        midnight.set(Calendar.MILLISECOND, 0);

        long nextUpdate = midnight.getTimeInMillis();

        // Próximo cambio de saludo.

        for (int hour : new int[] { 12, 19 }) {

            Calendar greeting = Calendar.getInstance();

            greeting.set(Calendar.HOUR_OF_DAY, hour);
            greeting.set(Calendar.MINUTE, 0);
            greeting.set(Calendar.SECOND, 0);
            greeting.set(Calendar.MILLISECOND, 0);

            long time = greeting.getTimeInMillis();

            if (time > now && time < nextUpdate) {
                nextUpdate = time;
            }
        }

        // Próximo vencimiento.

        try {

            JSONArray events = new JSONArray(
                    prefs.getString("eventsJson", "[]"));

            for (int i = 0; i < events.length(); i++) {

                JSONObject event = events.getJSONObject(i);

                if ("completed".equals(
                        event.optString("status")))
                    continue;

                long deadline = WidgetDataManager.getDeadline(event);

                if (deadline == Long.MAX_VALUE)
                    continue;

                long updateTime = deadline + 1;

                if (updateTime > now &&
                        updateTime < nextUpdate) {

                    nextUpdate = updateTime;
                }
            }

        } catch (Exception e) {

            android.util.Log.e(
                    "TheTimeWidget",
                    "Error al programar actualización",
                    e);
        }

        PendingIntent pendingIntent = getPendingIntent(context);

        alarmManager.cancel(pendingIntent);

        try {

            boolean exactAllowed = Build.VERSION.SDK_INT < Build.VERSION_CODES.S
                    || alarmManager.canScheduleExactAlarms();

            if (exactAllowed) {

                alarmManager.setExactAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        nextUpdate,
                        pendingIntent);

            } else {

                alarmManager.setAndAllowWhileIdle(
                        AlarmManager.RTC_WAKEUP,
                        nextUpdate,
                        pendingIntent);
            }

        } catch (SecurityException e) {

            alarmManager.setAndAllowWhileIdle(
                    AlarmManager.RTC_WAKEUP,
                    nextUpdate,
                    pendingIntent);
        }
    }

    public static void cancel(Context context) {

        AlarmManager alarmManager = (AlarmManager) context.getSystemService(
                Context.ALARM_SERVICE);

        if (alarmManager != null) {

            alarmManager.cancel(
                    getPendingIntent(context));
        }
    }
}