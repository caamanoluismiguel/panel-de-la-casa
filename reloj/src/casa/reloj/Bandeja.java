package casa.reloj;

import java.util.ArrayList;
import java.util.List;

/** Los últimos mensajes que llegaron: para responder después, y para no perder los que no se pudieron notificar. */
final class Bandeja {
    static final int TOPE = 30, TOPE_SIN_MOSTRAR = 60;
    static final long DOS_DIAS = 48L * 60 * 60 * 1000;

    static final class Carta {
        String id = "", de = "", texto = "";
        long t;
        boolean familia;     // se puede responder; los avisos del sistema no
        boolean vieja;       // la mandó un script sin ids: ya la borró, solo queda aquí
        boolean mostrada, respondida;

        /** Sin id: se le inventa uno estable con lo que trae. */
        static Carta de(String id, String de, String texto, long t, boolean familia) {
            Carta c = new Carta();
            c.vieja = id == null || id.isEmpty();
            c.id = c.vieja ? "viejo-" + t + "-" + Integer.toHexString((de + "\n" + texto).hashCode()) : id;
            c.de = de; c.texto = texto; c.t = t; c.familia = familia;
            return c;
        }

        String linea() {
            return Guardado.unir(id, de, texto, String.valueOf(t), familia ? "1" : "", vieja ? "1" : "", mostrada ? "1" : "", respondida ? "1" : "");
        }

        static Carta deLinea(String l) {
            String[] c = Guardado.partir(l, 8);
            Carta r = new Carta();
            r.id = c[0]; r.de = c[1]; r.texto = c[2]; r.t = Guardado.numero(c[3]);
            r.familia = "1".equals(c[4]); r.vieja = "1".equals(c[5]); r.mostrada = "1".equals(c[6]); r.respondida = "1".equals(c[7]);
            return r;
        }
    }

    private static final Object CANDADO = new Object();
    private final Guardado.Caja caja;

    Bandeja(Guardado.Caja caja) { this.caja = caja; }

    List<Carta> lista() {
        synchronized (CANDADO) {
            List<Carta> r = new ArrayList<>();
            for (String l : Guardado.renglones(caja)) r.add(Carta.deLinea(l));
            return r;
        }
    }

    Carta buscar(String id) {
        for (Carta c : lista()) if (c.id.equals(id)) return c;
        return null;
    }

    /** No pisa una que ya esté. Al llenarse salen primero las que ya se mostraron. */
    void guardar(Carta c) {
        synchronized (CANDADO) {
            List<Carta> l = lista();
            for (Carta x : l) if (x.id.equals(c.id)) return;
            l.add(c);
            for (int i = 0; l.size() > TOPE && i < l.size(); ) if (l.get(i).mostrada) l.remove(i); else i++;
            while (l.size() > TOPE_SIN_MOSTRAR) l.remove(0);
            escribir(l);
        }
    }

    void mostrada(String id) { cambiar(id, true, false); }

    void respondida(String id) { cambiar(id, false, true); }

    private void cambiar(String id, boolean mostrada, boolean respondida) {
        synchronized (CANDADO) {
            List<Carta> l = lista();
            boolean cambio = false;
            for (Carta c : l) if (c.id.equals(id)) {
                cambio |= (mostrada && !c.mostrada) || (respondida && !c.respondida);
                c.mostrada |= mostrada;
                c.respondida |= respondida;
            }
            if (cambio) escribir(l);
        }
    }

    /** Las que el script viejo ya borró y no se han podido notificar. */
    List<Carta> viejasSinMostrar() {
        List<Carta> r = new ArrayList<>();
        for (Carta c : lista()) if (c.vieja && !c.mostrada) r.add(c);
        return r;
    }

    /** Para la pantalla, la más nueva primero: las que esperan respuesta y las que no se pudieron notificar. */
    List<Carta> paraVer(long ahora, int max) {
        List<Carta> r = new ArrayList<>(), l = lista();
        for (int i = l.size() - 1; i >= 0 && r.size() < max; i--) {
            Carta c = l.get(i);
            if (ahora - c.t < DOS_DIAS && !c.respondida && (c.familia || !c.mostrada)) r.add(c);
        }
        return r;
    }

    private void escribir(List<Carta> l) {
        List<String> r = new ArrayList<>();
        for (Carta c : l) r.add(c.linea());
        Guardado.escribir(caja, r);
    }
}
