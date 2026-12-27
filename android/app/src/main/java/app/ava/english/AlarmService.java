package app.ava.english;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.media.AudioAttributes;
import android.media.AudioManager;
import android.media.MediaPlayer;
import android.media.RingtoneManager;
import android.media.ToneGenerator;
import android.net.Uri;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.util.Log;

import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;

/** The ringing itself: sound, vibration and the full screen page, also when the phone is locked or silent. */
public class AlarmService extends Service {
    static final String RING = "ring", SNOOZE = "snooze", SHOW = "show";
    private static final String CHANNEL = "ava_alarm", CHANNEL_MISSED = "ava_alarm_missed", TAG = "AvaAlarm";
    private static final int ID = 7001, ID_MISSED = 7002;
    private static final long RING_MS = 3 * 60_000L;

    static volatile AlarmService current;   // not null while it rings
    boolean test;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private MediaPlayer player;
    private ToneGenerator beep;
    private Vibrator vibrator;
    private PowerManager.WakeLock wake;
    private int oldVolume = -1, ticks = 0;

    @Override public IBinder onBind(Intent i) { return null; }

    @Override
    public int onStartCommand(Intent i, int flags, int id) {
        String a = i == null ? null : i.getAction();
        if (RING.equals(a)) {
            stopSound();
            test = i.getBooleanExtra(AvaAlarm.TEST, false);
            current = this;
            ServiceCompat.startForeground(this, ID, notification(), Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_MEDIA_PLAYBACK : 0);
            getSystemService(NotificationManager.class).cancel(ID_MISSED);
            startSound();
            // Ava herself is on the screen (a test): open the alarm page directly
            if (AvaAlarm.appOpen) startActivity(new Intent(this, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } else if (current == null) {
            stopSelf();
        } else if (SNOOZE.equals(a)) {
            snooze();
        } else if (SHOW.equals(a)) {
            getSystemService(NotificationManager.class).notify(ID, notification());   // swiped away while it rings: put it back
        }
        return START_NOT_STICKY;
    }

    // ---- what the learner can choose
    void snooze() { if (!test) AvaAlarm.snooze(this); finish(); }
    void start() { if (!test) AvaAlarm.started(this); finish(); }
    void skip() { if (!test) AvaAlarm.skipToday(this); finish(); }
    private void timeUp() {
        if (!test && !AvaAlarm.missed(this)) missedNote();
        finish();
    }
    private void finish() {
        current = null;
        stopSound();
        AlarmActivity.close();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }
    @Override public void onDestroy() { current = null; stopSound(); super.onDestroy(); }

    // ---- notification: opens the alarm page over the lock screen
    private Notification notification() {
        NotificationChannel ch = new NotificationChannel(CHANNEL, "Practice alarm", NotificationManager.IMPORTANCE_HIGH);
        ch.setSound(null, null);   // the service plays the sound itself
        ch.enableVibration(false);
        ch.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
        getSystemService(NotificationManager.class).createNotificationChannel(ch);
        int f = PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE;
        PendingIntent page = PendingIntent.getActivity(this, 10, new Intent(this, AlarmActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), f);
        NotificationCompat.Builder b = new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_ava)
            .setContentTitle(test ? "Test alarm" : title(this)).setContentText(test ? "Your practice alarm works. Tap to stop it." : body(this))
            .setCategory(NotificationCompat.CATEGORY_ALARM).setPriority(NotificationCompat.PRIORITY_MAX)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC).setOngoing(true).setAutoCancel(false)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setContentIntent(page).setFullScreenIntent(page, true)
            .setDeleteIntent(PendingIntent.getService(this, 12, new Intent(this, AlarmService.class).setAction(SHOW), f))
            .addAction(0, "Open", page);
        if (!test && AvaAlarm.canSnooze(this))
            b.addAction(0, "Snooze 10 minutes", PendingIntent.getService(this, 11, new Intent(this, AlarmService.class).setAction(SNOOZE), f));
        return b.build();
    }
    static String title(Context c) { return AvaAlarm.prefs(c).getString("title", "Time to practise"); }
    static String body(Context c) { return AvaAlarm.prefs(c).getString("body", "Speak with Ava for five minutes."); }

