package app.ava.english;

import android.view.View;
import android.view.Window;

import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/** The phone's top and bottom bars follow Ava's own look (Night or Light), not the phone's light or dark mode. */
@CapacitorPlugin(name = "AvaScreen")
public class AvaScreenPlugin extends Plugin {
    @PluginMethod
    public void bars(PluginCall call) {
        final boolean dark = call.getBoolean("dark", true);
        getActivity().runOnUiThread(() -> {
            Window w = getActivity().getWindow();
            View decor = w.getDecorView();
            decor.setBackgroundColor(dark ? 0xFF0B1028 : 0xFFF6F7FA);   // same as --bg in app.css
            WindowInsetsControllerCompat c = WindowCompat.getInsetsController(w, decor);
            c.setAppearanceLightStatusBars(!dark);
            c.setAppearanceLightNavigationBars(!dark);
            call.resolve();
        });
    }
}
