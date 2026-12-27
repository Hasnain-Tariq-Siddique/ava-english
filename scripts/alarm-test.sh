#!/usr/bin/env bash
# Practice alarm on an emulator: Ava is closed and the screen is off. Used by .github/workflows/alarm-test.yml
P=app.ava.english
APK=android/app/build/outputs/apk/debug/app-debug.apk
mkdir -p shots
fail=0
ok() { echo "PASS $1"; }
no() { echo "FAIL $1"; fail=1; }
has() { if echo "$2" | grep -qE "$3"; then ok "$1"; else no "$1"; fi; }
shot() { adb exec-out screencap -p > "shots/$1.png"; }
prefs() { adb shell run-as $P cat shared_prefs/ava_alarm.xml; }
ringing() { adb shell dumpsys activity services $P | grep -E "AlarmService|isForeground"; }
tap() {   # tap a button by its text
  adb shell uiautomator dump /sdcard/u.xml > /dev/null 2>&1
  local b; b=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -i "text=\"$1\"" | grep -oE 'bounds="\[[0-9]+,[0-9]+\]\[[0-9]+,[0-9]+\]"' | head -1 | grep -oE '[0-9]+' | tr '\n' ' ')
  [ -z "$b" ] && { echo "button not found: $1"; return 1; }
  set -- $b; adb shell input tap $((($1 + $3) / 2)) $((($2 + $4) / 2)); sleep 2
}
# write the alarm for N seconds from now, then update the app: the update receiver must plan it with Ava closed
arm() {
  # closed like a learner closes it; "force stop" would also switch off every alarm until Ava is opened again (Android rule)
  adb shell input keyevent KEYCODE_HOME; sleep 2; adb shell am kill $P; sleep 1
  local at=$(( ($(adb shell date +%s | tr -d '\r') + $1) * 1000 ))
  printf '<?xml version="1.0" encoding="utf-8"?>\n<map><boolean name="on" value="true" /><int name="hour" value="7" /><int name="minute" value="0" /><int name="days" value="127" /><string name="title">Ali, time to practise</string><string name="body">Keep your 4 day streak. Speak with Ava for five minutes.</string><long name="pending" value="%s" /><int name="rings" value="%s" /><string name="ringDay">2026-01-01</string></map>\n' "$at" "${2:-0}" > a.xml
  adb push a.xml /data/local/tmp/a.xml > /dev/null
  adb shell "run-as $P mkdir -p shared_prefs; cat /data/local/tmp/a.xml | run-as $P sh -c 'cat > shared_prefs/ava_alarm.xml'"
  adb install -r "$APK" | tail -1; sleep 3
  echo "now $(adb shell date +%s) pid $(adb shell pidof $P)"; prefs | grep -E "pending|rings"; adb shell dumpsys alarm | grep -E "$P" | head -5
}

adb install -r "$APK"
adb shell pm grant $P android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell pm grant $P android.permission.RECORD_AUDIO
adb shell am start -W -n $P/.MainActivity > /dev/null; sleep 8; shot 0-app
if adb logcat -d | grep -E "FATAL EXCEPTION" -A8 | grep $P; then no "app opens"; else ok "app opens"; fi
adb shell cmd uimode night no > /dev/null 2>&1   # phone in light mode: Ava's bars must still be dark
adb shell cmd notification set_dnd off > /dev/null 2>&1; adb shell cmd audio set-ringer-mode SILENT > /dev/null 2>&1
adb shell cmd media_session volume --stream 4 --set 1 > /dev/null 2>&1   # alarm volume very low

echo "== 1 locked, Ava closed"
adb shell input keyevent KEYCODE_HOME
arm 90   # an old, slow emulator tells Ava about the update late
for k in $(seq 1 45); do adb shell dumpsys alarm | grep -q $P/ && break; sleep 1; done
has "planned as a clock alarm after an app update" "$(adb shell dumpsys alarm | grep -A3 -i 'alarm clock')$(adb shell dumpsys alarm)" "$P"
adb shell input keyevent KEYCODE_SLEEP; sleep 2
adb logcat -c
sleep 95
has "service rings in the foreground" "$(ringing)" "isForeground=true"
has "a tone plays" "$(adb logcat -d -s AvaAlarm)" "tone true|beep true"
has "alarm audio is active" "$(adb shell dumpsys audio | grep -iE 'usage=USAGE_ALARM' | grep -iE 'state:started')" "started"
has "screen is on" "$(adb shell dumpsys power | grep -E 'mWakefulness=')" "Awake"
has "alarm page is on top" "$(adb shell dumpsys activity activities | grep -iE 'ResumedActivity')" "AlarmActivity"
shot 1-ringing
adb shell input keyevent KEYCODE_BACK; sleep 1
has "back does not stop it" "$(ringing)" "isForeground=true"
tap "Snooze 10 minutes" || fail=1
if ringing | grep -q isForeground=true; then no "snooze stops the sound"; else ok "snooze stops the sound"; fi
has "snooze is counted" "$(prefs)" 'name="snoozes" value="1"'

echo "== 2 start practice opens a talk in Ava"
arm 25; adb shell input keyevent KEYCODE_SLEEP; sleep 32; shot 2-ringing
tap "Start practice" || fail=1
sleep 4; adb shell wm dismiss-keyguard; sleep 6; shot 3-started
if ringing | grep -q isForeground=true; then no "start stops the sound"; else ok "start stops the sound"; fi
has "Ava is open" "$(adb shell dumpsys activity activities | grep -iE 'ResumedActivity')" "MainActivity"
has "a second ring is planned" "$(prefs)" 'name="pending" value="[1-9]'

echo "== 3 skip needs two taps"
adb shell input keyevent KEYCODE_HOME
arm 25; adb shell input keyevent KEYCODE_SLEEP; sleep 32
tap "Skip today" || fail=1
has "one tap does not skip" "$(ringing)" "isForeground=true"
tap "Tap again to skip today" || fail=1
if ringing | grep -q isForeground=true; then no "second tap skips"; else ok "second tap skips"; fi

echo "== 4 nobody answers the last ring"
arm 25 4; adb shell input keyevent KEYCODE_SLEEP; sleep 32
has "rings" "$(ringing)" "isForeground=true"
sleep 185
if ringing | grep -q isForeground=true; then no "stops after 3 minutes"; else ok "stops after 3 minutes"; fi
has "missed practice notification" "$(adb shell dumpsys notification --noredact)" "You missed your practice"

echo "== crashes"
if adb logcat -d | grep -E "FATAL EXCEPTION" -A12 | grep -B2 -A10 $P; then no "no crash"; else ok "no crash"; fi
adb logcat -d | grep -iE "AvaAlarm|hardening|full.?screen" | tail -20
exit $fail
