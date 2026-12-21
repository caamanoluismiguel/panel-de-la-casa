package casa.reloj;

import java.security.SecureRandom;
import java.util.ArrayList;
import java.util.List;
import java.util.Set;

/**
 * Lo que la persona dictó o escribió y todavía no se sabe que llegó. Se guarda ANTES de enviarlo y
 * solo sale de aquí cuando el script dice que sí, o cuando la persona lo borra.
 */
final class Cola {
    static final String AVISO = "aviso", CHARLA = "charla", TAREA = "tarea";
    enum Estado { BORRADOR, ENVIANDO, NO_SALIO, DUDA, ESPERA, RECHAZADO }

    static final class Item {
        String id = "", tipo = AVISO, texto = "", para = "", re = "", motivo = "";
        Estado estado = Estado.BORRADOR;
        boolean igual;      // "Enviar de todos modos"
        boolean duda;       // algún intento quedó sin respuesta: pudo haber llegado
        boolean sinId;      // ese intento fue con el script viejo, que no reconoce repetidos
        String antes;       // ids que ya tenían este mismo texto antes de enviarlo; null = no se sabe

        static Item nuevo(String tipo, String para, String re) {
            Item i = new Item();
            i.id = idNuevo();
            i.tipo = tipo;
            i.para = para == null ? "" : para;
            i.re = re == null ? "" : re;
            return i;
        }

        int maximo() { return CHARLA.equals(tipo) ? 80 : TAREA.equals(tipo) ? 120 : 600; }

        String linea() {
            return Guardado.unir(id, tipo, texto, para, re, motivo, estado.name(), igual ? "1" : "", duda ? "1" : "",
                    sinId ? "1" : "", antes == null ? "" : "=" + antes);
        }

        static Item de(String linea) {
            String[] c = Guardado.partir(linea, 11);
            Item i = new Item();
            i.id = c[0]; i.tipo = c[1]; i.texto = c[2]; i.para = c[3]; i.re = c[4]; i.motivo = c[5];
            try { i.estado = Estado.valueOf(c[6]); } catch (Exception e) { i.estado = Estado.DUDA; }
            i.igual = "1".equals(c[7]); i.duda = "1".equals(c[8]); i.sinId = "1".equals(c[9]);
            i.antes = c[10].startsWith("=") ? c[10].substring(1) : null;
            return i;
        }
    }

    private static final Object CANDADO = new Object();
    private final Guardado.Caja caja;

    Cola(Guardado.Caja caja) { this.caja = caja; }

    /** Sirve para mensajes ([A-Za-z0-9_-]{8,40}) y para tareas (^t[a-z0-9]{9,30}$): el script rechaza otra forma. */
    static String idNuevo() {
        byte[] b = new byte[10];
        new SecureRandom().nextBytes(b);
        StringBuilder s = new StringBuilder("t");
        for (byte x : b) s.append(String.format("%02x", x & 0xff));
        return s.toString();
    }

    List<Item> lista() {
        synchronized (CANDADO) {
            List<Item> r = new ArrayList<>();
            for (String l : Guardado.renglones(caja)) r.add(Item.de(l));
            return r;
        }
    }

    Item buscar(String id) {
        for (Item i : lista()) if (i.id.equals(id)) return i;
        return null;
    }

    /** Agrega, o reemplaza el que tenga el mismo id. */
    boolean poner(Item it) {
        synchronized (CANDADO) {
            List<Item> l = lista();
            int en = -1;
            for (int k = 0; k < l.size(); k++) if (l.get(k).id.equals(it.id)) en = k;
            if (en < 0) l.add(it); else l.set(en, it);
            return escribir(l);
        }
    }

    boolean quitar(String id) {
        synchronized (CANDADO) {
            List<Item> l = lista();
            for (int k = l.size() - 1; k >= 0; k--) if (l.get(k).id.equals(id)) l.remove(k);
            return escribir(l);
        }
    }

    /** Lo que decía "enviando" y ya nadie está enviando (la app se cerró en la mitad): queda en duda. */
    List<Item> abandonados(Set<String> enVuelo) {
        synchronized (CANDADO) {
            List<Item> l = lista(), r = new ArrayList<>();
            for (Item i : l) if (i.estado == Estado.ENVIANDO && !enVuelo.contains(i.id)) {
                i.estado = Estado.DUDA;
                i.duda = true;
                r.add(i);
            }
            if (!r.isEmpty()) escribir(l);
            return r;
        }
    }

    private boolean escribir(List<Item> l) {
        List<String> r = new ArrayList<>();
        for (Item i : l) r.add(i.linea());
        return Guardado.escribir(caja, r);
    }
}
