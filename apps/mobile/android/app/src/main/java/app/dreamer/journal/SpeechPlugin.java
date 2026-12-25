package app.dreamer.journal;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import android.os.Bundle;
import android.provider.Settings;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import java.util.List;

@CapacitorPlugin(name = "Speech", permissions = @Permission(alias = "microphone", strings = Manifest.permission.RECORD_AUDIO))
public class SpeechPlugin extends Plugin {

    private static final String ABORTED = "aborted";

    // SpeechRecognizer must be used on the main thread.
    private SpeechRecognizer recognizer;
    private int session;
    private String heard = "";

    @PluginMethod
    public void isAvailable(PluginCall call) {
        call.resolve(new JSObject().put("available", SpeechRecognizer.isRecognitionAvailable(getContext())));
    }

    @PluginMethod
    public void start(PluginCall call) {
        int requested = call.getInt("session", 0);
        String language = call.getString("language");
        bridge.executeOnMainThread(() -> {
            close(ABORTED);
            session = requested;
            if (bridge.getApp().isActive()) listen(language);
            else notifyEnd(ABORTED);
            call.resolve();
        });
    }

    @PluginMethod
    public void stop(PluginCall call) {
        bridge.executeOnMainThread(() -> {
            if (recognizer != null) recognizer.stopListening();
            call.resolve();
        });
    }

    @PluginMethod
    public void openSettings(PluginCall call) {
        Uri app = Uri.fromParts("package", getContext().getPackageName(), null);
        getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, app));
        call.resolve();
    }

    @Override
    protected void handleOnStop() {
        close(ABORTED);
    }

    @Override
    protected void handleOnDestroy() {
        close(ABORTED);
    }

    private void listen(String language) {
        recognizer = SpeechRecognizer.createSpeechRecognizer(getContext());
        recognizer.setRecognitionListener(new Listener());
        recognizer.startListening(
            new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, language)
                .putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
        );
    }

    private void close(String error) {
        if (recognizer == null) return;
        recognizer.destroy();
        recognizer = null;
        if (!heard.isEmpty()) notifyResult(true);
        heard = "";
        notifyEnd(error);
    }

    private void hear(Bundle results) {
        List<String> texts = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
        if (texts != null && !texts.isEmpty() && !texts.get(0).isEmpty()) heard = texts.get(0);
    }

    private void notifyResult(boolean isFinal) {
        notifyListeners("result", new JSObject().put("session", session).put("text", heard).put("isFinal", isFinal));
    }

    private void notifyEnd(String error) {
        notifyListeners("end", new JSObject().put("session", session).put("error", error));
    }

    private static String nameOf(int error) {
        return switch (error) {
            case SpeechRecognizer.ERROR_NO_MATCH, SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "no-speech";
            case SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "not-allowed";
            case SpeechRecognizer.ERROR_AUDIO -> "audio-capture";
            case SpeechRecognizer.ERROR_LANGUAGE_NOT_SUPPORTED, SpeechRecognizer.ERROR_LANGUAGE_UNAVAILABLE -> "language-not-supported";
            case
                SpeechRecognizer.ERROR_NETWORK,
                SpeechRecognizer.ERROR_NETWORK_TIMEOUT,
                SpeechRecognizer.ERROR_SERVER,
                SpeechRecognizer.ERROR_SERVER_DISCONNECTED -> "network";
            default -> ABORTED;
        };
    }

    private class Listener implements RecognitionListener {

        @Override
        public void onPartialResults(Bundle results) {
            hear(results);
            if (!heard.isEmpty()) notifyResult(false);
        }

        @Override
        public void onResults(Bundle results) {
            hear(results);
            close(null);
        }

        @Override
        public void onError(int error) {
            close(nameOf(error));
        }

        @Override
        public void onReadyForSpeech(Bundle params) {}

        @Override
        public void onBeginningOfSpeech() {}

        @Override
        public void onRmsChanged(float volume) {}

        @Override
        public void onBufferReceived(byte[] buffer) {}

        @Override
        public void onEndOfSpeech() {}

        @Override
        public void onEvent(int type, Bundle params) {}
    }
}
