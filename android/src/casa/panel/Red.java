package casa.panel;

import android.content.Context;
import android.net.wifi.WifiInfo;
import android.net.wifi.WifiManager;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.FileReader;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.HashMap;
import java.util.Iterator;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.Future;
import java.util.concurrent.TimeUnit;

/**
 * Lo que hay en el Wi-Fi de la casa, visto desde la propia tablet (sin el Mac):
 * le manda un paquete a cada dirección de la red para que el router la anuncie,
 * lee la tabla ARP del sistema y le pregunta al router el nombre de cada equipo.
 */
final class Red {
    /** Cuándo se vio por última vez cada celular: "en casa" si fue hace menos de 10 minutos. */
    private static final Map<String, Long> VISTO = new HashMap<String, Long>();
    private static final long EN_CASA_MS = 10 * 60 * 1000;

    /** Prefijo de 6 cifras → fabricante, de la lista de la IEEE que va dentro de la app. Se carga una vez. */
    private static Map<String, String> FABRICANTES;

    private static synchronized String fabricante(Context c, String mac) {
        if (FABRICANTES == null) {
            FABRICANTES = new HashMap<String, String>();
            try {
                BufferedReader r = new BufferedReader(new java.io.InputStreamReader(c.getAssets().open("fabricantes.txt"), "UTF-8"));
                r.readLine();
                int n = Integer.parseInt(r.readLine().trim());
                String[] nombres = new String[n];
                for (int i = 0; i < n; i++) nombres[i] = r.readLine();
                String ln;
                while ((ln = r.readLine()) != null)
                    if (ln.length() > 6) FABRICANTES.put(ln.substring(0, 6), nombres[Integer.parseInt(ln.substring(6), 16)]);
                r.close();
            } catch (Exception e) { /* sin lista: no se muestra la marca */ }
        }
        String m = FABRICANTES.get(mac.replace(":", "").substring(0, 6).toUpperCase(Locale.US));
        return m == null ? "" : m;
    }

    static String ssid(Context c) {
        WifiInfo i = ((WifiManager) c.getApplicationContext().getSystemService(Context.WIFI_SERVICE)).getConnectionInfo();
        String s = i == null ? "" : i.getSSID();
        if (s == null || s.startsWith("<unknown")) return "";
        if (s.length() > 1 && s.startsWith("\"") && s.endsWith("\"")) s = s.substring(1, s.length() - 1);
        return s;
    }

