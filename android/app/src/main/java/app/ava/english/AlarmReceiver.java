package app.ava.english;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/** Rings at the alarm time, and plans the alarm again after a restart, an app update or a clock change. */
public class AlarmReceiver extends BroadcastReceiver {
    @Override
    public void onReceive(Context c, Intent i) {
        if (AvaAlarm.FIRE.equals(i.getAction())) AvaAlarm.onFire(c, i.getBooleanExtra(AvaAlarm.TEST, false));
        else AvaAlarm.schedule(c);
    }
}
