package casa.panel;

import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.content.pm.Signature;
import android.net.Uri;
import android.os.StatFs;
import android.util.Base64;

import org.json.JSONObject;

import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.Arrays;
import java.util.HashSet;

/**
 * Actualiza el panel sin computador: baja la app por el script de Google en trozos, la revisa y abre el instalador
 * de Android. Si el script no ofrece una versión más nueva, sigue sirviendo el camino de antes: el ayudante de la casa (URL_MAC).
 * Que se haya instalado solo se sabe al arrancar: si la versión que corre es la que se esperaba.
 */
final class Actualizador {

    interface Servicio {
        String consultar(String accion, String params) throws Exception;
        String get(String direccion) throws Exception;
        /** Hay algo nuevo que mostrar: el mismo JSON de estado(). */
        void aviso(String json);
    }

    private static final long MARGEN = 6L * 1024 * 1024;

    private final Context c;
    private final Servicio s;
    private final SharedPreferences prefs;
    private String fase = "nada", error = "", resultado = "", nombre = "";
    private int pct, codigo;
    private boolean pagina;       // ofrecer la página de descarga del ayudante

    Actualizador(Context c, SharedPreferences prefs, Servicio s) {
        this.c = c;
        this.s = s;
        this.prefs = prefs;
        int esperada = prefs.getInt("act_esperada", 0);
        if (esperada > 0 && BuildConfig.VERSION >= esperada) {
            resultado = "actualizado";
            prefs.edit().remove("act_esperada").remove("act_abierto").remove("act_codigo").remove("act_nombre").commit();
            borrarViejos("");
        }
        listaSiHay();
    }

    private File apk() { return new File(c.getFilesDir(), "nueva.apk"); }

    /** Si hay una versión descargada y revisada que todavía no se instala, el estado es "lista". */
    private void listaSiHay() {
        int cod = prefs.getInt("act_codigo", 0);
        if (cod > BuildConfig.VERSION && apk().exists()) {
            fase = "lista";
            codigo = cod;
            nombre = prefs.getString("act_nombre", "");
        } else if (cod > 0) {
            prefs.edit().remove("act_codigo").remove("act_nombre").commit();
            apk().delete();
        }
    }

    /** La app volvió al frente después de abrir el instalador y sigue siendo la misma versión: no se instaló. */
    synchronized void alVolver() {
        if (!prefs.getBoolean("act_abierto", false)) return;
        prefs.edit().remove("act_abierto").commit();
        fase = "nada";
        pagina = !BuildConfig.URL_MAC.contains("127.0.0.1");
        listaSiHay();
        error = "lista".equals(fase) ? "No se instaló. Puedes intentarlo otra vez." : "No se instaló.";
        avisar();
    }

    synchronized String estado() {
        try {
            return new JSONObject().put("fase", fase).put("pct", pct).put("codigo", codigo).put("nombre", nombre)
                    .put("error", error).put("resultado", resultado).put("pagina", pagina).toString();
        } catch (Exception e) {
            return "{}";
        }
    }

    synchronized void vista() { resultado = ""; }

    private void avisar() { s.aviso(estado()); }

    private synchronized void poner(String fase, int pct, String error) {
        this.fase = fase;
        this.pct = pct;
        this.error = error;
        avisar();
    }

    /** La versión más nueva entre la del script y la del ayudante. {codigo:0} si ninguno publica una. */
    String version() throws Exception {
        JSONObject v = null;
        boolean contesto = false;
        String fallo = "";
        try {
            JSONObject o = new JSONObject(s.consultar("version", "{}"));
            // un script viejo contesta {error:"accion"}: no ofrece versiones. Otro error es una falla, no una respuesta
            contesto = !o.has("error") || "accion".equals(o.optString("error"));
            if (!contesto) fallo = "servicio: " + o.optString("error");
            if (!o.has("error") && o.optInt("codigo") > 0) v = o.put("via", "script");
        } catch (Exception e) {
            fallo = String.valueOf(e.getMessage());
        }
        if (v == null || v.optInt("codigo") <= BuildConfig.VERSION) {
            try {
                JSONObject m = new JSONObject(s.get(BuildConfig.URL_MAC + "version.json"));
                contesto = true;
                if (v == null || m.optInt("codigo") > v.optInt("codigo")) v = m.put("via", "mac");
            } catch (Exception e) {
                if (!contesto) throw new Exception(fallo + " / ayudante: " + e.getMessage());
            }
        }
        return v == null ? "{\"codigo\":0}" : v.toString();
    }

