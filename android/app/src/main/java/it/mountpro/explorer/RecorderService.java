package it.mountpro.explorer;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.location.Location;
import android.net.ConnectivityManager;
import android.net.NetworkCapabilities;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import android.util.Log;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import com.google.android.gms.location.FusedLocationProviderClient;
import com.google.android.gms.location.LocationCallback;
import com.google.android.gms.location.LocationRequest;
import com.google.android.gms.location.LocationResult;
import com.google.android.gms.location.LocationServices;
import com.google.android.gms.location.Priority;
import java.io.File;
import java.io.IOException;
import java.util.Locale;

/**
 * Registra l'uscita anche a schermo spento (richieste 17, 25 e 26): legge posizione, barometro e passi, li passa a
 * Recording, tiene aggiornata la notifica e avvisa quando si esce dal percorso. Lavora tutto sul thread principale.
 */
public class RecorderService extends Service implements SensorEventListener {

    static final String PAUSE = "pausa", RESUME = "riprendi", STOP = "ferma", REFRESH = "aggiorna";
    private static final String TAG = "Uscita", CHANNEL = "uscita", ALERTS = "fuori-percorso", NETWORK = "rete";
    private static final int ONGOING_ID = 41, ALERT_ID = 42, NETWORK_ID = 43;
    private static final long STALE_MS = 3000;

    /** L'uscita aperta, la stessa per servizio e pagina. Vive finché vive l'app; poi si rilegge dai file. */
    private static Recording current;
    static RecorderService running;
    static Runnable onChange;

    private final Handler handler = new Handler(Looper.getMainLooper());
    private FusedLocationProviderClient gps;
    private SensorManager sensors;
    private PowerManager.WakeLock wake;
    private double pressure = Double.NaN;
    private long pressureAt, notifiedAt;
    private int counterBase = -1, stepsBefore;
    private NetworkWatch network = new NetworkWatch();

    static File folder(Context c) {
        return new File(c.getFilesDir(), "registrazione");
    }

    static synchronized Recording current(Context c) {
        if (current == null) current = Recording.load(folder(c));
        return current;
    }

    static synchronized void setCurrent(Recording r) {
        current = r;
    }

    static double pressure() {
        return running == null ? Double.NaN : running.pressure;
    }

    static boolean has(Context c, int sensor) {
        return ((SensorManager) c.getSystemService(SENSOR_SERVICE)).getDefaultSensor(sensor) != null;
    }

    static boolean countsSteps(Context c) {
        return has(c, Sensor.TYPE_STEP_COUNTER)
            && (Build.VERSION.SDK_INT < 29 || ContextCompat.checkSelfPermission(c, Manifest.permission.ACTIVITY_RECOGNITION) == PackageManager.PERMISSION_GRANTED);
    }

    static void send(Context c, String action) {
        ContextCompat.startForegroundService(c, new Intent(c, RecorderService.class).setAction(action));
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public void onCreate() {
        super.onCreate();
        running = this;
        gps = LocationServices.getFusedLocationProviderClient(this);
        sensors = (SensorManager) getSystemService(SENSOR_SERVICE);
        wake = ((PowerManager) getSystemService(POWER_SERVICE)).newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "ProExplorer:uscita");
        wake.setReferenceCounted(false);
        NotificationManager nm = getSystemService(NotificationManager.class);
        NotificationChannel ongoing = new NotificationChannel(CHANNEL, "Uscita in corso", NotificationManager.IMPORTANCE_LOW);
        ongoing.setShowBadge(false);
        nm.createNotificationChannel(ongoing);
        NotificationChannel alerts = new NotificationChannel(ALERTS, "Fuori percorso", NotificationManager.IMPORTANCE_HIGH);
        alerts.enableVibration(true);
        alerts.setVibrationPattern(new long[] { 0, 400, 200, 400, 200, 400 });
        nm.createNotificationChannel(alerts);
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        Recording r = current(this);
        String action = intent == null ? null : intent.getAction();
        try {
            // Android vuole la notifica entro pochi secondi, anche se poi ci si ferma subito
            ServiceCompat.startForeground(this, ONGOING_ID, r == null ? empty() : ongoing(r), Build.VERSION.SDK_INT >= 29 ? ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION : 0);
        } catch (RuntimeException e) {
            // Riavviato da Android con l'app chiusa e senza permesso: i punti sono salvi, si riprende aprendo l'app
            Log.w(TAG, "servizio non avviato", e);
            stopSelf();
            return START_NOT_STICKY;
        }
        if (r == null || Recording.STOPPED.equals(r.state())) {
            finish();
            return START_NOT_STICKY;
        }
        try {
            long now = System.currentTimeMillis();
            if (PAUSE.equals(action)) r.pause(now);
            else if (RESUME.equals(action)) r.resume(now);
            else if (STOP.equals(action)) r.stop(now);
        } catch (IOException e) {
            Log.w(TAG, "stato non salvato", e);
        }
        if (Recording.STOPPED.equals(r.state())) {
            finish();
            changed();
            return START_NOT_STICKY;
        }
        listen(r);
        notifyOngoing(r, true);
        changed();
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        silence();
        handler.removeCallbacksAndMessages(null);
        if (wake.isHeld()) wake.release();
        running = null;
        super.onDestroy();
    }

