package casa.panel;

import android.content.Context;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;

/**
 * Sensor de luz de la tablet: dice cuántos lux hay en el cuarto, sin usar la cámara.
 * Si Fire OS no le da el sensor a la app, avisa "sin" y la pantalla sigue midiendo la luz con la cámara.
 */
final class Luz implements SensorEventListener {

    interface Aviso {
        /** lux suavizados, o -1 si no hay sensor. */
        void luz(float lux);
    }

    private static final long CADA_MS = 3000;

    private final SensorManager sm;
    private final Sensor sensor;
    private final Aviso aviso;
    private float suave = -1;
    private long ultimo;
    private boolean activo;

    Luz(Context c, Aviso aviso) {
        this.aviso = aviso;
        sm = (SensorManager) c.getSystemService(Context.SENSOR_SERVICE);
        sensor = sm == null ? null : sm.getDefaultSensor(Sensor.TYPE_LIGHT);
    }

    boolean hay() { return sensor != null; }

    void abrir() {
        if (sensor == null) { aviso.luz(-1); return; }
        if (activo) return;
        activo = sm.registerListener(this, sensor, SensorManager.SENSOR_DELAY_NORMAL);
        if (!activo) aviso.luz(-1);
    }

    void cerrar() {
        if (!activo) return;
        sm.unregisterListener(this);
        activo = false;
    }

    @Override
    public void onSensorChanged(SensorEvent e) {
        float v = e.values.length > 0 ? Math.max(0f, e.values[0]) : 0f;
        // muchos sensores solo avisan cuando la luz cambia: un cambio grande se manda de una vez
        boolean salto = suave < 0 || Math.abs(v - suave) > Math.max(2f, suave * 0.5f);
        suave = salto ? v : suave * 0.7f + v * 0.3f;
        long ahora = System.currentTimeMillis();
        if (!salto && ahora - ultimo < CADA_MS) return;
        ultimo = ahora;
        aviso.luz(suave);
    }

    @Override
    public void onAccuracyChanged(Sensor s, int precision) { }
}
