package com.kalheb.thetime;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.graphics.drawable.GradientDrawable;
import android.content.res.ColorStateList;
import android.os.Build;
import android.widget.RemoteViews;

import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

public class TheTimeWidget extends AppWidgetProvider {

    public static final String PREFS_NAME = "thetime_widget";

    @Override
    public void onUpdate(
            Context context,
            AppWidgetManager manager,
            int[] widgetIds) {
        for (int widgetId : widgetIds) {
            updateWidget(context, manager, widgetId);
        }
    }

    public static void updateAllWidgets(Context context) {

        AppWidgetManager manager = AppWidgetManager.getInstance(context);

        ComponentName component = new ComponentName(context, TheTimeWidget.class);

        for (int id : manager.getAppWidgetIds(component)) {
            updateWidget(context, manager, id);
        }
    }

    private static int color(String value) {
        return Color.parseColor(value);
    }

    private static double luminance(int color) {

        double[] values = {
                Color.red(color) / 255.0,
                Color.green(color) / 255.0,
                Color.blue(color) / 255.0
        };

        for (int i = 0; i < values.length; i++) {
            values[i] = values[i] <= 0.04045
                    ? values[i] / 12.92
                    : Math.pow((values[i] + 0.055) / 1.055, 2.4);
        }

        return values[0] * 0.2126
                + values[1] * 0.7152
                + values[2] * 0.0722;
    }

    private static int contrastText(int background) {

        double l = luminance(background);

        double whiteContrast = 1.05 / (l + 0.05);
        double blackContrast = (l + 0.05) / 0.05;

        return whiteContrast > blackContrast
                ? Color.WHITE
                : Color.BLACK;
    }

    private static int readableAccent(int accent, int background) {

        int target = contrastText(background);
        int result = accent;

        for (int i = 0; i < 20; i++) {

            double a = luminance(result);
            double b = luminance(background);

            double contrast = (Math.max(a, b) + 0.05)
                    / (Math.min(a, b) + 0.05);

            if (contrast >= 4.5)
                break;

            result = WidgetGraphics.mix(result, target, 0.15f);
        }

        return result;
    }

