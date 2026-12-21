package casa.reloj;

import java.net.URLDecoder;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

/**
 * Listas que sobreviven a que se cierre la app: una cosa tras otra. Sin Android, para probarlo.
 * Los separadores no son espacios ni saltos de línea: las preferencias de Android los cambian al volver a leerlas.
 */
final class Guardado {
    /** Dónde queda el texto. En el reloj son las preferencias; en las pruebas, la memoria. */
    interface Caja {
        String leer();
        boolean guardar(String s);
    }

    private Guardado() { }

    static String unir(String... campos) {
        StringBuilder b = new StringBuilder();
        for (int i = 0; i < campos.length; i++) {
            if (i > 0) b.append('|');
            try { b.append(URLEncoder.encode(campos[i] == null ? "" : campos[i], "UTF-8")); } catch (Exception e) { throw new IllegalStateException(e); }
        }
        return b.toString();
    }

    /** Siempre devuelve `n` campos: los que falten (guardados por una versión anterior) quedan vacíos. */
    static String[] partir(String renglon, int n) {
        String[] r = new String[n], p = renglon.split("\\|", -1);
        for (int i = 0; i < n; i++) {
            try { r[i] = i < p.length ? URLDecoder.decode(p[i], "UTF-8") : ""; } catch (Exception e) { r[i] = ""; }
        }
        return r;
    }

    static List<String> renglones(Caja c) {
        List<String> r = new ArrayList<>();
        String s = c.leer();
        if (s != null) for (String x : s.split(";")) if (!x.trim().isEmpty()) r.add(x);
        return r;
    }

    static boolean escribir(Caja c, List<String> l) {
        StringBuilder b = new StringBuilder();
        for (String x : l) b.append(x).append(';');
        return c.guardar(b.toString());
    }

    static long numero(String s) {
        try { return Long.parseLong(s); } catch (Exception e) { return 0; }
    }
}
