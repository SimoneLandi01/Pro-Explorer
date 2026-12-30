package it.mountpro.explorer;

import android.content.Intent;
import android.os.Bundle;
import androidx.activity.EdgeToEdge;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        // Plugin locale: richiesta di sistema «Attivare la posizione?»
        registerPlugin(LocationEnablerPlugin.class);
        // File GPX aperti da altre app, come Esplora file
        registerPlugin(GpxOpenPlugin.class);
        // Registrazione dell'uscita
        registerPlugin(RecorderPlugin.class);
        // Android ha chiuso l'app per liberare memoria e ora la ricrea: il file con cui era stata aperta è già caricato
        if (savedInstanceState != null) setIntent(new Intent(this, MainActivity.class));
        super.onCreate(savedInstanceState);
        EdgeToEdge.enable(this);
    }
}
