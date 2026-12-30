package app.ava.english;

import android.os.Build;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AvaSecurePlugin.class);   // the key vault and the private screen
        registerPlugin(AvaUpdatePlugin.class);   // in-app update: download the new APK and open the installer
        registerPlugin(AvaAlarmPlugin.class);    // the practice alarm that rings
        registerPlugin(AvaScreenPlugin.class);   // bar colours that match Ava
        registerPlugin(AvaVoicePlugin.class);    // Ava's voice, loaded once
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
        if (Build.VERSION.SDK_INT >= 31) getWindow().setHideOverlayWindows(true);   // no other app can cover the PIN or key fields
    }

    @Override public void onResume() { super.onResume(); AvaAlarm.appOpen = true; }
    @Override public void onPause() { AvaAlarm.appOpen = false; super.onPause(); }
}
