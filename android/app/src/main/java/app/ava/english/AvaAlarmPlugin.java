package app.ava.english;

import android.app.NotificationManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The practice alarm for the web side: set it, try it, and know when Start was tapped. */
@CapacitorPlugin(name = "AvaAlarm")
public class AvaAlarmPlugin extends Plugin {
    @PluginMethod
    public void set(PluginCall call) {
        int hour = call.getInt("hour", 20), minute = call.getInt("minute", 0), days = call.getInt("days", 127);
        if (hour < 0 || hour > 23 || minute < 0 || minute > 59) { call.reject("bad time"); return; }
        long next = AvaAlarm.configure(getContext(), call.getBoolean("on", false), hour, minute, days & 127,
            call.getString("title", "Time to practise"), call.getString("body", ""), call.getBoolean("done", false));
        JSObject r = new JSObject();
        r.put("next", next);
        r.put("fullScreen", fullScreen());
        call.resolve(r);
    }

    private boolean fullScreen() {
        return Build.VERSION.SDK_INT < 34 || getContext().getSystemService(NotificationManager.class).canUseFullScreenIntent();
    }

    @PluginMethod
    public void test(PluginCall call) {
        AvaAlarm.test(getContext(), Math.max(3, Math.min(60, call.getInt("seconds", 10))));
        call.resolve();
    }

    @PluginMethod
    public void takeStart(PluginCall call) {
        JSObject r = new JSObject();
        r.put("go", AvaAlarm.takeStart(getContext()));
        call.resolve(r);
    }

    /** Android's page where Ava may show the alarm over the lock screen. */
    @PluginMethod
    public void fullScreenSettings(PluginCall call) {
        try {
            if (Build.VERSION.SDK_INT >= 34)
                getActivity().startActivity(new Intent(Settings.ACTION_MANAGE_APP_USE_FULL_SCREEN_INTENT, Uri.parse("package:" + getContext().getPackageName())));
            call.resolve();
        } catch (Exception e) { call.reject("Could not open settings"); }
    }
}
