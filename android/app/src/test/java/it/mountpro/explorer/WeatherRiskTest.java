package it.mountpro.explorer;

import static org.junit.Assert.*;
import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;
import java.util.TimeZone;
import org.junit.Test;

/** Richiesta 18: quando si avvisa e quando no */
public class WeatherRiskTest {

    private static final long H = WeatherRisk.HOUR;
    private static final TimeZone ROME = TimeZone.getTimeZone("Europe/Rome");
    /** 30/12/2026 alle 10:20 a Roma; le ore cominciano tre giorni prima a mezzanotte */
    private static final long NOW = 1798622400_000L, START = NOW - 20 * 60_000 - 82 * H;
    private static final Set<String> ALL = new HashSet<>(Arrays.asList("temporali", "pioggia", "gelicidio", "neve", "vento", "gelo", "freddo", "nebbia"));
    private static final int N = 82; // l'ora in corso

    private static WeatherRisk.Hours calm(double temp) {
        WeatherRisk.Hours h = new WeatherRisk.Hours();
        h.time = new long[144];
        double[][] v = new double[7][144];
        for (int i = 0; i < 144; i++) h.time[i] = START + i * H;
        Arrays.fill(v[0], temp);
        Arrays.fill(v[1], temp);
        Arrays.fill(v[6], 20000);
        h.temp = v[0]; h.felt = v[1]; h.code = v[2]; h.rain = v[3]; h.snow = v[4]; h.gust = v[5]; h.visibility = v[6];
        return h;
    }

    private static String only(WeatherRisk.Hours h) {
        List<WeatherRisk.Danger> d = WeatherRisk.find(h, NOW, ALL);
        assertEquals(1, d.size());
        return WeatherRisk.text(d.get(0), NOW, ROME);
    }

    private static int count(WeatherRisk.Hours h) {
        return WeatherRisk.find(h, NOW, ALL).size();
    }

    @Test public void giornataTranquillaNessunAvviso() {
        assertEquals(0, count(calm(5)));
    }

    @Test public void temporaliConOrario() {
        WeatherRisk.Hours h = calm(12);
        for (int i = N + 5; i < N + 8; i++) h.code[i] = 95;
        assertEquals("Temporali dalle 15 alle 18", only(h));
    }

    @Test public void passatoELontanoNonContano() {
        WeatherRisk.Hours h = calm(12);
        h.code[N - 1] = 95;
        h.code[N + 26] = 99;
        assertEquals(0, count(h));
    }

    @Test public void domaniMezzanotteEAdesso() {
        WeatherRisk.Hours h = calm(12);
        h.gust[N + 17] = 72.4;
        assertEquals("Vento forte domani dalle 3 alle 4, raffiche fino a 72 km/h", only(h));
        h = calm(12);
        h.gust[N + 14] = 61;
        assertEquals("Vento forte domani da mezzanotte all'una, raffiche fino a 61 km/h", only(h));
        h = calm(12);
        h.gust[N] = 65;
        assertEquals("Vento forte adesso, fino alle 11, raffiche fino a 65 km/h", only(h));
    }

    @Test public void pioggiaSoloSeTantaInTreOre() {
        WeatherRisk.Hours h = calm(12);
        for (int i = N + 2; i < N + 12; i++) h.rain[i] = 3;
        assertEquals(0, count(h));
        for (int i = N + 2; i < N + 5; i++) h.rain[i] = 4; // anche 4+4+3 e 4+3+3 superano i 10 mm
        assertEquals("Pioggia forte dalle 12 alle 17, 18 mm", only(h));
    }

    @Test public void neveSommataSulleOre() {
        WeatherRisk.Hours h = calm(-2);
        for (int i = N + 3; i < N + 11; i++) h.snow[i] = 1;
        assertEquals(0, count(h));
        for (int i = N + 3; i < N + 11; i++) h.snow[i] = 1.5;
        assertEquals("Neve dalle 13 alle 21, circa 12 cm", only(h));
    }

    @Test public void geloSoloSeArrivaDopoGiorniSenza() {
        WeatherRisk.Hours h = calm(3);
        for (int i = N + 15; i < N + 20; i++) h.temp[i] = -2.6;
        assertEquals("Primo gelo domani dall'una alle 6, fino a −3°", only(h));
        h.temp[N - 30] = -1;
        assertEquals(0, count(h));
    }

    @Test public void nebbiaSoloSeDura() {
        WeatherRisk.Hours h = calm(5);
        h.visibility[N + 3] = h.visibility[N + 4] = 100;
        assertEquals(0, count(h));
        h.visibility[N + 5] = 100;
        assertEquals("Nebbia fitta dalle 13 alle 16", only(h));
    }

    @Test public void freddoEPioggiaCheGela() {
        WeatherRisk.Hours h = calm(-8);
        h.felt[N + 2] = -17;
        assertEquals("Freddo intenso dalle 12 alle 13, percepiti −17°", only(h));
        h = calm(1);
        h.code[N + 2] = 66;
        assertEquals("Pioggia che gela dalle 12 alle 13", only(h));
    }

    @Test public void pericoloSpentoNonSiCerca() {
        WeatherRisk.Hours h = calm(12);
        h.code[N + 5] = 95;
        assertEquals(0, WeatherRisk.find(h, NOW, new HashSet<>(Arrays.asList("vento"))).size());
    }

    @Test public void datiMancantiNonInventanoPericoli() {
        WeatherRisk.Hours h = calm(5);
        for (double[] v : new double[][] { h.temp, h.felt, h.code, h.rain, h.snow, h.gust, h.visibility }) Arrays.fill(v, Double.NaN);
        assertEquals(0, count(h));
    }

    @Test public void loStessoPericoloNonSuonaDueVolte() {
        WeatherRisk.Danger d = new WeatherRisk.Danger("vento", NOW + 5 * H, NOW + 9 * H, 70);
        assertTrue(WeatherRisk.isNew(d, 0));
        assertFalse(WeatherRisk.isNew(d, NOW + 8 * H));
        assertFalse(WeatherRisk.isNew(d, NOW));
        assertTrue(WeatherRisk.isNew(d, NOW - 3 * H));
    }
}
