package app.ava.english;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

import androidx.core.content.ContextCompat;

import java.util.TimeZone;

/**
 * The practice alarm: what is set, when it rings next, and what a snooze, a start or a skip changes.
 * Kept in the phone's own storage, so it works while Ava is closed and after a restart.
 */
final class AvaAlarm {
    private AvaAlarm() {}

    static final String FIRE = "app.ava.english.ALARM";
    static final String TEST = "test";
    static final long MIN = 60_000L;
    static volatile boolean appOpen = false;   // Ava is on the screen: never ring over a talk

    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("ava_alarm", Context.MODE_PRIVATE); }
    static String today() { return AlarmPlan.day(System.currentTimeMillis(), TimeZone.getDefault()); }

    /** Settings from the app. done: today's practice is finished. Returns the next ring time, 0 when off. */
    static long configure(Context c, boolean on, int hour, int minute, int days, String title, String body, boolean done) {
        SharedPreferences p = prefs(c);
        boolean changed = p.getBoolean("on", false) != on || p.getInt("hour", -1) != hour || p.getInt("minute", -1) != minute || p.getInt("days", 127) != days;
        SharedPreferences.Editor e = p.edit().putBoolean("on", on).putInt("hour", hour).putInt("minute", minute).putInt("days", days)
            .putString("title", title).putString("body", body).putString("done", done ? today() : "");
        if (changed || done) e.putLong("pending", 0);   // a snooze that was waiting is not needed any more
        if (changed) e.putString("skip", "");
        e.commit();
        return schedule(c);
    }

    private static PendingIntent fire(Context c, boolean test) {
        Intent i = new Intent(c, AlarmReceiver.class).setAction(FIRE).putExtra(TEST, test);
        return PendingIntent.getBroadcast(c, test ? 2 : 1, i, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void setAt(Context c, long at, PendingIntent pi) {
        AlarmManager am = c.getSystemService(AlarmManager.class);
        PendingIntent show = PendingIntent.getActivity(c, 3, new Intent(c, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        try {
            am.setAlarmClock(new AlarmManager.AlarmClockInfo(at, show), pi);   // the kind the clock app uses: on time, also while the phone sleeps
        } catch (SecurityException e) {   // exact alarms are switched off for Ava in Android settings: still try, it may come late
            am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at, pi);
        }
    }

    static long schedule(Context c) {
        SharedPreferences p = prefs(c);
        PendingIntent pi = fire(c, false);
        long now = System.currentTimeMillis(), at = 0;
        if (p.getBoolean("on", false)) {
            long pending = p.getLong("pending", 0);
            if (pending > now) at = pending;
            else if (pending > now - 30 * MIN) at = now + 2000;   // a second ring that is due just now, for example after a restart
            else {
                if (pending > 0) p.edit().putLong("pending", 0).commit();   // too old to matter
                at = AlarmPlan.next(now, TimeZone.getDefault(), p.getInt("hour", 20), p.getInt("minute", 0), p.getInt("days", 127), p.getString("done", ""), p.getString("skip", ""));
            }
        }
        if (at > 0) setAt(c, at, pi); else c.getSystemService(AlarmManager.class).cancel(pi);
        return at;
    }

    static void test(Context c, int seconds) { setAt(c, System.currentTimeMillis() + seconds * 1000L, fire(c, true)); }

    /** The alarm time has come. */
    static void onFire(Context c, boolean test) {
        if (test) { ring(c, true); return; }
        SharedPreferences p = prefs(c);
        if (!p.getBoolean("on", false)) return;
        boolean again = p.getLong("pending", 0) > 0;   // a snooze or a second ring of the same day
        String day = again ? p.getString("ringDay", today()) : today();
        int rings = again ? p.getInt("rings", 0) : 0;
        SharedPreferences.Editor e = p.edit().putLong("pending", 0).putString("ringDay", day);
        if (!again) e.putInt("snoozes", 0);
        String done = p.getString("done", ""), skip = p.getString("skip", "");
        if (done.equals(day) || done.equals(today()) || skip.equals(day)) { e.commit(); schedule(c); return; }
        if (appOpen) { e.putInt("rings", rings).putLong("pending", System.currentTimeMillis() + 5 * MIN).commit(); schedule(c); return; }
        e.putInt("rings", rings + 1).commit();
        schedule(c);   // the next day is always planned before anything can go wrong
        ring(c, false);
    }

    private static void ring(Context c, boolean test) {
        ContextCompat.startForegroundService(c, new Intent(c, AlarmService.class).setAction(AlarmService.RING).putExtra(TEST, test));
    }

    static boolean canRingAgain(Context c) { return prefs(c).getInt("rings", 0) < AlarmPlan.MAX_RINGS; }
    static boolean canSnooze(Context c) { return canRingAgain(c) && prefs(c).getInt("snoozes", 0) < AlarmPlan.MAX_SNOOZES; }

    private static void later(Context c, int minutes) {
        prefs(c).edit().putLong("pending", canRingAgain(c) ? System.currentTimeMillis() + minutes * MIN : 0).commit();
        schedule(c);
    }

    static void snooze(Context c) {
        prefs(c).edit().putInt("snoozes", prefs(c).getInt("snoozes", 0) + 1).commit();
        later(c, 10);
    }

    /** Nobody answered. Returns false when it has rung often enough today. */
    static boolean missed(Context c) { boolean more = canRingAgain(c); later(c, 5); return more; }

    /** Start was tapped: open a talk, and ring again if no practice follows. The app cancels this when today is done. */
    static void started(Context c) { prefs(c).edit().putBoolean("start", true).commit(); later(c, 10); }

    static void skipToday(Context c) {
        prefs(c).edit().putString("skip", prefs(c).getString("ringDay", today())).putLong("pending", 0).commit();
        schedule(c);
    }

    /** True once after Start was tapped on the alarm. */
    static boolean takeStart(Context c) {
        boolean go = prefs(c).getBoolean("start", false);
        if (go) prefs(c).edit().putBoolean("start", false).commit();
        return go;
    }
}
