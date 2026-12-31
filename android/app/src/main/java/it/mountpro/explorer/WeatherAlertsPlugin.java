package it.mountpro.explorer;

import android.os.Build;
import androidx.core.app.NotificationManagerCompat;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import org.json.JSONException;
import org.json.JSONObject;

/** La pagina dice quali posti e quali pericoli controllare (services/weatherAlerts.ts). Il controllo lo fa WeatherWatchJob. */
@CapacitorPlugin(name = "WeatherAlerts", permissions = { @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }) })
public class WeatherAlertsPlugin extends Plugin {

    /** Posti e pericoli scelti. Se cambiano si controlla subito, se no si aspetta il prossimo giro. */
    @PluginMethod
    public void configure(PluginCall call) {
        JSArray places = call.getArray("places", new JSArray()), kinds = call.getArray("kinds", new JSArray());
        try {
            boolean avalanche = call.getBoolean("avalanche", false);
            String config = new JSONObject().put("places", places).put("kinds", kinds).put("avalanche", avalanche).toString();
            boolean changed = !config.equals(WeatherWatchJob.store(getContext()).getString("config", ""));
            WeatherWatchJob.store(getContext()).edit().putString("config", config).apply();
            WeatherWatchJob.schedule(getContext(), places.length() > 0 && (kinds.length() > 0 || avalanche), changed && call.getBoolean("checkNow", true));
            call.resolve();
        } catch (JSONException e) {
            call.reject("Avvisi non salvati.", e);
        }
    }

    /** Chiede il permesso delle notifiche; { allowed } dice se si possono mostrare */
    @PluginMethod
    public void allow(PluginCall call) {
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) requestPermissionForAlias("notifications", call, "allowed");
        else allowed(call);
    }

    @PermissionCallback
    private void allowed(PluginCall call) {
        call.resolve(new JSObject().put("allowed", NotificationManagerCompat.from(getContext()).areNotificationsEnabled()));
    }

    /** Ultimo controllo: { at, dangers: [{ place, kind, text }], avalanche: { at, zones: [{ place, level, text }] } }, vuoto se non c'è ancora stato */
    @PluginMethod
    public void status(PluginCall call) {
        try {
            call.resolve(JSObject.fromJSONObject(new JSONObject(WeatherWatchJob.store(getContext()).getString("result", "{}")))
                .put("avalanche", new JSONObject(WeatherWatchJob.store(getContext()).getString("resultAvalanche", "{}")))
                .put("allowed", NotificationManagerCompat.from(getContext()).areNotificationsEnabled()));
        } catch (JSONException e) {
            call.resolve(new JSObject());
        }
    }

    /** Solo nell'app di prova: controlla subito, con una previsione finta se c'è «reply»; «forget» dimentica e toglie gli avvisi già dati */
    @PluginMethod
    public void feed(PluginCall call) {
        if (!MainActivity.isTestApp(getContext())) {
            call.reject("Solo nell'app di prova.");
            return;
        }
        if (call.getBoolean("forget", false)) {
            WeatherWatchJob.store(getContext()).edit().remove("known").remove("result").remove("knownAvalanche").remove("resultAvalanche").apply();
            NotificationManagerCompat.from(getContext()).cancelAll();
        }
        new Thread(() -> {
            try {
                if (call.getString("today") != null) AvalancheWatch.check(getContext(), call.getString("today"), call.getString("yesterday", "{}"));
                else WeatherWatchJob.check(getContext(), call.getString("reply"));
                status(call);
            } catch (IOException | JSONException | RuntimeException e) {
                call.reject(String.valueOf(e), (Exception) e);
            }
        }).start();
    }
}
