package it.mountpro.explorer;

/** Rete persa o tornata (richiesta 28): si avvisa solo se dura un minuto, in montagna va e viene di continuo. NetworkWatchTest. */
final class NetworkWatch {

    static final long SURE_MS = 60_000;

    private Boolean told;
    private boolean last;
    private long since;

    /** true se bisogna avvisare che la rete ora è «online». La prima volta si guarda soltanto com'è. */
    boolean changed(boolean online, long now) {
        if (told == null) {
            told = last = online;
            return false;
        }
        if (online != last) {
            last = online;
            since = now;
        }
        if (online == told || now - since < SURE_MS) return false;
        told = online;
        return true;
    }
}
