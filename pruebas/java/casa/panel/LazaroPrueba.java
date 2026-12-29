package casa.panel;

import java.io.File;
import java.io.FileInputStream;
import java.io.OutputStream;
import java.security.KeyStore;
import java.security.MessageDigest;
import java.util.concurrent.BlockingQueue;
import java.util.concurrent.LinkedBlockingQueue;
import java.util.concurrent.TimeUnit;
import javax.net.ssl.KeyManagerFactory;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLServerSocket;
import javax.net.ssl.SSLSocket;

/** Un Lázaro de mentiras en este computador. Recibe la ruta de un almacén de llaves de prueba (clave "prueba"). */
public class LazaroPrueba {
    static final BlockingQueue<String> llego = new LinkedBlockingQueue<String>(), claves = new LinkedBlockingQueue<String>();
    static volatile String ip = "";

    public static void main(String[] a) throws Exception {
        KeyStore ks = KeyStore.getInstance("PKCS12");
        ks.load(new FileInputStream(new File(a[0])), "prueba".toCharArray());
        KeyManagerFactory k = KeyManagerFactory.getInstance(KeyManagerFactory.getDefaultAlgorithm());
        k.init(ks, "prueba".toCharArray());
        SSLContext c = SSLContext.getInstance("TLS");
        c.init(k.getKeyManagers(), null, null);
        final SSLServerSocket srv = (SSLServerSocket) c.getServerSocketFactory().createServerSocket(0);
        final BlockingQueue<SSLSocket> dentro = new LinkedBlockingQueue<SSLSocket>();
        Thread t = new Thread() { public void run() { for (;;) try {
            SSLSocket s = (SSLSocket) srv.accept();
            s.setSoTimeout(3000);
            String l = Lazaro.linea(s.getInputStream());
            if (l != null) { claves.add(l); dentro.add(s); }
        } catch (Exception e) { if (srv.isClosed()) return; } } };
        t.setDaemon(true); t.start();
        StringBuilder h = new StringBuilder();
        for (byte x : MessageDigest.getInstance("SHA-256").digest(ks.getCertificate("l").getEncoded())) h.append(String.format("%02x", x & 255));
        Lazaro.Casa casa = new Lazaro.Casa() {
            public String miIp() { return "127.0.0.1"; }
            public String guardada() { return ip; }
            public void guardar(String x) { ip = x; }
            public void llego(String j) { llego.add(j == null ? "NADA" : j); }
        };

        // otro celular con otra huella: nunca recibe la clave
        ip = "127.0.0.1";
        Lazaro falso = new Lazaro(casa, h.toString().replace(h.charAt(0), h.charAt(0) == 'a' ? 'b' : 'a'), "secreta", srv.getLocalPort(), null);
        Thread f = new Thread(falso); f.setDaemon(true); f.start();
        es(null, claves.poll(2, TimeUnit.SECONDS), "la clave no sale si la huella no coincide");
        falso.parar(); f.interrupt();
        es(null, llego.poll(), "sin conexión no avisa nada");

        // el de verdad: lo busca solo, recibe cada línea y se salta las vacías
        ip = "";
        Lazaro l = new Lazaro(casa, h.toString(), "secreta", srv.getLocalPort(), null);
        Thread b = new Thread(l); b.setDaemon(true); b.start();
        es("secreta", claves.poll(20, TimeUnit.SECONDS), "lo encontró");
        SSLSocket s = null;
        long hasta = System.currentTimeMillis() + 20000;
        String x = null;
        while (x == null && System.currentTimeMillis() < hasta) {
            SSLSocket n = dentro.poll(1, TimeUnit.SECONDS);
            if (n == null) continue;
            try { OutputStream o = n.getOutputStream(); o.write("\n{\"r\":\"ñ\"}\n".getBytes("UTF-8")); o.flush(); s = n; } catch (Exception e) { continue; }
            x = llego.poll(1, TimeUnit.SECONDS);
        }
        es("{\"r\":\"ñ\"}", x, "llega la línea");
        if (!ip.startsWith("127.0.0.")) throw new AssertionError("guardó la dirección: " + ip);
        s.close();
        es("NADA", llego.poll(3, TimeUnit.SECONDS), "avisa que se cortó");
        l.parar(); srv.close();
        System.exit(0);
    }

    static void es(Object quiero, Object hay, String que) {
        if (quiero == null ? hay != null : !quiero.equals(hay)) throw new AssertionError(que + ": quería " + quiero + " y hay " + hay);
    }
}
