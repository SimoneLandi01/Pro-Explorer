package it.mountpro.explorer;

import android.content.Context;
import android.content.SharedPreferences;
import java.io.FileNotFoundException;
import java.io.IOException;
import java.text.SimpleDateFormat;
import java.util.Arrays;
import java.util.Calendar;
import java.util.Date;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.TimeZone;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Grado di pericolo valanghe nei posti scelti (richiesta 63): dal mattino, se è diverso da quello di ieri, un avviso.
 * Lo sveglia WeatherWatchJob; la zona di ogni posto la dice la pagina (services/weatherAlerts.ts).
 */
final class AvalancheWatch {

    private static final String BASE = "https://static.avalanche.report/eaws_bulletins/";
    private static final TimeZone ROME = TimeZone.getTimeZone("Europe/Rome");
    private static final List<String> LEVELS = Arrays.asList("", "low", "moderate", "considerable", "high", "very_high");
    private static final String[] NAMES = { "", "1 Debole", "2 Moderato", "3 Marcato", "4 Forte", "5 Molto forte" };
    /** Prima si legge il bollettino del giorno, che a volte viene corretto al mattino */
    static final int FROM_HOUR = 6;
    private static final int FIRST_ID = 100_000;
    static final long DAY = 24 * WeatherRisk.HOUR;

    private AvalancheWatch() {}

    /** Grado e dove vale («sopra 2200 m»); zero: nessun grado */
    static final class Danger {
        final int level;
        final String where;

        Danger(int level, String where) {
            this.level = level;
            this.where = where;
        }
    }

    /** Il testo dell'avviso, o null se non c'è niente di nuovo. before null: ieri non c'era un bollettino */
    static String news(Integer before, Danger today) {
        if (today == null || today.level == 0 || (before != null && before == today.level)) return null;
        String now = NAMES[today.level] + (today.where.isEmpty() ? "" : " " + today.where);
        if (before == null || before == 0) return "Pericolo valanghe " + now;
        return "Pericolo valanghe " + (today.level > before ? "in aumento" : "in calo") + ": da " + NAMES[before] + " a " + now;
    }

    static int level(String name) {
        return Math.max(0, LEVELS.indexOf(name));
    }

    static String where(String lower, String upper) {
        if (!lower.isEmpty()) return lower.equals("treeline") ? "sopra il bosco" : "sopra " + lower + " m";
        if (!upper.isEmpty()) return upper.equals("treeline") ? "sotto il bosco" : "sotto " + upper + " m";
        return "";
    }

    static String day(long time) {
        SimpleDateFormat f = new SimpleDateFormat("yyyy-MM-dd", Locale.ROOT);
        f.setTimeZone(ROME);
        return f.format(new Date(time));
    }

    /** today e yesterday: bollettini già pronti, solo per le prove (WeatherAlertsPlugin.feed) */
    static synchronized void check(Context c, String today, String yesterday) throws IOException, JSONException {
        SharedPreferences store = WeatherWatchJob.store(c);
        JSONObject config = new JSONObject(store.getString("config", "{}"));
        JSONArray places = config.optJSONArray("places");
        if (places == null || !config.optBoolean("avalanche")) return;
        long now = System.currentTimeMillis();
        Calendar rome = Calendar.getInstance(ROME);
        if (today == null && rome.get(Calendar.HOUR_OF_DAY) < FROM_HOUR) return;

        // Due posti nella stessa zona: un avviso solo, con tutti e due i nomi
        Map<String, String> names = new LinkedHashMap<>(), regions = new HashMap<>();
        for (int i = 0; i < places.length(); i++) {
            JSONObject p = places.getJSONObject(i);
            String zone = p.optString("zone"), region = p.optString("region");
            if (zone.isEmpty() || region.isEmpty()) continue;
            names.merge(zone, p.getString("name"), (a, b) -> a + ", " + b);
            regions.put(zone, region);
        }
        String day = day(now), before = day(now - DAY);
        JSONObject known = new JSONObject(store.getString("knownAvalanche", "{}")), knownNow = new JSONObject();
        JSONArray found = new JSONArray();
        Map<String, JSONObject> files = new HashMap<>();
        for (Map.Entry<String, String> e : names.entrySet()) {
            String zone = e.getKey(), region = regions.get(zone);
            Danger d = danger(file(files, region, day, today), zone);
            JSONObject old = known.optJSONObject(zone);
            if (d == null) {
                if (old != null) knownNow.put(zone, old);
                continue;
            }
            Integer last = null;
            if (old != null && (day.equals(old.optString("day")) || before.equals(old.optString("day")))) last = old.getInt("level");
            else {
                Danger y = danger(file(files, region, before, yesterday), zone);
                if (y != null) last = y.level;
            }
            String text = news(last, d);
            if (text != null) WeatherWatchJob.tell(c, FIRST_ID + (zone.hashCode() & 0xffff), e.getValue(), text);
            knownNow.put(zone, new JSONObject().put("day", day).put("level", d.level));
            if (d.level > 0) found.put(new JSONObject().put("place", e.getValue()).put("level", d.level).put("text", "valanghe " + NAMES[d.level] + (d.where.isEmpty() ? "" : " " + d.where)));
        }
        store.edit().putString("knownAvalanche", knownNow.toString()).putString("resultAvalanche", new JSONObject().put("at", now).put("zones", found).toString()).apply();
    }

    /** Il bollettino di una regione in un giorno, scaricato una volta sola; null se quel giorno non c'è */
    private static JSONObject file(Map<String, JSONObject> files, String region, String day, String ready) throws IOException, JSONException {
        String key = region + day;
        if (!files.containsKey(key)) {
            String text = ready;
            if (text == null) {
                try {
                    text = WeatherWatchJob.get(BASE + day + "/" + day + "-" + region + ".it.json");
                } catch (FileNotFoundException e) {
                    text = "{}";
                }
            }
            files.put(key, new JSONObject(text));
        }
        return files.get(key);
    }

    private static Danger danger(JSONObject file, String zone) throws JSONException {
        JSONArray bulletins = file.optJSONArray("bulletins");
        Danger top = null;
        for (int i = 0; bulletins != null && i < bulletins.length(); i++) {
            JSONObject b = bulletins.getJSONObject(i);
            JSONArray regions = b.optJSONArray("regions"), ratings = b.optJSONArray("dangerRatings");
            boolean mine = false;
            for (int k = 0; regions != null && k < regions.length(); k++) mine |= zone.equals(regions.getJSONObject(k).optString("regionID"));
            for (int k = 0; mine && ratings != null && k < ratings.length(); k++) {
                JSONObject r = ratings.getJSONObject(k), e = r.optJSONObject("elevation");
                int level = level(r.optString("mainValue"));
                if (top == null || level > top.level) top = new Danger(level, e == null ? "" : where(e.optString("lowerBound"), e.optString("upperBound")));
            }
        }
        return top;
    }
}
