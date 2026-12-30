package it.mountpro.explorer;

import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.ComponentName;
import android.content.Context;
import android.util.Log;
import java.io.IOException;
import org.json.JSONException;

/** Previsione del widget (richiesta 30): una volta l'ora, solo con la rete e solo se il widget è sulla schermata principale */
public class WidgetJob extends JobService {

    private static final int EVERY = 61, NOW = 62;

    static void schedule(Context c, boolean on, boolean checkNow) {
        JobScheduler jobs = c.getSystemService(JobScheduler.class);
        if (!on) {
            jobs.cancel(EVERY);
            jobs.cancel(NOW);
            return;
        }
        ComponentName me = new ComponentName(c, WidgetJob.class);
        if (jobs.getPendingJob(EVERY) == null)
            jobs.schedule(new JobInfo.Builder(EVERY, me).setPeriodic(WeatherRisk.HOUR).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).setPersisted(true).build());
        if (checkNow) jobs.schedule(new JobInfo.Builder(NOW, me).setMinimumLatency(200).setOverrideDeadline(5000).setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY).build());
    }

    @Override
    public boolean onStartJob(JobParameters params) {
        new Thread(() -> {
            boolean again = false;
            try {
                HomeWidget.download(this);
            } catch (IOException | JSONException | RuntimeException e) {
                Log.w("Widget", "previsione non scaricata", e);
                again = params.getJobId() == NOW;
            }
            jobFinished(params, again);
        }).start();
        return true;
    }

    @Override
    public boolean onStopJob(JobParameters params) {
        return true;
    }
}
