package app.ava.english;

import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;

import androidx.core.content.FileProvider;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;

/**
 * In-app update: downloads the new APK into the app's own cache and opens Android's
 * "Update this app?" screen. Android checks that the new APK is signed with the same key,
 * so only a real Ava update can be installed over this app. Progress stays.
 */
@CapacitorPlugin(name = "AvaUpdate")
public class AvaUpdatePlugin extends Plugin {
    private static final String HOST = "https://github.com/Hasnain-Tariq-Siddique/ava-english/releases/download/";

    private File apkFile() {
        File dir = new File(getContext().getCacheDir(), "update");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "Ava-English.apk");
    }

    private boolean canInstall() {
        return Build.VERSION.SDK_INT < Build.VERSION_CODES.O || getContext().getPackageManager().canRequestPackageInstalls();
    }

    private void openInstaller(File f) {
        Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", f);
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, "application/vnd.android.package-archive");
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
    }

    private void askPermission() {
        Intent i = new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getContext().getPackageName()));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
    }

    /** Downloads the APK (only from Ava's own release page), then opens the installer. */
    @PluginMethod
    public void install(PluginCall call) {
        final String url = call.getString("url", "");
        final boolean reuse = Boolean.TRUE.equals(call.getBoolean("reuse", false));
        if (url == null || !url.startsWith(HOST)) { call.reject("Not an Ava update link"); return; }
        new Thread(() -> {
            try {
                File f = apkFile();
                if (!(reuse && f.exists() && f.length() > 1_000_000)) {
                    HttpURLConnection c = null;
                    String at = url;
                    for (int hop = 0; hop < 6; hop++) {           // GitHub sends the file from another host
                        c = (HttpURLConnection) new URL(at).openConnection();
                        c.setInstanceFollowRedirects(false);
                        c.setConnectTimeout(20000);
                        c.setReadTimeout(30000);
                        int code = c.getResponseCode();
                        if (code >= 300 && code < 400) {
                            String next = c.getHeaderField("Location");
                            c.disconnect();
                            if (next == null || !next.startsWith("https://")) throw new Exception("bad redirect");
                            at = next;
                            continue;
                        }
                        if (code != 200) throw new Exception("HTTP " + code);
                        break;
                    }
                    long total = c.getContentLengthLong();
                    File part = new File(f.getPath() + ".part");
                    try (InputStream in = c.getInputStream(); OutputStream out = new FileOutputStream(part)) {
                        byte[] buf = new byte[65536];
                        long done = 0; int last = -1, n;
                        while ((n = in.read(buf)) > 0) {
                            out.write(buf, 0, n);
                            done += n;
                            int pct = total > 0 ? (int) (done * 100 / total) : -1;
                            if (pct != last) {
                                last = pct;
                                JSObject p = new JSObject();
                                p.put("pct", pct);
                                notifyListeners("progress", p);
                            }
                        }
                    }
                    c.disconnect();
                    if (part.length() < 1_000_000) throw new Exception("download too small");
                    if (f.exists()) f.delete();
                    if (!part.renameTo(f)) throw new Exception("could not save");
                }
                JSObject r = new JSObject();
                if (!canInstall()) {
                    askPermission();
                    r.put("needsPermission", true);
                } else {
                    openInstaller(f);
                    r.put("opened", true);
                }
                call.resolve(r);
            } catch (Exception e) {
                call.reject("Download failed. Check your internet and try again.");
            }
        }).start();
    }

    /** Opens a link in the phone's browser (fallback download). */
    @PluginMethod
    public void openUrl(PluginCall call) {
        String url = call.getString("url", "");
        if (url == null || !url.startsWith("https://")) { call.reject("bad link"); return; }
        Intent i = new Intent(Intent.ACTION_VIEW, Uri.parse(url));
        i.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        getContext().startActivity(i);
        call.resolve();
    }
}
