package casa.reloj;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;

/**
 * Cada ~10 minutos pregunta al script si alguien le mandó un toque a esta persona.
 * Si hay, vibra como un latido y deja una notificación. También corre al prender el reloj.
 * Android no deja despertar más seguido a una app normal; dormido puede tardar un poco más.
 */
public class Revisar extends BroadcastReceiver {
    static final long CADA_MS = 10 * 60 * 1000;
    static final String CANAL = "toques";

    @Override
    public void onReceive(final Context c, Intent i) {
        programar(c);
        final PendingResult fin = goAsync();
        new Thread() {
            public void run() {
                try { revisar(c); } catch (Throwable t) { /* la próxima vuelta */ }
                fin.finish();
            }
        }.start();
    }

    static void programar(Context c) {
        AlarmManager am = (AlarmManager) c.getSystemService(Context.ALARM_SERVICE);
        PendingIntent pi = PendingIntent.getBroadcast(c, 1, new Intent(c, Revisar.class),
                PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
        am.setAndAllowWhileIdle(AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + CADA_MS, pi);
    }

    /** Pide los toques pendientes (el script los borra al entregarlos) y avisa. */
    static void revisar(Context c) throws Exception {
        String url = BuildConfig.URL_SCRIPT + "?a=toques&k=" + URLEncoder.encode(BuildConfig.CLAVE, "UTF-8");
        HttpURLConnection h = (HttpURLConnection) new URL(url).openConnection();
        h.setConnectTimeout(15000);
        h.setReadTimeout(25000);
        if (h.getResponseCode() != 200) return;
        InputStream in = h.getInputStream();
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[4096];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        in.close();
        JSONArray ts = new JSONObject(bo.toString("UTF-8")).optJSONArray("toques");
        if (ts == null || ts.length() == 0) return;

        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel canal = new NotificationChannel(CANAL, "Toques de la casa", NotificationManager.IMPORTANCE_HIGH);
        canal.enableVibration(true);
        canal.setVibrationPattern(new long[]{0, 120, 140, 220});
        nm.createNotificationChannel(canal);
        PendingIntent abrir = PendingIntent.getActivity(c, 0, new Intent(c, Aviso.class), PendingIntent.FLAG_IMMUTABLE);
        int icono = c.getResources().getIdentifier("ic_toque", "drawable", c.getPackageName());
        for (int i = 0; i < ts.length(); i++) {
            JSONObject t = ts.getJSONObject(i);
            Notification no = new Notification.Builder(c, CANAL)
                    .setSmallIcon(icono)
                    .setContentTitle("💛 " + t.optString("de", "La casa"))
                    .setContentText(t.optString("texto"))
                    .setStyle(new Notification.BigTextStyle().bigText(t.optString("texto")))
                    .setContentIntent(abrir)
                    .setAutoCancel(true)
                    .setCategory(Notification.CATEGORY_MESSAGE)
                    .build();
            nm.notify((int) (t.optLong("t") % 100000), no);
        }
        // un latido, por si la notificación llega en silencio
        Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
        if (v != null) v.vibrate(VibrationEffect.createWaveform(new long[]{0, 120, 140, 220}, -1));
    }
}
