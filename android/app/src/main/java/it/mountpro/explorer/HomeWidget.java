package it.mountpro.explorer;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import android.view.View;
import android.widget.RemoteViews;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Widget della schermata principale (richiesta 30, misura «Completa» scelta dal proprietario il 30/12/2026): meteo del posto
 * scelto e due pulsanti; durante un'uscita tempo, distanza e salita.
 */
public class HomeWidget extends AppWidgetProvider {

    static final String ACTION = "it.mountpro.explorer.WIDGET", WHAT = "cosa";
    private static final long REDRAW_MS = 15_000;
    private static long drawnAt;

    /** place { name, lat, lng } o assente; paused: rete spenta nell'app; kinds: pericoli accesi; forecast e at: ultima previsione */
    static SharedPreferences store(Context c) {
        return c.getSharedPreferences("widget", Context.MODE_PRIVATE);
    }

    static int[] ids(Context c) {
        return AppWidgetManager.getInstance(c).getAppWidgetIds(new ComponentName(c, HomeWidget.class));
    }

    @Override
    public void onUpdate(Context c, AppWidgetManager manager, int[] ids) {
        refresh(c, false);
    }

    @Override
    public void onDisabled(Context c) {
        WidgetJob.schedule(c, false, false);
    }

    /** Ridisegna e tiene pianificati gli scaricamenti. again: posto cambiato, la previsione va chiesta subito */
    static void refresh(Context c, boolean again) {
        SharedPreferences s = store(c);
        boolean on = ids(c).length > 0 && s.contains("place") && !s.getBoolean("paused", false);
        WidgetJob.schedule(c, on, again || System.currentTimeMillis() - s.getLong("at", 0) > WeatherRisk.HOUR);
        draw(c);
    }

    static void download(Context c) throws IOException, JSONException {
        String place = store(c).getString("place", null);
        if (place == null) return;
        String text = WeatherWatchJob.get(WeatherWatchJob.url(new JSONArray().put(new JSONObject(place)), ",is_day",
            "&daily=temperature_2m_min,temperature_2m_max,precipitation_probability_max,wind_gusts_10m_max,sunset"));
        new JSONObject(text).getJSONObject("daily");
        // Posto cambiato mentre si scaricava: questa previsione non è la sua
        if (!place.equals(store(c).getString("place", null))) return;
        store(c).edit().putString("forecast", text).putLong("at", System.currentTimeMillis()).apply();
        draw(c);
    }

    /** Durante l'uscita, a ogni punto: solo a schermo acceso e non più di una volta ogni 15 secondi */
    static void outing(Context c, boolean now) {
        long t = SystemClock.elapsedRealtime();
        if (!now && (t - drawnAt < REDRAW_MS || !c.getSystemService(PowerManager.class).isInteractive())) return;
        draw(c);
    }

    static void draw(Context c) {
        int[] ids = ids(c);
        drawnAt = SystemClock.elapsedRealtime();
        if (ids.length > 0) AppWidgetManager.getInstance(c).updateAppWidget(ids, views(c));
    }

    static RemoteViews views(Context c) {
        RemoteViews v = new RemoteViews(c.getPackageName(), R.layout.home_widget);
        Recording r = RecorderService.current(c);
        boolean out = r != null && !Recording.STOPPED.equals(r.state());
        v.setViewVisibility(R.id.widget_uscita, out ? View.VISIBLE : View.GONE);
        v.setViewVisibility(R.id.widget_meteo, out ? View.GONE : View.VISIBLE);
        v.setOnClickPendingIntent(R.id.widget_mappa, open(c, "mappa", 1));
        if (out) outing(c, v, r); else weather(c, v);
        return v;
    }

