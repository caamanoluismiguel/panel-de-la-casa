package casa.panel;

import java.io.File;
import java.io.RandomAccessFile;
import java.nio.file.Files;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;
import java.util.Random;

/** Una app de mentiras de 10 pedazos que llega con cortes, daños y cambios de versión. */
public final class DescargaPrueba {
    static final int TROZO = 1000;
    static byte[] app = new byte[9500];
    static List<Integer> pedidos = new ArrayList<Integer>();
    static File parte;
    static String huella;

    interface Falla { byte[] ver(int n, byte[] b) throws Exception; }

    static void bajar(final Falla f) throws Exception {
        Descarga.bajar(parte, app.length, TROZO, huella, new Descarga.Fuente() {
            public byte[] trozo(int n) throws Exception {
                pedidos.add(n);
                byte[] b = Arrays.copyOfRange(app, n * TROZO, Math.min(app.length, (n + 1) * TROZO));
                return f == null ? b : f.ver(n, b);
            }
        }, new Descarga.Avance() { public void pct(int p) { ok(p >= 0 && p <= 100, "porcentaje " + p); } }, 0);
    }

    static void ok(boolean si, String que) { if (!si) throw new AssertionError(que); }

    static Exception falla(Falla f) {
        try { bajar(f); } catch (Exception e) { return e; }
        throw new AssertionError("debía fallar");
    }

    static boolean completa() throws Exception { return Arrays.equals(app, Files.readAllBytes(parte.toPath())); }

    public static void main(String[] a) throws Exception {
        new Random(7).nextBytes(app);
        parte = File.createTempFile("app", ".parte");
        Files.write(parte.toPath(), app);
        huella = Descarga.huella(parte);
        parte.delete();

        bajar(null);
        ok(completa() && pedidos.size() == 10, "de una vez");

        // se corta en el pedazo 5, tres intentos; después sigue desde ahí
        parte.delete(); pedidos.clear();
        falla(new Falla() { public byte[] ver(int n, byte[] b) throws Exception { if (n == 5) throw new Exception("sin red"); return b; } });
        ok(parte.length() == 5000 && pedidos.size() == 8, "guarda lo que bajó: " + parte.length() + " " + pedidos);
        RandomAccessFile r = new RandomAccessFile(parte, "rw"); r.setLength(4300); r.close();   // un pedazo a medio escribir
        pedidos.clear(); bajar(null);
        ok(completa() && pedidos.get(0) == 4 && pedidos.size() == 6, "sigue desde el último pedazo completo: " + pedidos);

        // un pedazo que llega corto se vuelve a pedir
        parte.delete(); pedidos.clear(); final int[] veces = {0};
        bajar(new Falla() { public byte[] ver(int n, byte[] b) { return n == 2 && veces[0]++ == 0 ? Arrays.copyOf(b, 10) : b; } });
        ok(completa() && pedidos.size() == 11, "pedazo corto");

        // dañada: se borra entera, no se instala
        parte.delete();
        falla(new Falla() { public byte[] ver(int n, byte[] b) { if (n == 3) b[0] ^= 1; return b; } });
        ok(!parte.exists(), "la dañada se borra");

        // publicaron otra en la mitad: no se mezclan
        Exception e = falla(new Falla() { public byte[] ver(int n, byte[] b) throws Exception { if (n == 4) throw new Descarga.Cambio(); return b; } });
        ok(e instanceof Descarga.Cambio && !parte.exists(), "cambio de versión");

        // la app se cerró: para, y lo que iba queda
        e = falla(new Falla() { public byte[] ver(int n, byte[] b) { if (n == 1) Thread.currentThread().interrupt(); return b; } });
        ok(e instanceof InterruptedException && parte.length() == 2000, "se detiene");
        Thread.interrupted();

        huella = "";
        falla(null);   // sin huella no se baja nada
        parte.delete();
    }
}
