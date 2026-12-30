package it.mountpro.explorer;

/**
 * Percorso da seguire (richieste 17 e 26): a che punto si è, quanto manca e quando si è fuori. Niente Android qui dentro:
 * si prova con RouteFollowerTest.
 */
final class RouteFollower {

    enum Event { NONE, LEFT, BACK }

    /** Quanto si deve restare fuori prima dell'avviso */
    static final long OUT_MS = 20_000;
    /** Con un GPS più incerto di così non si decide niente */
    private static final double MAX_ACCURACY = 40;
    /** Si cerca prima vicino a dove si era: da poco indietro a un km avanti */
    private static final double BEHIND_M = 300, AHEAD_M = 1000;
    /** Metri di svantaggio per ogni km lontano da dove si era: dove andata e ritorno coincidono si resta sul tratto giusto */
    private static final double JUMP_COST = 20;

    private final double[] lat, lng, m, upLeft;
    double limit;
    /** Metri dalla traccia, metri fatti lungo la traccia, metri e salita che mancano */
    double away = Double.NaN, along, left, climbLeft;
    boolean out;

    /** Si avvisa solo dopo essere stati sulla traccia almeno una volta: dal parcheggio si può essere lontani */
    private boolean joined;
    private long outSince;
    private int outFixes;

    /** m: metri dalla partenza di ogni punto; upLeft: salita che manca da lì all'arrivo */
    RouteFollower(double[] lat, double[] lng, double[] m, double[] upLeft, double limit) {
        this.lat = lat;
        this.lng = lng;
        this.m = m;
        this.upLeft = upLeft;
        this.limit = limit;
        left = m[m.length - 1];
        climbLeft = upLeft[0];
    }

    Event update(long t, double la, double ln, double accuracy) {
        if (accuracy > MAX_ACCURACY) return Event.NONE;
        double[] near = nearest(la, ln, along - BEHIND_M, along + AHEAD_M);
        if (near == null || near[0] > limit) {
            // Scorciatoia o partenza da metà: si cerca su tutto il percorso, ma si salta solo se si è davvero lì
            double[] any = nearest(la, ln, -1, Double.MAX_VALUE);
            if (near == null || any[0] <= limit) near = any;
        }
        away = near[0];
        if (away <= limit) {
            along = near[1];
            left = m[m.length - 1] - along;
            climbLeft = near[2];
        }
        if (away > limit) {
            if (outFixes++ == 0) outSince = t;
            if (joined && !out && outFixes >= 2 && t - outSince >= OUT_MS) {
                out = true;
                return Event.LEFT;
            }
        } else {
            outFixes = 0;
            joined = true;
            // Un margine evita avvisi continui a chi cammina proprio sul limite
            if (out && away <= limit * 0.7) {
                out = false;
                return Event.BACK;
            }
        }
        return Event.NONE;
    }

    /** { metri dalla traccia, metri dalla partenza, salita che manca } del punto più vicino tra due distanze */
    private double[] nearest(double la, double ln, double from, double to) {
        double kx = Math.cos(Math.toRadians(la)) * 111195, ky = 111195, best = Double.MAX_VALUE;
        double[] res = null;
        for (int i = 1; i < m.length; i++) {
            if (m[i] < from) continue;
            if (m[i - 1] > to) break;
            double ax = (lng[i - 1] - ln) * kx, ay = (lat[i - 1] - la) * ky;
            double dx = (lng[i] - lng[i - 1]) * kx, dy = (lat[i] - lat[i - 1]) * ky, len = dx * dx + dy * dy;
            double f = len > 0 ? Math.max(0, Math.min(1, -(ax * dx + ay * dy) / len)) : 0;
            double d = Math.hypot(ax + f * dx, ay + f * dy), at = m[i - 1] + f * (m[i] - m[i - 1]);
            double cost = d + Math.abs(at - along) / 1000 * JUMP_COST;
            if (cost < best) {
                best = cost;
                res = new double[] { d, at, upLeft[i - 1] + f * (upLeft[i] - upLeft[i - 1]) };
            }
        }
        return res;
    }
}
