package it.mountpro.explorer;

/**
 * Meteo del widget (richiesta 30): dalla previsione salvata ricava quello che vale adesso, così anche senza rete l'ora è quella
 * giusta. Classe senza Android, provata da WidgetWeatherTest. Stesse regole della pagina: utils/weatherText.ts.
 */
class WidgetWeather {

    /** Previsione: ore (h) e giorni, con l'inizio di ogni giorno in millisecondi */
    static class Forecast {
        WeatherRisk.Hours h;
        double[] isDay;
        long[] day;
        double[] min, max, rain, gust, sunset;
    }

    int code, temp;
    boolean night;
    /** NaN = dato mancante: la riga non si mostra */
    double min, max, rain, gust;
    /** 0 = manca */
    long sunset;

    /** null = la previsione salvata è finita */
    static WidgetWeather at(Forecast f, long now) {
        int i = last(f.h.time, now);
        if (i < 0 || now - f.h.time[i] >= WeatherRisk.HOUR || Double.isNaN(f.h.temp[i]) || Double.isNaN(f.h.code[i])) return null;
        WidgetWeather w = new WidgetWeather();
        boolean more = i + 1 < f.h.time.length;
        double next = more ? f.h.temp[i + 1] : Double.NaN, part = (now - f.h.time[i]) / (double) WeatherRisk.HOUR;
        w.temp = (int) Math.round(Double.isNaN(next) ? f.h.temp[i] : f.h.temp[i] + (next - f.h.temp[i]) * part);
        w.code = hourSky((int) f.h.code[i], more ? f.h.code[i + 1] : Double.NaN);
        w.night = f.isDay[i] == 0;
        int d = last(f.day, now);
        w.min = d < 0 ? Double.NaN : f.min[d];
        w.max = d < 0 ? Double.NaN : f.max[d];
        w.rain = d < 0 ? Double.NaN : f.rain[d];
        w.gust = d < 0 ? Double.NaN : f.gust[d];
        w.sunset = d < 0 || Double.isNaN(f.sunset[d]) ? 0 : (long) f.sunset[d] * 1000;
        return w;
    }

    private static int last(long[] times, long now) {
        int i = times.length - 1;
        while (i >= 0 && times[i] > now) i--;
        return i;
    }

    /** Pioggia, neve e temporali sono scritti nell'ora dopo (difetto 176) */
    static int hourSky(int code, double next) {
        return Double.isNaN(next) || (code < 51 && next < 51) ? code : (int) next;
    }

    /** Le stesse parole di weatherDescription: tests/widget.test.ts controlla che restino uguali */
    static String sky(int code) {
        if (code == 0) return "Cielo sereno";
        if (code == 1) return "Quasi sereno";
        if (code == 2) return "Nuvolosità variabile";
        if (code == 3) return "Cielo coperto";
        if (code <= 48) return "Nebbia o nubi basse";
        if (code == 56 || code == 57 || code == 66 || code == 67) return "Pioggia che gela";
        if (code <= 67) return "Pioggia";
        if (code <= 77) return "Neve o nevischio";
        if (code <= 82) return "Rovesci di pioggia";
        if (code <= 86) return "Rovesci di neve";
        if (code >= 95) return "Temporali";
        return "Variabile";
    }

    /** Lo stesso disegno di components/weatherIcons.tsx */
    static String icon(int code, boolean night) {
        if (code <= 1) return night ? "luna" : "sole";
        if (code <= 3) return "nuvola";
        if (code <= 48) return "nebbia";
        if (code <= 67) return "pioggia";
        if (code <= 77) return "neve";
        if (code <= 82) return "pioggia";
        if (code <= 86) return "neve";
        return "temporale";
    }
}
