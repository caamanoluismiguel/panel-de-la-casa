package casa.panel;

import java.io.File;
import java.io.FileInputStream;
import java.io.InputStream;
import java.io.RandomAccessFile;
import java.security.MessageDigest;

/**
 * Arma la app nueva pedazo a pedazo. Lo que ya bajó se queda en el archivo: si se corta el internet o se apaga
 * la tablet, la próxima vez sigue desde ahí. Al final revisa el tamaño y la huella SHA-256; si no coinciden, borra todo.
 *
 * Sin nada de Android, para poder probarla en el computador (pruebas/java).
 */
final class Descarga {

    interface Fuente {
        /** El trozo n (desde 0). Lanza Cambio si la versión que se ofrece ya es otra. */
        byte[] trozo(int n) throws Exception;
    }

    interface Avance {
        void pct(int p);
    }

    /** Publicaron otra versión mientras se bajaba esta: hay que empezar de nuevo. */
    static final class Cambio extends Exception {
        Cambio() { super("publicaron otra versión mientras se bajaba"); }
    }

    static final long TAM_MAX = 60L * 1024 * 1024;
    static final int INTENTOS = 3;

    private Descarga() { }

    static int partes(long tam, int trozo) { return (int) ((tam + trozo - 1) / trozo); }

    /** Cuánto de lo que hay en el archivo sirve: solo trozos completos. */
    static long sirve(File parte, long tam, int trozo) {
        long hay = parte.exists() ? parte.length() : 0;
        if (hay > tam) return 0;
        return hay == tam ? tam : hay - hay % trozo;
    }

    static void bajar(File parte, long tam, int trozo, String sha256, Fuente f, Avance a, long pausaMs) throws Exception {
        if (tam <= 0 || tam > TAM_MAX || trozo <= 0 || trozo > 4 * 1024 * 1024) throw new Exception("el tamaño no es válido");
        if (sha256 == null || !sha256.matches("[0-9a-fA-F]{64}")) throw new Exception("falta la huella de la versión");
        RandomAccessFile out = new RandomAccessFile(parte, "rw");
        try {
            long va = sirve(parte, tam, trozo);
            out.setLength(va);
            out.seek(va);
            int total = partes(tam, trozo);
            for (int n = (int) (va / trozo); va < tam; n++) {
                if (Thread.currentThread().isInterrupted()) throw new InterruptedException("la descarga se detuvo");
                a.pct((int) (va * 100 / tam));
                byte[] b = conIntentos(f, n, (int) Math.min(trozo, tam - va), total, pausaMs);
                out.write(b);
                out.getFD().sync();   // si se va la luz, lo escrito queda
                va += b.length;
            }
        } catch (Cambio c) {
            out.close();
            parte.delete();
            throw c;
        } finally {
            out.close();
        }
        a.pct(100);
        if (parte.length() != tam || !huella(parte).equalsIgnoreCase(sha256)) {
            parte.delete();
            throw new Exception("el archivo llegó dañado y se borró");
        }
    }

    private static byte[] conIntentos(Fuente f, int n, int espera, int total, long pausaMs) throws Exception {
        Exception ultimo = null;
        for (int i = 0; i < INTENTOS; i++) {
            if (i > 0 && pausaMs > 0) Thread.sleep(pausaMs * i);
            try {
                byte[] b = f.trozo(n);
                if (b != null && b.length == espera) return b;
                ultimo = new Exception("la parte " + (n + 1) + " de " + total + " llegó incompleta");
            } catch (Cambio c) {
                throw c;
            } catch (InterruptedException e) {
                throw e;
            } catch (Exception e) {
                ultimo = e;
            }
        }
        throw ultimo;
    }

    static String huella(File f) throws Exception {
        MessageDigest md = MessageDigest.getInstance("SHA-256");
        InputStream in = new FileInputStream(f);
        try {
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) md.update(buf, 0, n);
        } finally {
            in.close();
        }
        StringBuilder s = new StringBuilder();
        for (byte b : md.digest()) s.append(String.format("%02x", b & 0xff));
        return s.toString();
    }
}
