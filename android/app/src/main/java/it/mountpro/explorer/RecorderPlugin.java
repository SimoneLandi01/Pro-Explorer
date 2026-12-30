package it.mountpro.explorer;

import android.Manifest;
import android.content.Context;
import android.hardware.Sensor;
import android.location.LocationManager;
import android.os.Build;
import androidx.core.location.LocationManagerCompat;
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
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;
import org.json.JSONArray;
import org.json.JSONException;

/** La pagina comanda la registrazione e ne legge i numeri (services/recorder.ts). Il lavoro lo fa RecorderService. */
@CapacitorPlugin(name = "Recorder", permissions = {
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
    @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }),
    @Permission(alias = "steps", strings = { "android.permission.ACTIVITY_RECOGNITION" })
})
public class RecorderPlugin extends Plugin {

    @Override
    public void load() {
        RecorderService.onChange = this::tell;
    }

    /** A schermo spento la pagina non serve a nessuno: avvisarla a ogni punto costerebbe batteria */
    private boolean visible = true;

    private void tell() {
        if (visible) notifyListeners("recorderChange", status());
    }

    @Override
    protected void handleOnStart() {
        visible = true;
        tell();
    }

    @Override
    protected void handleOnStop() {
        visible = false;
    }

    @Override
    protected void handleOnDestroy() {
        RecorderService.onChange = null;
    }

    @PluginMethod
    public void start(PluginCall call) {
        List<String> ask = new ArrayList<>();
        if (getPermissionState("location") != PermissionState.GRANTED) ask.add("location");
        // Senza questi si registra lo stesso: niente notifica visibile, niente passi
        if (Build.VERSION.SDK_INT >= 33 && getPermissionState("notifications") != PermissionState.GRANTED) ask.add("notifications");
        if (Build.VERSION.SDK_INT >= 29 && RecorderService.has(getContext(), Sensor.TYPE_STEP_COUNTER) && getPermissionState("steps") != PermissionState.GRANTED) ask.add("steps");
        if (ask.isEmpty()) begin(call);
        else requestPermissionForAliases(ask.toArray(new String[0]), call, "begin");
    }

    @PermissionCallback
    private void begin(PluginCall call) {
        if (getPermissionState("location") != PermissionState.GRANTED) {
            call.reject("Senza il permesso della posizione precisa non si può registrare.", "location");
            return;
        }
        Recording old = RecorderService.current(getContext());
        if (old != null) {
            call.reject("C'è già un'uscita da finire.", "busy");
            return;
        }
        try {
            Properties p = new Properties();
            p.setProperty("mode", call.getString("mode", "giornata"));
            p.setProperty("limit", String.valueOf(call.getDouble("limit", 50.0)));
            p.setProperty("lockScreen", String.valueOf(call.getBoolean("lockScreen", true)));
            p.setProperty("network", String.valueOf(call.getBoolean("network", false)));
            p.setProperty("barometer", String.valueOf(RecorderService.has(getContext(), Sensor.TYPE_PRESSURE)));
            if (fakeNext) p.setProperty("fake", "true");
            fakeNext = false;
            RecorderService.setCurrent(Recording.create(RecorderService.folder(getContext()), p, null, System.currentTimeMillis()));
            RecorderService.send(getContext(), RecorderService.REFRESH);
            call.resolve(status());
        } catch (IOException | RuntimeException e) {
            call.reject("Non riesco a iniziare la registrazione.", (Exception) e);
        }
    }

    /** Percorso da seguire { id, name, lat, lng, m, upLeft }; senza «route» si smette di seguirlo */
    @PluginMethod
    public void follow(PluginCall call) {
        Recording r = RecorderService.current(getContext());
        if (r == null || Recording.STOPPED.equals(r.state())) {
            call.reject("Nessuna uscita in corso.");
            return;
        }
        JSObject route = call.getObject("route");
        try {
            if (route == null) r.follow("", "", null);
            else r.follow(route.getString("id", ""), route.getString("name", ""), new double[][] { column(route, "lat"), column(route, "lng"), column(route, "m"), column(route, "upLeft") });
            RecorderService.send(getContext(), RecorderService.REFRESH);
            call.resolve();
        } catch (IOException | JSONException | RuntimeException e) {
            call.reject("Non riesco a seguire questo percorso.", (Exception) e);
        }
    }

    private static double[] column(JSObject route, String name) throws JSONException {
        JSONArray a = route.getJSONArray(name);
        double[] v = new double[a.length()];
        for (int i = 0; i < v.length; i++) v[i] = a.getDouble(i);
        return v;
    }

    /** pausa, riprendi, ferma; «aggiorna» fa ripartire il servizio se Android l'aveva chiuso */
    @PluginMethod
    public void command(PluginCall call) {
        Recording r = RecorderService.current(getContext());
        String action = call.getString("action", RecorderService.REFRESH);
        if (r == null) {
            call.reject("Nessuna uscita in corso.");
            return;
        }
        try {
            // Dopo «Ferma» si può ancora continuare: basta tornare in pausa, poi riprende il servizio
            if (Recording.STOPPED.equals(r.state()) && RecorderService.RESUME.equals(action)) r.pause(System.currentTimeMillis());
            RecorderService.send(getContext(), action);
            call.resolve();
        } catch (IOException | RuntimeException e) {
            call.reject("Comando non riuscito.", (Exception) e);
        }
    }

