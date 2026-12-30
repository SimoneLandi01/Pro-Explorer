package it.mountpro.explorer;

import static org.junit.Assert.*;
import org.junit.Test;

/** Richiesta 17. Si lancia con: gradlew testDebugUnitTest */
public class TrackMathTest {

    private static final double LAT = 46.4769, LNG = 11.7706, M = 1 / 111195.0;

    /** n punti verso nord ogni 5 s, passo in metri, quota da una funzione */
    private static TrackMath walk(int n, double step, java.util.function.IntToDoubleFunction alt) {
        TrackMath t = new TrackMath(true);
        for (int i = 0; i < n; i++) t.add(i * 5000L, LAT + i * step * M, LNG, 5, alt.applyAsDouble(i), step / 5);
        return t;
    }

    @Test public void distanzaSalitaETempoInMovimento() {
        TrackMath t = walk(201, 6, i -> 1465 + i);
        assertEquals(1200, t.meters, 2);
        assertEquals(200, t.totalUp(), 0.01);
        assertEquals(0, t.totalDown(), 0.01);
        assertEquals(1_000_000, t.movingMs, 1);
        assertEquals(1.2, t.maxSpeed, 0.01);
        assertEquals(720, t.verticalRate, 15);
        assertEquals(16.7, t.slope, 1);
    }

    @Test public void salitaEDiscesaComeUtilsClimb() {
        // Su di 100, giù di 40, su di 20: in ogni momento salita - discesa = quota di adesso - partenza
        TrackMath t = new TrackMath(true);
        double[] legs = { 100, -40, 20 };
        double alt = 1500;
        int i = 0;
        for (double leg : legs) for (int k = 0; k < 20; k++, i++) {
            t.add(i * 5000L, LAT + i * 6 * M, LNG, 5, alt, 1.2);
            assertEquals(alt - 1500, t.totalUp() - t.totalDown(), 0.001);
            alt += leg / 20;
        }
        t.add(i * 5000L, LAT + i * 6 * M, LNG, 5, alt, 1.2);
        assertEquals(120, t.totalUp(), 0.001);
        assertEquals(40, t.totalDown(), 0.001);
    }

    @Test public void piccoliSaliscendiNonGonfiano() {
        TrackMath t = walk(200, 6, i -> 1465 + (i % 2) * 2);
        assertTrue("salita " + t.totalUp(), t.totalUp() <= 2.01);
    }

    @Test public void daFermiIlGpsCheBallaNonConta() {
        TrackMath t = new TrackMath(true);
        for (int i = 0; i < 500; i++) t.add(i * 5000L, LAT + Math.sin(i) * 3 * M, LNG + Math.cos(i * 1.7) * 2 * M, 12, 1465, 0);
        assertTrue("metri " + t.meters, t.meters < 30);
    }

    @Test public void saltiEPuntiIncertiScartati() {
        TrackMath t = walk(10, 6, i -> 1465);
        double before = t.meters;
        assertFalse(t.add(50_000, LAT + 5000 * M, LNG, 5, 1465, 1)); // 5 km in 5 secondi
        assertFalse(t.add(55_000, LAT + 90 * M, LNG, 80, 1465, 1)); // incerto di 80 m
        assertEquals(before, t.meters, 0);
    }

    @Test public void inPausaNonSiConta() {
        TrackMath t = walk(11, 6, i -> 1465 + i * 5);
        double m = t.meters, up = t.totalUp();
        t.breakHere();
        assertEquals(up, t.totalUp(), 0.001);
        t.add(3_600_000, LAT + 3000 * M, LNG, 5, 2000, 1);
        assertEquals(m, t.meters, 0);
        assertEquals(up, t.totalUp(), 0.001);
        assertEquals(0, t.totalDown(), 0.001);
    }

    @Test public void senzaQuotaLaDistanzaValeLoStesso() {
        TrackMath t = walk(101, 6, i -> Double.NaN);
        assertEquals(600, t.meters, 1);
        assertEquals(0, t.totalUp(), 0);
        assertTrue(Double.isNaN(t.slope));
    }

    /** Misurato a telefono fermo il 30/12/2026: secondi, metri dal primo punto, precisione. La velocità era sempre 0. */
    @Test public void fermoMentreIlGpsBalla() {
        int[][] seen = { { 0, 0, 25 }, { 4, 24, 16 }, { 8, 24, 7 }, { 12, 30, 17 }, { 16, 25, 22 }, { 20, 27, 19 }, { 24, 28, 18 }, { 30, 31, 15 }, { 36, 30, 11 }, { 42, 27, 10 } };
        TrackMath m = new TrackMath(true);
        double la = 46.4769, ln = 11.7706, u = 1 / 111195.0;
        for (int[] f : seen) m.add(f[0] * 1000L, la + f[1] * u, ln, f[2], 1465, 0);
        assertEquals(0, m.meters, 0);
    }

    /** Salita lentissima che il GPS legge come ferma: la strada si conta lo stesso */
    @Test public void pianissimoSiContaLoStesso() {
        TrackMath m = new TrackMath(true);
        for (int i = 0; i <= 400; i++) m.add(i * 5000L, 46.4769 + i * 1.25 / 111195.0, 11.7706, 6, 1465, 0);
        assertEquals(500, m.meters, 16);
    }
}
