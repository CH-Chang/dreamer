package app.dreamer.journal;

import android.app.PendingIntent;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.api.identity.AuthorizationClient;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.ClearTokenRequest;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.List;
import org.json.JSONException;

@CapacitorPlugin(name = "GoogleAccess")
public class GoogleAccessPlugin extends Plugin {

    private static final String DENIED = "denied";
    private static final String UNAVAILABLE = "unavailable";

    private AuthorizationClient client;
    private ActivityResultLauncher<IntentSenderRequest> consent;
    private PluginCall pending;

    @Override
    public void load() {
        client = Identity.getAuthorizationClient(getActivity());
        consent = bridge.registerForActivityResult(new ActivityResultContracts.StartIntentSenderForResult(), (result) -> {
            PluginCall call = pending;
            pending = null;
            if (call == null) return;
            try {
                resolve(call, client.getAuthorizationResultFromIntent(result.getData()));
            } catch (ApiException error) {
                call.reject(error.getMessage(), DENIED, error);
            }
        });
    }

    @PluginMethod
    public void authorize(PluginCall call) throws JSONException {
        List<Scope> scopes = call.getArray("scopes").<String>toList().stream().map(Scope::new).toList();
        AuthorizationRequest.Builder request = AuthorizationRequest.builder().setRequestedScopes(scopes);
        if (call.getBoolean("selectAccount", false)) request.setPrompt(AuthorizationRequest.Prompt.SELECT_ACCOUNT);
        client
            .authorize(request.build())
            .addOnSuccessListener((result) -> {
                PendingIntent intent = result.getPendingIntent();
                if (!result.hasResolution() || intent == null) {
                    resolve(call, result);
                    return;
                }
                if (pending != null) pending.reject("Replaced by a newer request", DENIED);
                pending = call;
                consent.launch(new IntentSenderRequest.Builder(intent.getIntentSender()).build());
            })
            .addOnFailureListener((error) -> call.reject(error.getMessage(), UNAVAILABLE, error));
    }

    @PluginMethod
    public void clearToken(PluginCall call) {
        client
            .clearToken(ClearTokenRequest.builder().setToken(call.getString("token")).build())
            .addOnSuccessListener((cleared) -> call.resolve())
            .addOnFailureListener((error) -> call.reject(error.getMessage(), UNAVAILABLE, error));
    }

    private static void resolve(PluginCall call, AuthorizationResult result) {
        if (result.getAccessToken() == null) {
            call.reject("No access token", DENIED);
            return;
        }
        call.resolve(new JSObject().put("token", result.getAccessToken()).put("scopes", new JSArray(result.getGrantedScopes())));
    }
}
