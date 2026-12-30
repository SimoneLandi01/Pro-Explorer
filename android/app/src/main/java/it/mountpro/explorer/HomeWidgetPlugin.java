package it.mountpro.explorer;

import android.appwidget.AppWidgetManager;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.Canvas;
import android.text.Layout;
import android.util.Base64;
import android.view.View;
import android.view.ViewGroup;
import android.widget.FrameLayout;
import android.widget.TextView;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;

/** Widget visto dalla pagina: posto scelto, aggiunta alla schermata principale e tocchi (evento «widgetTap»: { what }) */
@CapacitorPlugin(name = "HomeWidget")
public class HomeWidgetPlugin extends Plugin {

    /** { place?: { name, lat, lng }, kinds: [], paused } */
    @PluginMethod
    public void configure(PluginCall call) {
        SharedPreferences s = HomeWidget.store(getContext());
        JSObject place = call.getObject("place");
        String before = s.getString("place", null), after = place == null ? null : place.toString();
        boolean moved = after == null ? before != null : !after.equals(before);
        SharedPreferences.Editor e = s.edit().putBoolean("paused", call.getBoolean("paused", false)).putString("kinds", call.getArray("kinds", new JSArray()).toString());
        if (after == null) e.remove("place"); else e.putString("place", after);
        // La previsione del posto di prima non deve comparire sotto il nome di quello nuovo
        if (moved) e.remove("forecast").remove("at");
        e.apply();
        HomeWidget.refresh(getContext(), moved);
        call.resolve();
    }

    @PluginMethod
    public void status(PluginCall call) {
        call.resolve(new JSObject().put("count", HomeWidget.ids(getContext()).length).put("canPin", AppWidgetManager.getInstance(getContext()).isRequestPinAppWidgetSupported()));
    }

    /** Android chiede conferma a chi usa il telefono */
    @PluginMethod
    public void pin(PluginCall call) {
        AppWidgetManager.getInstance(getContext()).requestPinAppWidget(new ComponentName(getContext(), HomeWidget.class), null, null);
        call.resolve();
    }

    /**
     * Solo per le prove: il widget disegnato qui invece che sulla schermata principale, che è di chi usa il telefono.
     * { download? } scarica prima la previsione vera; { tap? } preme un pulsante. Risponde { texts: { id: testo }, png }.
     */
    @PluginMethod
    public void look(PluginCall call) {
        if (!MainActivity.isTestApp(getContext())) {
            call.reject("Solo per le prove.");
            return;
        }
        new Thread(() -> {
            try {
                if (call.getBoolean("download", false)) HomeWidget.download(getContext());
            } catch (Exception e) {
                call.reject("Previsione non scaricata: " + e);
                return;
            }
            getActivity().runOnUiThread(() -> call.resolve(paint(call.getString("tap"))));
        }).start();
    }

    private JSObject paint(String tap) {
        float dp = getContext().getResources().getDisplayMetrics().density;
        int w = Math.round(330 * dp), h = Math.round(170 * dp);
        // Con il contesto dell'Activity le viste sarebbero quelle di AppCompat, che i widget non accettano
        Context plain = getContext().getApplicationContext();
        FrameLayout box = new FrameLayout(plain);
        View v = HomeWidget.views(plain).apply(plain, box);
        box.addView(v, w, h);
        box.measure(View.MeasureSpec.makeMeasureSpec(w, View.MeasureSpec.EXACTLY), View.MeasureSpec.makeMeasureSpec(h, View.MeasureSpec.EXACTLY));
        box.layout(0, 0, w, h);
        Bitmap b = Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888);
        box.draw(new Canvas(b));
        ByteArrayOutputStream png = new ByteArrayOutputStream();
        b.compress(Bitmap.CompressFormat.PNG, 100, png);
        JSObject texts = new JSObject();
        read(v, texts);
        if (tap != null) v.findViewById(getContext().getResources().getIdentifier("widget_" + tap, "id", getContext().getPackageName())).performClick();
        return new JSObject().put("texts", texts).put("png", Base64.encodeToString(png.toByteArray(), Base64.NO_WRAP));
    }

    private void read(View v, JSObject out) {
        if (v.getVisibility() != View.VISIBLE) return;
        if (v instanceof TextView) {
            Layout l = ((TextView) v).getLayout();
            boolean cut = l != null && l.getLineCount() > 0 && l.getEllipsisCount(0) > 0;
            out.put(getContext().getResources().getResourceEntryName(v.getId()).replace("widget_", ""), ((TextView) v).getText() + (cut ? " [TAGLIATO]" : ""));
        }
        if (v instanceof ViewGroup) for (int i = 0; i < ((ViewGroup) v).getChildCount(); i++) read(((ViewGroup) v).getChildAt(i), out);
    }

    @Override
    protected void handleOnNewIntent(Intent intent) {
        if (intent == null || !HomeWidget.ACTION.equals(intent.getAction())) return;
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        notifyListeners("widgetTap", new JSObject().put("what", intent.getStringExtra(HomeWidget.WHAT)), true);
    }
}
