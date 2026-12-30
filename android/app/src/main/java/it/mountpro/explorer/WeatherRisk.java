package it.mountpro.explorer;

import java.util.ArrayList;
import java.util.Calendar;
import java.util.List;
import java.util.Set;
import java.util.TimeZone;

/**
 * Pericoli meteo delle prossime 24 ore, da una previsione ora per ora (richiesta 18). Soglie scelte su un anno di dati veri:
 * docs/info-disponibili.md. Gli stessi nomi e numeri sono in services/weatherAlerts.ts. Niente Android qui dentro: WeatherRiskTest.
 */
final class WeatherRisk {

    static final double RAIN_3H = 10, SNOW_24H = 10, GUST = 60, COLD = -15, FOG_M = 200;
    static final int FOG_HOURS = 3;
    static final long HOUR = 3600_000;

    /** Previsione ora per ora; NaN = dato mancante. time in millisecondi, compresi i tre giorni passati */
    static final class Hours {
        long[] time;
        double[] temp, felt, code, rain, snow, gust, visibility;
    }

    static final class Danger {
        final String kind;
        final long from, to;
        final double value;

        Danger(String kind, long from, long to, double value) {
            this.kind = kind;
            this.from = from;
            this.to = to;
            this.value = value;
        }
    }

    private interface Test {
        boolean at(int hour);
    }

    static List<Danger> find(Hours h, long now, Set<String> kinds) {
        List<Danger> out = new ArrayList<>();
        int a = 0;
        while (a < h.time.length && h.time[a] + HOUR <= now) a++;
        int b = a;
        while (b < h.time.length && h.time[b] < now + 24 * HOUR) b++;
        if (a == b) return out;
        final int end = b;
        if (kinds.contains("temporali")) add(out, "temporali", h, a, b, i -> h.code[i] >= 95, null);
        if (kinds.contains("pioggia")) add(out, "pioggia", h, a, b, i -> {
            // L'ora fa parte di almeno una finestra di 3 ore con tanta pioggia
            for (int s = i - 2; s <= i; s++) if (s >= 0 && s + 2 < end && sum(h.rain, s, s + 3) >= RAIN_3H) return true;
            return false;
        }, h.rain);
        if (kinds.contains("gelicidio")) add(out, "gelicidio", h, a, b, i -> h.code[i] == 56 || h.code[i] == 57 || h.code[i] == 66 || h.code[i] == 67, null);
        if (kinds.contains("neve") && sum(h.snow, a, b) >= SNOW_24H) add(out, "neve", h, a, b, i -> h.snow[i] > 0, h.snow);
        if (kinds.contains("vento")) add(out, "vento", h, a, b, i -> h.gust[i] >= GUST, h.gust);
        if (kinds.contains("gelo") && mildBefore(h, a)) add(out, "gelo", h, a, b, i -> h.temp[i] < 0, h.temp);
        if (kinds.contains("freddo")) add(out, "freddo", h, a, b, i -> h.felt[i] <= COLD, h.felt);
        if (kinds.contains("nebbia")) add(out, "nebbia", h, a, b, i -> {
            int n = 1;
            for (int k = i - 1; k >= 0 && h.visibility[k] < FOG_M; k--) n++;
            for (int k = i + 1; k < end && h.visibility[k] < FOG_M; k++) n++;
            return h.visibility[i] < FOG_M && n >= FOG_HOURS;
        }, null);
        return out;
    }

    /** In quota gela metà dell'anno: conta solo il gelo che arriva dopo tre giorni senza */
    private static boolean mildBefore(Hours h, int a) {
        if (a < 72) return false;
        for (int i = a - 72; i < a; i++) if (!(h.temp[i] >= 0)) return false;
        return true;
    }

    private static double sum(double[] v, int from, int to) {
        double s = 0;
        for (int i = Math.max(0, from); i < to; i++) if (!Double.isNaN(v[i])) s += v[i];
        return s;
    }

    /** Dalla prima all'ultima ora di pericolo. Il valore è il totale per pioggia e neve, il più forte per vento e freddo. */
    private static void add(List<Danger> out, String kind, Hours h, int a, int b, Test test, double[] v) {
        int first = -1, last = -1;
        double value = Double.NaN;
        for (int i = a; i < b; i++) if (test.at(i)) {
            if (first < 0) first = i;
            last = i;
            if (v == null || Double.isNaN(v[i])) continue;
            boolean total = v == h.rain || v == h.snow, lowest = v == h.temp || v == h.felt;
            value = Double.isNaN(value) ? v[i] : total ? value + v[i] : lowest ? Math.min(value, v[i]) : Math.max(value, v[i]);
        }
        if (first >= 0) out.add(new Danger(kind, h.time[first], h.time[last] + HOUR, value));
    }

    /** Già avvisato: lo stesso pericolo, o uno che comincia entro 6 ore dalla fine di quello, non suona di nuovo */
    static boolean isNew(Danger d, long knownUntil) {
        return d.from > knownUntil + 6 * HOUR;
    }

    /** «Temporali dalle 15 alle 18», «Vento forte domani dalle 3, raffiche fino a 72 km/h» */
    static String text(Danger d, long now, TimeZone zone) {
        String what, extra = "";
        long n = Math.round(d.value);
        switch (d.kind) {
            case "temporali": what = "Temporali"; break;
            case "pioggia": what = "Pioggia forte"; extra = ", " + n + " mm"; break;
            case "gelicidio": what = "Pioggia che gela"; break;
            case "neve": what = "Neve"; extra = ", circa " + n + " cm"; break;
            case "vento": what = "Vento forte"; extra = ", raffiche fino a " + n + " km/h"; break;
            case "gelo": what = "Primo gelo"; extra = ", fino a " + degrees(n); break;
            case "freddo": what = "Freddo intenso"; extra = ", percepiti " + degrees(n); break;
            default: what = "Nebbia fitta";
        }
        Calendar c = Calendar.getInstance(zone);
        c.setTimeInMillis(now);
        int today = c.get(Calendar.DAY_OF_YEAR);
        c.setTimeInMillis(d.from);
        boolean started = d.from <= now, tomorrow = !started && c.get(Calendar.DAY_OF_YEAR) != today;
        int from = c.get(Calendar.HOUR_OF_DAY);
        c.setTimeInMillis(d.to);
        int to = c.get(Calendar.HOUR_OF_DAY);
        String when = started ? " adesso, fino " + at(to, "alle ", "all'") : (tomorrow ? " domani " : " ") + at(from, "dalle ", "dall'") + " " + at(to, "alle ", "all'");
        return what + when + extra;
    }

    private static String degrees(long n) {
        return (n < 0 ? "−" + -n : "" + n) + "°";
    }

    private static String at(int hour, String many, String one) {
        return hour == 0 ? (many.startsWith("d") ? "da mezzanotte" : "a mezzanotte") : hour == 1 ? one + "una" : many + hour;
    }
}
