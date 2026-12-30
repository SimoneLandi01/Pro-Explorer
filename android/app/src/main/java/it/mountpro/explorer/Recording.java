package it.mountpro.explorer;

import java.io.BufferedReader;
import java.io.BufferedWriter;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.FileReader;
import java.io.FileWriter;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.Properties;

/**
 * L'uscita che si sta registrando: numeri e file insieme. Ogni punto si scrive subito, quindi se Android chiude l'app o la
 * batteria finisce si riprende da lì (load rilegge il file e rifà i conti). Niente Android qui dentro: RecordingTest.
 */
final class Recording {

    static final String ON = "recording", PAUSED = "paused", STOPPED = "stopped";

    /** Ogni punto tenuto: tempo, latitudine, longitudine, incertezza, quota misurata (NaN), velocità, passi, tratto */
    final List<double[]> points = new ArrayList<>();
    final Properties config;
    TrackMath math;
    RouteFollower route;
    /** Ultima posizione letta, anche da fermi */
    double lat = Double.NaN, lng = Double.NaN, accuracy = Double.NaN;
    long fixAt;
    int steps;

    private final File dir;
    private int segment;
    private long activeBefore, activeSince; // tempo senza pause, e da quando si sta registrando (0 = in pausa)

    private Recording(File dir, Properties config) {
        this.dir = dir;
        this.config = config;
        math = new TrackMath(Boolean.parseBoolean(config.getProperty("barometer")));
    }

    static Recording create(File dir, Properties config, double[][] route, long now) throws IOException {
        delete(dir);
        dir.mkdirs();
        config.setProperty("startedAt", String.valueOf(now));
        config.setProperty("state", ON);
        Recording r = new Recording(dir, config);
        r.writeRoute(route);
        r.activeSince = now;
        r.save();
        return r;
    }

    /** null se non c'è nessuna uscita da riprendere o da salvare */
    static Recording load(File dir) {
        File conf = new File(dir, "uscita.properties");
        if (!conf.exists()) return null;
        try {
            Properties p = new Properties();
            try (InputStream in = new FileInputStream(conf)) {
                p.load(in);
            }
            Recording r = new Recording(dir, p);
            r.activeSince = Long.parseLong(p.getProperty("startedAt"));
            List<double[]> route = read(new File(dir, "percorso.csv"), 4);
            if (route.size() > 1) {
                double[][] cols = new double[4][route.size()];
                for (int i = 0; i < route.size(); i++) for (int k = 0; k < 4; k++) cols[k][i] = route.get(i)[k];
                r.setRoute(cols);
            }
            long last = r.activeSince;
            for (double[] v : read(new File(dir, "punti.csv"), 0)) {
                last = (long) v[1];
                if (v[0] == 1) r.breakAt(last, true);
                else if (v[0] == 2) r.breakAt(last, false);
                else if (v.length >= 8) {
                    r.steps = (int) v[7];
                    r.take(last, v[2], v[3], v[4], v[5], v[6]);
                }
            }
            // Interrotta senza pausa: il tempo si ferma all'ultimo punto scritto, non continua a correre
            if (r.activeSince != 0 && !ON.equals(r.state())) r.breakAt(last, true);
            return r;
        } catch (IOException | RuntimeException e) {
            return null;
        }
    }

    static void delete(File dir) {
        File[] files = dir.listFiles();
        if (files != null) for (File f : files) f.delete();
    }

    String state() {
        return config.getProperty("state");
    }

    long startedAt() {
        return Long.parseLong(config.getProperty("startedAt"));
    }

    /** Millisecondi dalla partenza, senza le pause */
    long elapsed(long now) {
        return activeBefore + (activeSince == 0 ? 0 : Math.max(0, now - activeSince));
    }

    /** Posizione nuova. Il punto si tiene solo se ci si è mossi; l'avviso fuori percorso vale sempre. */
    RouteFollower.Event fix(long t, double la, double ln, double acc, double alt, double speed) throws IOException {
        lat = la;
        lng = ln;
        accuracy = acc;
        fixAt = t;
        if (math.add(t, la, ln, acc, alt, speed)) {
            keep(t, la, ln, acc, alt, speed);
            append(String.format(Locale.ROOT, "0,%d,%.7f,%.7f,%.1f,%s,%.2f,%d", t, la, ln, acc, Double.isNaN(alt) ? "NaN" : String.format(Locale.ROOT, "%.2f", alt), speed, steps));
        }
        return route == null ? RouteFollower.Event.NONE : route.update(t, la, ln, acc);
    }