    private static PendingIntent open(Context c, String what, int code) {
        Intent i = new Intent(c, MainActivity.class).setAction(ACTION).putExtra(WHAT, what).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        return PendingIntent.getActivity(c, 100 + code, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static void outing(Context c, RemoteViews v, Recording r) {
        long elapsed = r.elapsed(System.currentTimeMillis());
        boolean on = Recording.ON.equals(r.state()), alive = RecorderService.running != null;
        v.setTextViewText(R.id.widget_stato, !on ? "Uscita in pausa" : alive ? "Uscita in corso" : "Uscita interrotta: apri l'app");
        // Il tempo scorre da solo, come nella notifica
        v.setChronometer(R.id.widget_tempo, SystemClock.elapsedRealtime() - elapsed, null, on && alive);
        v.setTextViewText(R.id.widget_numeri, r.fixAt == 0 ? "In attesa del GPS" : RecorderService.km(r.math.meters) + "  ·  salita " + Math.round(r.math.totalUp()) + " m");
        v.setTextViewText(R.id.widget_registra, on ? "Pausa" : "Riprendi");
        v.setOnClickPendingIntent(R.id.widget_registra, alive ? RecorderService.command(c, on ? RecorderService.PAUSE : RecorderService.RESUME) : open(c, "uscita", 2));
        v.setOnClickPendingIntent(R.id.widget_uscita, open(c, "uscita", 2));
    }

    private static void weather(Context c, RemoteViews v) {
        SharedPreferences s = store(c);
        v.setTextViewText(R.id.widget_registra, "Registra");
        v.setOnClickPendingIntent(R.id.widget_registra, open(c, "registra", 3));
        String place = s.getString("place", null), text = s.getString("forecast", null);
        v.setOnClickPendingIntent(R.id.widget_meteo, open(c, place == null ? "posto" : "meteo", 4));
        WidgetWeather w = null;
        String danger = null, name = "";
        TimeZone zone = TimeZone.getDefault();
        long now = System.currentTimeMillis();
        try {
            if (place != null) name = new JSONObject(place).getString("name");
            if (place != null && text != null) {
                JSONObject o = new JSONObject(text);
                zone = TimeZone.getTimeZone(o.optString("timezone", "Europe/Rome"));
                WidgetWeather.Forecast f = forecast(o);
                w = WidgetWeather.at(f, now);
                List<WeatherRisk.Danger> found = WeatherRisk.find(f.h, now, kinds(s));
                if (w != null && !found.isEmpty()) danger = WeatherRisk.text(found.get(0), now, zone);
            }
        } catch (JSONException | RuntimeException e) {
            Log.w("Widget", "previsione non letta", e);
        }
        boolean paused = s.getBoolean("paused", false);
        v.setTextViewText(R.id.widget_posto, place == null ? "Scegli il posto del meteo" : name);
        v.setViewVisibility(R.id.widget_gradi, w == null ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.widget_icona, w == null ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.widget_giorno, w == null ? View.GONE : View.VISIBLE);
        v.setViewVisibility(R.id.widget_pericolo, danger == null ? View.GONE : View.VISIBLE);
        v.setTextViewText(R.id.widget_dati, w != null ? "Dati di " + format("EEE d MMM, HH:mm", s.getLong("at", 0), TimeZone.getDefault())
            : place == null ? "Tocca qui" : paused ? "Rete spenta nell'app" : "Meteo in arrivo appena c'è rete");
        if (w == null) {
            v.setTextViewText(R.id.widget_cielo, "");
            return;
        }
        v.setTextViewText(R.id.widget_gradi, degrees(w.temp));
        v.setImageViewResource(R.id.widget_icona, icon(WidgetWeather.icon(w.code, w.night)));
        v.setTextViewText(R.id.widget_cielo, WidgetWeather.sky(w.code) + (Double.isNaN(w.min) || Double.isNaN(w.max) ? "" : "  ·  min " + degrees(w.min) + "  max " + degrees(w.max)));
        StringBuilder day = new StringBuilder();
        if (!Double.isNaN(w.rain)) day.append("Pioggia ").append(Math.round(w.rain)).append('%');
        if (!Double.isNaN(w.gust)) day.append(day.length() > 0 ? "  ·  " : "").append("Raffiche ").append(Math.round(w.gust)).append(" km/h");
        if (w.sunset > 0) day.append(day.length() > 0 ? "  ·  " : "").append("Tramonto ").append(format("HH:mm", w.sunset, zone));
        v.setTextViewText(R.id.widget_giorno, day);
        if (danger != null) v.setTextViewText(R.id.widget_pericolo, danger);
    }

    private static Set<String> kinds(SharedPreferences s) throws JSONException {
        JSONArray a = new JSONArray(s.getString("kinds", "[]"));
        Set<String> out = new HashSet<>();
        for (int i = 0; i < a.length(); i++) out.add(a.getString(i));
        return out;
    }

    static WidgetWeather.Forecast forecast(JSONObject o) throws JSONException {
        JSONObject hourly = o.getJSONObject("hourly"), daily = o.getJSONObject("daily");
        WidgetWeather.Forecast f = new WidgetWeather.Forecast();
        f.h = WeatherWatchJob.hours(hourly);
        f.isDay = WeatherWatchJob.column(hourly, "is_day", f.h.time.length);
        JSONArray t = daily.getJSONArray("time");
        f.day = new long[t.length()];
        for (int i = 0; i < f.day.length; i++) f.day[i] = t.getLong(i) * 1000;
        f.min = WeatherWatchJob.column(daily, "temperature_2m_min", f.day.length);
        f.max = WeatherWatchJob.column(daily, "temperature_2m_max", f.day.length);
        f.rain = WeatherWatchJob.column(daily, "precipitation_probability_max", f.day.length);
        f.gust = WeatherWatchJob.column(daily, "wind_gusts_10m_max", f.day.length);
        f.sunset = WeatherWatchJob.column(daily, "sunset", f.day.length);
        return f;
    }

    private static String degrees(double t) {
        long n = Math.round(t);
        return (n < 0 ? "−" : "") + Math.abs(n) + "°";
    }

    private static String format(String pattern, long at, TimeZone zone) {
        SimpleDateFormat f = new SimpleDateFormat(pattern, Locale.ITALIAN);
        f.setTimeZone(zone);
        return f.format(new Date(at)).toLowerCase(Locale.ITALIAN); // Samsung scrive «Mer 30 Dic»
    }

    private static int icon(String name) {
        switch (name) {
            case "luna": return R.drawable.ic_meteo_luna;
            case "sole": return R.drawable.ic_meteo_sole;
            case "nebbia": return R.drawable.ic_meteo_nebbia;
            case "pioggia": return R.drawable.ic_meteo_pioggia;
            case "neve": return R.drawable.ic_meteo_neve;
            case "temporale": return R.drawable.ic_meteo_temporale;
            default: return R.drawable.ic_meteo_nuvola;
        }
    }
}
