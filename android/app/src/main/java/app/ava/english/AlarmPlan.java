package app.ava.english;

import java.util.Calendar;
import java.util.Locale;
import java.util.TimeZone;

/** When the practice alarm rings next. Only dates and numbers here, so it can be tested without a phone. */
final class AlarmPlan {
    private AlarmPlan() {}

    static final int MAX_RINGS = 5;      // in one day, then a missed practice notification
    static final int MAX_SNOOZES = 3;

    static String day(long at, TimeZone tz) {
        Calendar c = Calendar.getInstance(tz);
        c.setTimeInMillis(at);
        return String.format(Locale.US, "%04d-%02d-%02d", c.get(Calendar.YEAR), c.get(Calendar.MONTH) + 1, c.get(Calendar.DAY_OF_MONTH));
    }

    /**
     * The next time at hour:minute on a chosen weekday (bit 0 is Sunday), later than now.
     * A day that is already practised or skipped is left out. Returns 0 when no weekday is chosen.
     */
    static long next(long now, TimeZone tz, int hour, int minute, int days, String done, String skip) {
        for (int i = 0; i <= 14; i++) {
            Calendar c = Calendar.getInstance(tz);
            c.setTimeInMillis(now);
            c.add(Calendar.DAY_OF_MONTH, i);
            c.set(Calendar.HOUR_OF_DAY, hour);
            c.set(Calendar.MINUTE, minute);
            c.set(Calendar.SECOND, 0);
            c.set(Calendar.MILLISECOND, 0);
            long at = c.getTimeInMillis();
            if (at <= now) continue;
            if ((days & (1 << (c.get(Calendar.DAY_OF_WEEK) - 1))) == 0) continue;
            String d = day(at, tz);
            if (d.equals(done) || d.equals(skip)) continue;
            return at;
        }
        return 0;
    }
}
