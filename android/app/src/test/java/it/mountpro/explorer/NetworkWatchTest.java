package it.mountpro.explorer;

import static org.junit.Assert.*;
import org.junit.Test;

/** Richiesta 28 */
public class NetworkWatchTest {

    @Test public void avvisaSoloSeDura() {
        NetworkWatch w = new NetworkWatch();
        assertFalse(w.changed(true, 0));
        assertFalse(w.changed(false, 10_000));
        assertFalse(w.changed(true, 40_000)); // tornata subito
        assertFalse(w.changed(false, 50_000));
        assertFalse(w.changed(false, 100_000));
        assertTrue(w.changed(false, 110_000));
        assertFalse(w.changed(false, 500_000)); // una volta sola
        assertFalse(w.changed(true, 600_000));
        assertTrue(w.changed(true, 660_000));
    }

    @Test public void partireSenzaReteNonAvvisa() {
        NetworkWatch w = new NetworkWatch();
        assertFalse(w.changed(false, 0));
        assertFalse(w.changed(false, 900_000));
    }
}
