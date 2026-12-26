package app.dreamer.journal;

import android.app.UiModeManager;
import android.os.Build;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "Appearance")
public class AppearancePlugin extends Plugin {

    // The system keeps the mode, so the next start screen has it before the page loads.
    @PluginMethod
    public void choose(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            int mode = switch (call.getString("choice", "system")) {
                case "light" -> UiModeManager.MODE_NIGHT_NO;
                case "dark" -> UiModeManager.MODE_NIGHT_YES;
                default -> UiModeManager.MODE_NIGHT_AUTO;
            };
            getContext().getSystemService(UiModeManager.class).setApplicationNightMode(mode);
        }
        call.resolve();
    }
}
