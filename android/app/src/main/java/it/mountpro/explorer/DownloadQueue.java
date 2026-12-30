package it.mountpro.explorer;

import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Properties;

/**
 * File da scaricare, a pezzi, con lo stato su disco: chiudere l'app o spegnere il telefono non butta via niente (richiesta 45).
 * I pezzi pronti li ritira la pagina, che li scrive nel suo archivio e li fa cancellare: così un file non occupa mai il doppio.
 * Senza Android dentro: si prova con DownloadQueueTest.
 */
final class DownloadQueue {

    static final int PIECE = 8 * 1024 * 1024;

    static final class Job {
        final String id, url, label;
        final long total;
        /** File intero in un pezzo solo (l'APK), che la pagina non ritira */
        final boolean single;
        /** Pezzi già ritirati dalla pagina */
        int consumed;

        Job(String id, String url, String label, long total, boolean single) {
            this.id = id;
            this.url = url;
            this.label = label;
            this.total = total;
            this.single = single;
        }

        long pieceBytes() {
            return single ? total : PIECE;
        }

        int pieces() {
            return (int) ((total + pieceBytes() - 1) / pieceBytes());
        }

        long from(int piece) {
            return piece * pieceBytes();
        }

        /** Primo byte dopo il pezzo */
        long to(int piece) {
            return Math.min(total, from(piece + 1));
        }
    }

    private final File dir;
    private final List<Job> jobs = new ArrayList<>();
    private boolean paused;

    DownloadQueue(File dir) throws IOException {
        this.dir = dir;
        if (!dir.isDirectory() && !dir.mkdirs()) throw new IOException("cartella dei download non creata");
        Properties p = new Properties();
        File f = new File(dir, "coda");
        if (!f.exists()) return;
        try (FileInputStream in = new FileInputStream(f)) {
            p.load(in);
        }
        paused = "si".equals(p.getProperty("pausa"));
        try {
            for (int i = 0; p.getProperty(i + ".id") != null; i++) {
                Job j = new Job(p.getProperty(i + ".id"), p.getProperty(i + ".url"), p.getProperty(i + ".nome"), Long.parseLong(p.getProperty(i + ".byte")), "si".equals(p.getProperty(i + ".intero")));
                j.consumed = Integer.parseInt(p.getProperty(i + ".ritirati"));
                jobs.add(j);
            }
        } catch (RuntimeException e) {
            throw new IOException("coda dei download rovinata", e);
        }
    }

    private void save() throws IOException {
        Properties p = new Properties();
        p.setProperty("pausa", paused ? "si" : "no");
        for (int i = 0; i < jobs.size(); i++) {
            Job j = jobs.get(i);
            p.setProperty(i + ".id", j.id);
            p.setProperty(i + ".url", j.url);
            p.setProperty(i + ".nome", j.label);
            p.setProperty(i + ".byte", String.valueOf(j.total));
            p.setProperty(i + ".intero", j.single ? "si" : "no");
            p.setProperty(i + ".ritirati", String.valueOf(j.consumed));
        }
        File tmp = new File(dir, "coda.tmp"), f = new File(dir, "coda");
        try (FileOutputStream out = new FileOutputStream(tmp)) {
            p.store(out, null);
            out.getFD().sync();
        }
        // Su Android rename sostituisce il file; altrove (prove sul computer) può servire toglierlo prima
        if (!tmp.renameTo(f) && !(f.delete() && tmp.renameTo(f))) throw new IOException("coda dei download non salvata");
    }

    synchronized List<Job> jobs() {
        return new ArrayList<>(jobs);
    }

    synchronized Job job(String id) {
        for (Job j : jobs) if (j.id.equals(id)) return j;
        return null;
    }

    synchronized boolean paused() {
        return paused;
    }

    synchronized void setPaused(boolean on) throws IOException {
        paused = on;
        save();
    }

    /** Lo stesso file già in coda continua da dov'era; una versione diversa prende il suo posto, da capo */
    synchronized void add(Job j) throws IOException {
        Job old = job(j.id);
        if (old != null && old.url.equals(j.url) && old.total == j.total) return;
        if (old != null) drop(old);
        jobs.add(j);
        save();
    }

    private File file(Job j, int piece, String end) {
        return new File(dir, j.id + "-" + piece + end);
    }

    /** Pezzo finito, o null se non c'è ancora */
    synchronized File ready(Job j, int piece) {
        File f = file(j, piece, ".ok");
        return f.exists() ? f : null;
    }

    /** Pezzo in arrivo: la sua lunghezza è il punto da cui riprendere */
    File partial(Job j, int piece) {
        return file(j, piece, ".tmp");
    }

    synchronized void finish(Job j, int piece) throws IOException {
        File tmp = partial(j, piece);
        long want = j.to(piece) - j.from(piece);
        if (tmp.length() != want) {
            long got = tmp.length();
            tmp.delete();
            throw new IOException("pezzo di " + got + " byte invece di " + want);
        }
        if (jobs.contains(j) && !tmp.renameTo(file(j, piece, ".ok"))) throw new IOException("pezzo non salvato");
    }

    /** Primo pezzo che manca, -1 se ci sono tutti */
    synchronized int next(Job j) {
        for (int i = j.consumed; i < j.pieces(); i++) if (ready(j, i) == null) return i;
        return -1;
    }

    /** Primo file da completare, null se sono finiti */
    synchronized Job current() {
        for (Job j : jobs) if (next(j) >= 0) return j;
        return null;
    }

    synchronized long done(Job j) {
        int n = next(j);
        return n < 0 ? j.total : j.from(n) + partial(j, n).length();
    }

    /** La pagina ha scritto il pezzo nel suo archivio */
    synchronized void consume(String id, int piece) throws IOException {
        Job j = job(id);
        if (j == null || piece != j.consumed) return;
        j.consumed = piece + 1;
        save();
        file(j, piece, ".ok").delete();
    }

    /** L'archivio della pagina non c'è più: si ricomincia quel file */
    synchronized void restart(String id) throws IOException {
        Job j = job(id);
        if (j == null) return;
        wipe(j);
        j.consumed = 0;
        save();
    }

    synchronized void remove(String id) throws IOException {
        Job j = job(id);
        if (j == null) return;
        drop(j);
        save();
    }

    synchronized void clear() throws IOException {
        for (Job j : jobs()) drop(j);
        paused = false;
        save();
    }

    private void drop(Job j) {
        jobs.remove(j);
        wipe(j);
    }

    private void wipe(Job j) {
        File[] all = dir.listFiles((d, name) -> name.startsWith(j.id + "-"));
        if (all != null) for (File f : all) f.delete();
    }
}
