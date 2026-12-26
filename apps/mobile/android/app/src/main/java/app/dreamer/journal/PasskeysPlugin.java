package app.dreamer.journal;

import android.os.Build;
import android.os.CancellationSignal;
import androidx.core.content.ContextCompat;
import androidx.credentials.CreateCredentialResponse;
import androidx.credentials.CreatePublicKeyCredentialRequest;
import androidx.credentials.CreatePublicKeyCredentialResponse;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.GetPublicKeyCredentialOption;
import androidx.credentials.PublicKeyCredential;
import androidx.credentials.exceptions.CreateCredentialCancellationException;
import androidx.credentials.exceptions.CreateCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import androidx.credentials.exceptions.NoCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.common.ConnectionResult;
import com.google.android.gms.common.GoogleApiAvailability;
import java.util.concurrent.Executor;
import org.json.JSONException;

@CapacitorPlugin(name = "Passkeys")
public class PasskeysPlugin extends Plugin {

    private static final String CANCELLED = "CANCELLED";
    private static final String NOT_FOUND = "NOT_FOUND";
    private static final String INVALID = "INVALID";
    private static final String NOT_ALLOWED = "TYPE_NOT_ALLOWED_ERROR";
    private static final int MIN_PLAY_SERVICES = 230815045;

    private CredentialManager manager;
    private Executor executor;
    private PluginCall pending;
    private CancellationSignal signal;

    @Override
    public void load() {
        manager = CredentialManager.create(getContext());
        executor = ContextCompat.getMainExecutor(getContext());
    }

    @PluginMethod
    public void isAvailable(PluginCall call) {
        call.resolve(new JSObject().put("available", isAvailable()));
    }

    @PluginMethod
    public void create(PluginCall call) {
        try {
            CreatePublicKeyCredentialRequest request = new CreatePublicKeyCredentialRequest(optionsOf(call));
            bridge.executeOnMainThread(() -> {
                begin(call);
                manager.createCredentialAsync(getActivity(), request, signal, executor, new Creation(call));
            });
        } catch (IllegalArgumentException error) {
            call.reject(error.getMessage(), INVALID, error);
        }
    }

    @PluginMethod
    public void get(PluginCall call) {
        try {
            GetCredentialRequest request = new GetCredentialRequest.Builder()
                .addCredentialOption(new GetPublicKeyCredentialOption(optionsOf(call)))
                .build();
            bridge.executeOnMainThread(() -> {
                begin(call);
                manager.getCredentialAsync(getActivity(), request, signal, executor, new Retrieval(call));
            });
        } catch (IllegalArgumentException error) {
            call.reject(error.getMessage(), INVALID, error);
        }
    }

    @Override
    protected void handleOnDestroy() {
        cancel();
    }

    private boolean isAvailable() {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.P) return false;
        if (
            Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE &&
            getContext().getSystemService(android.credentials.CredentialManager.class) != null
        ) return true;
        int status = GoogleApiAvailability.getInstance().isGooglePlayServicesAvailable(getContext(), MIN_PLAY_SERVICES);
        return status == ConnectionResult.SUCCESS;
    }

    private void begin(PluginCall call) {
        cancel();
        pending = call;
        signal = new CancellationSignal();
    }

    // Credential Manager does not always answer a cancelled request.
    private void cancel() {
        if (pending == null) return;
        signal.cancel();
        fail(pending, "Request ended", CANCELLED);
    }

    private void finish(PluginCall call, String passkey) {
        if (call != pending) return;
        pending = null;
        try {
            call.resolve(new JSObject().put("passkey", new JSObject(passkey)));
        } catch (JSONException error) {
            call.reject(error.getMessage(), INVALID, error);
        }
    }

    private void fail(PluginCall call, String message, String code) {
        if (call != pending) return;
        pending = null;
        call.reject(message, code);
    }

    private static String optionsOf(PluginCall call) {
        JSObject options = call.getObject("options");
        if (options == null) throw new IllegalArgumentException("Missing options");
        return options.toString();
    }

    private static String codeOf(String type) {
        return type.endsWith(NOT_ALLOWED) ? CANCELLED : type;
    }

    private class Creation implements CredentialManagerCallback<CreateCredentialResponse, CreateCredentialException> {

        private final PluginCall call;

        Creation(PluginCall call) {
            this.call = call;
        }

        @Override
        public void onResult(CreateCredentialResponse response) {
            finish(call, ((CreatePublicKeyCredentialResponse) response).getRegistrationResponseJson());
        }

        @Override
        public void onError(CreateCredentialException error) {
            boolean cancelled = error instanceof CreateCredentialCancellationException;
            fail(call, error.getMessage(), cancelled ? CANCELLED : codeOf(error.getType()));
        }
    }

    private class Retrieval implements CredentialManagerCallback<GetCredentialResponse, GetCredentialException> {

        private final PluginCall call;

        Retrieval(PluginCall call) {
            this.call = call;
        }

        @Override
        public void onResult(GetCredentialResponse response) {
            finish(call, ((PublicKeyCredential) response.getCredential()).getAuthenticationResponseJson());
        }

        @Override
        public void onError(GetCredentialException error) {
            boolean cancelled = error instanceof GetCredentialCancellationException;
            boolean missing = error instanceof NoCredentialException;
            fail(call, error.getMessage(), cancelled ? CANCELLED : missing ? NOT_FOUND : codeOf(error.getType()));
        }
    }
}
