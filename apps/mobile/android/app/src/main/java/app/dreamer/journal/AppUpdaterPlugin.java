package app.dreamer.journal;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.net.Uri;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URI;
import java.net.URL;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.RejectedExecutionException;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AppUpdater")
public class AppUpdaterPlugin extends Plugin {

    private static final String APK_NAME = "update.apk";
    private static final String PART_NAME = "update.apk.part";
    private static final String APK_MIME = "application/vnd.android.package-archive";
    private static final String RELEASE_PREFIX = "/CH-Chang/dreamer/releases/download/";
    private static final int MAX_REDIRECTS = 5;
    private static final int BUFFER_SIZE = 16384;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean();

    @PluginMethod
    public void download(PluginCall call) {
        String url = call.getString("url");
        if (url == null || url.isEmpty()) {
            call.reject("Missing URL");
            return;
        }
        if (!downloading.compareAndSet(false, true)) {
            call.reject("Already downloading", "already_downloading");
            return;
        }
        try {
            executor.execute(() -> {
                File part = new File(getContext().getCacheDir(), PART_NAME);
                File apk = new File(getContext().getCacheDir(), APK_NAME);
                try {
                    if (part.exists()) part.delete();
                    if (apk.exists()) apk.delete();
                    fetch(url, part);
                    if (!part.renameTo(apk)) throw new IOException("Cannot finalize APK");
                    notifyListeners("progress", new JSObject().put("progress", 100));
                    call.resolve();
                } catch (Exception error) {
                    part.delete();
                    call.reject(error.getMessage(), "download_failed", error);
                } finally {
                    downloading.set(false);
                }
            });
        } catch (RejectedExecutionException error) {
            downloading.set(false);
            call.reject("Updater unavailable", "download_failed", error);
        }
    }

    @PluginMethod
    public void canInstall(PluginCall call) {
        call.resolve(new JSObject().put("allowed", getContext().getPackageManager().canRequestPackageInstalls()));
    }

    @PluginMethod
    public void openInstallSettings(PluginCall call) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("No active screen", "unavailable");
            return;
        }
        try {
            Uri app = Uri.fromParts("package", getContext().getPackageName(), null);
            activity.startActivity(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, app));
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject(error.getMessage(), "unavailable", error);
        }
    }

    @PluginMethod
    public void install(PluginCall call) {
        File apk = new File(getContext().getCacheDir(), APK_NAME);
        if (!apk.exists()) {
            call.reject("Update file missing", "file_missing");
            return;
        }
        if (!getContext().getPackageManager().canRequestPackageInstalls()) {
            call.reject("Install permission required", "permission_required");
            return;
        }
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("No active screen", "unavailable");
            return;
        }
        try {
            Uri uri = FileProvider.getUriForFile(getContext(), getContext().getPackageName() + ".fileprovider", apk);
            Intent intent = new Intent(Intent.ACTION_VIEW)
                .setDataAndType(uri, APK_MIME)
                .addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
            activity.startActivity(intent);
            call.resolve();
        } catch (ActivityNotFoundException error) {
            call.reject(error.getMessage(), "unavailable", error);
        }
    }

    @PluginMethod
    public void cleanup(PluginCall call) {
        if (!downloading.get()) {
            new File(getContext().getCacheDir(), PART_NAME).delete();
            new File(getContext().getCacheDir(), APK_NAME).delete();
        }
        call.resolve();
    }

    @Override
    protected void handleOnDestroy() {
        executor.shutdownNow();
    }

    private void fetch(String startUrl, File target) throws IOException {
        HttpURLConnection connection = open(startUrl);
        try {
            long total = connection.getContentLengthLong();
            long written = 0;
            int lastPercent = -1;
            try (InputStream in = new BufferedInputStream(connection.getInputStream()); FileOutputStream out = new FileOutputStream(target)) {
                byte[] buffer = new byte[BUFFER_SIZE];
                int read;
                while ((read = in.read(buffer)) != -1) {
                    if (Thread.currentThread().isInterrupted()) throw new IOException("Cancelled");
                    out.write(buffer, 0, read);
                    written += read;
                    if (total > 0) {
                        int percent = (int) Math.min(99, (written * 100) / total);
                        if (percent != lastPercent) {
                            lastPercent = percent;
                            notifyListeners("progress", new JSObject().put("progress", percent));
                        }
                    }
                }
            }
            if (written == 0) throw new IOException("Empty download");
            if (total > 0 && written != total) throw new IOException("Incomplete download");
        } finally {
            connection.disconnect();
        }
    }

    private static HttpURLConnection open(String startUrl) throws IOException {
        String current = startUrl;
        for (int hops = 0; hops <= MAX_REDIRECTS; hops++) {
            URL url = URI.create(current).toURL();
            if (!isAllowed(url)) throw new IOException("Disallowed URL");
            HttpURLConnection connection = (HttpURLConnection) url.openConnection();
            connection.setInstanceFollowRedirects(false);
            connection.setConnectTimeout(15000);
            connection.setReadTimeout(30000);
            int code = connection.getResponseCode();
            if (code == HttpURLConnection.HTTP_OK) return connection;
            if (isRedirect(code)) {
                String location = connection.getHeaderField("Location");
                connection.disconnect();
                if (location == null || location.isEmpty()) throw new IOException("Missing redirect location");
                current = URI.create(current).resolve(location).toString();
                continue;
            }
            connection.disconnect();
            throw new IOException("HTTP " + code);
        }
        throw new IOException("Too many redirects");
    }

    private static boolean isRedirect(int code) {
        return code == 301 || code == 302 || code == 303 || code == 307 || code == 308;
    }

    private static boolean isAllowed(URL url) {
        if (!"https".equalsIgnoreCase(url.getProtocol())) return false;
        String host = url.getHost().toLowerCase(Locale.ROOT);
        if (host.endsWith(".githubusercontent.com")) return true;
        return host.equals("github.com") && url.getPath().startsWith(RELEASE_PREFIX);
    }
}