    /** Baja la versión nueva y la deja lista para instalar. Corre en su propio hilo; puede tardar unos minutos. */
    void bajar() {
        synchronized (this) {
            if ("bajando".equals(fase)) return;
            pagina = false;
            poner("bajando", 0, "");
        }
        String via = "";
        try {
            JSONObject v = new JSONObject(version());
            int cod = v.optInt("codigo");
            via = v.optString("via");
            if (cod <= BuildConfig.VERSION) { poner("nada", 0, "Ya tienes la última versión."); return; }
            synchronized (this) { codigo = cod; nombre = v.optString("nombre"); }
            File parte = new File(c.getFilesDir(), "nueva-" + cod + ".parte");
            // la que estaba descargada se cambia por esta: una que no se deja instalar no puede frenar a las siguientes
            prefs.edit().remove("act_codigo").remove("act_nombre").remove("act_abierto").commit();
            borrarViejos(parte.getName());
            if ("script".equals(via)) porElScript(v, cod, parte);
            else porElAyudante(v, parte);
            revisar(parte, cod);
            if (!parte.renameTo(apk())) throw new Exception("no se pudo guardar el archivo");
            apk().setReadable(true, false);     // el instalador es otra app: tiene que poder leerlo
            prefs.edit().putInt("act_codigo", cod).putString("act_nombre", nombre).commit();
            poner("lista", 100, "");
        } catch (Throwable t) {
            pagina = "mac".equals(via) || !BuildConfig.URL_MAC.contains("127.0.0.1");
            poner("error", 0, enEspanol(t));
        }
    }

    private void porElScript(JSONObject v, final int cod, File parte) throws Exception {
        long tam = v.optLong("tam");
        int trozo = v.optInt("trozo");
        if (trozo <= 0 || tam <= 0 || v.optInt("partes") != Descarga.partes(tam, trozo)) throw new Exception("la versión publicada está incompleta");
        espacio(tam - Descarga.sirve(parte, tam, trozo) + tam);
        Descarga.bajar(parte, tam, trozo, v.optString("sha256"), new Descarga.Fuente() {
            public byte[] trozo(int n) throws Exception {
                JSONObject o = new JSONObject(s.consultar("app_parte", new JSONObject().put("codigo", cod).put("n", n).toString()));
                if (o.has("error")) throw new Exception("servicio: " + o.optString("error"));
                if ("cambio".equals(o.optString("motivo"))) throw new Descarga.Cambio();
                if (o.optInt("n", -1) != n || o.optInt("codigo") != cod) throw new Exception("llegó otra parte");
                return Base64.decode(o.getString("datos"), Base64.DEFAULT);
            }
        }, new Descarga.Avance() {
            public void pct(int p) { poner("bajando", p, ""); }
        }, 4000);
    }

    /** El camino de antes: el archivo entero desde el computador de la casa. */
    private void porElAyudante(JSONObject v, File parte) throws Exception {
        HttpURLConnection con = (HttpURLConnection) new URL(BuildConfig.URL_MAC + "panel.apk").openConnection();
        con.setConnectTimeout(15000);
        con.setReadTimeout(60000);
        try {
            if (con.getResponseCode() != 200) throw new Exception("HTTP " + con.getResponseCode());
            long tam = con.getContentLength(), va = 0;
            espacio(tam > 0 ? tam * 2 : 0);
            InputStream in = con.getInputStream();
            FileOutputStream out = new FileOutputStream(parte);
            try {
                byte[] buf = new byte[16384];
                int n, antes = 0;
                while ((n = in.read(buf)) > 0) {
                    out.write(buf, 0, n);
                    va += n;
                    int p = tam > 0 ? (int) (va * 100 / tam) : 0;
                    if (p >= antes + 5) { antes = p; poner("bajando", p, ""); }
                }
                out.getFD().sync();
            } finally {
                out.close();
                in.close();
            }
            if (tam > 0 && va != tam) throw new Exception("se cortó la descarga");
            String sha = v.optString("sha256");
            if (sha.length() == 64 && !Descarga.huella(parte).equalsIgnoreCase(sha)) throw new Exception("el archivo llegó dañado");
        } catch (Exception e) {
            parte.delete();
            throw e;
        } finally {
            con.disconnect();
        }
    }

