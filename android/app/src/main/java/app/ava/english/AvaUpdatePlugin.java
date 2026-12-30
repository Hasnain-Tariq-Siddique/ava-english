package app.ava.english;

import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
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
import java.util.Arrays;

/**
 * In-app update: downloads the new APK into the app's own cache and opens Android's
 * "Update this app?" screen. Android checks that the new APK is signed with the same key,
 * so only a real Ava update can be installed over this app. Progress stays.
 */
@CapacitorPlugin(name = "AvaUpdate")
public class AvaUpdatePlugin extends Plugin {
    private static final String HOST = "https://github.com/Hasnain-Tariq-Siddique/ava-english-app/releases/download/";

    private static final long MAX_APK = 80_000_000L;

    private File apkFile() {
        File dir = new File(getContext().getCacheDir(), "update");
        if (!dir.exists()) dir.mkdirs();
        return new File(dir, "Ava-English.apk");
    }

    /** GitHub answers from github.com and then from its own download hosts; nothing else is followed. */
    private static boolean trustedHost(String u) {
        try {
            URL x = new URL(u);
            String h = x.getHost().toLowerCase();
            return "https".equals(x.getProtocol()) && (h.equals("github.com") || h.endsWith(".githubusercontent.com"));
        } catch (Exception e) { return false; }
    }

    @SuppressWarnings("deprecation")
    private Signature[] signatures(PackageInfo p) {
        if (p == null) return null;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) return p.signingInfo == null ? null : p.signingInfo.getApkContentsSigners();
        return p.signatures;
    }

    /** The downloaded file must be Ava itself, signed with the same key as the app on this phone. */
    @SuppressWarnings("deprecation")
    private boolean sameApp(File apk) {
        try {
            PackageManager pm = getContext().getPackageManager();
            int flags = Build.VERSION.SDK_INT >= Build.VERSION_CODES.P ? PackageManager.GET_SIGNING_CERTIFICATES : PackageManager.GET_SIGNATURES;
            PackageInfo got = pm.getPackageArchiveInfo(apk.getPath(), flags);
            PackageInfo mine = pm.getPackageInfo(getContext().getPackageName(), flags);
            if (got == null || !getContext().getPackageName().equals(got.packageName)) return false;
            Signature[] a = signatures(got), b = signatures(mine);
            if ((a == null || a.length == 0) && Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {   // some phones read old style signatures from a file
                PackageInfo old = pm.getPackageArchiveInfo(apk.getPath(), PackageManager.GET_SIGNATURES);
                a = old == null ? null : old.signatures;
                PackageInfo mineOld = pm.getPackageInfo(getContext().getPackageName(), PackageManager.GET_SIGNATURES);
                b = mineOld == null ? null : mineOld.signatures;
            }
            if (a == null || b == null || a.length == 0) return false;
            Arrays.sort(a, (x, y) -> x.toCharsString().compareTo(y.toCharsString()));
            Arrays.sort(b, (x, y) -> x.toCharsString().compareTo(y.toCharsString()));
            return Arrays.equals(a, b);
        } catch (Exception e) { return false; }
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
                if (!(reuse && f.exists() && f.length() > 1_000_000 && sameApp(f))) {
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
                            if (!trustedHost(next)) throw new Exception("bad redirect");   // only GitHub's own download hosts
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
                            if (done > MAX_APK) throw new Exception("too large");   // a real Ava is about 5 MB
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
                    if (!sameApp(part)) { part.delete(); throw new Exception("not a real Ava update"); }   // same app, same signing key, or it is thrown away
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
