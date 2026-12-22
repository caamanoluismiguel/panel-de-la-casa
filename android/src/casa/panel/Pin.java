package casa.panel;

import java.security.MessageDigest;
import java.security.SecureRandom;

/**
 * El PIN para salir del panel. Guarda solo la huella con sal, y cada cinco errores hace esperar cinco minutos.
 * No usa nada de Android, para poder probarlo en el computador.
 */
final class Pin {

    interface Libreta {
        String lee(String clave);
        void pon(String clave, String valor);   // vacío = borrar
    }

    static final int FALLAS = 5;
    static final long ESPERA_MS = 5 * 60 * 1000;

    private final Libreta l;

    Pin(Libreta l) { this.l = l; }

    synchronized boolean hay() { return l.lee("pin").length() > 0; }

    static boolean sirve(String pin) { return pin != null && pin.matches("[0-9]{4}"); }

    /** "ok", "mal", "sin" (no hay PIN) o "espera". Mientras toca esperar no se mira el PIN, ni el bueno. */
    synchronized String probar(String pin, long ahora) {
        if (!hay()) return "sin";
        if (espera(ahora) > 0) return "espera";
        String[] p = l.lee("pin").split(":");
        if (sirve(pin) && p.length == 2 && MessageDigest.isEqual(bytes(huella(p[0], pin)), bytes(p[1]))) {
            l.pon("pin_fallas", "");
            return "ok";
        }
        int n = (int) numero(l.lee("pin_fallas")) + 1;
        if (n >= FALLAS) {
            l.pon("pin_fallas", "");
            l.pon("pin_espera", String.valueOf(ahora + ESPERA_MS));
            return "espera";
        }
        l.pon("pin_fallas", String.valueOf(n));
        return "mal";
    }

    /** Milisegundos que faltan para poder intentar otra vez. Si la hora saltó hacia atrás, no espera de más. */
    synchronized long espera(long ahora) {
        long falta = numero(l.lee("pin_espera")) - ahora;
        return falta <= 0 || falta > ESPERA_MS ? 0 : falta;
    }

    /** Crea el PIN, o lo cambia si el actual es el correcto. marca: la última orden de borrado que ya se conocía. */
    synchronized String poner(String nuevo, String actual, String marca, long ahora) {
        if (!sirve(nuevo)) return "mal";
        if (hay()) {
            String r = probar(actual, ahora);
            if (!"ok".equals(r)) return r;
        }
        byte[] b = new byte[16];
        new SecureRandom().nextBytes(b);
        String sal = hex(b);
        l.pon("pin_marca", marca == null ? "" : marca);
        l.pon("pin", sal + ":" + huella(sal, nuevo));
        return "ok";
    }

    synchronized String quitar(String pin, long ahora) {
        String r = probar(pin, ahora);
        if ("ok".equals(r)) olvidar();
        return r;
    }

    /** Si alguien olvidó el PIN, el dueño lo borra desde su cuenta de Google: llega una marca distinta a la conocida. */
    synchronized boolean marca(String m) {
        if (!hay() || m == null || m.length() == 0 || m.equals(l.lee("pin_marca"))) return false;
        olvidar();
        return true;
    }

    private void olvidar() {
        l.pon("pin", "");
        l.pon("pin_fallas", "");
        l.pon("pin_espera", "");
    }

    private static long numero(String s) {
        try { return Long.parseLong(s); } catch (NumberFormatException e) { return 0; }
    }

    private static byte[] bytes(String s) {
        try { return s.getBytes("UTF-8"); } catch (java.io.UnsupportedEncodingException e) { throw new RuntimeException(e); }
    }

    private static String huella(String sal, String pin) {
        try { return hex(MessageDigest.getInstance("SHA-256").digest(bytes(sal + ":" + pin))); }
        catch (java.security.NoSuchAlgorithmException e) { throw new RuntimeException(e); }
    }

    private static String hex(byte[] b) {
        StringBuilder s = new StringBuilder();
        for (byte x : b) s.append(Character.forDigit((x >> 4) & 15, 16)).append(Character.forDigit(x & 15, 16));
        return s.toString();
    }
}
