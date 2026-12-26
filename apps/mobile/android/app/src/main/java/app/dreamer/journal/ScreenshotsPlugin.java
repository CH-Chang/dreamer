package app.dreamer.journal;

import android.app.Activity;
import android.content.Context;
import android.view.WindowManager;
import android.webkit.WebView;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.WebViewListener;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Screenshots")
public class ScreenshotsPlugin extends Plugin {

    private static final String BLOCKED = "blocked";

    private boolean covered;

    // Posted because the bridge replaces its listeners after loading the plugins.
    @Override
    public void load() {
        bridge.executeOnMainThread(() ->
            bridge.addWebViewListener(
                new WebViewListener() {
                    @Override
                    public void onPageCommitVisible(WebView view, String url) {
                        setCovered(false);
                    }
                }
            )
        );
    }

    @PluginMethod
    public void read(PluginCall call) {
        call.resolve(new JSObject().put(BLOCKED, isBlocked(getActivity())));
    }

    @PluginMethod
    public void block(PluginCall call) {
        Boolean blocked = call.getBoolean(BLOCKED);
        if (blocked == null) {
            call.reject("Missing blocked");
            return;
        }
        getActivity().getPreferences(Context.MODE_PRIVATE).edit().putBoolean(BLOCKED, blocked).apply();
        bridge.executeOnMainThread(() -> {
            setCovered(covered);
            call.resolve();
        });
    }

    @PluginMethod
    public void cover(PluginCall call) {
        bridge.executeOnMainThread(() -> {
            setCovered(true);
            call.resolve();
        });
    }

    @PluginMethod
    public void uncover(PluginCall call) {
        bridge.executeOnMainThread(() -> {
            setCovered(false);
            call.resolve();
        });
    }

    static void apply(Activity activity, boolean covered) {
        int flag = WindowManager.LayoutParams.FLAG_SECURE;
        activity.getWindow().setFlags(covered || isBlocked(activity) ? flag : 0, flag);
    }

    private void setCovered(boolean covered) {
        this.covered = covered;
        apply(getActivity(), covered);
    }

    private static boolean isBlocked(Activity activity) {
        return activity.getPreferences(Context.MODE_PRIVATE).getBoolean(BLOCKED, false);
    }
}
