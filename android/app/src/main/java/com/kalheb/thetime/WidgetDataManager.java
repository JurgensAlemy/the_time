package com.kalheb.thetime;

import android.content.Context;
import android.content.SharedPreferences;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.Date;
import java.util.Locale;

import java.util.Calendar;

public class WidgetDataManager {

    public static long getDeadline(JSONObject event) {

        try {

            String date = event.optString("date", "");
            String time = event.optString("time", "");
            String endTime = event.optString("endTime", "");

            boolean allDay = event.optBoolean("allDay", false);

            String deadline;

            if (allDay || (time.isEmpty() && endTime.isEmpty())) {

                deadline = date + "T23:59:59.999";

            } else {

                deadline = date + "T"
                        + (endTime.isEmpty() ? time : endTime)
                        + ":00.000";
            }

            SimpleDateFormat format = new SimpleDateFormat(
                    "yyyy-MM-dd'T'HH:mm:ss.SSS",
                    Locale.US);

            format.setLenient(false);

            Date parsed = format.parse(deadline);

            return parsed == null
                    ? Long.MAX_VALUE
                    : parsed.getTime();

        } catch (Exception e) {

            return Long.MAX_VALUE;
        }
    }

    private static int getClassesCount(
            SharedPreferences prefs,
            String today) {

        try {

            String academicJson = prefs.getString(
                    "academicJson", "");

            if (academicJson.isEmpty()) {

                return today.equals(prefs.getString("date", ""))
                        ? prefs.getInt("classesCount", 0)
                        : -1;
            }

            JSONObject academicData = new JSONObject(academicJson);

            JSONArray cycles = academicData.getJSONArray("cycles");
            JSONArray schedules = academicData.getJSONArray("schedules");

            int day = Calendar.getInstance()
                    .get(Calendar.DAY_OF_WEEK) - 1;

            long activeCycleId = -1;

            for (int i = 0; i < cycles.length(); i++) {

                JSONObject cycle = cycles.getJSONObject(i);

                String startDate = cycle.optString("startDate");
                String endDate = cycle.optString("endDate");

                if (startDate.compareTo(today) <= 0
                        && endDate.compareTo(today) >= 0) {

                    activeCycleId = cycle.optLong("id", -1);
                    break;
                }
            }

            if (activeCycleId == -1)
                return 0;

            int count = 0;

            for (int i = 0; i < schedules.length(); i++) {

                JSONObject schedule = schedules.getJSONObject(i);

                if (schedule.optLong("cycleId", -1) == activeCycleId
                        && schedule.optInt("day", -1) == day) {

                    count++;
                }
            }

            return count;

        } catch (Exception e) {

            return -1;
        }
    }

    public static void recalculate(Context context) {

        SharedPreferences prefs = context.getSharedPreferences(
                TheTimeWidget.PREFS_NAME,
                Context.MODE_PRIVATE);

        String eventsJson = prefs.getString("eventsJson", "");

        if (eventsJson.isEmpty())
            return;

        try {

            Date now = new Date();

            long currentTime = now.getTime();

            String today = new SimpleDateFormat(
                    "yyyy-MM-dd",
                    Locale.US).format(now);

            JSONArray events = new JSONArray(eventsJson);

            int total = 0;
            int completed = 0;
            int pending = 0;
            int overdue = 0;

            ArrayList<JSONObject> pendingEvents = new ArrayList<>();

            for (int i = 0; i < events.length(); i++) {

                JSONObject event = events.getJSONObject(i);

                boolean isToday = today.equals(
                        event.optString("date", ""));

                boolean isCompleted = "completed".equals(
                        event.optString("status", ""));

                boolean isOverdue = !isCompleted
                        && getDeadline(event) < currentTime;

                if (isOverdue) {
                    overdue++;
                }

                if (!isToday)
                    continue;

                total++;

                if (isCompleted) {

                    completed++;

                } else if (!isOverdue) {

                    pending++;
                    pendingEvents.add(event);
                }
            }

            pendingEvents.sort(
                    Comparator.comparing(event -> {

                        String time = event.optString("time", "");

                        return time.isEmpty() ? "00:00" : time;
                    }));

            int progress = total > 0
                    ? Math.round(completed * 100f / total)
                    : 0;

            StringBuilder activities = new StringBuilder();

            for (int i = 0; i < Math.min(3, pendingEvents.size()); i++) {

                JSONObject event = pendingEvents.get(i);

                String time = event.optString("time", "");

                if (event.optBoolean("allDay", false)) {

                    time = "Todo el día";

                } else if (time.isEmpty()) {

                    time = "Sin hora";
                }

                if (i > 0)
                    activities.append("\n");

                activities.append(time)
                        .append(" · ")
                        .append(event.optString("title", ""));
            }

            if (activities.length() == 0) {

                activities.append(
                        "No tienes actividades pendientes");
            }

            int classesCount = getClassesCount(prefs, today);

            String message;

            if (overdue > 0) {

                message = "Un paso a la vez";

            } else if (total > 0 && progress == 100) {

                message = "¡Lo lograste!";

            } else if (progress >= 50) {

                message = "¡Vas por buen camino!";

            } else if (pending >= 5) {

                message = "Organiza tus prioridades";

            } else if (total == 0 && classesCount == 0) {

                message = "Un día para ti";

            } else {

                message = "Cada pequeño paso cuenta";
            }

            prefs.edit()
                    .putString("date", today)
                    .putInt("pending", pending)
                    .putInt("completed", completed)
                    .putInt("overdue", overdue)
                    .putInt("progress", progress)
                    .putString("activities", activities.toString())
                    .putString("message", message)
                    .putInt("classesCount", classesCount)
                    .apply();

        } catch (Exception e) {

            android.util.Log.e(
                    "TheTimeWidget",
                    "Error al recalcular actividades",
                    e);
        }
    }
}