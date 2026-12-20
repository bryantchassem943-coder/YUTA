package com.lifetime.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.media.AudioAttributes;
import android.media.RingtoneManager;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import com.google.firebase.messaging.FirebaseMessagingService;
import com.google.firebase.messaging.RemoteMessage;
import java.util.Map;

/** Reçoit les messages de données FCM : notification normale, ou appel qui sonne même écran verrouillé. */
public class LifetimeMessagingService extends FirebaseMessagingService {
    static final String CH_MSG = "lt_messages", CH_CALL = "lt_calls_v1";

    @Override
    public void onMessageReceived(RemoteMessage m) {
        Map<String, String> d = m.getData();
        if (d == null || d.isEmpty()) return;
        String title = d.containsKey("title") ? d.get("title") : "Lifetime";
        String body = d.containsKey("body") ? d.get("body") : "";
        String url = d.containsKey("url") ? d.get("url") : "/";
        String tag = d.containsKey("tag") ? d.get("tag") : "lt";
        boolean call = "call".equals(d.get("kind"));
        channels();
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        int id = tag.hashCode();

        Intent open = new Intent(this, MainActivity.class)
            .setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP | Intent.FLAG_ACTIVITY_CLEAR_TOP)
            .putExtra("url", url);
        PendingIntent pi = PendingIntent.getActivity(this, id, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);

        NotificationCompat.Builder b = new NotificationCompat.Builder(this, call ? CH_CALL : CH_MSG)
            .setSmallIcon(R.drawable.ic_stat)
            .setContentTitle(title).setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setContentIntent(pi).setAutoCancel(true)
            .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
            .setColor(0xFF8B3DFF);

        if (call) {
            Intent no = new Intent(this, CallActionReceiver.class).putExtra("id", id);
            PendingIntent decline = PendingIntent.getBroadcast(this, id + 1, no, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
            b.setCategory(NotificationCompat.CATEGORY_CALL)
             .setPriority(NotificationCompat.PRIORITY_MAX)
             .setOngoing(true).setAutoCancel(false)
             .setTimeoutAfter(45000)
             .setFullScreenIntent(pi, true)
             .setSound(RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE))
             .setVibrate(new long[]{0, 800, 500, 800, 500, 800})
             .addAction(0, "Refuser", decline)
             .addAction(0, "Répondre", pi);
            Notification n = b.build();
            n.flags |= Notification.FLAG_INSISTENT; // la sonnerie se répète jusqu'à réponse ou fin
            nm.notify(id, n);
        } else {
            b.setPriority(NotificationCompat.PRIORITY_HIGH).setDefaults(Notification.DEFAULT_ALL).setGroup("lt_msgs");
            nm.notify(id, b.build());
        }
    }

    private void channels() {
        if (Build.VERSION.SDK_INT < 26) return;
        NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm.getNotificationChannel(CH_MSG) == null) {
            NotificationChannel c = new NotificationChannel(CH_MSG, "Messages", NotificationManager.IMPORTANCE_HIGH);
            c.enableVibration(true);
            nm.createNotificationChannel(c);
        }
        if (nm.getNotificationChannel(CH_CALL) == null) {
            NotificationChannel c = new NotificationChannel(CH_CALL, "Appels", NotificationManager.IMPORTANCE_HIGH);
            Uri ring = RingtoneManager.getDefaultUri(RingtoneManager.TYPE_RINGTONE);
            c.setSound(ring, new AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION_RINGTONE)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build());
            c.enableVibration(true);
            c.setVibrationPattern(new long[]{0, 800, 500, 800, 500, 800});
            c.setLockscreenVisibility(Notification.VISIBILITY_PUBLIC);
            c.setBypassDnd(false);
            nm.createNotificationChannel(c);
        }
    }
}
