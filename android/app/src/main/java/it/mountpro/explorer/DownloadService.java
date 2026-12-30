package it.mountpro.explorer;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.ServiceInfo;
import android.net.ConnectivityManager;
import android.net.Network;
import android.os.Build;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.List;
import java.util.Locale;

/**
 * Scarica mappe e aggiornamento anche a schermo spento o fuori dall'app, con una notifica che dice a che punto è (richiesta 45).
 * Prima li chiedeva la pagina: se Android la fermava, si fermava anche il download. La coda è in DownloadQueue.
 */
public class DownloadService extends Service {

    static final String PAUSE = "it.mountpro.explorer.DOWNLOAD_PAUSA", RESUME = "it.mountpro.explorer.DOWNLOAD_RIPRENDI", CANCEL = "it.mountpro.explorer.DOWNLOAD_ANNULLA";
    private static final String TAG = "DownloadService", CHANNEL = "download", DONE_CHANNEL = "download-finiti";
    private static final int ID = 41, DONE_ID = 42;
    /** Senza rete per tanto tempo ci si mette in pausa: la notifica fissa non deve restare tutto il giorno */
    private static final long GIVE_UP_MS = 30 * 60_000;
    private static final long KEEP_FREE = 200L * 1024 * 1024;

    static volatile Runnable onChange;
    /** La pagina è davanti: a lavoro finito lo dice lei */
    static volatile boolean pageVisible;
    static volatile boolean running, waiting;
    static volatile String error;

    private static DownloadQueue queue;
    private static final Object LOCK = new Object(), FETCH = new Object();
    private Thread worker;
    private PowerManager.WakeLock wake;
    private ConnectivityManager.NetworkCallback network;
    private volatile boolean stopped;
    private volatile HttpURLConnection open;
    private long notifiedAt;

    static DownloadQueue queue(Context c) throws IOException {
        synchronized (LOCK) {
            if (queue != null) return queue;
            File dir = new File(c.getFilesDir(), "download-mappe");
            try {
                queue = new DownloadQueue(dir);
            } catch (IOException e) {
                // Elenco illeggibile: i pezzi da soli non servono, si riparte puliti
                Log.w(TAG, "coda rovinata", e);
                File[] all = dir.listFiles();
                if (all != null) for (File f : all) f.delete();
                queue = new DownloadQueue(dir);
            }
            return queue;
        }
    }

    static void start(Context c) {
        ContextCompat.startForegroundService(c, new Intent(c, DownloadService.class));
    }

    private static void changed() {
        Runnable r = onChange;
        if (r != null) r.run();
    }

    static void wakeUp() {
        synchronized (LOCK) {
            LOCK.notifyAll();
        }
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        wake = getSystemService(PowerManager.class).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ProExplorer:download");
        wake.setReferenceCounted(false);
        channels(this);
        network = new ConnectivityManager.NetworkCallback() {
            @Override
            public void onAvailable(Network n) {
                wakeUp();
            }
        };
        getSystemService(ConnectivityManager.class).registerDefaultNetworkCallback(network);
    }

