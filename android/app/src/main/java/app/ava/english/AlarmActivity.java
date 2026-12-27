package app.ava.english;

import android.app.KeyguardManager;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.ImageView;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextClock;
import android.widget.TextView;

import androidx.activity.ComponentActivity;
import androidx.activity.EdgeToEdge;
import androidx.activity.OnBackPressedCallback;
import androidx.activity.SystemBarStyle;

import java.lang.ref.WeakReference;

/** The alarm page: shown over the lock screen while it rings. The back button does not stop the alarm. */
public class AlarmActivity extends ComponentActivity {
    private static final int SOFT = 0xFFA9B4D6;
    private static WeakReference<AlarmActivity> open = new WeakReference<>(null);
    private boolean leaving = false;

    static void close() {
        AlarmActivity a = open.get();
        if (a != null && !a.leaving) a.finishAndRemoveTask();
    }

    private int dp(float v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    private TextView text(String t, float sp, int color, boolean bold) {
        TextView v = new TextView(this);
        v.setText(t);
        v.setTextSize(sp);
        v.setTextColor(color);
        v.setGravity(Gravity.CENTER);
        if (bold) v.setTypeface(Typeface.DEFAULT_BOLD);
        return v;
    }

    private Button button(String t, int back, int color) {
        Button b = new Button(this);
        b.setText(t);
        b.setAllCaps(false);
        b.setTextSize(18);
        b.setTextColor(color);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setStateListAnimator(null);
        GradientDrawable g = new GradientDrawable();
        g.setColor(back);
        g.setCornerRadius(dp(18));
        b.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), g, null));
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = dp(12);
        b.setMinHeight(dp(60));
        b.setLayoutParams(lp);
        return b;
    }

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        EdgeToEdge.enable(this, SystemBarStyle.dark(Color.TRANSPARENT), SystemBarStyle.dark(Color.TRANSPARENT));   // light icons on the dark page
        if (Build.VERSION.SDK_INT >= 27) { setShowWhenLocked(true); setTurnScreenOn(true); }
        else getWindow().addFlags(WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        final AlarmService s = AlarmService.current;
        if (s == null) { finishAndRemoveTask(); return; }   // it stopped ringing before the page opened
        open = new WeakReference<>(this);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() { /* choose a button */ }
        });

        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        box.setGravity(Gravity.CENTER);
        box.setPadding(dp(28), dp(64), dp(28), dp(48));
        ImageView logo = new ImageView(this);
        logo.setImageResource(R.mipmap.ic_launcher);
        logo.setImportantForAccessibility(View.IMPORTANT_FOR_ACCESSIBILITY_NO);
        LinearLayout.LayoutParams ll = new LinearLayout.LayoutParams(dp(64), dp(64));
        ll.bottomMargin = dp(16);
        box.addView(logo, ll);
        TextClock clock = new TextClock(this);   // keeps running while it rings
        clock.setTextSize(60);
        clock.setTextColor(Color.WHITE);
        clock.setTypeface(Typeface.DEFAULT_BOLD);
        clock.setGravity(Gravity.CENTER);
        box.addView(clock);
        TextView title = text(s.test ? "Test alarm" : AlarmService.title(this), 26, Color.WHITE, true);
        title.setPadding(0, dp(18), 0, dp(8));
        box.addView(title);
        TextView body = text(s.test ? "Your practice alarm works. It will ring like this at your time." : AlarmService.body(this), 17, SOFT, false);
        body.setPadding(0, 0, 0, dp(28));
        box.addView(body);

        Button go = button(s.test ? "Stop the test" : "Start practice", 0xFF4F6BFF, Color.WHITE);
        go.setOnClickListener(v -> { if (s.test) s.skip(); else start(s); });
        box.addView(go);
        if (!s.test) {
            if (AvaAlarm.canSnooze(this)) {
                Button z = button("Snooze 10 minutes", 0xFF1B2550, Color.WHITE);
                z.setOnClickListener(v -> s.snooze());
                box.addView(z);
            }
            Button k = button("Skip today", Color.TRANSPARENT, SOFT);
            final boolean[] sure = { false };
            k.setOnClickListener(v -> {
                if (sure[0]) s.skip();
                else { sure[0] = true; k.setText("Tap again to skip today"); }
            });
            box.addView(k);
        }
        ScrollView sc = new ScrollView(this);
        sc.setFillViewport(true);
        sc.setBackgroundColor(0xFF0B1030);
        sc.addView(box, new ScrollView.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT));
        setContentView(sc);
    }

    /** The sound stops at once. A locked phone asks for its own unlock first, then Ava opens a talk. */
    private void start(AlarmService s) {
        leaving = true;
        s.start();
        KeyguardManager km = getSystemService(KeyguardManager.class);
        if (km != null && km.isKeyguardLocked()) {
            km.requestDismissKeyguard(this, new KeyguardManager.KeyguardDismissCallback() {
                @Override public void onDismissSucceeded() { openAva(); }
                @Override public void onDismissCancelled() { finishAndRemoveTask(); }
                @Override public void onDismissError() { openAva(); }
            });
        } else openAva();
    }

    private void openAva() {
        startActivity(new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        finishAndRemoveTask();
    }
}
