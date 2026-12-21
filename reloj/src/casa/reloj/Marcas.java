package casa.reloj;

import java.util.HashMap;
import java.util.Map;

/** Lo que se ve en cada tarea mientras Google confirma que quedó tachada, y cuando no quedó. */
final class Marcas {
    enum Estado { NADA, GUARDANDO, NO_QUEDO, DUDA }

    private static final class M { boolean quiere; Estado estado; }
    private final Map<String, M> mapa = new HashMap<>();

    Estado estado(String id) { M m = mapa.get(id); return m == null ? Estado.NADA : m.estado; }

    /** Mientras guarda se ve como la persona la dejó; si falla, como está en el panel. */
    boolean hecha(String id, boolean enElPanel) {
        M m = mapa.get(id);
        return m != null && m.estado == Estado.GUARDANDO ? m.quiere : enElPanel;
    }

    boolean quiere(String id) { M m = mapa.get(id); return m != null && m.quiere; }

    /** Un toque. false = ya se está guardando, no se manda otra vez. Sobre una que falló, repite lo mismo. */
    boolean tocar(String id, boolean enElPanel) {
        M m = mapa.get(id);
        if (m == null) { m = new M(); m.quiere = !enElPanel; mapa.put(id, m); }
        else if (m.estado == Estado.GUARDANDO) return false;
        m.estado = Estado.GUARDANDO;
        return true;
    }

    /** true = el panel confirma que quedó como la persona quería, o que la tarea ya no existe. */
    boolean cerrar(String id, Envio.Respuesta r) {
        M m = mapa.get(id);
        if (m == null) return true;
        boolean leida = r.llego && r.error.isEmpty() && r.tareas != null;
        Boolean esta = Envio.estaHecha(id, r);
        if (leida && (esta == null || esta == m.quiere)) { mapa.remove(id); return true; }
        m.estado = leida || !r.salio || "clave".equals(r.error) ? Estado.NO_QUEDO : Estado.DUDA;
        return false;
    }
}