    private void finish() {
        silence();
        getSystemService(NotificationManager.class).cancel(ALERT_ID);
        ServiceCompat.stopForeground(this, ServiceCompat.STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    private void changed() {
        if (onChange != null) onChange.run();
        HomeWidget.outing(this, true);
    }

    // --- Posizione e sensori: in pausa tutto spento

    private void silence() {
        gps.removeLocationUpdates(fixes);
        sensors.unregisterListener(this);
        counterBase = -1;
    }

    private void listen(Recording r) {
        silence();
        stepsBefore = r.steps;
        if (!Recording.ON.equals(r.state())) return;
        Sensor barometer = sensors.getDefaultSensor(Sensor.TYPE_PRESSURE), steps = sensors.getDefaultSensor(Sensor.TYPE_STEP_COUNTER);
        if (barometer != null) sensors.registerListener(this, barometer, SensorManager.SENSOR_DELAY_NORMAL);
        if (countsSteps(this)) sensors.registerListener(this, steps, SensorManager.SENSOR_DELAY_NORMAL);
        long every = every(r.config.getProperty("mode"));
        try {
            gps.requestLocationUpdates(new LocationRequest.Builder(Priority.PRIORITY_HIGH_ACCURACY, every).setMinUpdateIntervalMillis(every / 2).build(), fixes, Looper.getMainLooper());
        } catch (SecurityException e) {
            Log.w(TAG, "permesso di posizione tolto", e);
        }
    }

    /** Batteria (scelta del proprietario, 30/12/2026): un punto al secondo, ogni 5 secondi o ogni 20 */
    static long every(String mode) {
        return "precisa".equals(mode) ? 1000 : "due-giorni".equals(mode) ? 20_000 : 5000;
    }

    private final LocationCallback fixes = new LocationCallback() {
        @Override
        public void onLocationResult(LocationResult result) {
            // Solo prove: l'uscita iniziata con i punti finti (RecorderPlugin.feed) ignora il GPS vero, anche dopo una chiusura forzata
            Recording r = current(RecorderService.this);
            if (r != null && r.config.containsKey("fake")) return;
            // A schermo spento il barometro si sveglia un attimo dopo il GPS: lo si aspetta, senza far riaddormentare il telefono
            boolean stale = !Double.isNaN(pressure) && SystemClock.elapsedRealtime() - pressureAt > STALE_MS;
            if (!stale) {
                for (Location l : result.getLocations()) use(l);
                return;
            }
            wake.acquire(2000);
            handler.postDelayed(() -> {
                for (Location l : result.getLocations()) use(l);
                if (wake.isHeld()) wake.release();
            }, 600);
        }
    };

    private void use(Location l) {
        fix(l.getTime(), l.getLatitude(), l.getLongitude(), l.hasAccuracy() ? l.getAccuracy() : 999, altitude(l), l.hasSpeed() ? l.getSpeed() : 0);
    }

    /** Dal barometro (quota relativa, precisa nelle differenze) o, se manca, dal GPS. La quota vera la mette l'app col rilievo. */
    private double altitude(Location l) {
        if (!Double.isNaN(pressure)) return altitudeOf(pressure);
        if (has(this, Sensor.TYPE_PRESSURE)) return Double.NaN; // non ha ancora risposto: mai mescolare le due quote
        return l.hasAltitude() && (!l.hasVerticalAccuracy() || l.getVerticalAccuracyMeters() < 15) ? l.getAltitude() : Double.NaN;
    }

    static double altitudeOf(double hPa) {
        return SensorManager.getAltitude(SensorManager.PRESSURE_STANDARD_ATMOSPHERE, (float) hPa);
    }

    void fix(long t, double lat, double lng, double accuracy, double alt, double speed) {
        Recording r = current(this);
        if (r == null || !Recording.ON.equals(r.state())) return;
        try {
            RouteFollower.Event e = r.fix(t, lat, lng, accuracy, alt, speed);
            if (e != RouteFollower.Event.NONE) alert(r, e == RouteFollower.Event.LEFT);
        } catch (IOException ex) {
            Log.w(TAG, "punto non salvato", ex);
        }
        // A ogni punto e non con un timer: a schermo spento i timer si fermano
        if ("true".equals(r.config.getProperty("network"))) watchNetwork();
        else network = new NetworkWatch();
        notifyOngoing(r, false);
        changed();
    }

    @Override
    public void onSensorChanged(SensorEvent event) {
        Recording r = current(this);
        if (r == null) return;
        if (event.sensor.getType() == Sensor.TYPE_PRESSURE) {
            // Media corta: toglie il tremolio del sensore, non le salite
            double v = event.values[0];
            boolean fresh = !Double.isNaN(pressure) && SystemClock.elapsedRealtime() - pressureAt < STALE_MS;
            pressure = fresh ? pressure + (v - pressure) * 0.2 : v;
            pressureAt = SystemClock.elapsedRealtime();
        } else {
            int counter = (int) event.values[0];
            // Si parte dal primo valore; se il telefono si è riacceso il contatore è ripartito da zero
            if (counterBase < 0 || counter < counterBase) {
                counterBase = counter;
                stepsBefore = r.steps;
            }
            r.steps = stepsBefore + counter - counterBase;
        }
    }

    @Override
    public void onAccuracyChanged(Sensor sensor, int accuracy) {}

    /** Solo durante l'uscita e solo se acceso nelle Impostazioni (richiesta 28) */
    private void watchNetwork() {
        ConnectivityManager cm = getSystemService(ConnectivityManager.class);
        NetworkCapabilities c = cm.getNetworkCapabilities(cm.getActiveNetwork());
        boolean online = c != null && c.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED);
        if (!network.changed(online, SystemClock.elapsedRealtime())) return;
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.createNotificationChannel(new NotificationChannel(NETWORK, "Rete assente o tornata", NotificationManager.IMPORTANCE_DEFAULT));
        nm.notify(NETWORK_ID, builder(NETWORK)
            .setContentTitle(online ? "Rete tornata" : "Rete assente")
            .setContentText(online ? "Il telefono è di nuovo in linea." : "Mappe scaricate e registrazione funzionano lo stesso.")
            .setAutoCancel(true)
            .build());
    }

    // --- Notifiche

    private void notifyOngoing(Recording r, boolean now) {
        HomeWidget.outing(this, now);
        long t = SystemClock.elapsedRealtime();
        if (!now && t - notifiedAt < 5000) return;
        notifiedAt = t;
        getSystemService(NotificationManager.class).notify(ONGOING_ID, ongoing(r));
    }

    private NotificationCompat.Builder builder(String channel) {
        Intent open = new Intent(this, MainActivity.class).setAction(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER);
        return new NotificationCompat.Builder(this, channel)
            .setSmallIcon(R.drawable.ic_stat_uscita)
            .setColor(0xFFF97316)
            .setContentIntent(PendingIntent.getActivity(this, 0, open, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT));
    }

    private Notification empty() {
        return builder(CHANNEL).setContentTitle("Pro Explorer").build();
    }

    private Notification ongoing(Recording r) {
        boolean on = Recording.ON.equals(r.state());
        long now = System.currentTimeMillis(), elapsed = r.elapsed(now);
        String title = on ? "Uscita in corso" : "Uscita in pausa · " + clock(elapsed);
        String numbers = r.fixAt == 0 ? "In attesa del GPS" : km(r.math.meters) + " · salita " + Math.round(r.math.totalUp()) + " m";
        NotificationCompat.Builder b = builder(CHANNEL)
            .setContentTitle(title)
            .setContentText(numbers)
            .setOngoing(true)
            .setOnlyAlertOnce(true)
            .setCategory(NotificationCompat.CATEGORY_WORKOUT)
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setVisibility("false".equals(r.config.getProperty("lockScreen")) ? NotificationCompat.VISIBILITY_SECRET : NotificationCompat.VISIBILITY_PUBLIC)
            .setShowWhen(on)
            .addAction(0, on ? "Pausa" : "Riprendi", command(this, on ? PAUSE : RESUME))
            .addAction(0, "Ferma", command(this, STOP));
        // Il tempo scorre da solo: niente aggiornamenti ogni secondo, che costano batteria
        if (on) b.setUsesChronometer(true).setWhen(now - elapsed);
        if (r.route != null && !Double.isNaN(r.route.away)) {
            String route = "Mancano " + km(r.route.left) + " · " + (r.route.away < 1000 ? Math.round(r.route.away) + " m" : km(r.route.away)) + " dalla traccia";
            b.setStyle(new NotificationCompat.BigTextStyle().bigText(numbers + "\n" + route));
        }
        return b.build();
    }

    static PendingIntent command(Context c, String action) {
        return PendingIntent.getForegroundService(c, 0, new Intent(c, RecorderService.class).setAction(action), PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private void alert(Recording r, boolean left) {
        // Prima si toglie quella di prima: Android non suona di nuovo per una notifica solo aggiornata
        NotificationManager nm = getSystemService(NotificationManager.class);
        nm.cancel(ALERT_ID);
        nm.notify(ALERT_ID, builder(ALERTS)
            .setContentTitle(left ? "Sei fuori dal percorso" : "Di nuovo sul percorso")
            .setContentText(left ? "La traccia è a " + Math.round(r.route.away) + " m da te." : "Mancano " + km(r.route.left) + ".")
            .setCategory(NotificationCompat.CATEGORY_NAVIGATION)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setAutoCancel(true)
            .build());
    }

    static String km(double meters) {
        return String.format(Locale.ITALY, "%.1f km", meters / 1000);
    }

    private static String clock(long ms) {
        return String.format(Locale.ITALY, "%d:%02d", ms / 3_600_000, ms / 60_000 % 60);
    }
}
