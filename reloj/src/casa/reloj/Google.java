package casa.reloj;

import android.content.Context;
import android.content.SharedPreferences;
import android.os.SystemClock;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;
import java.util.List;

/** Habla con el script y guarda en el reloj lo que no se puede perder. */
final class Google implements Envio.Red {
    private final long hasta;

    /** `limite`: lo máximo que puede durar todo, sumando las llamadas que se hagan con este objeto. */
    Google(long limite) { hasta = SystemClock.elapsedRealtime() + limite; }

    private int espera(int max) throws Exception {
        long queda = hasta - SystemClock.elapsedRealtime();
        if (queda < 1000) throw new java.net.SocketTimeoutException("sin tiempo");
        return (int) Math.min(max, queda);
    }

    @Override
    public Envio.Respuesta pedir(String accion, String... params) {
        Envio.Respuesta r = new Envio.Respuesta();
        HttpURLConnection h = null;
        try {
            StringBuilder u = new StringBuilder(BuildConfig.URL_SCRIPT + "?v=2&a=" + accion + "&k=" + cod(BuildConfig.CLAVE));   // v=2: confirma lo que recibe y sabe de tareas para otro día
            for (int i = 0; i + 1 < params.length; i += 2) u.append('&').append(params[i]).append('=').append(cod(params[i + 1]));
            // Google hace el trabajo en la primera dirección y entrega la respuesta en otra. Se sigue a mano para
            // saber si la petición alcanzó a salir: después de la primera conexión, una falla ya no prueba nada.
            URL url = new URL(u.toString());
            String esquema = url.getProtocol();
            for (int salto = 0; salto < 6; salto++) {
                h = (HttpURLConnection) url.openConnection();
                h.setInstanceFollowRedirects(false);
                h.setConnectTimeout(espera(15000));
                h.setReadTimeout(espera(30000));
                h.connect();
                r.salio = true;
                int codigo = h.getResponseCode();
                if (codigo / 100 != 3) {
                    if (codigo == 200) leer(h.getInputStream(), r);
                    return r;
                }
                URL otra = new URL(url, h.getHeaderField("Location"));
                h.disconnect();
                if (!otra.getProtocol().equals(esquema)) return r;
                url = otra;
            }
        } catch (Exception e) {
            // sin respuesta: r dice hasta dónde se llegó
        } finally {
            if (h != null) h.disconnect();
        }
        return r;
    }

    private static void leer(InputStream in, Envio.Respuesta r) throws Exception {
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] buf = new byte[8192];
        int n;
        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
        in.close();
        JSONObject o = new JSONObject(bo.toString("UTF-8"));
        r.error = o.optString("error");
        r.motivo = o.optString("motivo");
        r.ok = o.optBoolean("ok", false);
        r.recibida = o.optString("recibida");
        JSONObject no = o.optJSONObject("rechazo");
        if (no != null) r.rechazo = no.optString("motivo", "datos");
        r.tareas = filas(o.optJSONArray("tareas"));
        r.mensajes = filas(o.optJSONArray("mensajes"));
        r.crudo = o;
        r.llego = true;
    }

    static List<Envio.Fila> filas(JSONArray a) {
        if (a == null) return null;
        List<Envio.Fila> l = new ArrayList<>();
        for (int i = 0; i < a.length(); i++) {
            JSONObject o = a.optJSONObject(i);
            if (o != null) l.add(new Envio.Fila(o.optString("id"), o.optString("texto"), o.optString("de"), o.optBoolean("hecha")));
        }
        return l;
    }

    static List<String> textos(JSONArray a) {
        List<String> l = new ArrayList<>();
        if (a != null) for (int i = 0; i < a.length(); i++) if (!a.optString(i).isEmpty()) l.add(a.optString(i));
        return l;
    }

    static String cod(String s) {
        try { return URLEncoder.encode(s, "UTF-8"); } catch (Exception e) { return ""; }
    }

    // ---------------------------------------------------------------- lo guardado en el reloj
    static SharedPreferences prefs(Context c) { return c.getSharedPreferences("reloj", Context.MODE_PRIVATE); }

    static Guardado.Caja caja(Context c, final String clave) {
        final SharedPreferences p = prefs(c.getApplicationContext());
        return new Guardado.Caja() {
            public String leer() { return p.getString(clave, ""); }
            public boolean guardar(String s) { return p.edit().putString(clave, s).commit(); }   // commit: en disco antes de seguir
        };
    }

    static Cola cola(Context c) { return new Cola(caja(c, "cola")); }
    static Bandeja bandeja(Context c) { return new Bandeja(caja(c, "bandeja")); }
    static Vistos vistos(Context c) { return new Vistos(caja(c, "vistos")); }

    /** De `datos`: quiénes son, si el script es nuevo y qué mensajes ya tienen respuesta. */
    static void recordar(Context c, JSONObject o) {
        if (!o.has("personas")) return;
        SharedPreferences p = prefs(c);
        String gente = Guardado.unir(textos(o.optJSONArray("personas")).toArray(new String[0]));
        String ninos = Guardado.unir(textos(o.optJSONArray("ninos")).toArray(new String[0]));
        int api = o.optInt("api", 1);
        if (!gente.equals(p.getString("personas", "")) || !ninos.equals(p.getString("ninos", "")) || api != p.getInt("api", 0))
            p.edit().putString("personas", gente).putString("ninos", ninos).putInt("api", api).apply();
        JSONArray ch = o.optJSONArray("charla");
        if (ch == null) return;
        Bandeja b = bandeja(c);
        for (int i = 0; i < ch.length(); i++) {
            JSONObject m = ch.optJSONObject(i);
            if (m != null && !m.isNull("resp") && !m.optString("resp").isEmpty()) b.respondida(m.optString("id"));
        }
    }

    private static List<String> nombres(Context c, String clave) {
        List<String> l = new ArrayList<>();
        String s = prefs(c).getString(clave, "");
        if (!s.isEmpty()) for (String x : Guardado.partir(s, s.split("\\|", -1).length)) l.add(x);
        return l;
    }

    static List<String> personas(Context c) { return nombres(c, "personas"); }
    static List<String> ninos(Context c) { return nombres(c, "ninos"); }
    static String yo(Context c) { return Gente.yo(personas(c), BuildConfig.NOMBRE); }
    static boolean scriptViejo(Context c) { return prefs(c).getInt("api", 0) < 2; }
}