    private static void channels(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        NotificationChannel going = new NotificationChannel(CHANNEL, "Download in corso", NotificationManager.IMPORTANCE_LOW);
        going.setShowBadge(false);
        nm.createNotificationChannel(going);
        nm.createNotificationChannel(new NotificationChannel(DONE_CHANNEL, "Download finiti", NotificationManager.IMPORTANCE_DEFAULT));
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        try {
            ServiceCompat.startForeground(this, ID, notification(), Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_DATA_SYNC : 0);
        } catch (RuntimeException e) {
            // Riavviato da Android con l'app chiusa: i pezzi sono salvi, si riprende aprendo l'app
            Log.w(TAG, "servizio non avviato", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        String action = intent == null ? null : intent.getAction();
        try {
            DownloadQueue q = queue(this);
            if (CANCEL.equals(action)) q.clear();
            else if (PAUSE.equals(action)) q.setPaused(true);
            else if (RESUME.equals(action)) q.setPaused(false);
            if (action != null) error = null;
            if (CANCEL.equals(action) || PAUSE.equals(action)) hangUp();
            getSystemService(NotificationManager.class).cancel(DONE_ID);
            wakeUp();
            if (q.current() == null || q.paused()) {
                end(q.paused() && q.current() != null);
                return START_NOT_STICKY;
            }
        } catch (IOException e) {
            Log.w(TAG, "coda non salvata", e);
            error = "Memoria del telefono non scrivibile.";
            end(false);
            return START_NOT_STICKY;
        }
        stopped = false;
        running = true;
        if (worker == null || !worker.isAlive()) launch(); // se sta finendo adesso ci pensa finishOnMain
        changed();
        return START_STICKY;
    }

    private void launch() {
        worker = new Thread(this::work, "download");
        worker.start();
    }

    /** Fine del servizio; in pausa resta una notifica normale, che si può togliere, con «Riprendi» */
    private void end(boolean keepPaused) {
        stopped = true;
        running = waiting = false;
        hangUp();
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        if (keepPaused) getSystemService(NotificationManager.class).notify(DONE_ID, notification());
        stopSelf();
        changed();
    }

    private void hangUp() {
        HttpURLConnection c = open;
        if (c != null) new Thread(c::disconnect).start(); // la rete non si tocca dal filo principale
        wakeUp();
    }

    @Override
    public void onDestroy() {
        stopped = true;
        running = waiting = false;
        hangUp();
        getSystemService(ConnectivityManager.class).unregisterNetworkCallback(network);
        if (wake.isHeld()) wake.release();
        super.onDestroy();
    }

    /** Android 15: al massimo sei ore al giorno. Si riprende aprendo l'app */
    @Override
    public void onTimeout(int startId, int type) {
        stopped = true;
        stopSelf();
    }

    private void work() {
        int attempt = 0;
        long lostAt = 0;
        try {
            DownloadQueue q = queue(this);
            while (!stopped && !q.paused()) {
                DownloadQueue.Job j = q.current();
                if (j == null) break;
                int piece = q.next(j);
                if (piece < 0) continue;
                try {
                    wake.acquire(10 * 60_000);
                    fetch(q, j, piece);
                    attempt = 0;
                    lostAt = 0;
                    waiting = false;
                    tell(true);
                } catch (Refused e) {
                    error = e.getMessage();
                    break;
                } catch (IOException e) {
                    if (stopped || q.paused() || q.job(j.id) != j) continue;
                    Log.i(TAG, "pezzo " + piece + " da rifare: " + e.getMessage());
                    long now = SystemClock.elapsedRealtime();
                    if (lostAt == 0) lostAt = now;
                    if (now - lostAt > GIVE_UP_MS) {
                        q.setPaused(true);
                        break;
                    }
                    waiting = true;
                    tell(true);
                    if (wake.isHeld()) wake.release();
                    synchronized (LOCK) {
                        LOCK.wait(Math.min(60_000, 1000L << Math.min(attempt++, 6))); // la rete che torna sveglia prima
                    }
                }
            }
            if (!stopped) done(q);
        } catch (IOException e) {
            Log.w(TAG, "download fermato", e);
            error = "Memoria del telefono non scrivibile.";
        } catch (InterruptedException ignored) {
        } finally {
            if (wake.isHeld()) wake.release();
        }
        new android.os.Handler(getMainLooper()).post(() -> {
            if (!stopped) finishOnMain();
        });
    }

    private void finishOnMain() {
        try {
            DownloadQueue q = queue(this);
            // Qualcosa aggiunto alla coda proprio adesso
            if (error == null && !q.paused() && q.current() != null) {
                launch();
                return;
            }
            boolean pausedNow = q.paused() && q.current() != null;
            if (error != null && !pageVisible) say(this, "Download non riuscito", error);
            end(pausedNow);
        } catch (IOException e) {
            end(false);
        }
    }

    /** Tutto scaricato: la pagina, se è viva, sta ritirando gli ultimi pezzi. Le si lascia il tempo, poi si avvisa. */
    private void done(DownloadQueue q) throws InterruptedException {
        if (error != null || q.paused() || q.jobs().isEmpty()) return;
        tell(true);
        long moved = SystemClock.elapsedRealtime(), last = left(q);
        while (!stopped && last > 0 && SystemClock.elapsedRealtime() - moved < 20_000) {
            synchronized (LOCK) {
                LOCK.wait(1000);
            }
            long now = left(q);
            if (now != last) moved = SystemClock.elapsedRealtime();
            last = now;
            if (q.current() != null) return;
        }
        if (stopped || pageVisible || q.jobs().isEmpty()) return;
        boolean app = q.jobs().get(0).single;
        say(this, app ? "Aggiornamento scaricato" : "Mappe scaricate", app ? "Tocca per installarlo." : "Tocca per aprire l'app e finire di prepararle.");
    }

    private static long left(DownloadQueue q) {
        long n = 0;
        for (DownloadQueue.Job j : q.jobs()) if (!j.single) n += 1 + j.pieces() - j.consumed;
        return n;
    }

    /** La pagina ha finito di preparare le mappe */
    static void ready(Context c) {
        NotificationManager nm = c.getSystemService(NotificationManager.class);
        nm.cancel(DONE_ID);
        channels(c);
        if (!pageVisible) say(c, "Mappe pronte", "Funzionano anche senza rete.");
        wakeUp();
    }

    private static void say(Context c, String title, String text) {
        c.getSystemService(NotificationManager.class).notify(DONE_ID, builder(c, DONE_CHANNEL).setContentTitle(title).setContentText(text).setAutoCancel(true).build());
    }

    /** Il server ha risposto di no: insistere non serve */
    private static final class Refused extends IOException {
        Refused(String m) {
            super(m);
        }
    }

    /** Uno per volta anche tra un servizio che si chiude e quello nuovo: scriverebbero nello stesso file */
    private void fetch(DownloadQueue q, DownloadQueue.Job j, int piece) throws IOException {
        synchronized (FETCH) {
            fetchLocked(q, j, piece);
        }
    }

    private void fetchLocked(DownloadQueue q, DownloadQueue.Job j, int piece) throws IOException {
        File tmp = q.partial(j, piece);
        long to = j.to(piece), at = j.from(piece) + tmp.length();
        if (at > to) {
            tmp.delete();
            at = j.from(piece);
        }
        while (at < to) {
            // Una zona della mappa è fatta di tanti tratti dello stesso file: una richiesta per tratto
            long end = Math.min(to, j.rangeEnd(at)), from = j.inFile(at);
            String direct = j.direct;
            boolean whole = false;
            if (tmp.getParentFile().getUsableSpace() < to - at + KEEP_FREE) throw new Refused("Spazio finito sul telefono: liberane un po' e riprova.");
            HttpURLConnection c = (HttpURLConnection) new URL(direct == null ? j.url : direct).openConnection();
            open = c;
            try {
                c.setConnectTimeout(15_000);
                c.setReadTimeout(30_000);
                c.setRequestProperty("Range", "bytes=" + from + "-" + (from + end - at - 1));
                c.setRequestProperty("Accept-Encoding", "identity");
                int code = c.getResponseCode();
                if (code != 206 && direct != null) continue; // indirizzo scaduto: si ripassa da quello della release
                if (code >= 400 && code < 500 && code != 408 && code != 429) throw new Refused("Il file non si trova più: aggiorna l'app e riprova.");
                if (code != 206 && !(code == 200 && from == 0 && end - at == j.fileBytes)) throw new IOException("risposta " + code);
                String range = c.getHeaderField("Content-Range");
                if (code == 206 && range != null && !range.endsWith("/" + j.fileBytes)) throw new Refused("Il file è cambiato: aggiorna l'app e riprova.");
                if (code == 206) j.direct = c.getURL().toString();
                try (InputStream in = c.getInputStream(); FileOutputStream out = new FileOutputStream(tmp, true)) {
                    byte[] b = new byte[64 * 1024];
                    for (int n; at < end && (n = in.read(b, 0, (int) Math.min(b.length, end - at))) > 0; at += n) {
                        if (stopped || q.paused() || q.job(j.id) != j) throw new IOException("fermato");
                        out.write(b, 0, n);
                        waiting = false;
                        tell(false);
                    }
                    out.getFD().sync();
                }
                whole = at == end;
            } finally {
                open = null;
                // Letta tutta, la connessione serve per il tratto dopo; altrimenti si riparte dall'indirizzo della release
                if (!whole) {
                    c.disconnect();
                    j.direct = null;
                }
            }
            if (at < end) throw new IOException("interrotto a " + at);
        }
        q.finish(j, piece);
    }

    private void tell(boolean now) {
        long t = SystemClock.elapsedRealtime();
        if (!now && t - notifiedAt < 1000) return;
        notifiedAt = t;
        if (!stopped) getSystemService(NotificationManager.class).notify(ID, notification());
        changed();
    }

    private static NotificationCompat.Builder builder(Context c, String channel) {
        Intent app = new Intent(c, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        return new NotificationCompat.Builder(c, channel)
            .setSmallIcon(R.drawable.ic_stat_download)
            .setColor(0xFFF97316)
            .setContentIntent(PendingIntent.getActivity(c, 0, app, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    private PendingIntent command(String action) {
        return PendingIntent.getForegroundService(this, 0, new Intent(this, DownloadService.class).setAction(action), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    static String progress(long done, long total) {
        return String.format(Locale.ITALY, "%,d di %,d MB", done / 1_000_000, Math.max(1, total / 1_000_000));
    }

    private Notification notification() {
        long done = 0, total = 0;
        boolean paused = false, app = false;
        String label = "";
        try {
            DownloadQueue q = queue(this);
            List<DownloadQueue.Job> jobs = q.jobs();
            for (DownloadQueue.Job j : jobs) {
                done += q.done(j);
                total += j.total;
            }
            paused = q.paused();
            app = jobs.size() == 1 && jobs.get(0).single;
            DownloadQueue.Job now = q.current();
            label = now == null ? "" : now.label;
        } catch (IOException e) {
            Log.w(TAG, "coda non letta", e);
        }
        int percent = total > 0 ? (int) (done * 100 / total) : 0;
        String name = app ? "Aggiornamento dell'app" : "Mappe offline";
        NotificationCompat.Builder b = builder(this, CHANNEL)
            .setContentTitle(total > 0 ? name + " · " + percent + "%" : name)
            .setContentText(paused ? "In pausa · " + progress(done, total) : waiting ? "In attesa della rete · " + progress(done, total) : total > 0 && done == total ? "Preparo i file" : label + " · " + progress(done, total))
            .setProgress(100, percent, total == 0)
            .setOnlyAlertOnce(true)
            .setOngoing(!paused)
            .setCategory(NotificationCompat.CATEGORY_PROGRESS);
        if (Build.VERSION.SDK_INT >= 31) b.setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE);
        if (total > 0 && done < total) {
            b.addAction(0, paused ? "Riprendi" : "Pausa", command(paused ? RESUME : PAUSE));
            b.addAction(0, "Annulla", command(CANCEL));
        }
        return b.build();
    }
}
