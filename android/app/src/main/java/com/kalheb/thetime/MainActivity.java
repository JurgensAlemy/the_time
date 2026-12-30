package com.kalheb.thetime;

import android.os.Bundle;
import android.content.Intent;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private String widgetTarget;
    private long widgetVoiceAt;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(TheTimeWidgetPlugin.class);
        registerPlugin(BackupFilesPlugin.class);
        registerPlugin(JKEnginePlugin.class);
        registerPlugin(JKVoicePlugin.class);
        captureWidgetTarget(getIntent());
        registerPlugin(TheTimeBrandPlugin.class);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    @Override
    protected void onNewIntent(Intent intent) {
        captureWidgetTarget(intent);
        super.onNewIntent(intent);
        setIntent(intent);
    }

    private synchronized void captureWidgetTarget(Intent intent) {
        if (intent == null)
            return;
        String target = intent.getStringExtra("widgetTarget");
        if ("home".equals(target) || "create".equals(target) || "calendar".equals(target) || "voice".equals(target)) {
            widgetTarget = "voice".equals(target)&&JKWidgetVoiceGate.valid(this,intent) ? "voice-mic" : target;
            widgetVoiceAt = android.os.SystemClock.elapsedRealtime();
            intent.removeExtra("widgetTarget");
        }
    }

    public synchronized String consumeWidgetTarget() {
        String target = widgetTarget;
        widgetTarget = null;
        if("voice-mic".equals(target)&&android.os.SystemClock.elapsedRealtime()-widgetVoiceAt>30000)return "voice";
        return target;
    }
}
