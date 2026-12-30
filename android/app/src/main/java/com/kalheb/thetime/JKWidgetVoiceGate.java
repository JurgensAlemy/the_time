package com.kalheb.thetime;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.security.SecureRandom;
import android.util.Base64;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;

/** An opaque capability placed only in the immutable PendingIntent of our own widget.
 * An exported launcher Activity may open JK but cannot start recording by spoofing "voice". */
final class JKWidgetVoiceGate {
    private static final String PREF="thetime_widget_voice_private";
    private static final String KEY="secret";
    private static final String EXTRA="com.kalheb.thetime.WIDGET_VOICE_CAPABILITY";
    private JKWidgetVoiceGate() {}
    static synchronized void authorize(Context context,Intent intent) {
        SharedPreferences prefs=context.getSharedPreferences(PREF,Context.MODE_PRIVATE);
        String token=prefs.getString(KEY,null);
        if(token==null){
            byte[] random=new byte[32];
            new SecureRandom().nextBytes(random);
            token=Base64.encodeToString(random,Base64.NO_WRAP);
            if(!prefs.edit().putString(KEY,token).commit())return;
        }
        intent.putExtra(EXTRA,token);
    }
    static boolean valid(Context context,Intent intent){
        String provided=intent.getStringExtra(EXTRA);
        intent.removeExtra(EXTRA);
        String expected=context.getSharedPreferences(PREF,Context.MODE_PRIVATE).getString(KEY,null);
        return provided!=null && expected!=null &&
            MessageDigest.isEqual(provided.getBytes(StandardCharsets.UTF_8),expected.getBytes(StandardCharsets.UTF_8));
    }
}
