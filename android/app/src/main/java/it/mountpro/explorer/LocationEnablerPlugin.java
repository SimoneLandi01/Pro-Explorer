package it.mountpro.explorer;

import android.app.Activity;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.common.api.ResolvableApiException;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.LocationSettingsRequest;
import com.google.android.gms.location.Priority;

/**
 * Tasto «La mia posizione» (21/12/2026): se la posizione del telefono è spenta mostra la finestra
 * di sistema di Google «Attivare la posizione?». Risponde { enabled: true/false }.
 */
@CapacitorPlugin(name = "LocationEnabler")
public class LocationEnablerPlugin extends Plugin {

    private ActivityResultLauncher<IntentSenderRequest> launcher;
    private PluginCall pendingCall;

    @Override
    public void load() {
        launcher = getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            result -> {
                if (pendingCall == null) return;
                JSObject ret = new JSObject();
                ret.put("enabled", result.getResultCode() == Activity.RESULT_OK);
                pendingCall.resolve(ret);
                pendingCall = null;
            }
        );
    }

    @PluginMethod
    public void ensureEnabled(PluginCall call) {
        LocationRequest request = new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, 10000).build();
        LocationSettingsRequest settings = new LocationSettingsRequest.Builder()
            .addLocationRequest(request)
            .setAlwaysShow(true)
            .build();

        LocationServices.getSettingsClient(getActivity())
            .checkLocationSettings(settings)
            .addOnSuccessListener(r -> {
                JSObject ret = new JSObject();
                ret.put("enabled", true);
                call.resolve(ret);
            })
            .addOnFailureListener(e -> {
                if (e instanceof ResolvableApiException) {
                    try {
                        if (pendingCall != null) pendingCall.reject("sostituita da una nuova richiesta");
                        pendingCall = call;
                        launcher.launch(new IntentSenderRequest.Builder(((ResolvableApiException) e).getResolution()).build());
                    } catch (Exception ex) {
                        pendingCall = null;
                        call.reject("Impossibile mostrare la richiesta di posizione", ex);
                    }
                } else {
                    JSObject ret = new JSObject();
                    ret.put("enabled", false);
                    call.resolve(ret);
                }
            });
    }
}
