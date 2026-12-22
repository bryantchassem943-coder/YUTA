package com.lifetime.app;

import android.content.Intent;
import android.os.Bundle;
import android.webkit.WebView;
import org.json.JSONObject;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    static final String BASE = "__BASE_URL__";

    @Override
    public void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Permet d'afficher l'écran d'appel par-dessus l'écran verrouillé
        setShowWhenLocked(true);
        setTurnScreenOn(true);
        // Vidéos Vibes avec le son dès le début, sans toucher l'écran
        try { getBridge().getWebView().getSettings().setMediaPlaybackRequiresUserGesture(false); } catch (Exception e) { }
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
        i.removeExtra("url");
        // L'écran d'appel arrive tout seul par la connexion en direct : inutile de recharger tout le site (c'était lent)
        if (u.startsWith("/?call=")) return;
        String now = w.getUrl();
        if (now != null && now.startsWith(BASE)) {
            // Appli déjà ouverte : on ouvre la discussion directement, sans rechargement
            w.postDelayed(() -> w.evaluateJavascript("window.CT&&CT.openUrl(" + JSONObject.quote(u) + ")", null), 250);
            return;
        }
        w.postDelayed(() -> w.loadUrl(BASE + u), 600);
    }
}