    private static void tintBackground(
            RemoteViews views,
            int viewId,
            int tint) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {

            views.setColorStateList(
                    viewId,
                    "setBackgroundTintList",
                    ColorStateList.valueOf(tint));
        }
    }

    private static PendingIntent createAction(
            Context context,
            int widgetId,
            int actionId,
            String target) {

        Intent intent = new Intent(context, MainActivity.class);

        intent.setFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK |
                        Intent.FLAG_ACTIVITY_CLEAR_TOP |
                        Intent.FLAG_ACTIVITY_SINGLE_TOP);

        intent.putExtra("widgetTarget", target);
        if("voice".equals(target))JKWidgetVoiceGate.authorize(context,intent);

        return PendingIntent.getActivity(
                context,
                widgetId * 10 + actionId,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT |
                        PendingIntent.FLAG_IMMUTABLE);
    }

    private static void updateWidget(
            Context context,
            AppWidgetManager manager,
            int widgetId) {

        WidgetDataManager.recalculate(context);

        SharedPreferences prefs = context.getSharedPreferences(
                PREFS_NAME,
                Context.MODE_PRIVATE);

        RemoteViews views = new RemoteViews(
                context.getPackageName(),
                R.layout.the_time_widget);

        boolean light = "light".equals(
                prefs.getString("theme", "dark"));

        int accent;

        try {
            accent = color(
                    prefs.getString("accent", "#8B7CF6"));
        } catch (Exception e) {
            accent = color("#8B7CF6");
        }

        int background = light
                ? color("#FFFFFF")
                : color("#141824");
        // THE_TIME_WIDGET_STYLE_V2
        background=WidgetGraphics.mix(background,accent,light?0.035f:0.045f);

        int textColor = light
                ? color("#191C2B")
                : color("#F4F5FA");

        int mutedColor = light
                ? color("#687086")
                : color("#9299AD");

        int heroColor = WidgetGraphics.mix(
                background,
                accent,
                light ? 0.12f : 0.20f);

        int visibleAccent = readableAccent(accent, background);
        int heroAccent = readableAccent(accent, heroColor);
        int heroMuted = readableAccent(mutedColor, heroColor);

        int buttonText = contrastText(accent);

        // FECHA Y SALUDO

        Date now = new Date();

        Locale locale = new Locale("es", "PE");

        String today = new SimpleDateFormat(
                "yyyy-MM-dd",
                Locale.US).format(now);

        String date = new SimpleDateFormat(
                "dd\nMMM",
                locale).format(now).toUpperCase(locale);

        boolean currentData = today.equals(
                prefs.getString("date", ""));

        int hour = Calendar.getInstance()
                .get(Calendar.HOUR_OF_DAY);

        String greeting = hour < 12
                ? "Buenos días"
                : hour < 19
                        ? "Buenas tardes"
                        : "Buenas noches";

        String name = prefs.getString("name", "");

        views.setTextViewText(R.id.widget_date, date);

        views.setTextViewText(
                R.id.widget_greeting,
                name.isEmpty()
                        ? greeting
                        : greeting + ", " + name + ".");

        views.setTextViewText(
                R.id.widget_message,
                currentData
                        ? prefs.getString(
                                "message",
                                "Cada pequeño paso cuenta.")
                        : "Un nuevo día para organizarte.");

        // LOGO ORIGINAL

        views.setImageViewBitmap(
                R.id.widget_logo,
                WidgetGraphics.createLogo(accent));

        // PROGRESO

        int progress = currentData
                ? prefs.getInt("progress", 0)
                : 0;

        views.setImageViewBitmap(
                R.id.widget_progress,
                WidgetGraphics.createProgress(
                        progress,
                        heroAccent,
                        textColor,
                        heroMuted));

        // CONTADORES

        views.setTextViewText(
                R.id.widget_pending,
                (currentData
                        ? String.valueOf(prefs.getInt("pending", 0))
                        : "—"));

        views.setTextViewText(
                R.id.widget_completed,
                (currentData
                        ? String.valueOf(prefs.getInt("completed", 0))
                        : "—"));

        views.setTextViewText(
                R.id.widget_overdue,
                (currentData
                        ? String.valueOf(prefs.getInt("overdue", 0))
                        : "—"));

        // ACTIVIDADES

        views.setTextViewText(
                R.id.widget_activities,
                currentData
                        ? prefs.getString(
                                "activities",
                                "No tienes actividades pendientes")
                        : "Abre The Time para actualizar tu resumen.");

        // COLORES Y CONTRASTE

        tintBackground(
                views,
                R.id.widget_root,
                background);

        tintBackground(
                views,
                R.id.widget_hero,
                heroColor);

        tintBackground(
                views,
                R.id.widget_add,
                accent);

        tintBackground(
                views,
                R.id.widget_calendar,
                heroColor);

        tintBackground(
                views,
                R.id.widget_open,
                heroColor);

        views.setTextColor(R.id.widget_title, textColor);
        views.setTextColor(R.id.widget_tagline, mutedColor);
        views.setTextColor(R.id.widget_date, visibleAccent);

        views.setTextColor(
                R.id.widget_summary_label,
                heroMuted);

        views.setTextColor(R.id.widget_greeting, textColor);
        views.setTextColor(R.id.widget_message, heroMuted);
        views.setTextColor(R.id.widget_next_label, mutedColor);
        views.setTextColor(R.id.widget_activities, textColor);

        views.setTextColor(
                R.id.widget_pending,
                light ? color("#946200") : color("#FBBF24"));

        views.setTextColor(
                R.id.widget_completed,
                light ? color("#167344") : color("#4ADE80"));

        views.setTextColor(
                R.id.widget_overdue,
                light ? color("#BC3434") : color("#F87171"));

        views.setTextColor(
                R.id.widget_add_text,
                buttonText);

        views.setTextColor(
                R.id.widget_open,
                heroAccent);

        views.setInt(
                R.id.widget_add_icon,
                "setColorFilter",
                buttonText);

        views.setInt(
                R.id.widget_calendar,
                "setColorFilter",
                heroAccent);

        int statColor=WidgetGraphics.mix(background,accent,light?0.07f:0.10f);
        tintBackground(views,R.id.widget_date,statColor);
        tintBackground(views,R.id.widget_pending_card,statColor);
        tintBackground(views,R.id.widget_completed_card,statColor);
        tintBackground(views,R.id.widget_overdue_card,statColor);
        tintBackground(views,R.id.widget_agenda_card,statColor);
        views.setTextColor(R.id.widget_pending_label,mutedColor);
        views.setTextColor(R.id.widget_completed_label,mutedColor);
        views.setTextColor(R.id.widget_overdue_label,mutedColor);
        tintBackground(views,R.id.widget_add,heroColor);
        views.setInt(R.id.widget_add_icon,"setColorFilter",heroAccent);
        views.setTextColor(R.id.widget_add_text,textColor);
        tintBackground(views, R.id.widget_mic, accent);
        views.setInt(R.id.widget_mic, "setColorFilter", buttonText);
        views.setOnClickPendingIntent(R.id.widget_agenda_card,createAction(context,widgetId,4,"calendar"));
        views.setOnClickPendingIntent(R.id.widget_mic, createAction(context, widgetId, 5, "voice"));

        // ACCESOS DIRECTOS

        views.setOnClickPendingIntent(
                R.id.widget_root,
                createAction(context, widgetId, 1, "home"));

        views.setOnClickPendingIntent(
                R.id.widget_open,
                createAction(context, widgetId, 2, "home"));

        views.setOnClickPendingIntent(
                R.id.widget_add,
                createAction(context, widgetId, 3, "create"));

        views.setOnClickPendingIntent(
                R.id.widget_calendar,
                createAction(context, widgetId, 4, "calendar"));

        manager.updateAppWidget(widgetId, views);
        WidgetUpdateScheduler.scheduleNext(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {

        super.onReceive(context, intent);

        String action = intent.getAction();

        if (WidgetUpdateScheduler.ACTION_UPDATE.equals(action)
                || Intent.ACTION_BOOT_COMPLETED.equals(action)
                || Intent.ACTION_TIME_CHANGED.equals(action)
                || Intent.ACTION_TIMEZONE_CHANGED.equals(action)
                || Intent.ACTION_DATE_CHANGED.equals(action)) {

            updateAllWidgets(context);
        }
    }

    @Override
    public void onDisabled(Context context) {

        super.onDisabled(context);

        WidgetUpdateScheduler.cancel(context);
    }
}