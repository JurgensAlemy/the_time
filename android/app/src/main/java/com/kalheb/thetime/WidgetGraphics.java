package com.kalheb.thetime;

import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.LinearGradient;
import android.graphics.Paint;
import android.graphics.RectF;
import android.graphics.Shader;
import android.graphics.Typeface;

import androidx.core.graphics.PathParser;

public class WidgetGraphics {

    public static int mix(int color1, int color2, float ratio) {

        float inverse = 1f - ratio;

        return Color.rgb(
                Math.round(Color.red(color1) * inverse
                        + Color.red(color2) * ratio),
                Math.round(Color.green(color1) * inverse
                        + Color.green(color2) * ratio),
                Math.round(Color.blue(color1) * inverse
                        + Color.blue(color2) * ratio)
        );
    }

    public static Bitmap createLogo(int accent) {

        Bitmap bitmap = Bitmap.createBitmap(
                200, 200, Bitmap.Config.ARGB_8888
        );

        Canvas canvas = new Canvas(bitmap);
        canvas.scale(2f, 2f);

        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        int light = mix(accent, Color.WHITE, 0.15f);
        int dark = mix(accent, Color.parseColor("#080E25"), 0.55f);
        int main = mix(accent, Color.BLACK, 0.10f);

        paint.setShader(new LinearGradient(
                0, 0, 100, 100,
                new int[]{light, dark, main},
                new float[]{0f, 0.5f, 1f},
                Shader.TileMode.CLAMP
        ));

        canvas.drawRoundRect(
                new RectF(0, 0, 100, 100),
                27, 27, paint
        );

        paint.setShader(null);

        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(6.5f);
        paint.setColor(light);

        canvas.drawPath(
                PathParser.createPathFromPathData(
                        "M77,34 A27,27 0,0 1,40 73"
                ),
                paint
        );

        paint.setStyle(Paint.Style.FILL);
        paint.setColor(Color.WHITE);

        canvas.drawPath(
                PathParser.createPathFromPathData(
                        "M21,23 Q25,19 32,19 H78 " +
                        "Q85,19 84,25 Q83,31 76,31 " +
                        "H49 L32,77 Q29,84 23,81 " +
                        "Q18,79 21,71 L36,31 H24 " +
                        "Q15,33 16,27 Q17,25 21,23 Z"
                ),
                paint
        );

        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(3.5f);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setStrokeJoin(Paint.Join.ROUND);

        canvas.drawPath(
                PathParser.createPathFromPathData(
                        "M50,44 L59,52 L73,44"
                ),
                paint
        );

        paint.setStyle(Paint.Style.FILL);

        canvas.drawCircle(59, 52, 3.7f, paint);

        return bitmap;
    }

    public static Bitmap createProgress(
            int progress,
            int accent,
            int textColor,
            int mutedColor
    ) {

        progress = Math.max(0, Math.min(100, progress));

        Bitmap bitmap = Bitmap.createBitmap(
                200, 200, Bitmap.Config.ARGB_8888
        );

        Canvas canvas = new Canvas(bitmap);

        Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);

        RectF circle = new RectF(15, 15, 185, 185);

        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(12f);
        paint.setStrokeCap(Paint.Cap.ROUND);

        paint.setColor(
                mix(accent, mutedColor, 0.65f)
        );
        paint.setAlpha(65);

        canvas.drawArc(circle, 0, 360, false, paint);

        paint.setAlpha(255);
        paint.setColor(accent);

        if (progress > 0) {
            canvas.drawArc(
                    circle,
                    -90,
                    360f * progress / 100f,
                    false,
                    paint
            );
        }

        paint.setStyle(Paint.Style.FILL);
        paint.setTextAlign(Paint.Align.CENTER);
        paint.setTypeface(Typeface.create(
                "sans-serif", Typeface.BOLD
        ));

        paint.setColor(textColor);
        paint.setTextSize(43f);

        canvas.drawText(
                progress + "%",
                100, 108, paint
        );

        paint.setColor(mutedColor);
        paint.setTextSize(20f);

        canvas.drawText("HOY", 100, 137, paint);

        return bitmap;
    }
}