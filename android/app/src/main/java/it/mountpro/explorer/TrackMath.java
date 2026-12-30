package it.mountpro.explorer;

import java.util.ArrayDeque;

/**
 * Numeri dell'uscita mentre si registra (richiesta 17), un punto alla volta. Niente Android qui dentro: si prova con
 * TrackMathTest. La salita usa la stessa regola di utils/climb.ts (climbWithThreshold): un cambio di direzione conta solo
 * oltre la soglia, così il totale in diretta e quello della traccia salvata si somigliano.
 */
final class TrackMath {

    /** Punti più incerti di così non si usano (metri) */
    static final double MAX_ACCURACY = 50;
    /** Spostamento minimo per dire che ci si è mossi, col segnale buono */
    private static final double MIN_STEP = 5;
    /** Più veloce di così è un salto del GPS (m/s) */
    private static final double MAX_SPEED = 40;
    /** Più lento di così si è fermi (m/s) */
    private static final double MIN_SPEED = 0.2;
    private static final long RATE_WINDOW_MS = 3 * 60_000;
    private static final double SLOPE_WINDOW_M = 60;

    private final double threshold;
    double meters, up, down, maxSpeed;
    long movingMs;
    /** Velocità verticale degli ultimi minuti (m/h, negativa in discesa) e pendenza dell'ultimo tratto (%); NaN = non si sa */
    double verticalRate = Double.NaN, slope = Double.NaN;

    private double lastLat, lastLng, lastSpeed, lastAccuracy;
    private long lastT;
    private boolean started;
    private final ArrayDeque<double[]> recent = new ArrayDeque<>(); // tempo, metri, quota
    // Salita e discesa: ultima quota contata, minimo e massimo da allora, direzione
    private double base = Double.NaN, lo, hi, now;
    private int dir;

    /** hasBarometer: col barometro bastano 3 m per dire che si sale; la quota del GPS balla di più */
    TrackMath(boolean hasBarometer) {
        threshold = hasBarometer ? 3 : 10;
    }

    /**
     * Da fermi il GPS si sposta anche di 30 m, più dell'incertezza che dichiara, ma la velocità che misura resta 0 (telefono
     * fermo in casa, 30/12/2026). Chi va pianissimo può risultare a 0: allora il punto conta appena la strada è sicura.
     */
    private static double minStep(double uncertainty, double speed) {
        return speed < 0.3 ? Math.max(15, Math.min(2.5 * uncertainty, 60)) : Math.max(MIN_STEP, Math.min(uncertainty, 30));
    }

    /** Un punto nuovo; alt NaN = quota non nota. true se ci si è mossi e il punto va tenuto. */
    boolean add(long t, double lat, double lng, double accuracy, double alt, double speed) {
        if (accuracy > MAX_ACCURACY) return false;
        if (started) {
            double d = distance(lastLat, lastLng, lat, lng);
            long dt = t - lastT;
            if (dt <= 0 || d < minStep(Math.max(accuracy, lastAccuracy), speed) || d / (dt / 1000.0) > MAX_SPEED) return false;
            meters += d;
            movingMs += Math.min(dt, (long) (d / MIN_SPEED * 1000));
        }
        // La velocità massima vale solo se tenuta per due punti: una sola lettura alta è un errore
        maxSpeed = Math.max(maxSpeed, Math.min(speed, lastSpeed));
        lastSpeed = speed;
        started = true;
        lastT = t;
        lastLat = lat;
        lastLng = lng;
        lastAccuracy = accuracy;
        if (!Double.isNaN(alt)) {
            climb(alt);
            recent.addLast(new double[] { t, meters, alt });
            rates(t, alt);
        }
        return true;
    }

    /** Dopo una pausa si riparte da dove si è: né la strada né il dislivello fatti in pausa contano */
    void breakHere() {
        double u = totalUp(), d = totalDown();
        up = u;
        down = d;
        base = Double.NaN;
        dir = 0;
        started = false;
        lastSpeed = 0;
        recent.clear();
        verticalRate = slope = Double.NaN;
    }

    double totalUp() {
        double top = dir > 0 ? hi : base;
        return up + pending(base, top, true) + pending(top, now, true) + (dir < 0 ? pending(lo, now, true) - pending(base, now, true) : 0);
    }

    double totalDown() {
        double bottom = dir < 0 ? lo : base;
        return down + pending(base, bottom, false) + pending(bottom, now, false) + (dir > 0 ? pending(hi, now, false) - pending(base, now, false) : 0);
    }

    private static double pending(double from, double to, boolean upward) {
        if (Double.isNaN(from) || Double.isNaN(to)) return 0;
        return Math.max(0, upward ? to - from : from - to);
    }

    private void climb(double v) {
        now = v;
        if (Double.isNaN(base)) {
            base = lo = hi = v;
            return;
        }
        hi = Math.max(hi, v);
        lo = Math.min(lo, v);
        if (dir <= 0 && v - lo >= threshold) {
            goTo(lo);
            dir = 1;
            hi = v;
        } else if (dir >= 0 && hi - v >= threshold) {
            goTo(hi);
            dir = -1;
            lo = v;
        }
    }

    private void goTo(double v) {
        if (v > base) up += v - base;
        else down += base - v;
        base = v;
    }

    private void rates(long t, double alt) {
        while (recent.size() > 2 && t - recent.peekFirst()[0] > RATE_WINDOW_MS && meters - recent.peekFirst()[1] > SLOPE_WINDOW_M) recent.removeFirst();
        double[] first = recent.peekFirst();
        double dt = t - first[0];
        verticalRate = dt >= 60_000 ? (alt - first[2]) / (dt / 3_600_000) : Double.NaN;
        slope = Double.NaN;
        for (java.util.Iterator<double[]> it = recent.descendingIterator(); it.hasNext(); ) {
            double[] p = it.next();
            double d = meters - p[1];
            if (d >= SLOPE_WINDOW_M) {
                slope = (alt - p[2]) / d * 100;
                break;
            }
        }
    }

    static double distance(double lat1, double lng1, double lat2, double lng2) {
        double a = Math.toRadians(lat2 - lat1) / 2, b = Math.toRadians(lng2 - lng1) / 2;
        double h = Math.pow(Math.sin(a), 2) + Math.cos(Math.toRadians(lat1)) * Math.cos(Math.toRadians(lat2)) * Math.pow(Math.sin(b), 2);
        return 2 * 6371000 * Math.asin(Math.min(1, Math.sqrt(h)));
    }
}