    /** Falta campo para el archivo y para la copia que hace el instalador. */
    @SuppressWarnings("deprecation")
    private void espacio(long necesita) throws Exception {
        StatFs f = new StatFs(c.getFilesDir().getPath());
        long libre = (long) f.getAvailableBlocks() * f.getBlockSize();
        if (libre < necesita + MARGEN) throw new SinEspacio((necesita + MARGEN - libre) / (1024 * 1024) + 1);
    }

    private static final class SinEspacio extends Exception {
        SinEspacio(long mb) { super("No hay espacio en la tablet. Libera unos " + mb + " MB y vuelve a intentar."); }
    }

    /** ¿Es esta misma app, más nueva y con la misma firma? Si no, se borra. */
    @SuppressWarnings("deprecation")
    private void revisar(File f, int cod) throws Exception {
        PackageManager pm = c.getPackageManager();
        PackageInfo p = pm.getPackageArchiveInfo(f.getPath(), PackageManager.GET_SIGNATURES);
        String malo = null;
        if (p == null) malo = "el archivo no es una app";
        else if (!c.getPackageName().equals(p.packageName)) malo = "el archivo es de otra app";
        else if (p.versionCode <= BuildConfig.VERSION) malo = "el archivo no es más nuevo que el panel";
        else if (p.versionCode != cod) malo = "el archivo no es la versión anunciada";
        else {
            Signature[] nueva = p.signatures, mia = pm.getPackageInfo(c.getPackageName(), PackageManager.GET_SIGNATURES).signatures;
            // si Android no alcanza a leer la firma del archivo, el instalador la revisa de todos modos
            if (nueva != null && nueva.length > 0 && mia != null
                    && !new HashSet<Signature>(Arrays.asList(nueva)).equals(new HashSet<Signature>(Arrays.asList(mia))))
                malo = "el archivo tiene otra firma y la tablet no lo dejaría instalar";
        }
        if (malo != null) {
            f.delete();
            throw new Exception(malo);
        }
    }

    private Intent abrirInstalador() {
        return new Intent(Intent.ACTION_VIEW)
                .setDataAndType(Uri.fromFile(apk()), "application/vnd.android.package-archive")
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
    }

    /** Qué app instala en esta tablet: el bloqueo para niños la deja abrir. */
    String instalador() {
        android.content.pm.ResolveInfo r = c.getPackageManager().resolveActivity(abrirInstalador(), 0);
        return r == null || r.activityInfo == null ? "" : r.activityInfo.packageName;
    }

    /** Abre el instalador de Android. La versión esperada queda anotada antes, porque al instalar la app se cierra. */
    void instalar() {
        try {
            int cod = prefs.getInt("act_codigo", 0);
            revisar(apk(), cod);
            prefs.edit().putInt("act_esperada", cod).putBoolean("act_abierto", true).commit();
            c.startActivity(abrirInstalador());
            poner("instalando", 100, "");
        } catch (Throwable t) {
            prefs.edit().remove("act_abierto").commit();
            if (!apk().exists()) prefs.edit().remove("act_codigo").remove("act_nombre").commit();
            pagina = !BuildConfig.URL_MAC.contains("127.0.0.1");
            poner("error", 0, enEspanol(t));
        }
    }

    /** La página de descarga del ayudante, en el navegador de la tablet: la salida de siempre si lo demás falla. */
    void abrirPagina() {
        try {
            c.startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(BuildConfig.URL_MAC + "instalar"))
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));
        } catch (Throwable t) {
            poner("error", 0, "No se pudo abrir el navegador.");
        }
    }

    private void borrarViejos(String menos) {
        File[] fs = c.getFilesDir().listFiles();
        if (fs == null) return;
        for (File f : fs) {
            String n = f.getName();
            if (n.startsWith("nueva") && !n.equals(menos)) f.delete();
        }
    }

    private static String enEspanol(Throwable t) {
        if (t instanceof SinEspacio) return t.getMessage();
        String m = String.valueOf(t.getMessage());
        if (m.contains("ENOSPC") || m.contains("No space")) return "La tablet se quedó sin espacio. Libera un poco y vuelve a intentar.";
        if (t instanceof InterruptedException) return "Se interrumpió la descarga. Lo que ya bajó se conserva.";
        return "No se pudo actualizar: " + (m.length() > 120 ? m.substring(0, 120) : m) + ".";
    }
}
