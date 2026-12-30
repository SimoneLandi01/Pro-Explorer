package it.mountpro.explorer;

import android.content.Intent;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * File GPX aperto da un'altra app, per esempio Esplora file (richiesta 33). Lo copia nella cache, perché il permesso di
 * leggere l'originale dura poco, e avvisa la pagina con l'evento «gpxOpened»: { path, name } oppure { error }.
 * L'evento resta in attesa finché la pagina non ascolta: all'avvio l'app deve prima rileggere le tracce salvate.
 */
@CapacitorPlugin(name = "GpxOpen")
public class GpxOpenPlugin extends Plugin {

    private static final int HEAD_BYTES = 16 * 1024;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    @Override
    public void load() {
        // Copie della volta scorsa: a questo punto sono già state lette
        worker.execute(() -> {
            File[] old = folder().listFiles();
            if (old != null) for (File f : old) f.delete();
        });
    }

    /** Capacitor lo chiama sia all'avvio sia quando l'app è già aperta */
    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null || !Intent.ACTION_VIEW.equals(intent.getAction()) || intent.getData() == null) return;
        // Riaperta dall'elenco delle app recenti: il file era già stato aperto la prima volta
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        Uri uri = intent.getData();
        worker.execute(() -> {
            JSObject event = new JSObject();
            try {
                File copy = copyIfGpx(uri);
                if (copy == null) {
                    event.put("error", "notGpx");
                } else {
                    event.put("path", copy.getAbsolutePath());
                    event.put("name", displayName(uri));
                }
            } catch (Exception e) {
                event.put("error", "unreadable");
            }
            getActivity().runOnUiThread(() -> notifyListeners("gpxOpened", event, true));
        });
    }

    @Override
    protected void handleOnDestroy() {
        worker.shutdown();
    }

    private File folder() {
        File dir = new File(getContext().getCacheDir(), "gpx-aperti");
        dir.mkdirs();
        return dir;
    }

    /** Molte app danno ai GPX un tipo generico: si guarda dentro il file, prima di copiarlo. null = non è un GPX. */
    private File copyIfGpx(Uri uri) throws Exception {
        try (InputStream raw = getContext().getContentResolver().openInputStream(uri)) {
            if (raw == null) throw new IllegalStateException("file vuoto");
            BufferedInputStream in = new BufferedInputStream(raw, HEAD_BYTES);
            in.mark(HEAD_BYTES);
            byte[] head = new byte[HEAD_BYTES];
            int n = 0;
            for (int r; n < HEAD_BYTES && (r = in.read(head, n, HEAD_BYTES - n)) > 0; ) n += r;
            // Senza gli zeri si riconosce anche un file scritto in UTF-16
            String text = new String(head, 0, n, StandardCharsets.ISO_8859_1).replace("\0", "");
            if (!text.contains("<gpx") && !text.contains(":gpx")) return null;
            in.reset();
            File copy = File.createTempFile("aperto", ".gpx", folder());
            try (OutputStream out = new FileOutputStream(copy)) {
                byte[] buf = new byte[64 * 1024];
                for (int r; (r = in.read(buf)) > 0; ) out.write(buf, 0, r);
            }
            return copy;
        }
    }

    private String displayName(Uri uri) {
        try (Cursor c = getContext().getContentResolver().query(uri, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            if (c != null && c.moveToFirst() && c.getString(0) != null) return c.getString(0);
        } catch (Exception ignored) {
            // Alcune app non danno il nome: si usa la fine dell'indirizzo
        }
        String last = uri.getLastPathSegment();
        return last == null ? "Percorso.gpx" : last.substring(last.lastIndexOf('/') + 1);
    }
}
