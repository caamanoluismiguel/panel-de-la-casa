package casa.reloj;

import java.util.ArrayList;
import java.util.List;

/** Qué hacer con lo que trae cada consulta: mostrar, recordar y solo entonces confirmarle al script. */
final class Entrega {
    interface Reloj {
        /** true solo si la notificación quedó puesta de verdad. */
        boolean mostrar(Bandeja.Carta c);
        void vibrar();
        void confirmar(List<String> ids);
    }

    static final int POR_LLAMADA = 20;

    private Entrega() { }

    /** Devuelve cuántas no se pudieron mostrar: esas no se confirman y se intentan otra vez en la próxima vuelta. */
    static int vuelta(List<Bandeja.Carta> llegan, Bandeja bandeja, Vistos vistos, Reloj reloj) {
        // las viejas se guardan todas antes de mostrar la primera: el script ya las borró
        for (Bandeja.Carta c : llegan) if (c.vieja) bandeja.guardar(c);
        List<Bandeja.Carta> todas = new ArrayList<>(bandeja.viejasSinMostrar());
        for (Bandeja.Carta c : llegan) if (!c.vieja) todas.add(c);

        List<String> confirmar = new ArrayList<>();
        int nuevas = 0, fallas = 0;
        for (Bandeja.Carta c : todas) {
            if (vistos.tiene(c.id)) {
                if (c.vieja) bandeja.mostrada(c.id); else confirmar.add(c.id);
                continue;
            }
            bandeja.guardar(c);   // antes de mostrar: al tocar la notificación se busca aquí
            if (!reloj.mostrar(c)) { fallas++; continue; }
            vistos.poner(c.id);
            bandeja.mostrada(c.id);
            nuevas++;
            if (!c.vieja) confirmar.add(c.id);
        }
        if (nuevas > 0) reloj.vibrar();
        for (int i = 0; i < confirmar.size(); i += POR_LLAMADA)
            reloj.confirmar(new ArrayList<>(confirmar.subList(i, Math.min(confirmar.size(), i + POR_LLAMADA))));
        return fallas;
    }
}
