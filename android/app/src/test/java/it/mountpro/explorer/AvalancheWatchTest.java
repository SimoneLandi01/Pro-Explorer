package it.mountpro.explorer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class AvalancheWatchTest {

    private static AvalancheWatch.Danger d(int level, String where) {
        return new AvalancheWatch.Danger(level, where);
    }

    @Test
    public void avvisaSoloSeIlGradoCambia() {
        assertNull(AvalancheWatch.news(3, d(3, "sopra 2200 m")));
        assertNull(AvalancheWatch.news(2, null));
        assertNull(AvalancheWatch.news(1, d(0, "")));
        assertEquals("Pericolo valanghe in aumento: da 2 Moderato a 3 Marcato sopra 2200 m", AvalancheWatch.news(2, d(3, "sopra 2200 m")));
        assertEquals("Pericolo valanghe in calo: da 4 Forte a 2 Moderato", AvalancheWatch.news(4, d(2, "")));
        assertEquals("Pericolo valanghe 3 Marcato", AvalancheWatch.news(null, d(3, "")));
    }

    @Test
    public void gradiEQuote() {
        assertEquals(3, AvalancheWatch.level("considerable"));
        assertEquals(0, AvalancheWatch.level("no_snow"));
        assertEquals("sopra il bosco", AvalancheWatch.where("treeline", ""));
        assertEquals("sotto 1800 m", AvalancheWatch.where("", "1800"));
        assertEquals("", AvalancheWatch.where("", ""));
    }

    /** Il giorno è quello italiano, anche poco dopo mezzanotte */
    @Test
    public void giornoItaliano() {
        assertEquals("2026-12-31", AvalancheWatch.day(1798756200000L)); // 22:30 UTC
        assertEquals("2027-01-01", AvalancheWatch.day(1798759800000L)); // 23:30 UTC
    }
}
