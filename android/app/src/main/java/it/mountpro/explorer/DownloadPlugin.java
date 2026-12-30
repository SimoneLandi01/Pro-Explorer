package it.mountpro.explorer;

import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.IOException;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/** La pagina mette i file in coda, ne segue l'avanzamento e ritira i pezzi (services/downloads.ts). Scarica DownloadService. */
@CapacitorPlugin(name = "Downloads")
public class DownloadPlugin extends Plugin {

    @Override
    public void load() {
        DownloadService.onChange = () -> {
            try {
                notifyListeners("downloads", state());
            } catch (IOException ignored) {
            }
        };
    }

    @Override
    protected void handleOnStart() {
        DownloadService.pageVisible = true;
    }

    @Override
    protected void handleOnStop() {
        DownloadService.pageVisible = false;
    }

    @Override
    protected void handleOnDestroy() {
        DownloadService.onChange = null;
        DownloadService.pageVisible = false;
    }

    private DownloadQueue queue() throws IOException {
        return DownloadService.queue(getContext());
    }

    private JSObject state() throws IOException {
        DownloadQueue q = queue();
        JSArray jobs = new JSArray();
        for (DownloadQueue.Job j : q.jobs()) {
            jobs.put(new JSObject().put("id", j.id).put("url", j.url).put("label", j.label).put("total", j.total).put("done", q.done(j)).put("consumed", j.consumed).put("complete", q.next(j) < 0));
        }
        JSObject s = new JSObject().put("jobs", jobs).put("running", DownloadService.running).put("waiting", DownloadService.waiting).put("paused", q.paused()).put("pieceBytes", DownloadQueue.PIECE).put("ranges", true);
        if (DownloadService.error != null) s.put("error", DownloadService.error);
        return s;
    }

    private interface Work {
        void run() throws IOException, JSONException;
    }

    private void answer(PluginCall call, Work work) {
        try {
            work.run();
            call.resolve(state());
        } catch (IOException | JSONException | RuntimeException e) {
            call.reject(e.getMessage() == null ? "Download non riuscito." : e.getMessage());
        }
    }

    @PluginMethod
    public void status(PluginCall call) {
        answer(call, () -> {});
    }

    /** { jobs: [{ id, url, label, total, single?, ranges?, fileBytes? }] }: con ranges si scaricano solo quei tratti del file */
    @PluginMethod
    public void add(PluginCall call) {
        answer(call, () -> {
            JSONArray jobs = call.getArray("jobs", new JSArray());
            for (int i = 0; i < jobs.length(); i++) {
                JSONObject j = jobs.getJSONObject(i);
                String id = j.getString("id");
                if (!id.matches("[a-z0-9]+") || j.getLong("total") <= 0 || !j.getString("url").startsWith("https://")) throw new IOException("Download non valido.");
                queue().add(new DownloadQueue.Job(id, j.getString("url"), j.getString("label"), j.getLong("total"), j.optBoolean("single"), j.has("ranges") ? j.getString("ranges") : null, j.optLong("fileBytes", j.getLong("total"))));
            }
            queue().setPaused(false);
            DownloadService.error = null;
            DownloadService.start(getContext());
        });
    }

    @PluginMethod
    public void pause(PluginCall call) {
        answer(call, () -> {
            queue().setPaused(true);
            if (DownloadService.running) DownloadService.start(getContext());
        });
    }

    /** Riprende quello che c'è in coda */
    @PluginMethod
    public void resume(PluginCall call) {
        answer(call, () -> {
            queue().setPaused(false);
            DownloadService.error = null;
            if (queue().current() != null) DownloadService.start(getContext());
        });
    }

    /** { id, piece } → { path? }: manca se il pezzo non è ancora arrivato */
    @PluginMethod
    public void piece(PluginCall call) {
        try {
            DownloadQueue.Job j = queue().job(call.getString("id", ""));
            File f = j == null ? null : queue().ready(j, call.getInt("piece", 0));
            call.resolve(f == null ? new JSObject() : new JSObject().put("path", f.getAbsolutePath()));
        } catch (IOException e) {
            call.reject(e.getMessage());
        }
    }

    @PluginMethod
    public void consumed(PluginCall call) {
        answer(call, () -> {
            queue().consume(call.getString("id", ""), call.getInt("piece", -1));
            DownloadService.wakeUp();
        });
    }

    /** Quello che la pagina aveva già scritto non c'è più: quel file ricomincia */
    @PluginMethod
    public void restart(PluginCall call) {
        answer(call, () -> {
            queue().restart(call.getString("id", ""));
            DownloadService.start(getContext());
        });
    }

    /** { id, ready? }: il file è a posto (ready) o non serve più */
    @PluginMethod
    public void remove(PluginCall call) {
        answer(call, () -> {
            queue().remove(call.getString("id", ""));
            if (queue().jobs().isEmpty()) {
                if (Boolean.TRUE.equals(call.getBoolean("ready", false))) DownloadService.ready(getContext());
                else if (DownloadService.running) DownloadService.start(getContext());
            }
            DownloadService.wakeUp();
        });
    }

    /** { id } → { path }: sposta il file intero dove l'installatore di Android può leggerlo */
    @PluginMethod
    public void take(PluginCall call) {
        try {
            DownloadQueue.Job j = queue().job(call.getString("id", ""));
            File f = j == null || !j.single ? null : queue().ready(j, 0), to = new File(getContext().getCacheDir(), "ProExplorer-update.apk");
            to.delete();
            if (f == null || !f.renameTo(to)) {
                call.reject("File non trovato: riprova.");
                return;
            }
            queue().remove(j.id);
            call.resolve(new JSObject().put("path", to.getAbsolutePath()));
        } catch (IOException e) {
            call.reject(e.getMessage());
        }
    }
}
