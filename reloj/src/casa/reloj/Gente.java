package casa.reloj;

import java.text.Normalizer;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;

/** Quién soy y a quién le puedo escribir. Los nombres salen siempre de los datos del script. */
final class Gente {
    private Gente() { }

    /** El nombre con que se construyó la app puede ser más corto que el del panel ("ana" y "Ana María"). null = no se sabe. */
    static String yo(List<String> personas, String nombre) {
        String n = llano(nombre), hallada = null;
        if (n.isEmpty()) return null;
        for (String p : personas) if (llano(p).equals(n)) return p;
        for (String p : personas) if (llano(p).startsWith(n) || n.startsWith(llano(p))) {
            if (hallada != null) return null;
            hallada = p;
        }
        return hallada;
    }

    static List<String> otros(List<String> personas, String yo) {
        List<String> r = new ArrayList<>();
        for (String p : personas) if (!p.equals(yo)) r.add(p);
        return r;
    }

    static String llano(String s) {
        return Normalizer.normalize(s == null ? "" : s, Normalizer.Form.NFD).replaceAll("\\p{M}", "").trim().toLowerCase(Locale.ROOT);
    }
}
