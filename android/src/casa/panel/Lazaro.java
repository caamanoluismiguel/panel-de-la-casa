package casa.panel;

import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.InetSocketAddress;
import java.net.Socket;
import java.security.MessageDigest;
import java.security.cert.CertificateException;
import java.security.cert.X509Certificate;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocket;
import javax.net.ssl.TrustManager;
import javax.net.ssl.X509TrustManager;

/**
 * El asistente de la casa (app Lázaro, en otro celular). La tablet solo escucha: él avisa cada cambio y aquí se muestra.
 * La conexión va cifrada y por el Wi-Fi de la casa. Se reconoce por la huella de su certificado, y la clave no sale
 * hasta que la huella coincide. Si el router le cambia la dirección, se vuelve a buscar.
 *
 * Cómo hablan: la tablet manda la clave en una línea; él contesta una línea de JSON por cada cambio y una vacía cada 10 s.
 *
 * Sin nada de Android, para poder probarla en el computador (pruebas/java).
 */
final class Lazaro implements Runnable {
    interface Casa {
        /** La dirección de la tablet en el Wi-Fi ("192.168.1.20"), o "" si no hay. */
        String miIp();
        String guardada();
        void guardar(String ip);
        /** Una línea de él, o null si se perdió la conexión. */
        void llego(String json);
    }

    static final int PUERTO = 8766;
    private static final int TOPE = 8 * 1024, SILENCIO = 15 * 1000;   // él manda una línea vacía cada 10 s
    private static final long BUSCAR_MIN = 60 * 1000, BUSCAR_MAX = 10 * 60 * 1000;

    private final Casa casa;
    private final String huella, clave;
    private final int puerto;
    private final SSLContext tls;
    private volatile boolean sigue = true;
    private volatile Socket abierto;
    private long buscado = -BUSCAR_MAX, cada = BUSCAR_MIN;

    /** proveedor: Conscrypt en la tablet (Android 4.0 no trae TLS 1.2), null en el computador. */
    Lazaro(Casa casa, String huella, String clave, int puerto, java.security.Provider proveedor) throws Exception {
        this.casa = casa;
        this.huella = huella;
        this.clave = clave;
        this.puerto = puerto;
        tls = proveedor == null ? SSLContext.getInstance("TLS") : SSLContext.getInstance("TLS", proveedor);
        tls.init(null, new TrustManager[] { new SoloEl() }, null);
    }

    void parar() {
        sigue = false;
        cerrar(abierto);
    }

    public void run() {
        int fallas = 0;
        while (sigue) {
            String ip = casa.guardada();
            if (ip.length() > 0) fallas = oir(ip) ? 0 : fallas + 1;
            if (!sigue) return;
            long ya = System.nanoTime() / 1000000;
            if ((ip.length() == 0 || fallas > 4) && ya - buscado >= cada) {   // un corte corto no pide buscar en toda la red
                buscado = ya;
                String otra = buscar(casa.miIp());
                cada = otra == null ? Math.min(cada * 2, BUSCAR_MAX) : BUSCAR_MIN;
                if (otra != null) { casa.guardar(otra); continue; }
            }
            try { Thread.sleep(fallas == 0 && ip.length() > 0 ? 1000 : 5000); } catch (InterruptedException e) { return; }
        }
    }

    /** Se queda oyendo hasta que se corte. ¿Alcanzó a decir algo? */
    private boolean oir(String ip) {
        boolean hubo = false;
        SSLSocket s = null;
        try {
            s = entrar(ip);
            abierto = s;
            if (!sigue) return false;
            InputStream in = new BufferedInputStream(s.getInputStream());
            for (;;) {
                String l = linea(in);
                if (l == null) break;
                if (l.length() == 0) continue;
                hubo = true;
                cada = BUSCAR_MIN;
                casa.llego(l);
            }
        } catch (Exception e) {
            // apagado, sin Wi-Fi o cambió de dirección: se vuelve a intentar
        } finally {
            abierto = null;
            cerrar(s);
            if (hubo && sigue) casa.llego(null);
        }
        return hubo;
    }

    private SSLSocket entrar(String ip) throws Exception {
        Socket t = new Socket();
        try {
            t.connect(new InetSocketAddress(ip, puerto), 2500);
            t.setSoTimeout(6000);
            SSLSocket s = (SSLSocket) tls.getSocketFactory().createSocket(t, ip, puerto, true);
            s.setEnabledProtocols(new String[] { "TLSv1.2" });
            s.startHandshake();   // aquí se revisa la huella: si no es él, falla antes de mandar la clave
            s.getOutputStream().write((clave + "\n").getBytes("UTF-8"));
            s.getOutputStream().flush();
            s.setSoTimeout(SILENCIO);
            return s;
        } catch (Exception e) {
            cerrar(t);
            throw e;
        }
    }

    static String linea(InputStream in) throws Exception {
        ByteArrayOutputStream o = new ByteArrayOutputStream();
        for (int c; (c = in.read()) >= 0; ) {
            if (c == '\n') return o.toString("UTF-8");
            if (o.size() >= TOPE) throw new Exception("muy larga");
            o.write(c);
        }
        return null;
    }

    /** Toca el puerto en cada dirección de la red; a la que abra le revisa la huella. */
    private String buscar(String mia) {
        int p = mia.lastIndexOf('.');
        if (p < 0) return null;
        final String base = mia.substring(0, p + 1);
        ExecutorService h = Executors.newFixedThreadPool(24);
        try {
            List<Future<String>> l = new ArrayList<Future<String>>();
            for (int i = 1; i < 255; i++) {
                final String a = base + i;
                l.add(h.submit(new Callable<String>() {
                    public String call() {
                        Socket s = new Socket();
                        try { s.connect(new InetSocketAddress(a, puerto), 900); } catch (Exception e) { return null; } finally { cerrar(s); }
                        try { cerrar(entrar(a)); return a; } catch (Exception e) { return null; }
                    }
                }));
            }
            for (Future<String> f : l) { String x = f.get(); if (x != null) return x; }
        } catch (Exception e) {
            // se interrumpió
        } finally { h.shutdownNow(); }
        return null;
    }

    private static void cerrar(Socket s) { if (s != null) try { s.close(); } catch (Exception e) { /* ya estaba */ } }

    /** El certificado es propio, no de una autoridad: solo vale el que tiene esta huella. */
    private final class SoloEl implements X509TrustManager {
        public void checkClientTrusted(X509Certificate[] c, String t) throws CertificateException { throw new CertificateException("no"); }
        public void checkServerTrusted(X509Certificate[] c, String t) throws CertificateException {
            try {
                StringBuilder b = new StringBuilder();
                for (byte x : MessageDigest.getInstance("SHA-256").digest(c[0].getEncoded())) b.append(String.format("%02x", x & 255));
                if (huella.length() == 64 && MessageDigest.isEqual(b.toString().getBytes("US-ASCII"), huella.getBytes("US-ASCII"))) return;
            } catch (Exception e) { /* no vale */ }
            throw new CertificateException("no es él");
        }
        public X509Certificate[] getAcceptedIssuers() { return new X509Certificate[0]; }
    }
}
