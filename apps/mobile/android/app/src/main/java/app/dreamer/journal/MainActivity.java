package app.dreamer.journal;

import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        registerPlugin(AppUpdaterPlugin.class);
        registerPlugin(AppearancePlugin.class);
        registerPlugin(GoogleAccessPlugin.class);
        registerPlugin(SpeechPlugin.class);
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
