package it.mountpro.explorer;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import java.io.BufferedReader;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.io.InputStreamReader;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.Calendar;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Avvisi meteo (richiesta 18): ogni 3 ore, solo se c'è rete, chiede la previsione dei posti scelti e avvisa dei pericoli nuovi.
 * Lo sveglia Android quando gli conviene, anche ad app chiusa: può ritardare, ma costa pochissima batteria.
 */
public class WeatherWatchJob extends JobService {

    private static final String TAG = "AvvisiMeteo", CHANNEL = "avvisi-meteo";
    private static final int EVERY = 51, NOW = 52, FIRST_ID = 1000;
    private static final String FIELDS = "temperature_2m,apparent_temperature,weather_code,precipitation,snowfall,wind_gusts_10m,visibility";

    /** config: { places: [{ name, lat, lng }], kinds: [] }; known: { "posto|pericolo": fine }; result: ultimo controllo */
    static SharedPreferences store(Context c) {
        return c.getSharedPreferences("avvisi-meteo", MODE_PRIVATE);
    }

    static void schedule(Context c, boolean on, boolean checkNow) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (!on) {
            jobs.cancel(EVERY);
            jobs.cancel(NOW);
            return;
        }
        ComponentName me = new ComponentName(c, WeatherWatchJob.class);
        // Ripianificarlo a ogni avvio dell'app rimanderebbe sempre il prossimo controllo
        if (jobs.getPendingJob(EVERY) == null)
            jobs.schedule(new JobInfo.Builder(EVERY, me).setPeriodic(3 * WeatherRisk.HOUR).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
        if (checkNow) jobs.schedule(new JobInfo.Builder(NOW, me).setMinimumLatency(1000).setOverrideDeadline(10_000).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            boolean again = false;
            // Uno alla volta: se la previsione non arriva, il bollettino si guarda lo stesso
            try {
                AvalancheWatch.check(this, null, null);
            } catch (IOException e) {
                Log.w(TAG, "bollettino non scaricato", e);
                again = params.getJobId() == NOW;
            } catch (JSONException | RuntimeException e) {
                Log.w(TAG, "bollettino non letto", e);
            }
            try {
                check(this, null);
            } catch (IOException e) {
                Log.w(TAG, "previsione non scaricata", e);
                again = params.getJobId() == NOW;
            } catch (JSONException | RuntimeException e) {
                Log.w(TAG, "previsione non letta", e);
            }
            jobFinished(params, again);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }

    /** reply: previsione già pronta, solo per le prove (WeatherAlertsPlugin.feed) */
    static synchronized void check(Context c, String reply) throws IOException, JSONException {
        SharedPreferences store = store(c);
        JSONObject config = new JSONObject(store.getString("config", "{}"));
        JSONArray places = config.optJSONArray("places"), names = config.optJSONArray("kinds");
        if (places == null || places.length() == 0 || names == null || names.length() == 0) return;
        Set<String> kinds = new HashSet<>();
        for (int i = 0; i < names.length(); i++) kinds.add(names.getString(i));

        String text = reply != null ? reply : get(url(places, "", ""));
        JSONArray forecasts = text.trim().startsWith("[") ? new JSONArray(text) : new JSONArray().put(new JSONObject(text));
        JSONObject known = new JSONObject(store.getString("known", "{}")), knownNow = new JSONObject();
        JSONArray found = new JSONArray();
        long now = System.currentTimeMillis();
        for (int i = 0; i < Math.min(places.length(), forecasts.length()); i++) {
            JSONObject place = places.getJSONObject(i), forecast = forecasts.getJSONObject(i);
            String key = String.format(Locale.ROOT, "%.3f,%.3f", place.getDouble("lat"), place.getDouble("lng"));
            if (place.optBoolean("here")) key = "qui";
            TimeZone zone = TimeZone.getTimeZone(forecast.optString("timezone", "Europe/Rome"));
            StringBuilder fresh = new StringBuilder();
            for (WeatherRisk.Danger d : WeatherRisk.find(hours(forecast.getJSONObject("hourly")), now, kinds)) {
                String line = WeatherRisk.text(d, now, zone), id = key + "|" + d.kind;
                long until = known.optLong(id, 0);
                found.put(new JSONObject().put("place", place.getString("name")).put("kind", d.kind).put("text", line));
                if (WeatherRisk.isNew(d, until)) fresh.append(fresh.length() == 0 ? "" : "\n").append(line);
                knownNow.put(id, Math.max(until, d.to));
            }
            // Un pericolo sparito e ricomparso poche ore dopo è lo stesso: si ricorda finché non è passato
            for (java.util.Iterator<String> it = known.keys(); it.hasNext(); ) {
                String id = it.next();
                if (id.startsWith(key + "|") && !knownNow.has(id) && known.getLong(id) > now - 6 * WeatherRisk.HOUR) knownNow.put(id, known.getLong(id));
            }
            if (fresh.length() > 0) tell(c, FIRST_ID + (key.hashCode() & 0xffff), place.getString("name"), fresh.toString());
        }
        store.edit().putString("known", knownNow.toString()).putString("result", new JSONObject().put("at", now).put("dangers", found).toString()).apply();
    }

    /** hourly e more: dati in più per il widget (HomeWidget) */
    static String url(JSONArray places, String hourly, String more) throws JSONException {
        StringBuilder lat = new StringBuilder(), lng = new StringBuilder();
        for (int i = 0; i < places.length(); i++) {
            lat.append(i == 0 ? "" : ",").append(String.format(Locale.ROOT, "%.4f", places.getJSONObject(i).getDouble("lat")));
            lng.append(i == 0 ? "" : ",").append(String.format(Locale.ROOT, "%.4f", places.getJSONObject(i).getDouble("lng")));
        }
        return "https://api.open-meteo.com/v1/forecast?latitude=" + lat + "&longitude=" + lng + "&hourly=" + FIELDS + hourly + more
            + "&past_days=3&forecast_days=3&timezone=auto&timeformat=unixtime";
    }

    static String get(String url) throws IOException {
        HttpURLConnection http = (HttpURLConnection) new URL(url).openConnection();
        http.setConnectTimeout(15_000);
        http.setReadTimeout(30_000);
        try {
            if (http.getResponseCode() == 404) throw new FileNotFoundException(url);
            if (http.getResponseCode() != 200) throw new IOException("risposta " + http.getResponseCode());
            StringBuilder out = new StringBuilder();
            try (BufferedReader in = new BufferedReader(new InputStreamReader(http.getInputStream(), StandardCharsets.UTF_8))) {
                for (String line; (line = in.readLine()) != null; ) out.append(line);
            }
            return out.toString();
        } finally {
            http.disconnect();
        }
    }

    static WeatherRisk.Hours hours(JSONObject o) throws JSONException {
        WeatherRisk.Hours h = new WeatherRisk.Hours();
        JSONArray t = o.getJSONArray("time");
        h.time = new long[t.length()];
        for (int i = 0; i < h.time.length; i++) h.time[i] = t.getLong(i) * 1000;
        h.temp = column(o, "temperature_2m", h.time.length);
        h.felt = column(o, "apparent_temperature", h.time.length);
        h.code = column(o, "weather_code", h.time.length);
        h.rain = column(o, "precipitation", h.time.length);
        h.snow = column(o, "snowfall", h.time.length);
        h.gust = column(o, "wind_gusts_10m", h.time.length);
        h.visibility = column(o, "visibility", h.time.length);
        return h;
    }

    static double[] column(JSONObject o, String name, int n) {
        JSONArray a = o.optJSONArray(name);
        double[] v = new double[n];
        for (int i = 0; i < n; i++) v[i] = a == null ? Double.NaN : a.optDouble(i, Double.NaN);
        return v;
    }

    static void tell(Context c, int id, String place, String text) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel channel = new NotificationChannel(CHANNEL, "Avvisi meteo", NotificationManager.IMPORTANCE_DEFAULT);
        channel.setDescription("Pericoli nelle prossime 24 ore nei posti che hai scelto");
        nm.createNotificationChannel(channel);
        Intent open = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        int hour = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        nm.notify(id, new NotificationCompat.Builder(c, CHANNEL)
            .setSmallIcon(R.drawable.ic_stat_uscita)
            .setColor(0xFFF97316)
            .setContentTitle(place)
            .setContentText(text.replace("\n", " · "))
            .setStyle(new NotificationCompat.BigTextStyle().bigText(text))
            .setContentIntent(PendingIntent.getActivity(c, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT))
            .setAutoCancel(true)
            // Di notte arriva senza suono: si legge al mattino
            .setSilent(hour >= 22 || hour < 6)
            .build());
    }
}
