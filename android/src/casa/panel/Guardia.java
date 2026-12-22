package casa.panel;

import android.app.ActivityManager;
import android.app.Notification;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.PixelFormat;
import android.os.Handler;
import android.os.IBinder;
import android.os.PowerManager;
import android.os.SystemClock;
import android.view.Gravity;
import android.view.View;
import android.view.WindowManager;
import android.widget.TextView;

import java.util.List;

/**
 * El bloqueo para niños. Android 4.0 no deja apagar el botón de inicio, así que este servicio mira qué app está
 * al frente: si no es el panel, tapa la pantalla con una cortina que no deja tocar nada y trae el panel de vuelta.
 * Solo corre si hay PIN. Con el PIN se puede salir un rato; al volver a abrir el panel se bloquea otra vez.
 */
public class Guardia extends Service {

    static final long LIBRE_MS = 15 * 60 * 1000;
    private static final long INSTALAR_MS = 5 * 60 * 1000;
    private static final long CADA_MS = 700;
    // si el panel no logra volver, la cortina se quita unos segundos: nunca puede dejar la tablet inservible
    private static final long CORTINA_MS = 20000, DESCANSO_MS = 5000;

    private static volatile long libreHasta, instalaHasta;
    private static volatile String instalador = "";

    private final Handler ui = new Handler();
    private TextView cortina;
    private long fueraDesde, ultimoIntento;

    static Pin pin(Context c) {
        final SharedPreferences p = c.getApplicationContext().getSharedPreferences("panel", MODE_PRIVATE);
        return new Pin(new Pin.Libreta() {
            public String lee(String k) { return p.getString(k, ""); }
            public void pon(String k, String v) {
                if (v.length() == 0) p.edit().remove(k).commit();
                else p.edit().putString(k, v).commit();
            }
        });
    }

    /** Prende el servicio si hay PIN, o lo apaga si ya no hay. */
    static void revisar(Context c) {
        Intent i = new Intent(c, Guardia.class);
        if (pin(c).hay()) c.startService(i);
        else c.stopService(i);
    }

    static boolean bloqueado(Context c) { return SystemClock.elapsedRealtime() >= libreHasta && pin(c).hay(); }

    static void soltar() { libreHasta = SystemClock.elapsedRealtime() + LIBRE_MS; }

    /** El panel volvió a estar al frente: se acaba el permiso para salir y el del instalador. */
    static void volvio() { libreHasta = 0; instalaHasta = 0; }

    /** Deja abrir solo el instalador de Android, por unos minutos. */
    static void dejarInstalar(String paquete) {
        instalador = paquete == null ? "" : paquete;
        instalaHasta = SystemClock.elapsedRealtime() + INSTALAR_MS;
    }

    private static boolean permitido(String p) {
        return SystemClock.elapsedRealtime() < instalaHasta
                && (p.equals(instalador) || p.equals("com.android.packageinstaller") || p.equals("android"));
    }

    private final Runnable mirar = new Runnable() {
        public void run() {
            try { vigilar(); } catch (Throwable t) { quitarCortina(); }
            ui.postDelayed(this, CADA_MS);
        }
    };

    private void vigilar() {
        long ahora = SystemClock.elapsedRealtime();
        String al = alFrente();
        boolean fuera = al != null && !al.equals(getPackageName()) && !permitido(al) && bloqueado(this)
                && ((PowerManager) getSystemService(POWER_SERVICE)).isScreenOn();
        if (!fuera) { fueraDesde = 0; quitarCortina(); return; }
        if (fueraDesde == 0) fueraDesde = ahora;
        if ((ahora - fueraDesde) % (CORTINA_MS + DESCANSO_MS) < CORTINA_MS) ponerCortina();
        else quitarCortina();
        // después de tocar Inicio, Android puede demorar hasta 5 segundos en dejar abrir otra app
        if (ahora - ultimoIntento >= 2000) {
            ultimoIntento = ahora;
            startActivity(abrir());
        }
    }

    private Intent abrir() {
        return new Intent(this, MainActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    private String alFrente() {
        List<ActivityManager.RunningTaskInfo> t =
                ((ActivityManager) getSystemService(ACTIVITY_SERVICE)).getRunningTasks(1);
        return t == null || t.isEmpty() || t.get(0).topActivity == null ? null : t.get(0).topActivity.getPackageName();
    }

    private void ponerCortina() {
        if (cortina != null) return;
        TextView v = new TextView(this);
        v.setText("Volviendo al panel…");
        v.setTextSize(26);
        v.setGravity(Gravity.CENTER);
        v.setTextColor(0xFF16161A);
        v.setBackgroundColor(0xFFF2F2F5);
        v.setOnClickListener(new View.OnClickListener() {
            public void onClick(View x) { startActivity(abrir()); }
        });
        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT, WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.TYPE_SYSTEM_ERROR,
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE | WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_FULLSCREEN, PixelFormat.OPAQUE);
        ((WindowManager) getSystemService(WINDOW_SERVICE)).addView(v, p);
        cortina = v;
    }

    private void quitarCortina() {
        if (cortina == null) return;
        View v = cortina;
        cortina = null;
        try { ((WindowManager) getSystemService(WINDOW_SERVICE)).removeView(v); } catch (Throwable t) { }
    }

    @Override
    public int onStartCommand(Intent i, int f, int id) {
        if (!pin(this).hay()) { stopSelf(); return START_NOT_STICKY; }
        startForeground(1, new Notification.Builder(this)
                .setSmallIcon(android.R.drawable.ic_lock_lock)
                .setContentTitle("Panel de la casa")
                .setContentText("Bloqueo para niños prendido")
                .setContentIntent(PendingIntent.getActivity(this, 0, abrir(), 0))
                .getNotification());
        ui.removeCallbacks(mirar);
        ui.post(mirar);
        return START_STICKY;
    }

    @Override
    public void onDestroy() {
        ui.removeCallbacks(mirar);
        quitarCortina();
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent i) { return null; }
}
