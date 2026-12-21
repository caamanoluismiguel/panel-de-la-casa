package casa.reloj;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Cómo se envía cada cosa y qué se puede asegurar después. Sin Android, para probarlo. */
final class Envio {
    static final class Fila {
        final String id, texto, de;
        final boolean hecha;
        Fila(String id, String texto, String de, boolean hecha) { this.id = id; this.texto = texto; this.de = de; this.hecha = hecha; }
    }

    static final class Respuesta {
        boolean salio;      // la petición pudo haber llegado a Google
        boolean llego;      // volvió una respuesta que se entiende
        boolean ok;         // ok:true
        String error = "", motivo = "";
        String recibida = "", rechazo = "";   // tarea_nueva: id que ya quedó guardado (ahora o antes), o por qué no
        List<Fila> tareas, mensajes;   // null = la respuesta no los trae
        Object crudo;       // el JSON completo, para la pantalla
    }

    interface Red { Respuesta pedir(String accion, String... params); }

    enum Fin { ENVIADO, ESPERA, NO_SALIO, DUDA, RECHAZADO }

    private Envio() { }

    /** Envía y deja anotado en el mismo item cómo quedó. */
    static Fin intentar(Cola.Item it, String yo, Red red) {
        it.motivo = "";
        Fin f = Cola.CHARLA.equals(it.tipo) ? charla(it, yo, red) : deLista(it, yo, red);
        // un reintento que no salió no aclara si el anterior llegó
        if (f == Fin.NO_SALIO && it.duda) f = Fin.DUDA;
        if (f == Fin.DUDA) it.duda = true;
        if (f == Fin.ESPERA) it.duda = false;   // si el anterior hubiera llegado, el script habría dicho ok
        it.estado = f == Fin.ESPERA ? Cola.Estado.ESPERA : f == Fin.NO_SALIO ? Cola.Estado.NO_SALIO
                : f == Fin.RECHAZADO ? Cola.Estado.RECHAZADO : f == Fin.DUDA ? Cola.Estado.DUDA : it.estado;
        return f;
    }

    private static Fin charla(Cola.Item it, String yo, Red red) {
        List<String> p = new ArrayList<>(Arrays.asList("id", it.id, "de", yo == null ? "" : yo, "para", it.para, "texto", it.texto));
        if (!it.re.isEmpty()) { p.add("re"); p.add(it.re); }
        if (it.igual) { p.add("igual"); p.add("1"); }
        Respuesta r = red.pedir("charla_enviar", p.toArray(new String[0]));
        boolean viejo = r.llego && "accion".equals(r.error);
        if (viejo) r = red.pedir("toque", "para", it.para.isEmpty() || it.para.contains(",") ? "Ambos" : it.para, "texto", it.texto);
        Fin f = comun(r, it);
        if (f == Fin.DUDA) it.sinId = viejo;
        if (f != null) return f;
        if (r.ok) return Fin.ENVIADO;
        if ("espera".equals(r.motivo)) return Fin.ESPERA;
        it.motivo = r.motivo.isEmpty() ? "datos" : r.motivo;
        return Fin.RECHAZADO;
    }

    /** Avisos al panel y tareas: la respuesta trae la lista, y ahí se ve si quedó. */
    private static Fin deLista(Cola.Item it, String yo, Red red) {
        boolean tarea = Cola.TAREA.equals(it.tipo);
        if (it.duda) {   // antes de repetir, mirar si el intento anterior sí llegó
            Respuesta r = red.pedir("datos");
            if (!r.llego || !r.error.isEmpty()) return Fin.DUDA;
            if (quedo(it, yo, tarea ? r.tareas : r.mensajes, false)) return Fin.ENVIADO;
        }
        Respuesta r = tarea ? red.pedir("tarea_nueva", "id", it.id, "texto", it.texto, "para", it.para)
                : red.pedir("mensaje_nuevo", "texto", it.texto);
        Fin f = comun(r, it);
        if (f != null) return f;
        // el script nuevo lo dice claro; al viejo hay que mirarle la lista
        if (tarea && r.recibida.equals(it.id)) return Fin.ENVIADO;
        if (tarea && !r.rechazo.isEmpty()) { it.motivo = "lleno".equals(r.rechazo) ? "llena" : "datos"; return Fin.RECHAZADO; }
        List<Fila> l = tarea ? r.tareas : r.mensajes;
        if (l == null) return Fin.DUDA;
        if (quedo(it, yo, l, true)) return Fin.ENVIADO;
        it.motivo = tarea ? "llena" : "datos";
        return Fin.RECHAZADO;
    }

    /** Lo que se decide igual para todos; null = hay respuesta y hay que leerla. */
    private static Fin comun(Respuesta r, Cola.Item it) {
        if (!r.salio) return Fin.NO_SALIO;
        if (!r.llego) return Fin.DUDA;
        if (r.error.isEmpty()) return null;
        if ("clave".equals(r.error) || "accion".equals(r.error)) { it.motivo = r.error; return Fin.RECHAZADO; }
        return Fin.DUDA;   // "interno": no se sabe si alcanzó a guardar
    }

    /** ¿Está en la lista? Por id, o por un renglón nuevo mío con el mismo texto (el script viejo inventa sus ids). */
    static boolean quedo(Cola.Item it, String yo, List<Fila> l, boolean reciente) {
        if (l == null) return false;
        List<String> antes = it.antes == null ? null : Arrays.asList(it.antes.split(","));
        for (Fila f : l) {
            if (f.id.equals(it.id)) return true;
            boolean mia = yo == null || f.de.isEmpty() || f.de.equalsIgnoreCase(yo);
            boolean nueva = antes == null ? reciente : !antes.contains(f.id);
            if (nueva && mia && limpio(f.texto).equals(limpio(it.texto))) return true;
        }
        return false;
    }

    /** Los ids que ya tienen ese texto, para no confundirlos con el que se va a enviar. */
    static String conEseTexto(String texto, List<Fila> l) {
        if (l == null) return null;
        StringBuilder b = new StringBuilder();
        for (Fila f : l) if (limpio(f.texto).equals(limpio(texto))) b.append(b.length() == 0 ? "" : ",").append(f.id);
        return b.toString();
    }

    private static String limpio(String s) { return s.replaceAll("\\s+", " ").trim(); }

    /** Tachar o destachar. El script viejo solo sabe voltear la tarea, así que siempre se compara cómo quedó. */
    static Respuesta marcar(String id, boolean hecha, boolean enDuda, Red red) {
        if (enDuda) {
            Respuesta r = red.pedir("datos");
            if (!r.llego || !r.error.isEmpty() || estaHecha(id, r) == null || estaHecha(id, r) == hecha) return r;
        }
        Respuesta r = red.pedir("tarea_marcar", "id", id, "hecha", hecha ? "1" : "0");
        if (r.salio && (!r.llego || !r.error.isEmpty())) {
            Respuesta d = red.pedir("datos");
            if (d.llego && d.error.isEmpty()) return d;
            d.salio = true;
            return d;
        }
        if (!r.salio && enDuda) r.salio = true;
        return r;
    }

    /** null = no se sabe, o la tarea ya no está. */
    static Boolean estaHecha(String id, Respuesta r) {
        if (r.tareas != null) for (Fila f : r.tareas) if (f.id.equals(id)) return f.hecha;
        return null;
    }
}
