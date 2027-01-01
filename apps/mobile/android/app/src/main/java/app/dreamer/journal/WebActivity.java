package app.dreamer.journal;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class WebActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(AppearancePlugin.class);
        registerPlugin(DeviceSessionPlugin.class);
        registerPlugin(GoogleAccessPlugin.class);
        registerPlugin(InterfacePlugin.class);
        registerPlugin(PasskeysPlugin.class);
        registerPlugin(ScreenshotsPlugin.class);
        registerPlugin(SpeechPlugin.class);
        ScreenshotsPlugin.apply(this, false);
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }

    // Without this, a video keeps playing its sound in the background.
    @Override
    public void onStop() {
        getBridge().getWebView().onPause();
        super.onStop();
    }

    @Override
    public void onStart() {
        super.onStart();
        getBridge().getWebView().onResume();
    }
}
