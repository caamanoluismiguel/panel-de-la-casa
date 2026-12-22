package casa.panel;

import android.content.Context;
import android.content.SharedPreferences;
import android.net.wifi.WifiManager;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.Callable;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;

/**
 * El celular viejo que mira el cielo desde la ventana (app «Estación del cielo»). La tablet le pregunta por el
 * Wi-Fi de la casa, sin pasar por internet. Lo busca sola: si el router le cambia la dirección, lo vuelve a hallar.
 */
final class Cielo {
    private static final int PUERTO = 8765, TOPE = 3 * 1024 * 1024;
    private static final long BUSCAR_CADA = 15 * 60 * 1000;
    private static long buscado = -BUSCAR_CADA;

    static synchronized String estado(Context c) throws Exception {
        if (BuildConfig.CIELO_CLAVE.length() == 0) return "{\"hay\":false}";
        SharedPreferences p = c.getSharedPreferences("cielo", 0);
        String ip = p.getString("ip", ""), txt = null;
        if (ip.length() > 0) try { txt = texto(ip, 4000); } catch (Exception e) { /* cambió de dirección o está apagado */ }
        if (txt == null) {
            long ya = android.os.SystemClock.elapsedRealtime();
            if (ya - buscado < BUSCAR_CADA) throw new Exception("el celular no contesta");
            buscado = ya;
            ip = buscar(c);
            if (ip == null) throw new Exception("el celular no contesta");
            p.edit().putString("ip", ip).commit();
            txt = texto(ip, 4000);
        }
        JSONObject o = new JSONObject(txt).put("hay", true);
        String img = o.optString("img");
        o.remove("img");
        if (img.matches("[fn]/[0-9A-Za-z/-]+\\.jpg")) {
            // un nombre nuevo cada vez: el WebView de Android 4.0 no vuelve a leer un archivo que ya mostró
            File dir = new File(c.getFilesDir(), "cielo");
            dir.mkdirs();
            String nombre = img.startsWith("f/") ? img.replaceAll("[^0-9]", "") + ".jpg" : System.currentTimeMillis() + "v.jpg";
            File f = new File(dir, nombre);
            try {
                if (!f.exists()) {
                    File t = new File(dir, "baja.tmp");
                    FileOutputStream out = new FileOutputStream(t);
                    try { out.write(traer(ip, img, 8000)); } finally { out.close(); }
                    if (!t.renameTo(f)) throw new Exception("sin espacio");
                }
                File[] viejas = dir.listFiles();
                if (viejas != null) for (File x : viejas) if (!x.equals(f) && f.lastModified() - x.lastModified() > 60000) x.delete();
                o.put("foto", "file://" + f.getAbsolutePath());
            } catch (Exception e) { /* sin foto, el texto igual sirve */ }
        }
        return o.toString();
    }

    private static String texto(String ip, int ms) throws Exception {
        String t = new String(traer(ip, "estado.json", ms), "UTF-8");
        new JSONObject(t).getString("titulo");   // si no es él, falla
        return t;
    }

    private static byte[] traer(String ip, String ruta, int ms) throws Exception {
        HttpURLConnection h = (HttpURLConnection) new URL("http://" + ip + ":" + PUERTO + "/" + BuildConfig.CIELO_CLAVE + "/" + ruta).openConnection();
        try {
            h.setInstanceFollowRedirects(false);
            h.setConnectTimeout(Math.min(ms, 3000));
            h.setReadTimeout(ms);
            if (h.getResponseCode() != 200) throw new Exception("HTTP " + h.getResponseCode());
            InputStream in = h.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] b = new byte[16384];
            int n;
            while ((n = in.read(b)) > 0) { out.write(b, 0, n); if (out.size() > TOPE) throw new Exception("muy grande"); }
            return out.toByteArray();
        } finally { h.disconnect(); }
    }

    /** Le pregunta a cada dirección de la red. */
    private static String buscar(Context c) throws Exception {
        int ip = ((WifiManager) c.getApplicationContext().getSystemService(Context.WIFI_SERVICE)).getConnectionInfo().getIpAddress();
        if (ip == 0) throw new Exception("sin wifi");
        final String base = (ip & 255) + "." + ((ip >> 8) & 255) + "." + ((ip >> 16) & 255) + ".";
        ExecutorService h = Executors.newFixedThreadPool(24);
        List<Future<String>> l = new ArrayList<Future<String>>();
        for (int i = 1; i < 255; i++) {
            final String a = base + i;
            l.add(h.submit(new Callable<String>() {
                public String call() {
                    try {
                        java.net.Socket s = new java.net.Socket();
                        try { s.connect(new java.net.InetSocketAddress(a, PUERTO), 900); } finally { s.close(); }
                        texto(a, 3000);
                        return a;
                    } catch (Exception e) { return null; }
                }
            }));
        }
        h.shutdown();
        String r = null;
        for (Future<String> f : l) { String x = f.get(); if (x != null) { r = x; break; } }
        h.shutdownNow();
        return r;
    }

    private Cielo() { }
}
