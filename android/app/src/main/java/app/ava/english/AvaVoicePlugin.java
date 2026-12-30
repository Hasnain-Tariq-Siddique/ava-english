package app.ava.english;

import android.os.Bundle;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.speech.tts.Voice;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ConcurrentHashMap;

/**
 * Ava's voice without waiting: the voice is chosen and loaded once, not again before every sentence.
 * When anything is not right it says so, and the app uses the standard speech plugin instead.
 */
@CapacitorPlugin(name = "AvaVoice")
public class AvaVoicePlugin extends Plugin {
    private TextToSpeech tts;
    private volatile boolean ready = false;
    private String setTo = null;
    private float rate = -1;
    private int ids = 0;
    private final Map<String, PluginCall> open = new ConcurrentHashMap<>();

    @Override
    public void load() { start(); }

    private void start() {
        ready = false;
        setTo = null;
        rate = -1;
        tts = new TextToSpeech(getContext(), status -> ready = status == TextToSpeech.SUCCESS);
        tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
            @Override public void onStart(String id) { }
            @Override public void onDone(String id) { end(id, true); }
            @Override public void onStop(String id, boolean interrupted) { end(id, true); }
            @SuppressWarnings("deprecation")
            @Override public void onError(String id) { end(id, false); }
            @Override public void onError(String id, int code) { end(id, false); }
        });
    }

    private void end(String id, boolean ok) {
        PluginCall c = id == null ? null : open.remove(id);
        if (c == null) return;
        if (ok) c.resolve();
        else c.reject("Could not speak");
    }

    /** Chooses voice and speed; does nothing when they are already set. */
    private boolean use(PluginCall call) {
        if (!ready) return false;
        String lang = call.getString("lang", "en-US"), name = call.getString("name", "");
        String want = lang + "|" + name;
        if (!want.equals(setTo)) {
            setTo = null;
            if (tts.setLanguage(Locale.forLanguageTag(lang)) < TextToSpeech.LANG_AVAILABLE) return false;
            if (name != null && !name.isEmpty() && tts.getVoices() != null) {
                for (Voice v : tts.getVoices()) if (name.equals(v.getName())) { tts.setVoice(v); break; }
            }
            setTo = want;
        }
        float r = call.getFloat("rate", 1f);
        if (r != rate) { tts.setSpeechRate(r); rate = r; }
        return true;
    }

    /** Called when a talk opens, so the first sentence does not wait for the voice to load. */
    @PluginMethod
    public void prepare(PluginCall call) {
        try {
            if (use(call)) call.resolve();
            else call.reject("Voice not ready");
        } catch (Exception e) { call.reject("Voice not ready"); }
    }

    @PluginMethod
    public void speak(PluginCall call) {
        try {
            if (!use(call)) { call.reject("Voice not ready"); return; }
            String id = "ava" + (++ids);
            open.put(id, call);
            if (tts.speak(call.getString("text", ""), TextToSpeech.QUEUE_FLUSH, new Bundle(), id) != TextToSpeech.SUCCESS) {
                open.remove(id);
                tts.shutdown();
                start();   // the phone closed its speech engine: open it again for the next sentence
                call.reject("Could not speak");
            }
        } catch (Exception e) { call.reject("Could not speak"); }
    }

    @PluginMethod
    public void stop(PluginCall call) {
        try { if (ready) tts.stop(); } catch (Exception ignored) { }
        for (String id : open.keySet()) end(id, true);
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        if (tts != null) tts.shutdown();
    }
}