    /** Impostazioni cambiate durante l'uscita */
    @PluginMethod
    public void configure(PluginCall call) {
        Recording r = RecorderService.current(getContext());
        if (r != null) try {
            if (call.getString("mode") != null) r.config.setProperty("mode", call.getString("mode"));
            if (call.getBoolean("lockScreen") != null) r.config.setProperty("lockScreen", String.valueOf(call.getBoolean("lockScreen")));
            if (call.getBoolean("network") != null) r.config.setProperty("network", String.valueOf(call.getBoolean("network")));
            r.setLimit(call.getDouble("limit", 50.0));
            if (RecorderService.running != null) RecorderService.send(getContext(), RecorderService.REFRESH);
        } catch (IOException e) {
            call.reject("Impostazioni non salvate.", e);
            return;
        }
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(status());
    }

    /** I punti da un certo numero in poi: la mappa chiede solo quelli nuovi */
    @PluginMethod
    public void points(PluginCall call) {
        Recording r = RecorderService.current(getContext());
        JSArray rows = new JSArray();
        try {
            if (r != null) for (int i = Math.max(0, call.getInt("from", 0)); i < r.points.size(); i++) {
                double[] p = r.points.get(i);
                JSONArray row = new JSONArray();
                for (int k : new int[] { 0, 1, 2, 4, 7 }) row.put(Double.isNaN(p[k]) ? org.json.JSONObject.NULL : (Object) p[k]);
                rows.put(row);
            }
        } catch (RuntimeException e) {
            call.reject("Punti non leggibili.", e);
            return;
        }
        JSObject ret = new JSObject();
        ret.put("points", rows); // tempo, latitudine, longitudine, quota misurata, tratto
        call.resolve(ret);
    }

    /** Cancella l'uscita: solo dopo averla salvata, o se l'utente la butta */
    /** Bassi consumi (richiesta 6): la pagina di Android che agisce su tutto il telefono */
    @PluginMethod
    public void openBatterySaver(PluginCall call) {
        try {
            getActivity().startActivity(new android.content.Intent(android.provider.Settings.ACTION_BATTERY_SAVER_SETTINGS));
        } catch (android.content.ActivityNotFoundException e) {
            getActivity().startActivity(new android.content.Intent(android.provider.Settings.ACTION_SETTINGS));
        }
        call.resolve();
    }

    @PluginMethod
    public void discard(PluginCall call) {
        Recording r = RecorderService.current(getContext());
        if (r != null && !Recording.STOPPED.equals(r.state())) {
            call.reject("Prima va fermata.");
            return;
        }
        Recording.delete(RecorderService.folder(getContext()));
        RecorderService.setCurrent(null);
        call.resolve();
    }

    private boolean fakeNext;

    /** Solo nell'app di prova: punti finti { t, lat, lng, acc, alt, speed } al posto del GPS, per gli scenari. Prima di iniziare
     *  l'uscita va chiamato senza punti, così quello vero non entra mai */
    @PluginMethod
    public void feed(PluginCall call) {
        if (!MainActivity.isTestApp(getContext())) {
            call.reject("Solo nell'app di prova.");
            return;
        }
        getActivity().runOnUiThread(() -> {
            RecorderService s = RecorderService.running;
            JSArray fixes = call.getArray("fixes");
            if (fixes == null || fixes.length() == 0) {
                fakeNext = true;
                call.resolve();
                return;
            }
            if (s == null) {
                call.reject("servizio spento");
                return;
            }
            for (int i = 0; i < fixes.length(); i++) {
                JSONArray f = fixes.optJSONArray(i);
                s.fix(f.optLong(0), f.optDouble(1), f.optDouble(2), f.optDouble(3), f.optDouble(4), f.optDouble(5));
            }
            call.resolve(status());
        });
    }

    private JSObject status() {
        Recording r = RecorderService.current(getContext());
        JSObject s = new JSObject();
        s.put("state", r == null ? "none" : r.state());
        if (r == null) return s;
        long now = System.currentTimeMillis();
        s.put("alive", RecorderService.running != null);
        s.put("gpsOn", LocationManagerCompat.isLocationEnabled((LocationManager) getContext().getSystemService(Context.LOCATION_SERVICE)));
        s.put("startedAt", r.startedAt());
        s.put("elapsedMs", r.elapsed(now));
        s.put("movingMs", r.math.movingMs);
        s.put("meters", r.math.meters);
        s.put("up", r.math.totalUp());
        s.put("down", r.math.totalDown());
        s.put("maxSpeed", r.math.maxSpeed);
        number(s, "verticalRate", r.math.verticalRate);
        number(s, "slope", r.math.slope);
        number(s, "pressure", RecorderService.pressure());
        if (RecorderService.countsSteps(getContext())) s.put("steps", r.steps);
        s.put("barometer", Boolean.parseBoolean(r.config.getProperty("barometer")));
        s.put("count", r.points.size());
        s.put("mode", r.config.getProperty("mode"));
        if (r.fixAt != 0) {
            s.put("fixAt", r.fixAt);
            s.put("lat", r.lat);
            s.put("lng", r.lng);
            number(s, "accuracy", r.accuracy);
        }
        if (r.route != null) {
            JSObject route = new JSObject();
            route.put("id", r.config.getProperty("routeId"));
            route.put("name", r.config.getProperty("routeName"));
            number(route, "away", r.route.away);
            route.put("left", r.route.left);
            route.put("climbLeft", r.route.climbLeft);
            route.put("out", r.route.out);
            s.put("route", route);
        }
        return s;
    }

    /** NaN non esiste in JSON: un numero che non si sa resta fuori */
    private static void number(JSObject o, String key, double v) {
        if (!Double.isNaN(v)) o.put(key, v);
    }
}