    private void missedNote() {
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(CHANNEL_MISSED, "Missed practice", NotificationManager.IMPORTANCE_DEFAULT));
        PendingIntent open = PendingIntent.getActivity(this, 13, new Intent(this, MainActivity.class), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        nm.notify(ID_MISSED, new NotificationCompat.Builder(this, CHANNEL_MISSED).setSmallIcon(R.drawable.ic_stat_ava)
            .setContentTitle("You missed your practice").setContentText("There is still time. Tap to talk with Ava.")
            .setContentIntent(open).setAutoCancel(true).build());
    }

    // ---- sound: the phone's own alarm tone on the alarm channel, so silent mode does not hide it
    private void startSound() {
        wake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ava:alarm");
        wake.acquire(RING_MS + 10_000);
        AudioManager am = getSystemService(AudioManager.class);
        try {   // an alarm volume set very low would not be heard: at least 70 percent while it rings, then back as it was
            int max = am.getStreamMaxVolume(AudioManager.STREAM_ALARM), now = am.getStreamVolume(AudioManager.STREAM_ALARM), want = (int) Math.ceil(max * 0.7);
            if (now < want) { am.setStreamVolume(AudioManager.STREAM_ALARM, want, 0); oldVolume = now; }
        } catch (Exception e) { oldVolume = -1; }
        AudioAttributes attr = new AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_ALARM).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build();
        Uri[] tones = { RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_ALARM), Settings.System.DEFAULT_ALARM_ALERT_URI,
            RingtoneManager.getActualDefaultRingtoneUri(this, RingtoneManager.TYPE_RINGTONE), Settings.System.DEFAULT_NOTIFICATION_URI };
        for (Uri u : tones) {
            if (u == null) continue;
            MediaPlayer m = new MediaPlayer();
            try {
                m.setAudioAttributes(attr);
                m.setDataSource(this, u);
                m.setLooping(true);
                m.setVolume(0.3f, 0.3f);
                m.prepare();
                m.start();
                player = m;
                break;
            } catch (Exception e) { m.release(); }   // a tone that cannot be opened: try the next one
        }
        if (player == null) {
            try { beep = new ToneGenerator(AudioManager.STREAM_ALARM, 100); } catch (Exception e) { beep = null; }
        }
        Log.i(TAG, "ringing, tone " + (player != null) + ", beep " + (beep != null) + ", test " + test);
        vibrator = getSystemService(Vibrator.class);
        if (vibrator != null && vibrator.hasVibrator()) vibrator.vibrate(VibrationEffect.createWaveform(new long[]{ 0, 700, 500 }, 0), attr);
        ticks = 0;
        handler.post(tick);
        handler.postDelayed(this::timeUp, RING_MS);
    }

    private final Runnable tick = new Runnable() {   // starts soft, full after 10 seconds; quiet during a phone call
        @Override public void run() {
            ticks++;
            int mode = getSystemService(AudioManager.class).getMode();
            boolean call = mode == AudioManager.MODE_IN_CALL || mode == AudioManager.MODE_IN_COMMUNICATION;
            float v = call ? 0f : Math.min(1f, 0.3f + ticks * 0.07f);
            try {
                if (player != null) player.setVolume(v, v);
                else if (beep != null && !call) beep.startTone(ToneGenerator.TONE_CDMA_ALERT_CALL_GUARD, 700);
            } catch (Exception e) { /* already stopped */ }
            handler.postDelayed(this, 1000);
        }
    };

    private void stopSound() {
        handler.removeCallbacksAndMessages(null);
        if (player != null) {
            try { player.stop(); } catch (Exception e) { /* not playing */ }
            player.release(); player = null;
        }
        if (beep != null) { beep.release(); beep = null; }
        if (vibrator != null) { vibrator.cancel(); vibrator = null; }
        if (oldVolume >= 0) {
            try { getSystemService(AudioManager.class).setStreamVolume(AudioManager.STREAM_ALARM, oldVolume, 0); } catch (Exception e) { /* not allowed now */ }
            oldVolume = -1;
        }
        if (wake != null) { if (wake.isHeld()) wake.release(); wake = null; }
    }
}
