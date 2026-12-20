package com.lifetime.app;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    static final String BASE = "__BASE_URL__";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Permet d'afficher l'écran d'appel par-dessus l'écran verrouillé
        setShowWhenLocked(true);
        setTurnScreenOn(true);
        route(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        route(intent);
    }

    private void route(Intent i) {
        if (i == null) return;
        final String u = i.getStringExtra("url");
        if (u == null || !u.startsWith("/")) return;
        final WebView w = getBridge().getWebView();
        w.postDelayed(() -> w.loadUrl(BASE + u), 600);
        i.removeExtra("url");
    }
}
