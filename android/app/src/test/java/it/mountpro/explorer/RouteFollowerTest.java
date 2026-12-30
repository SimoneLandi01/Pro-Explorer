package it.mountpro.explorer;

import static org.junit.Assert.*;
import org.junit.Test;

/** Richieste 17 e 26. Si lancia con: gradlew testDebugUnitTest */
public class RouteFollowerTest {

    private static final double LAT = 46.4769, LNG = 11.7706, M = 1 / 111195.0, E = M / Math.cos(Math.toRadians(LAT));

    /** Percorso dai suoi punti in metri (nord, est); sale di 10 m ogni 100 */
    private static RouteFollower route(double limit, double[]... ne) {
        int n = ne.length;
        double[] la = new double[n], ln = new double[n], m = new double[n], up = new double[n];
        for (int i = 0; i < n; i++) {
            la[i] = LAT + ne[i][0] * M;
            ln[i] = LNG + ne[i][1] * E;
            m[i] = i == 0 ? 0 : m[i - 1] + Math.hypot(ne[i][0] - ne[i - 1][0], ne[i][1] - ne[i - 1][1]);
        }
        for (int i = 0; i < n; i++) up[i] = (m[n - 1] - m[i]) / 10;
        return new RouteFollower(la, ln, m, up, limit);
    }

    private static RouteFollower.Event at(RouteFollower r, int second, double north, double east) {
        return r.update(second * 1000L, LAT + north * M, LNG + east * E, 8);
    }

    @Test public void quantoManca() {
        RouteFollower r = route(50, new double[] { 0, 0 }, new double[] { 2000, 0 });
        at(r, 0, 500, 10);
        assertEquals(10, r.away, 0.2);
        assertEquals(1500, r.left, 2);
        assertEquals(150, r.climbLeft, 0.3);
    }

    @Test public void avvisaDopoVentiSecondiEAlRientro() {
        RouteFollower r = route(50, new double[] { 0, 0 }, new double[] { 2000, 0 });
        assertEquals(RouteFollower.Event.NONE, at(r, 0, 300, 0));
        assertEquals(RouteFollower.Event.NONE, at(r, 5, 300, 70));
        assertEquals(RouteFollower.Event.NONE, at(r, 20, 300, 80));
        assertEquals(RouteFollower.Event.LEFT, at(r, 25, 300, 90));
        assertEquals("un avviso solo", RouteFollower.Event.NONE, at(r, 60, 300, 120));
        assertEquals("sul limite non basta", RouteFollower.Event.NONE, at(r, 70, 300, 45));
        assertEquals(RouteFollower.Event.BACK, at(r, 80, 300, 20));
    }

    @Test public void unaLetturaSbagliataNonAvvisa() {
        RouteFollower r = route(50, new double[] { 0, 0 }, new double[] { 2000, 0 });
        at(r, 0, 300, 0);
        at(r, 5, 300, 90);
        at(r, 10, 310, 0);
        assertEquals(RouteFollower.Event.NONE, at(r, 30, 320, 90));
        assertEquals("GPS incerto", RouteFollower.Event.NONE, r.update(60_000, LAT + 320 * M, LNG + 90 * E, 60));
    }

    @Test public void lontaniDallaPartenzaNessunAvviso() {
        RouteFollower r = route(50, new double[] { 0, 0 }, new double[] { 2000, 0 });
        for (int s = 0; s < 300; s += 5) assertEquals(RouteFollower.Event.NONE, at(r, s, -400 + s, 0));
        assertFalse(r.out);
    }

    @Test public void andataERitornoSulloStessoSentiero() {
        RouteFollower r = route(50, new double[] { 0, 0 }, new double[] { 1500, 0 }, new double[] { 0, 0 });
        for (int s = 0; s <= 1000; s += 5) at(r, s, s, 0);
        assertEquals("all'andata mancano ancora 2 km", 2000, r.left, 30);
        for (int s = 1005; s <= 1500; s += 5) at(r, s, s, 0);
        for (int s = 1505; s <= 2500; s += 5) at(r, s, 3000 - s, 0);
        assertEquals("al ritorno manca mezzo km", 500, r.left, 30);
    }

    @Test public void giroAdAnelloAllaPartenzaMancaTutto() {
        RouteFollower r = route(50, new double[] { 0, 0 }, new double[] { 1000, 0 }, new double[] { 1000, 1000 }, new double[] { 0, 1000 }, new double[] { 0, 0 });
        at(r, 0, 2, 2);
        assertTrue("mancano " + r.left, r.left > 3900);
    }

    @Test public void partenzaDaMetaPercorso() {
        RouteFollower r = route(50, new double[] { 0, 0 }, new double[] { 5000, 0 });
        at(r, 0, 3000, 5);
        assertEquals(2000, r.left, 5);
    }
}
