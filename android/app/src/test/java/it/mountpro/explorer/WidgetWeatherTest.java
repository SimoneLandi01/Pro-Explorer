package it.mountpro.explorer;

import static org.junit.Assert.*;

import java.util.Arrays;
import org.junit.Test;

public class WidgetWeatherTest {

    private static final long HOUR = 3_600_000, START = 1_798_585_200_000L; // mezzanotte a Canazei

    private static WidgetWeather.Forecast two() {
        WidgetWeather.Forecast f = new WidgetWeather.Forecast();
        f.h = new WeatherRisk.Hours();
        f.h.time = new long[48];
        f.h.temp = new double[48];
        f.h.code = new double[48];
        f.isDay = new double[48];
        for (int i = 0; i < 48; i++) {
            f.h.time[i] = START + i * HOUR;
            f.h.temp[i] = i;
            f.isDay[i] = i % 24 >= 8 && i % 24 < 17 ? 1 : 0;
        }
        f.day = new long[] { START, START + 24 * HOUR };
        f.min = new double[] { -6, -9 };
        f.max = new double[] { -1, 2 };
        f.rain = new double[] { 53, Double.NaN };
        f.gust = new double[] { 14, 40 };
        f.sunset = new double[] { START / 1000.0 + 59640, Double.NaN };
        return f;
    }

    @Test
    public void valeLOraPresenteAncheConUnaPrevisioneDiIeri() {
        WidgetWeather a = WidgetWeather.at(two(), START + 10 * HOUR + HOUR / 2 + 60_000), b = WidgetWeather.at(two(), START + 30 * HOUR);
        assertEquals(11, a.temp);
        assertFalse(a.night);
        assertEquals(-6, a.min, 0);
        assertEquals(START + 59_640_000L, a.sunset);
        assertEquals(30, b.temp);
        assertTrue(b.night);
        assertEquals(2, b.max, 0);
        assertTrue(Double.isNaN(b.rain));
        assertEquals(0, b.sunset);
    }

    @Test
    public void previsioneFinitaOMancanteNonInventaNiente() {
        assertNull(WidgetWeather.at(two(), START + 48 * HOUR));
        assertNull(WidgetWeather.at(two(), START - 1));
        WidgetWeather.Forecast f = two();
        Arrays.fill(f.h.temp, Double.NaN);
        assertNull(WidgetWeather.at(f, START + HOUR));
    }

    @Test
    public void laPioggiaDellOraCheCominciaStaNelCodiceDopo() {
        WidgetWeather.Forecast f = two();
        f.h.code[11] = 95;
        assertEquals("Temporali", WidgetWeather.sky(WidgetWeather.at(f, START + 10 * HOUR).code));
        assertEquals("Cielo sereno", WidgetWeather.sky(WidgetWeather.at(f, START + 11 * HOUR).code));
        assertEquals("luna", WidgetWeather.icon(0, true));
        assertEquals("sole", WidgetWeather.icon(1, false));
    }
}
