package it.mountpro.explorer;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertFalse;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNotSame;
import static org.junit.Assert.assertNull;
import static org.junit.Assert.assertThrows;
import static org.junit.Assert.assertTrue;

import java.io.File;
import java.io.IOException;
import java.io.RandomAccessFile;
import org.junit.Rule;
import org.junit.Test;
import org.junit.rules.TemporaryFolder;

/** Richiesta 45: la coda dei download non perde niente se l'app si chiude */
public class DownloadQueueTest {

    @Rule
    public final TemporaryFolder tmp = new TemporaryFolder();

    private static final long P = DownloadQueue.PIECE;

    private DownloadQueue.Job map(String url) {
        return new DownloadQueue.Job("vector", url, "Mappa", 2 * P + 100, false);
    }

    private static void write(File f, long bytes) throws IOException {
        try (RandomAccessFile r = new RandomAccessFile(f, "rw")) {
            r.setLength(bytes);
        }
    }

    @Test
    public void riprendeDaDovEraDopoLaChiusura() throws IOException {
        DownloadQueue q = new DownloadQueue(tmp.getRoot());
        DownloadQueue.Job j = map("https://a");
        q.add(j);
        assertEquals(3, j.pieces());
        write(q.partial(j, 0), P);
        q.finish(j, 0);
        write(q.partial(j, 1), 1000); // a metà quando l'app si chiude
        DownloadQueue r = new DownloadQueue(tmp.getRoot());
        DownloadQueue.Job k = r.job("vector");
        assertEquals(1, r.next(k));
        assertEquals(P + 1000, r.done(k));
        assertNotNull(r.ready(k, 0));
    }

    @Test
    public void iPezziRitiratiNonSiRiscaricanoENonOccupanoSpazio() throws IOException {
        DownloadQueue q = new DownloadQueue(tmp.getRoot());
        DownloadQueue.Job j = map("https://a");
        q.add(j);
        for (int i = 0; i < 3; i++) {
            write(q.partial(j, i), j.to(i) - j.from(i));
            q.finish(j, i);
        }
        assertEquals(-1, q.next(j));
        assertNull(q.current());
        q.consume("vector", 0);
        q.consume("vector", 2); // fuori ordine: ignorato
        assertNull(q.ready(j, 0));
        assertNotNull(q.ready(j, 2));
        DownloadQueue r = new DownloadQueue(tmp.getRoot());
        assertEquals(1, r.job("vector").consumed);
        assertEquals(j.total, r.done(r.job("vector")));
    }

    @Test
    public void unPezzoTagliatoNonVale() throws IOException {
        DownloadQueue q = new DownloadQueue(tmp.getRoot());
        DownloadQueue.Job j = map("https://a");
        q.add(j);
        write(q.partial(j, 0), P - 1);
        assertThrows(IOException.class, () -> q.finish(j, 0));
        assertEquals(0, q.next(j));
        assertFalse(q.partial(j, 0).exists());
    }

    @Test
    public void laStessaMappaContinuaUnaNuovaRicomincia() throws IOException {
        DownloadQueue q = new DownloadQueue(tmp.getRoot());
        q.add(map("https://a"));
        write(q.partial(q.job("vector"), 0), P);
        q.finish(q.job("vector"), 0);
        q.add(map("https://a"));
        assertEquals(P, q.done(q.job("vector")));
        q.add(map("https://b"));
        assertEquals(1, q.jobs().size());
        assertEquals(0, q.done(q.job("vector")));
    }

    /** Richiesta 47: una zona sono tratti sparsi dello stesso file, messi in fila */
    @Test
    public void unaZonaEFattaDiTrattiDelFile() throws IOException {
        String tratti = "0-100,5000-50,90000-" + P;
        DownloadQueue.Job j = new DownloadQueue.Job("vectorbz", "https://a", "Alto Adige", 150 + P, false, tratti, 90000 + P);
        assertEquals(0, j.inFile(0));
        assertEquals(99, j.inFile(99));
        assertEquals(100, j.rangeEnd(99));
        assertEquals(5000, j.inFile(100));
        assertEquals(150, j.rangeEnd(100));
        assertEquals(90000, j.inFile(150));
        assertEquals(150 + P, j.rangeEnd(P)); // il secondo pezzo comincia a metà dell'ultimo tratto
        assertEquals(90000 + P - 150, j.inFile(P));
        DownloadQueue q = new DownloadQueue(tmp.getRoot());
        q.add(j);
        DownloadQueue.Job k = new DownloadQueue(tmp.getRoot()).job("vectorbz");
        assertTrue(k.same(j));
        assertEquals(90000 + P, k.fileBytes);
        assertEquals(90000, k.inFile(150));
    }

    @Test
    public void unaZonaConTrattiCambiatiRicomincia() throws IOException {
        DownloadQueue q = new DownloadQueue(tmp.getRoot());
        q.add(new DownloadQueue.Job("vectorbz", "https://a", "x", 200, false, "0-100,500-100", 1000));
        write(q.partial(q.job("vectorbz"), 0), 120);
        q.add(new DownloadQueue.Job("vectorbz", "https://a", "x", 200, false, "0-100,500-100", 1000));
        assertEquals(120, q.done(q.job("vectorbz")));
        q.add(new DownloadQueue.Job("vectorbz", "https://a", "x", 200, false, "0-100,600-100", 1000));
        assertEquals(0, q.done(q.job("vectorbz")));
    }

    @Test
    public void ricominciareFermaChiStavaScaricando() throws IOException {
        DownloadQueue q = new DownloadQueue(tmp.getRoot());
        q.add(new DownloadQueue.Job("vectorbz", "https://a", "x", 200, false, "0-100,500-100", 1000));
        DownloadQueue.Job old = q.job("vectorbz");
        write(q.partial(old, 0), 120);
        q.restart("vectorbz");
        assertNotSame(old, q.job("vectorbz"));
        assertTrue(old.same(q.job("vectorbz")));
        assertEquals(0, q.done(q.job("vectorbz")));
        // Il vecchio finisce il suo pezzo: non deve entrare nel download ricominciato
        write(q.partial(old, 0), 200);
        q.finish(old, 0);
        assertNull(q.ready(q.job("vectorbz"), 0));
        assertEquals(0, q.done(q.job("vectorbz")));
    }

    @Test
    public void iTrattiSbagliatiNonEntranoInCoda() {
        for (String s : new String[] { "0-100", "0-100,950-100", "0-0,0-200", "x" }) {
            assertThrows(s, RuntimeException.class, () -> new DownloadQueue.Job("vectorbz", "https://a", "x", 200, false, s, 1000));
        }
    }

    @Test
    public void annullaTogliTutto() throws IOException {
        DownloadQueue q = new DownloadQueue(tmp.getRoot());
        q.add(map("https://a"));
        q.setPaused(true);
        assertTrue(new DownloadQueue(tmp.getRoot()).paused());
        write(q.partial(q.job("vector"), 0), 500);
        q.clear();
        assertTrue(q.jobs().isEmpty());
        assertFalse(q.paused());
        assertEquals(1, tmp.getRoot().listFiles().length); // solo l'elenco, vuoto
    }
}
