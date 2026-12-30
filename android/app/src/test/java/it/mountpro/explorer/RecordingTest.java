package it.mountpro.explorer;

import static org.junit.Assert.*;
import java.io.File;
import java.io.FileWriter;
import java.util.Properties;
import org.junit.Before;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/** Richiesta 17: l'uscita resta sul telefono qualunque cosa succeda. Si lancia con: gradlew testDebugUnitTest */
public class RecordingTest {

    private static final double LAT = 46.4769, LNG = 11.7706, M = 1 / 111195.0;
    private static final long T0 = 1_700_000_000_000L;
    @Rule public TemporaryFolder tmp = new TemporaryFolder();
    private File dir;

    @Before public void folder() {
        dir = new File(tmp.getRoot(), "registrazione");
    }

    private Recording start(double[][] route) throws Exception {
        Properties p = new Properties();
        p.setProperty("barometer", "true");
        p.setProperty("limit", "50");
        return Recording.create(dir, p, route, T0);
    }

    private static void walk(Recording r, int from, int to) throws Exception {
        for (int i = from; i < to; i++) {
            r.steps = i * 8;
            r.fix(T0 + i * 5000L, LAT + i * 6 * M, LNG, 5, 1465 + i, 1.2);
        }
    }

    private static void same(Recording a, Recording b) {
        assertEquals(a.points.size(), b.points.size());
        assertEquals(a.math.meters, b.math.meters, 0.5);
        assertEquals(a.math.totalUp(), b.math.totalUp(), 0.1);
        assertEquals(a.math.movingMs, b.math.movingMs);
        assertEquals(a.steps, b.steps);
    }

    @Test public void chiusaDaAndroidSiRiprendeUguale() throws Exception {
        Recording r = start(null);
        walk(r, 0, 100);
        Recording again = Recording.load(dir);
        same(r, again);
        assertEquals(Recording.ON, again.state());
        walk(r, 100, 150);
        walk(again, 100, 150);
        same(r, again);
    }

    @Test public void lePauseNonContanoNelTempo() throws Exception {
        Recording r = start(null);
        walk(r, 0, 100);
        r.pause(T0 + 500_000);
        assertEquals(500_000, r.elapsed(T0 + 9_000_000));
        r.resume(T0 + 1_500_000);
        assertEquals(600_000, r.elapsed(T0 + 1_600_000));
        r.stop(T0 + 1_600_000);
        Recording again = Recording.load(dir);
        assertEquals(Recording.STOPPED, again.state());
        assertEquals(600_000, again.elapsed(T0 + 9_000_000));
    }

    @Test public void dopoLaPausaNienteStradaFinta() throws Exception {
        Recording r = start(null);
        walk(r, 0, 100);
        double m = r.math.meters;
        r.pause(T0 + 500_000);
        r.resume(T0 + 600_000);
        walk(r, 1000, 1001);
        assertEquals(m, r.math.meters, 0);
        assertEquals(1, (int) r.points.get(r.points.size() - 1)[7]);
        same(r, Recording.load(dir));
    }

    @Test public void ultimaRigaScrittaAMeta() throws Exception {
        Recording r = start(null);
        walk(r, 0, 50);
        try (FileWriter w = new FileWriter(new File(dir, "punti.csv"), true)) {
            w.write("0,1700000250000,46.47");
        }
        same(r, Recording.load(dir));
    }

    @Test public void ilPercorsoDaSeguireSiRitrova() throws Exception {
        Recording r = start(new double[][] { { LAT, LAT + 2000 * M }, { LNG, LNG }, { 0, 2000 }, { 300, 0 } });
        walk(r, 0, 100);
        Recording again = Recording.load(dir);
        assertEquals(r.route.left, again.route.left, 1);
        assertEquals(300 * r.route.left / 2000, again.route.climbLeft, 1);
        again.setLimit(100);
        assertEquals(100, Recording.load(dir).route.limit, 0);
    }

    @Test public void senzaUscitaNienteDaRiprendere() throws Exception {
        assertNull(Recording.load(dir));
        walk(start(null), 0, 5);
        Recording.delete(dir);
        assertNull(Recording.load(dir));
    }

    /** «Segui» si può premere anche a uscita iniziata, cambiare e togliere: dopo una chiusura forzata resta com'era */
    @Test public void percorsoSceltoDuranteLUscita() throws Exception {
        Recording r = start(null);
        walk(r, 0, 20);
        assertNull(r.route);
        double[][] line = new double[4][101];
        for (int i = 0; i <= 100; i++) {
            line[0][i] = LAT + i * 10 * M;
            line[1][i] = LNG;
            line[2][i] = i * 10;
            line[3][i] = 100 - i;
        }
        r.follow("t1", "Prova", line);
        assertEquals(0, r.route.away, 1);
        assertEquals(886, r.route.left, 3);
        Recording again = Recording.load(dir);
        assertEquals("Prova", again.config.getProperty("routeName"));
        assertEquals(886, again.route.left, 3);
        r.follow("", "", null);
        assertNull(r.route);
        assertNull(Recording.load(dir).route);
    }
}
