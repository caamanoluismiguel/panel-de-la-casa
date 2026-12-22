package casa.panel;

import java.util.HashMap;
import java.util.Map;

public final class PinPrueba {
    static void es(Object quiero, Object hay) { if (!quiero.equals(hay)) throw new AssertionError("quería " + quiero + " y salió " + hay); }

    public static void main(String[] a) {
        final Map<String, String> m = new HashMap<String, String>();
        Pin.Libreta l = new Pin.Libreta() {
            public String lee(String k) { return m.containsKey(k) ? m.get(k) : ""; }
            public void pon(String k, String v) { if (v.length() == 0) m.remove(k); else m.put(k, v); }
        };
        Pin p = new Pin(l);
        long t = 1000000000L;
        es(false, p.hay()); es("sin", p.probar("1234", t)); es(false, p.marca("5"));
        for (String malo : new String[]{null, "", "123", "12345", "12a4", "１２３４"}) es("mal", p.poner(malo, "", "", t));
        es(false, p.hay());
        es("ok", p.poner("4821", "", "5", t));
        es(false, m.toString().contains("4821"));
        es("ok", new Pin(l).probar("4821", t));   // sigue después de reiniciar
        es("mal", p.poner("1111", "0000", "5", t)); es("mal", p.quitar("0000", t)); es("ok", p.probar("4821", t));
        // cinco malos: ni el bueno sirve hasta que pase la espera, tampoco reiniciando
        for (int i = 0; i < 4; i++) es("mal", p.probar("0000", t));
        es("espera", p.probar("0000", t)); es("espera", new Pin(l).probar("4821", t + 1000)); es("espera", p.quitar("4821", t + 1000));
        es("ok", p.probar("4821", t + Pin.ESPERA_MS));
        // la hora saltó atrás: no se queda encerrado
        for (int i = 0; i < 5; i++) p.probar("0000", t);
        es("ok", p.probar("4821", t - 86400000L));
        es("ok", p.poner("1111", "4821", "5", t + Pin.ESPERA_MS)); es("mal", p.probar("4821", t + Pin.ESPERA_MS));
        // PIN olvidado: la marca vieja no borra, una nueva sí, y una sola vez
        es(false, p.marca("5")); es(false, p.marca("")); es(true, p.marca("6")); es(false, p.hay());
        es("ok", p.poner("2222", "", "6", t)); es(false, p.marca("6")); es(true, p.hay());
        es("ok", p.quitar("2222", t + Pin.ESPERA_MS)); es(false, p.hay());
    }
}
