package casa.panel;

import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * Lo que la app le manda a la pantalla pasa por aquí.
 * En Android 4.0 cada loadUrl("javascript:...") cierra el teclado (WebView.loadUrl → clearHelpers → clearTextEntry),
 * así que mientras alguien escribe no se manda nada: las respuestas esperan en orden, y de los avisos
 * que se repiten (luz, cámara) solo se guarda el último. Al terminar de escribir sale todo.
 * Si la pantalla no avisa que terminó, la espera se vence sola un minuto después de la última tecla.
 *
 * Sin nada de Android, para poder probarla en el computador (pruebas/java). Se usa solo desde el hilo de la pantalla.
 */
final class ColaPantalla {

    interface Salida {
        void mandar(String js);
    }

    static final long VENCE_MS = 60 * 1000;

    private final Salida salida;
    private final List<String> respuestas = new ArrayList<String>();
    private final Map<String, String> ultimos = new LinkedHashMap<String, String>();
    private boolean escribiendo;
    private long ultimaTecla;

    ColaPantalla(Salida salida) { this.salida = salida; }

    /** La pantalla avisa: se está escribiendo (al empezar y con cada tecla) o ya se terminó. */
    void escribiendo(boolean si, long ahora) {
        if (si) {
            escribiendo = true;
            ultimaTecla = ahora;
        } else {
            soltar();
        }
    }

    /** Una respuesta del servicio: ninguna se pierde y salen en orden. */
    void respuesta(String js, long ahora) {
        if (enEspera(ahora)) respuestas.add(js);
        else salida.mandar(seguro(js));
    }

    /** Un aviso que se repite: si hay que esperar, el nuevo reemplaza al anterior de la misma clave. */
    void ultimo(String clave, String js, long ahora) {
        if (enEspera(ahora)) ultimos.put(clave, js);
        else salida.mandar(seguro(js));
    }

    /** ¿Alguien está escribiendo? Si la espera ya se venció, suelta lo guardado. */
    boolean enEspera(long ahora) {
        if (escribiendo && ahora - ultimaTecla >= VENCE_MS) soltar();
        return escribiendo;
    }

    /** Se terminó de escribir: primero las respuestas, después los avisos. */
    void soltar() {
        escribiendo = false;
        List<String> van = new ArrayList<String>(respuestas);
        van.addAll(ultimos.values());
        respuestas.clear();
        ultimos.clear();
        for (String js : van) salida.mandar(seguro(js));
    }

    /** La página se va a recargar: lo guardado era para la anterior. */
    void olvidar() {
        escribiendo = false;
        respuestas.clear();
        ultimos.clear();
    }

    /** JSONObject.quote deja pasar U+2028 y U+2029, que en JavaScript viejo cortan el texto y dañan la llamada. */
    static String seguro(String js) {
        return js.replace("\u2028", "\\u2028").replace("\u2029", "\\u2029");
    }
}
