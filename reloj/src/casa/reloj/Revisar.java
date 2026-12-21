package casa.reloj;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.SystemClock;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.service.notification.StatusBarNotification;

import org.json.JSONArray;
import org.json.JSONObject;

import java.util.ArrayList;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

/**
 * Cada ~10 minutos pregunta al script si hay mensajes para esta persona. Si hay, vibra como un latido y deja
 * una notificación. También corre al prender el reloj.
 * Es igual de día y de noche: por aquí llega el aviso de que la batería de la tablet está muy caliente, y ese no
 * puede esperar a la mañana. Con el reloj quieto, Android ya junta estas consultas con otras para gastar menos.
 */
public class Revisar extends BroadcastReceiver {
    static final long CADA_MS = 10 * 60 * 1000;
    static final String CANAL = "toques";
    /** Lo que esta app está enviando ahora mismo. Si la app se cierra, queda vacío. */
    static final Set<String> EN_VUELO = Collections.synchronizedSet(new HashSet<String>());

    @Override
    public void onReceive(final Context c, Intent i) {
        programar(c);
        final PendingResult fin = goAsync();
        new Thread() {
            public void run() {
                try { revisar(c, false); } catch (Throwable t) { /* la próxima vuelta */ }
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

    /** ¿Se pueden poner notificaciones? Crea el canal si hace falta. */
    static boolean puedeAvisar(Context c) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        NotificationChannel canal = new NotificationChannel(CANAL, "Toques de la casa", NotificationManager.IMPORTANCE_HIGH);
        canal.enableVibration(true);
        canal.setVibrationPattern(new long[]{0, 120, 140, 220});
        nm.createNotificationChannel(canal);
        NotificationChannel real = nm.getNotificationChannel(CANAL);
        return nm.areNotificationsEnabled() && real != null && real.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    /**
     * Pide los mensajes, los muestra y solo entonces le confirma al script.
     * Con las notificaciones apagadas y la app cerrada no consulta: no hay dónde mostrarlos, y así esperan en el script.
     */
    static synchronized void revisar(final Context c, boolean enPantalla) {
        final boolean avisa = puedeAvisar(c);
        List<Cola.Item> solos = Google.cola(c).abandonados(EN_VUELO);
        if (!enPantalla) for (Cola.Item it : solos) avisarPendiente(c, it);
        if (!avisa && !enPantalla) return;

        // Android da un minuto para todo esto
        final Google g = new Google(50000);
        Envio.Respuesta r = g.pedir("toques", "v", "2");
        if (!r.llego) return;
        JSONArray ts = ((JSONObject) r.crudo).optJSONArray("toques");
        List<Bandeja.Carta> cartas = new ArrayList<>();
        List<String> personas = Google.personas(c);
        if (personas.isEmpty() && ts != null && ts.length() > 0) {   // recién instalada: ¿es de la familia o del sistema?
            Envio.Respuesta d = g.pedir("datos");
            if (d.llego && d.error.isEmpty()) Google.recordar(c, (JSONObject) d.crudo);
            personas = Google.personas(c);
        }
        for (int i = 0; ts != null && i < ts.length(); i++) {
            JSONObject t = ts.optJSONObject(i);
            if (t == null) continue;
            String de = t.optString("de", "La casa");
            cartas.add(Bandeja.Carta.de(t.optString("id"), de, t.optString("texto"), t.optLong("t"),
                    t.has("charla") ? t.optBoolean("charla") : personas.contains(de)));
        }
        Entrega.vuelta(cartas, Google.bandeja(c), Google.vistos(c), new Entrega.Reloj() {
            public boolean mostrar(Bandeja.Carta m) { return avisa && notificar(c, m); }
            public void vibrar() {
                // un latido, por si la notificación llega en silencio
                Vibrator v = (Vibrator) c.getSystemService(Context.VIBRATOR_SERVICE);
                if (v != null) v.vibrate(VibrationEffect.createWaveform(new long[]{0, 120, 140, 220}, -1));
            }
            public void confirmar(List<String> ids) { g.pedir("toques_recibidos", "ids", String.join(",", ids)); }
        });
    }

    /** true solo si quedó puesta: Android puede botarla sin decir nada. */
    static boolean notificar(Context c, Bandeja.Carta m) {
        PendingIntent abrir = abrir(c, "carta", m.id);
        Notification.Builder b = base(c, abrir, "💛 " + m.de, m.texto);
        if (m.familia) b.addAction(new Notification.Action.Builder(null, "Responder", abrir).build());
        return poner(c, m.id, b.build());
    }

    /** Algo que se envió ya con la app cerrada y no se sabe que llegó. */
    static void avisarPendiente(Context c, Cola.Item it) {
        if (!puedeAvisar(c)) return;   // igual se ve al abrir la app
        poner(c, it.id, base(c, abrir(c, "cola", it.id),
                it.estado == Cola.Estado.DUDA ? "No sabemos si se envió" : "No se envió", it.texto).build());
    }

    static void quitar(Context c, String id) {
        ((NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(id, 1);
    }

    private static PendingIntent abrir(Context c, String que, String id) {
        Intent i = new Intent(c, Aviso.class).putExtra(que, id)
                .setData(Uri.fromParts("casa", que + "/" + id, null));   // distinta para cada mensaje
        return PendingIntent.getActivity(c, 0, i, PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT);
    }

    private static Notification.Builder base(Context c, PendingIntent abrir, String titulo, String texto) {
        return new Notification.Builder(c, CANAL)
                .setSmallIcon(c.getResources().getIdentifier("ic_toque", "drawable", c.getPackageName()))
                .setContentTitle(titulo)
                .setContentText(texto)
                .setStyle(new Notification.BigTextStyle().bigText(texto))
                .setContentIntent(abrir)
                .setAutoCancel(true)
                .setCategory(Notification.CATEGORY_MESSAGE);
    }

    private static boolean poner(Context c, String id, Notification n) {
        NotificationManager nm = (NotificationManager) c.getSystemService(Context.NOTIFICATION_SERVICE);
        try {
            nm.notify(id, 1, n);
            for (int i = 0; i < 20; i++) {
                for (StatusBarNotification s : nm.getActiveNotifications()) if (id.equals(s.getTag())) return true;
                Thread.sleep(150);
            }
        } catch (Exception e) { /* no quedó */ }
        return false;
    }
}
