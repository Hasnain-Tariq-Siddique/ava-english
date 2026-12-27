package app.ava.english;

import static org.junit.Assert.assertEquals;

import java.util.Calendar;
import java.util.TimeZone;
import org.junit.Test;

public class AlarmPlanTest {
    private final TimeZone pk = TimeZone.getTimeZone("Asia/Karachi");

    private long at(int d, int h, int m) {   // December 2026: the 27th is a Sunday
        Calendar c = Calendar.getInstance(pk);
        c.clear();
        c.set(2026, Calendar.DECEMBER, d, h, m);
        return c.getTimeInMillis();
    }

    @Test public void laterToday() { assertEquals(at(27, 20, 0), AlarmPlan.next(at(27, 9, 0), pk, 20, 0, 127, "", "")); }
    @Test public void timePassed() { assertEquals(at(28, 20, 0), AlarmPlan.next(at(27, 20, 0), pk, 20, 0, 127, "", "")); }
    @Test public void doneToday() { assertEquals(at(28, 20, 0), AlarmPlan.next(at(27, 9, 0), pk, 20, 0, 127, "2026-12-27", "")); }
    @Test public void skippedToday() { assertEquals(at(28, 20, 0), AlarmPlan.next(at(27, 9, 0), pk, 20, 0, 127, "", "2026-12-27")); }
    @Test public void weekdaysOnly() { assertEquals(at(28, 7, 30), AlarmPlan.next(at(27, 1, 0), pk, 7, 30, 0b0111110, "", "")); }
    @Test public void oneDayAWeekDone() { assertEquals(at(34, 20, 0), AlarmPlan.next(at(27, 9, 0), pk, 20, 0, 1, "2026-12-27", "")); }
    @Test public void noDays() { assertEquals(0, AlarmPlan.next(at(27, 9, 0), pk, 20, 0, 0, "", "")); }
}