    void pause(long now) throws IOException {
        if (activeSince != 0) mark(now, true);
        config.setProperty("state", PAUSED);
        save();
    }

    void resume(long now) throws IOException {
        if (activeSince == 0) mark(now, false);
        config.setProperty("state", ON);
        save();
    }

    void stop(long now) throws IOException {
        if (activeSince != 0) mark(now, true);
        config.setProperty("state", STOPPED);
        save();
    }

    void setLimit(double meters) throws IOException {
        config.setProperty("limit", String.valueOf(meters));
        if (route != null) route.limit = meters;
        save();
    }

    /** Percorso da seguire scelto, cambiato o tolto (null) a uscita già iniziata */
    void follow(String id, String name, double[][] r) throws IOException {
        config.setProperty("routeId", id);
        config.setProperty("routeName", name);
        writeRoute(r);
        save();
        if (route != null && fixAt != 0) route.update(fixAt, lat, lng, accuracy);
    }

    void save() throws IOException {
        // Prima un file a parte: se la batteria finisce a metà scrittura resta quello vecchio
        File tmp = new File(dir, "uscita.tmp"), conf = new File(dir, "uscita.properties");
        try (OutputStream out = new FileOutputStream(tmp)) {
            config.store(out, null);
        }
        if (!tmp.renameTo(conf)) {
            conf.delete();
            if (!tmp.renameTo(conf)) throw new IOException("uscita non salvata");
        }
    }

    private void writeRoute(double[][] r) throws IOException {
        File f = new File(dir, "percorso.csv");
        if (r == null) f.delete();
        else try (BufferedWriter w = new BufferedWriter(new FileWriter(f))) {
            for (int i = 0; i < r[0].length; i++) w.write(r[0][i] + "," + r[1][i] + "," + r[2][i] + "," + r[3][i] + "\n");
        }
        setRoute(r);
    }

    private void setRoute(double[][] r) {
        route = null;
        if (r != null && r[0].length > 1) route = new RouteFollower(r[0], r[1], r[2], r[3], Double.parseDouble(config.getProperty("limit", "50")));
    }

    private void mark(long t, boolean pause) throws IOException {
        breakAt(t, pause);
        append((pause ? "1," : "2,") + t);
    }

    private void breakAt(long t, boolean pause) {
        math.breakHere();
        if (pause) {
            activeBefore += Math.max(0, t - activeSince);
            activeSince = 0;
        } else {
            activeSince = t;
            segment++;
        }
    }

    private void take(long t, double la, double ln, double acc, double alt, double speed) {
        lat = la;
        lng = ln;
        accuracy = acc;
        fixAt = t;
        if (math.add(t, la, ln, acc, alt, speed)) keep(t, la, ln, acc, alt, speed);
        if (route != null) route.update(t, la, ln, acc);
    }

    private void keep(long t, double la, double ln, double acc, double alt, double speed) {
        points.add(new double[] { t, la, ln, acc, alt, speed, steps, segment });
    }

    private void append(String line) throws IOException {
        try (FileWriter w = new FileWriter(new File(dir, "punti.csv"), true)) {
            w.write(line + "\n");
        }
    }

    /** Righe di numeri. L'ultima può essere stata scritta a metà: le righe che non si leggono si saltano. */
    private static List<double[]> read(File f, int columns) throws IOException {
        List<double[]> rows = new ArrayList<>();
        if (!f.exists()) return rows;
        try (BufferedReader in = new BufferedReader(new FileReader(f))) {
            for (String line; (line = in.readLine()) != null; ) {
                String[] parts = line.split(",");
                if (columns > 0 ? parts.length != columns : parts.length != 8 && parts.length != 2) continue;
                try {
                    double[] v = new double[parts.length];
                    for (int i = 0; i < v.length; i++) v[i] = Double.parseDouble(parts[i]);
                    if (columns == 0 && (v[0] == 0) != (v.length == 8)) continue;
                    rows.add(v);
                } catch (NumberFormatException ignored) {
                    // riga rovinata
                }
            }
        }
        return rows;
    }
}
