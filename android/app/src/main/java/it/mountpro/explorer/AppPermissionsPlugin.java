package it.mountpro.explorer;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.hardware.Sensor;
import android.net.Uri;
import android.os.Build;
import android.os.PowerManager;
import android.provider.Settings;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

/**
 * Permessi dell'app tutti insieme, chiesti al primo avvio (richiesta del proprietario, 30/12/2026). Oltre a quelli soliti c'è
 * «batteria senza restrizioni»: con il risparmio energetico acceso Android può togliere la rete a schermo spento.
 */
@CapacitorPlugin(name = "AppPermissions", permissions = {
    @Permission(alias = "location", strings = { Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION }),
    @Permission(alias = "notifications", strings = { "android.permission.POST_NOTIFICATIONS" }),
    @Permission(alias = "steps", strings = { "android.permission.ACTIVITY_RECOGNITION" })
})
public class AppPermissionsPlugin extends Plugin {

    /** { location, notifications, steps?, battery, powerSave }: steps manca se il telefono non conta i passi */
    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(state());
    }

    private JSObject state() {
        PowerManager power = getContext().getSystemService(PowerManager.class);
        JSObject s = new JSObject()
            .put("location", granted("location"))
            .put("notifications", Build.VERSION.SDK_INT < 33 || granted("notifications"))
            .put("battery", power.isIgnoringBatteryOptimizations(getContext().getPackageName()))
            .put("powerSave", power.isPowerSaveMode());
        if (Build.VERSION.SDK_INT >= 29 && RecorderService.has(getContext(), Sensor.TYPE_STEP_COUNTER)) s.put("steps", granted("steps"));
        return s;
    }

    private boolean granted(String alias) {
        return getPermissionState(alias) == PermissionState.GRANTED;
    }

    /** { what } → stato, con blocked se Android non mostra più la domanda e resta solo la pagina delle impostazioni */
    @PluginMethod
    public void ask(PluginCall call) {
        String what = call.getString("what", "");
        if ("battery".equals(what)) askBattery(call);
        else if (!"location".equals(what) && !"notifications".equals(what) && !"steps".equals(what)) call.reject("Permesso sconosciuto.");
        else if (granted(what) || ("notifications".equals(what) && Build.VERSION.SDK_INT < 33) || ("steps".equals(what) && Build.VERSION.SDK_INT < 29)) call.resolve(state());
        else requestPermissionForAlias(what, call, "asked");
    }

    @PermissionCallback
    private void asked(PluginCall call) {
        call.resolve(state().put("blocked", getPermissionState(call.getString("what")) == PermissionState.DENIED));
    }

    /** L'app non è su Google Play, che limita questa domanda: qui serve a scaricare mappe e a mandare avvisi a schermo spento */
    @SuppressLint("BatteryLife")
    private void askBattery(PluginCall call) {
        try {
            startActivityForResult(call, new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getContext().getPackageName())), "batteryAsked");
        } catch (ActivityNotFoundException e) {
            call.resolve(state().put("blocked", true));
        }
    }

    @ActivityCallback
    private void batteryAsked(PluginCall call, ActivityResult result) {
        if (call != null) call.resolve(state());
    }

    /** Pagina di Android con i permessi di questa app */
    @PluginMethod
    public void openSettings(PluginCall call) {
        getActivity().startActivity(new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:" + getContext().getPackageName())));
        call.resolve();
    }
}
