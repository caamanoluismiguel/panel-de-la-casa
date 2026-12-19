package casa.panel;

import android.graphics.SurfaceTexture;
import android.hardware.Camera;

import java.util.List;

/**
 * Usa la cámara frontal solo como sensor: mide cuánta luz hay, si algo se movió
 * y si alguien pasó la mano frente al lente. Ninguna imagen se guarda ni sale de la tablet:
 * de cada cuadro solo se leen unos cientos de puntos de brillo y se descartan.
 */
final class Camara implements Camera.PreviewCallback {

    interface Aviso {
        /** tipo: "luz" (0-255), "mov" (cuánto cambió), "mano" (gesto), "error" (texto). */
        void camara(String tipo, String valor);
    }

    private static final int PUNTOS = 24 * 18;
    private static final long CADA_MS = 350;

    private final Aviso aviso;
    private Camera cam;
    private SurfaceTexture lienzo;
    private int ancho, alto;
    private final int[] antes = new int[PUNTOS];
    private boolean hayAntes;
    private long ultimo, ultimaLuz, ultimoMov;
    private float base = -1, luzSuave = -1;
    private long tapadoDesde;

    Camara(Aviso aviso) { this.aviso = aviso; }

    void abrir() {
        if (cam != null) return;
        try {
            int frontal = -1;
            Camera.CameraInfo info = new Camera.CameraInfo();
            for (int i = 0; i < Camera.getNumberOfCameras(); i++) {
                Camera.getCameraInfo(i, info);
                if (info.facing == Camera.CameraInfo.CAMERA_FACING_FRONT) { frontal = i; break; }
            }
            if (frontal < 0) { aviso.camara("error", "sin cámara frontal"); return; }
            cam = Camera.open(frontal);
            Camera.Parameters p = cam.getParameters();
            Camera.Size chica = null;
            List<Camera.Size> tam = p.getSupportedPreviewSizes();
            for (Camera.Size s : tam) if (chica == null || s.width * s.height < chica.width * chica.height) chica = s;
            p.setPreviewSize(chica.width, chica.height);
            cam.setParameters(p);
            ancho = chica.width;
            alto = chica.height;
            lienzo = new SurfaceTexture(10);
            cam.setPreviewTexture(lienzo);
            int bytes = ancho * alto * 3 / 2;
            cam.addCallbackBuffer(new byte[bytes]);
            cam.addCallbackBuffer(new byte[bytes]);
            cam.setPreviewCallbackWithBuffer(this);
            cam.startPreview();
            hayAntes = false;
        } catch (Throwable t) {
            cerrar();
            aviso.camara("error", String.valueOf(t.getMessage()));
        }
    }

    void cerrar() {
        if (cam == null) return;
        try {
            cam.setPreviewCallbackWithBuffer(null);
            cam.stopPreview();
        } catch (Throwable ignorar) { }
        cam.release();
        cam = null;
        if (lienzo != null) { lienzo.release(); lienzo = null; }
    }

    @Override
    public void onPreviewFrame(byte[] datos, Camera c) {
        long ahora = System.currentTimeMillis();
        try {
            if (ahora - ultimo < CADA_MS) return;
            ultimo = ahora;
            medir(datos, ahora);
        } finally {
            c.addCallbackBuffer(datos);   // el cuadro se reutiliza; no se guarda
        }
    }

    private void medir(byte[] y, long ahora) {
        // brillo (canal Y de NV21) en una rejilla de 24 x 18 puntos
        long suma = 0;
        int cambiados = 0, k = 0;
        for (int fy = 0; fy < 18; fy++) {
            int fila = (fy * alto / 18 + alto / 36) * ancho;
            for (int fx = 0; fx < 24; fx++) {
                int v = y[fila + fx * ancho / 24 + ancho / 48] & 0xff;
                suma += v;
                if (hayAntes && Math.abs(v - antes[k]) > 22) cambiados++;
                antes[k++] = v;
            }
        }
        float media = suma / (float) PUNTOS;
        boolean primera = !hayAntes;
        hayAntes = true;
        if (primera) { base = media; luzSuave = media; return; }

        // gesto: la mano tapa casi todo el lente un momento (menos de 1,5 s) y se va
        if (base > 25 && media < base * 0.45f) {
            if (tapadoDesde == 0) tapadoDesde = ahora;
        } else if (tapadoDesde != 0) {
            long dur = ahora - tapadoDesde;
            tapadoDesde = 0;
            if (dur >= 150 && dur <= 1500 && media > base * 0.7f) aviso.camara("mano", String.valueOf(dur));
        }
        if (tapadoDesde == 0) base = base * 0.9f + media * 0.1f;
        else if (ahora - tapadoDesde > 1500) base = base * 0.8f + media * 0.2f;   // fue la luz, no una mano

        // movimiento: una parte de la imagen cambió de un cuadro al siguiente
        if (tapadoDesde == 0 && cambiados > PUNTOS / 14 && ahora - ultimoMov > 2000) {
            ultimoMov = ahora;
            aviso.camara("mov", String.valueOf(cambiados));
        }

        // luz del cuarto, suavizada, cada 3 segundos
        luzSuave = luzSuave * 0.85f + media * 0.15f;
        if (ahora - ultimaLuz > 3000) {
            ultimaLuz = ahora;
            aviso.camara("luz", String.valueOf(Math.round(luzSuave)));
        }
    }
}
