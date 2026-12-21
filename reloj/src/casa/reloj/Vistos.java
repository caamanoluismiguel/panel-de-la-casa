package casa.reloj;

import java.util.List;

/** Los últimos ids que ya se mostraron, para no vibrar dos veces si se pierde la confirmación. */
final class Vistos {
    /** Muy por encima de lo que el script puede tener pendiente (40 mensajes y unos pocos avisos). */
    static final int TOPE = 200;
    private final Guardado.Caja caja;

    Vistos(Guardado.Caja caja) { this.caja = caja; }

    boolean tiene(String id) { return Guardado.renglones(caja).contains(Guardado.unir(id)); }

    void poner(String id) {
        List<String> l = Guardado.renglones(caja);
        String r = Guardado.unir(id);
        l.remove(r);
        l.add(r);
        while (l.size() > TOPE) l.remove(0);
        Guardado.escribir(caja, l);
    }
}