    static String escanear(Context c) throws Exception {
        WifiManager wm = (WifiManager) c.getApplicationContext().getSystemService(Context.WIFI_SERVICE);
        int ip = wm.getConnectionInfo().getIpAddress();
        if (ip == 0) throw new Exception("sin wifi");
        final String base = (ip & 255) + "." + ((ip >> 8) & 255) + "." + ((ip >> 16) & 255) + ".";
        final String propia = base + ((ip >> 24) & 255);

        // un paquete a cada vecino: el sistema pregunta por ARP quién es y lo anota
        DatagramSocket s = new DatagramSocket();
        byte[] nada = new byte[1];
        for (int i = 1; i < 255; i++) {
            try { s.send(new DatagramPacket(nada, 1, InetAddress.getByName(base + i), 9)); } catch (Exception e) { }
        }
        s.close();
        Thread.sleep(2500);

        List<String> ips = new ArrayList<String>();
        Map<String, String> macs = new HashMap<String, String>();
        BufferedReader r = new BufferedReader(new FileReader("/proc/net/arp"));
        String ln = r.readLine();  // encabezado
        while ((ln = r.readLine()) != null) {
            String[] p = ln.trim().split("\\s+");
            if (p.length >= 4 && p[0].startsWith(base) && "0x2".equals(p[2]) && !"00:00:00:00:00:00".equals(p[3])) {
                ips.add(p[0]);
                macs.put(p[0], p[3].toLowerCase(Locale.US));
            }
        }
        r.close();
        ips.add(propia);

        // nombre que el router le da a cada equipo, en paralelo y con tope de tiempo
        ExecutorService ex = Executors.newFixedThreadPool(16);
        List<Future<String>> nombres = new ArrayList<Future<String>>();
        for (final String x : ips) nombres.add(ex.submit(new java.util.concurrent.Callable<String>() {
            public String call() throws Exception {
                String n = InetAddress.getByName(x).getCanonicalHostName();
                if (n == null || n.equals(x)) return "";
                for (String suf : new String[]{".lan", ".local", ".home", ".localdomain"})
                    if (n.endsWith(suf)) n = n.substring(0, n.length() - suf.length());
                return n;
            }
        }));
        JSONObject mapa = new JSONObject(BuildConfig.NOMBRES.isEmpty() ? "{}" : BuildConfig.NOMBRES);
        JSONArray ocultar = new JSONArray(BuildConfig.OCULTAR.isEmpty() ? "[]" : BuildConfig.OCULTAR);
        JSONArray lista = new JSONArray();
        long ahora = System.currentTimeMillis();
        // desde cuándo conocemos cada equipo (por su dirección física), para marcar los nuevos
        android.content.SharedPreferences vistos = c.getSharedPreferences("red", Context.MODE_PRIVATE);
        boolean primeraVez = !vistos.getBoolean("iniciado", false);
        android.content.SharedPreferences.Editor ed = vistos.edit();
        SimpleDateFormat dia = new SimpleDateFormat("d MMM", new Locale("es"));
        for (int i = 0; i < ips.size(); i++) {
            String host = "";
            try { host = nombres.get(i).get(3, TimeUnit.SECONDS); } catch (Exception e) { }
            String x = ips.get(i);
            String nombre = x.equals(propia) ? "Este panel" : mapa.optString(host, host.isEmpty() ? "Sin nombre" : host);
            if (contiene(ocultar, nombre)) continue;
            boolean conocido = x.equals(propia) || mapa.has(host);
            JSONObject o = new JSONObject().put("nombre", nombre).put("ip", x).put("conocido", conocido);
            if (!BuildConfig.MIIO_IP.isEmpty() && x.equals(BuildConfig.MIIO_IP)) o.put("aspiradora", true);
            String mac = macs.get(x);
            if (mac != null) {
                long desde = vistos.getLong(mac, -1);
                if (desde < 0) { desde = primeraVez ? 0 : ahora; ed.putLong(mac, desde); }
                // segundo dígito 2, 6, A o E: dirección inventada por el equipo (celulares y relojes la cambian)
                int b0 = Integer.parseInt(mac.substring(0, 2), 16);
                boolean privada = (b0 & 2) != 0;
                if (!privada) o.put("marca", fabricante(c, mac));
                o.put("mac", mac.toUpperCase(Locale.US)).put("privada", privada)
                 .put("desde", desde == 0 ? "" : dia.format(new Date(desde)))
                 .put("nuevo", !conocido && desde > 0 && ahora - desde < 24 * 3600 * 1000L);
            }
            lista.put(o);
            if (nombre.startsWith("Celular de ")) synchronized (VISTO) { VISTO.put(nombre.substring(11), ahora); }
        }
        ex.shutdownNow();
        ed.putBoolean("iniciado", true).apply();

        JSONArray enCasa = new JSONArray();
        JSONObject visto = new JSONObject();   // hace cuántos minutos se vio cada celular
        synchronized (VISTO) {
            Iterator<Map.Entry<String, Long>> it = VISTO.entrySet().iterator();
            while (it.hasNext()) {
                Map.Entry<String, Long> e = it.next();
                visto.put(e.getKey(), (ahora - e.getValue()) / 60000);
                if (ahora - e.getValue() < EN_CASA_MS) enCasa.put(e.getKey());
            }
        }
        return new JSONObject()
                .put("total", lista.length())
                .put("lista", ordenar(lista))
                .put("enCasa", enCasa).put("visto", visto)
                .put("hora", new SimpleDateFormat("HH:mm", Locale.US).format(new Date()))
                .put("wifi", new JSONObject()
                        .put("nombre", BuildConfig.WIFI_INVITADOS.isEmpty() ? ssid(c) : BuildConfig.WIFI_INVITADOS)
                        .put("clave", BuildConfig.WIFI_CLAVE))
                .toString();
    }

    private static boolean contiene(JSONArray a, String s) {
        for (int i = 0; i < a.length(); i++) if (s.equals(a.optString(i))) return true;
        return false;
    }

    /** Primero los que tienen nombre, en orden alfabético; al final los desconocidos. */
    private static JSONArray ordenar(JSONArray a) throws Exception {
        List<JSONObject> l = new ArrayList<JSONObject>();
        for (int i = 0; i < a.length(); i++) l.add(a.getJSONObject(i));
        java.util.Collections.sort(l, new java.util.Comparator<JSONObject>() {
            public int compare(JSONObject x, JSONObject y) {
                boolean a1 = x.optBoolean("conocido"), b1 = y.optBoolean("conocido");
                if (a1 != b1) return a1 ? -1 : 1;
                return x.optString("nombre").compareToIgnoreCase(y.optString("nombre"));
            }
        });
        JSONArray r = new JSONArray();
        for (JSONObject o : l) r.put(o);
        return r;
    }
}
