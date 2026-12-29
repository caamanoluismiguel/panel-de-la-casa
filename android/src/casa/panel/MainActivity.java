package casa.panel;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.SharedPreferences;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.view.View;
import android.view.Window;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.security.Provider;
import java.security.Security;
import java.util.Iterator;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

import javax.net.ssl.HttpsURLConnection;
import javax.net.ssl.SSLContext;
import javax.net.ssl.SSLSocketFactory;

/**
 * Panel a pantalla completa. La pantalla (assets/panel.html) va dentro de la app;
 * los datos vienen del script de Google. Android 4.0 no habla TLS 1.2, así que se usa
 * Conscrypt. Si Conscrypt no carga, se pregunta por el Mac de la casa (HTTP local).
 */
public class MainActivity extends Activity {
    private WebView web;
    private Camara camara;
    private final Handler ui = new Handler(Looper.getMainLooper());
    // varias cosas a la vez: una foto lenta o el internet caído no detienen lo demás
    private final ExecutorService hilos = Executors.newFixedThreadPool(4);
    private final ExecutorService fotos = Executors.newSingleThreadExecutor();
    private final ExecutorService ordenes = Executors.newSingleThreadExecutor();     // las de la aspiradora
    private final ExecutorService descargas = Executors.newSingleThreadExecutor();   // la app nueva
    private Actualizador actualizador;
    private SharedPreferences prefs;
    private SSLSocketFactory tls;      // null si Conscrypt no cargó
    private String errorTls = "";
    private Provider conscrypt;
    private Aspiradora aspiradora;
    private android.media.Ringtone alarma;
    private Luz luz;
    private android.net.wifi.WifiManager.WifiLock wifiDespierto;   // sin él, la tablet duerme la antena por ratos y Lázaro se corta
    private Lazaro lazaro;            // null si no hay asistente
    /** Todo lo que se le manda a la pantalla sale por aquí: mientras alguien escribe, espera (ver ColaPantalla). */
    private final ColaPantalla cola = new ColaPantalla(new ColaPantalla.Salida() {
        public void mandar(String js) { if (web != null) web.loadUrl("javascript:" + js); }
    });
    private final Runnable vencerCola = new Runnable() { public void run() { cola.enEspera(reloj()); } };
    // modo fiesta: un sonido corto de assets/sonidos, que nunca dura más de 30 s
    private android.media.MediaPlayer musica;
    private int volumenAntes = -1;
    private final Runnable cortarMusica = new Runnable() { public void run() { pararMusica(); } };
    private volatile boolean quiereCamara = true;   // la pantalla la apaga de noche si hay sensor de luz
    private boolean alFrente;

    // vigilante: la pantalla avisa cada ~15 s; si deja de hacerlo, se recarga
    private volatile long ultimoLatido = System.currentTimeMillis();
    private int recargas;
    private static final long SIN_LATIDO_MS = 3 * 60 * 1000;
    private final Runnable vigilante = new Runnable() {
        public void run() {
            if (!alFrente) return;
            long quieta = System.currentTimeMillis() - ultimoLatido;
            if (quieta > SIN_LATIDO_MS) {
                ultimoLatido = System.currentTimeMillis();
                cola.olvidar();
                if (recargas++ < 1) web.reload();   // primero se recarga la página
                else recreate();                   // si vuelve a quedarse quieta, se rehace todo
            }
            ui.postDelayed(this, 60 * 1000);
        }
    };

    @SuppressLint({"SetJavaScriptEnabled", "AddJavascriptInterface"})
    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        reabrirSiFalla();
        borrarFotosViejas();
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_FULLSCREEN
                | WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON
                | WindowManager.LayoutParams.FLAG_SHOW_WHEN_LOCKED
                | WindowManager.LayoutParams.FLAG_DISMISS_KEYGUARD
                | WindowManager.LayoutParams.FLAG_TURN_SCREEN_ON);
        prefs = getSharedPreferences("panel", MODE_PRIVATE);
        prepararTls();
        actualizador = new Actualizador(getApplicationContext(), prefs, new Actualizador.Servicio() {
            public String consultar(String accion, String params) throws Exception { return MainActivity.this.consultar(accion, params); }
            public String get(String direccion) throws Exception { return MainActivity.this.get(direccion); }
            public void aviso(final String json) {
                ui.post(new Runnable() {
                    public void run() { cola.ultimo("version", "window.versionEstado&&versionEstado(" + json + ")", reloj()); }
                });
            }
        });
        luz = new Luz(this, new Luz.Aviso() {
            public void luz(final float lux) {
                ui.post(new Runnable() {
                    public void run() {
                        cola.ultimo("luz", "window.luzSensor&&luzSensor(" + Math.round(lux * 10) / 10f + ")", reloj());
                    }
                });
            }
        });

        web = new WebView(this);
        web.setBackgroundColor(0xFFF2F2F5);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        // sin carpeta, Android 4.0 deja localStorage solo en la memoria y se pierde al reiniciar
        s.setDatabasePath(getDir("paginas", MODE_PRIVATE).getPath());
        s.setAllowFileAccess(true);
        s.setSupportZoom(false);
        s.setBuiltInZoomControls(false);
        web.setVerticalScrollBarEnabled(false);
        web.setHorizontalScrollBarEnabled(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView v, String url) {
                return true;  // la pantalla no navega a ningún lado
            }
        });
        // Solo se carga contenido propio (assets), así que el puente no queda expuesto a páginas ajenas.
        Guardia.revisar(this);
        web.addJavascriptInterface(new Puente(), "Panel");
        setContentView(web);
        web.loadUrl("file:///android_asset/panel.html");
        oirALazaro();
    }

    /** El asistente de la casa, si la app se construyó con su huella y su clave. */
    private void oirALazaro() {
        if (BuildConfig.LAZARO_CLAVE.length() == 0 || conscrypt == null) return;
        final SharedPreferences p = getSharedPreferences("lazaro", MODE_PRIVATE);
        try {
            lazaro = new Lazaro(new Lazaro.Casa() {
                public String miIp() {
                    int ip = ((android.net.wifi.WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE)).getConnectionInfo().getIpAddress();
                    return ip == 0 ? "" : (ip & 255) + "." + ((ip >> 8) & 255) + "." + ((ip >> 16) & 255) + "." + ((ip >> 24) & 255);
                }
                public String guardada() { return p.getString("ip", ""); }
                public void guardar(String ip) { p.edit().putString("ip", ip).commit(); }
                public void llego(final String json) {
                    // con la hora en que llegó: si alguien estaba escribiendo, la pantalla sabe que ya es vieja
                    final String js = "window.lazaro&&lazaro(" + (json == null ? "null" : JSONObject.quote(json)) + "," + System.currentTimeMillis() + ")";
                    ui.post(new Runnable() { public void run() { cola.ultimo("lazaro", js, reloj()); } });
                }
            }, BuildConfig.LAZARO_HUELLA, BuildConfig.LAZARO_CLAVE, Lazaro.PUERTO, conscrypt);
            Thread t = new Thread(lazaro, "lazaro");
            t.setDaemon(true);
            t.start();
        } catch (Throwable t) { lazaro = null; }   // sin asistente, el panel sigue igual
    }

    private void prepararTls() {
        try {
            Provider p = org.conscrypt.Conscrypt.newProvider();
            Security.insertProviderAt(p, 1);
            SSLContext ctx = SSLContext.getInstance("TLS", p);
            ctx.init(null, null, null);
            tls = ctx.getSocketFactory();
            conscrypt = p;
        } catch (Throwable t) {
            tls = null;
            errorTls = t.getClass().getSimpleName();
        }
    }

    /** Lo que la pantalla puede pedir. */
    public class Puente {
        @JavascriptInterface
        public void pedir(final String accion, final String params, final String cb) {
            final long nace = reloj();
            final String orden = "aspiradora".equals(accion) ? texto(params, "orden", "estado") : "";
            final boolean mueve = orden.length() > 0 && !"estado".equals(orden);
            ExecutorService donde = mueve ? ordenes : "foto".equals(accion) || "mini".equals(accion) ? fotos : hilos;
            donde.execute(new Runnable() {
                public void run() {
                    boolean ok = false;
                    String txt;
                    try {
                        // una orden a la aspiradora sale ya o no sale: nunca se queda en fila para moverse después
                        if (mueve && reloj() - nace > 5000) throw new Exception("no salió: la tablet estaba ocupada");
                        txt = atender(accion, params, orden);
                        ok = true;
                    } catch (Throwable t) {
                        txt = t.getMessage() == null ? t.getClass().getSimpleName() : t.getMessage();
                    }
                    responder(cb, ok, txt);
                }
            });
        }

        /** Versión instalada: "código|nombre". */
        @JavascriptInterface
        public String version() {
            return BuildConfig.VERSION + "|" + BuildConfig.VERSION_NOMBRE;
        }

        /** Baja la versión nueva y la revisa; cómo va lo cuenta versionEstado() en la pantalla. */
        @JavascriptInterface
        public void actualizar() {
            descargas.execute(new Runnable() { public void run() { actualizador.bajar(); } });
        }

        /** Abre el instalador de Android con la versión que ya se bajó. */
        @JavascriptInterface
        public void instalar() {
            ui.post(new Runnable() { public void run() {
                Guardia.dejarInstalar(actualizador.instalador());
                actualizador.instalar();
            } });
        }

        /** La página de descarga del ayudante, en el navegador. */
        @JavascriptInterface
        public void paginaInstalar() {
            if (Guardia.bloqueado(MainActivity.this)) return;
            ui.post(new Runnable() { public void run() { actualizador.abrirPagina(); } });
        }

        /** Bloqueo para niños: {hay, espera} (espera en segundos, después de varios PIN malos). */
        @JavascriptInterface
        public String candado() {
            Pin p = Guardia.pin(MainActivity.this);
            return "{\"hay\":" + p.hay() + ",\"espera\":" + (p.espera(System.currentTimeMillis()) + 999) / 1000 + "}";
        }

        /** Todas contestan "ok", "mal", "espera" o "sin". */
        @JavascriptInterface
        public String candadoProbar(String pin) { return Guardia.pin(MainActivity.this).probar(pin, System.currentTimeMillis()); }

        @JavascriptInterface
        public String candadoPoner(String nuevo, String actual, String marca) {
            String r = Guardia.pin(MainActivity.this).poner(nuevo, actual, marca, System.currentTimeMillis());
            Guardia.revisar(MainActivity.this);
            return r;
        }

        @JavascriptInterface
        public String candadoQuitar(String pin) {
            String r = Guardia.pin(MainActivity.this).quitar(pin, System.currentTimeMillis());
            Guardia.revisar(MainActivity.this);
            return r;
        }

        /** Con el PIN bueno, sale al inicio de la tablet por un rato. */
        @JavascriptInterface
        public String candadoSalir(String pin) {
            String r = Guardia.pin(MainActivity.this).probar(pin, System.currentTimeMillis());
            if ("ok".equals(r)) ui.post(new Runnable() { public void run() {
                Guardia.soltar();
                startActivity(new android.content.Intent(android.content.Intent.ACTION_MAIN)
                        .addCategory(android.content.Intent.CATEGORY_HOME)
                        .addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK));
            } });
            return r;
        }

        /** La marca de PIN olvidado que manda Google. true si con ella se borró el PIN. */
        @JavascriptInterface
        public boolean candadoMarca(String marca) {
            boolean si = Guardia.pin(MainActivity.this).marca(marca);
            if (si) Guardia.revisar(MainActivity.this);
            return si;
        }

        /** Cómo va la actualización: {fase, pct, codigo, nombre, error, resultado, pagina}. */
        @JavascriptInterface
        public String actualizacion() { return actualizador.estado(); }

        /** La pantalla ya mostró que quedó actualizado. */
        @JavascriptInterface
        public void actualizacionVista() { actualizador.vista(); }

        /**
         * Batería: "nivel,conectada,temperatura,salud" (por ejemplo "87,1,31.5,2").
         * Temperatura en grados (Android la da en décimas; -1 si no la da).
         * Salud según Android: 2 buena, 3 recalentada, 4 dañada, 5 sobrevoltaje, 6 falla, 7 fría, 1 no se sabe.
         */
        @JavascriptInterface
        public String bateria() {
            android.content.Intent i = registerReceiver(null,
                    new android.content.IntentFilter(android.content.Intent.ACTION_BATTERY_CHANGED));
            if (i == null) return "";
            int nivel = i.getIntExtra(android.os.BatteryManager.EXTRA_LEVEL, -1);
            int escala = i.getIntExtra(android.os.BatteryManager.EXTRA_SCALE, 100);
            int enchufe = i.getIntExtra(android.os.BatteryManager.EXTRA_PLUGGED, 0);
            int temp = i.getIntExtra(android.os.BatteryManager.EXTRA_TEMPERATURE, Integer.MIN_VALUE);
            int salud = i.getIntExtra(android.os.BatteryManager.EXTRA_HEALTH, 1);
            return Math.round(nivel * 100f / Math.max(1, escala)) + "," + (enchufe != 0 ? 1 : 0) + ","
                    + (temp == Integer.MIN_VALUE ? "-1" : String.valueOf(temp / 10f)) + "," + salud;
        }

        /** Modo fiesta: suena una vez un archivo de assets/sonidos ("" para callar). Se corta solo a los 30 s. */
        @JavascriptInterface
        public void musica(final String nombre) {
            ui.post(new Runnable() {
                public void run() {
                    pararMusica();
                    String n = nombre == null ? "" : nombre.replaceAll("[^a-z0-9._-]", "");
                    if (n.isEmpty()) return;
                    try {
                        android.content.res.AssetFileDescriptor fd = getAssets().openFd("sonidos/" + n);
                        android.media.MediaPlayer mp = new android.media.MediaPlayer();
                        mp.setAudioStreamType(android.media.AudioManager.STREAM_MUSIC);
                        mp.setDataSource(fd.getFileDescriptor(), fd.getStartOffset(), fd.getLength());
                        fd.close();
                        android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
                        int max = am.getStreamMaxVolume(android.media.AudioManager.STREAM_MUSIC);
                        volumenAntes = am.getStreamVolume(android.media.AudioManager.STREAM_MUSIC);
                        am.setStreamVolume(android.media.AudioManager.STREAM_MUSIC, Math.max(volumenAntes, Math.round(max * 0.7f)), 0);
                        mp.setOnCompletionListener(new android.media.MediaPlayer.OnCompletionListener() {
                            public void onCompletion(android.media.MediaPlayer m) { pararMusica(); }
                        });
                        mp.prepare();
                        mp.start();
                        musica = mp;
                        ui.postDelayed(cortarMusica, 30 * 1000);
                    } catch (Throwable t) {
                        pararMusica();   // sin sonido, la fiesta sigue en la pantalla
                    }
                }
            });
        }

        /** ¿La app se construyó con un asistente de la casa? */
        @JavascriptInterface
        public boolean hayLazaro() { return lazaro != null; }

        /** ¿La tablet le da el sensor de luz a la app? Si no, la luz se mide con la cámara. */
        @JavascriptInterface
        public boolean hayLuz() {
            return luz != null && luz.hay();
        }

        /** La pantalla decide si la cámara hace falta (de noche, con sensor de luz, no). */
        @JavascriptInterface
        public void camaraActiva(final boolean si) {
            ui.post(new Runnable() {
                public void run() {
                    if (quiereCamara == si) return;
                    quiereCamara = si;
                    if (camara == null) return;
                    if (si && alFrente) camara.abrir();
                    else if (!si) camara.cerrar();
                }
            });
        }

        /** Se está escribiendo en la pantalla (al empezar y con cada tecla), o ya se terminó. */
        @JavascriptInterface
        public void escribiendo(final boolean si) {
            ui.post(new Runnable() {
                public void run() {
                    if (!si) { terminarDeEscribir(); return; }
                    cola.escribiendo(true, reloj());
                    ui.removeCallbacks(vencerCola);
                    ui.postDelayed(vencerCola, ColaPantalla.VENCE_MS + 100);
                }
            });
        }

        /** La pantalla sigue viva. */
        @JavascriptInterface
        public void latido() {
            ultimoLatido = System.currentTimeMillis();
            recargas = 0;
        }

        /** Reinicio de madrugada: se rehace la pantalla entera para soltar la memoria del navegador. */
        @JavascriptInterface
        public void reiniciar() {
            ui.post(new Runnable() {
                public void run() { recreate(); }
            });
        }

        /** Brillo de la pantalla: 0..1, o -1 para volver al del sistema. */
        @JavascriptInterface
        public void brillo(final float v) {
            ui.post(new Runnable() {
                public void run() {
                    WindowManager.LayoutParams lp = getWindow().getAttributes();
                    lp.screenBrightness = v < 0 ? WindowManager.LayoutParams.BRIGHTNESS_OVERRIDE_NONE : Math.max(0.01f, v);
                    getWindow().setAttributes(lp);
                }
            });
        }

        /** Tono suave del sistema cuando llega un mensaje nuevo. */
        @JavascriptInterface
        public void sonar() {
            try {
                android.media.Ringtone r = android.media.RingtoneManager.getRingtone(MainActivity.this,
                        android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION));
                if (r != null) r.play();
            } catch (Throwable t) { /* sin sonido no pasa nada */ }
        }

        /** Alarma del temporizador: suena en bucle, con el volumen de alarma, hasta que la pantalla la pare. */
        @JavascriptInterface
        public void alarma(final boolean sonar) {
            ui.post(new Runnable() {
                public void run() {
                    try {
                        if (alarma != null) { alarma.stop(); alarma = null; }
                        if (!sonar) return;
                        android.media.AudioManager am = (android.media.AudioManager) getSystemService(AUDIO_SERVICE);
                        am.setStreamVolume(android.media.AudioManager.STREAM_ALARM,
                                am.getStreamMaxVolume(android.media.AudioManager.STREAM_ALARM), 0);
                        android.net.Uri u = android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_ALARM);
                        if (u == null) u = android.media.RingtoneManager.getDefaultUri(android.media.RingtoneManager.TYPE_NOTIFICATION);
                        alarma = android.media.RingtoneManager.getRingtone(MainActivity.this, u);
                        if (alarma != null) {
                            alarma.setStreamType(android.media.AudioManager.STREAM_ALARM);
                            alarma.play();
                        }
                    } catch (Throwable t) { /* sin sonido, la pantalla igual avisa */ }
                }
            });
        }

        /** El tono de alarma de Android no se repite solo en 4.0: la pantalla lo vuelve a pedir. */
        @JavascriptInterface
        public boolean alarmaSonando() {
            return alarma != null && alarma.isPlaying();
        }

        /** Minutos de diferencia con UTC de la zona de la casa ahora (Bogotá: -300). */
        @JavascriptInterface
        public int zonaMin() {
            return java.util.TimeZone.getTimeZone(BuildConfig.ZONA).getOffset(System.currentTimeMillis()) / 60000;
        }

        @JavascriptInterface
        public String ultimo() {
            return prefs.getString("ultimo", "");
        }
    }

    private static String texto(String json, String clave, String si) {
        try { return new JSONObject(json).optString(clave, si); } catch (Exception e) { return si; }
    }

    /** El Wi-Fi, la aspiradora y las versiones los ve la propia tablet; el resto viene de Google. */
    private String atender(String accion, String params, String orden) throws Exception {
        if ("dispositivos".equals(accion)) return Red.escanear(this);
        if ("cielo".equals(accion)) return Cielo.estado(this);
        if ("aspiradora".equals(accion)) return laAspiradora().hacer(orden);
        if ("version".equals(accion)) return actualizador.version();
        if ("mini".equals(accion)) return miniatura(texto(params, "id", ""));
        if ("foto".equals(accion)) {
            File f = new File(new File(getFilesDir(), "fotosc"), limpio(texto(params, "id", "")) + ".jpg");
            if (f.exists()) return direccionDe(f);
        }
        String txt = consultar(accion, params);
        JSONObject o = new JSONObject(txt);
        if (o.has("error")) throw new Exception("servicio: " + o.getString("error"));
        if ("foto".equals(accion)) return guardarFoto(o, texto(params, "id", ""));
        if (o.has("tareas")) prefs.edit().putString("ultimo", txt).commit();
        return txt;
    }

    private synchronized Aspiradora laAspiradora() throws Exception {
        if (aspiradora == null) aspiradora = new Aspiradora();
        return aspiradora;
    }

    private static String limpio(String id) { return id.replaceAll("[^A-Za-z0-9_-]", ""); }

    private static String direccionDe(File f) throws Exception {
        return new JSONObject().put("url", "file://" + f.getAbsolutePath()).toString();
    }

    /** Milisegundos desde que se prendió la tablet: no salta si cambia la hora. */
    private static long reloj() { return android.os.SystemClock.elapsedRealtime(); }

    private void terminarDeEscribir() {
        ui.removeCallbacks(vencerCola);
        cola.soltar();
    }

    private void responder(final String cb, final boolean ok, final String txt) {
        ui.post(new Runnable() {
            public void run() {
                cola.respuesta("__resp(" + JSONObject.quote(cb) + "," + ok + ","
                        + JSONObject.quote(txt == null ? "" : txt) + ")", reloj());
            }
        });
    }

    /** Solo a Google y cifrado: la clave de la tablet nunca sale por http ni a otro equipo de la casa. */
    private String consultar(String accion, String params) throws Exception {
        StringBuilder q = new StringBuilder("a=").append(URLEncoder.encode(accion, "UTF-8"))
                .append("&k=").append(URLEncoder.encode(BuildConfig.CLAVE, "UTF-8"));
        JSONObject p = new JSONObject(params);
        Iterator<?> it = p.keys();
        while (it.hasNext()) {
            String k = (String) it.next();
            q.append('&').append(URLEncoder.encode(k, "UTF-8")).append('=')
             .append(URLEncoder.encode(p.optString(k), "UTF-8"));
        }
        if (tls == null) throw new Exception("tls: " + errorTls);
        try {
            return get(BuildConfig.URL_SCRIPT + "?" + q);
        } catch (Exception e) {
            throw new Exception("google: " + e.getMessage());
        }
    }

    private String get(String direccion) throws Exception {
        int[] saltos = {0};
        try {
            return traer(direccion, saltos);
        } catch (Exception e) {
            // Google ejecuta la orden y después manda a otra dirección por la respuesta: ahí ya había salido
            if (saltos[0] > 0) throw new java.io.IOException("se perdió la respuesta: " + e.getMessage());
            throw e;
        }
    }

    private String traer(String direccion, int[] saltos) throws Exception {
        for (; saltos[0] < 5; saltos[0]++) {
            URL url = new URL(direccion);
            HttpURLConnection c = (HttpURLConnection) url.openConnection();
            if (c instanceof HttpsURLConnection) {
                if (tls == null) throw new Exception("sin TLS moderno");
                ((HttpsURLConnection) c).setSSLSocketFactory(tls);
            }
            c.setInstanceFollowRedirects(false);
            c.setConnectTimeout(15000);
            c.setReadTimeout(30000);
            c.setRequestProperty("User-Agent", "PanelCasa/2");
            int codigo = c.getResponseCode();
            if (codigo >= 300 && codigo < 400) {
                direccion = new URL(url, c.getHeaderField("Location")).toString();
                c.disconnect();
                continue;
            }
            if (codigo != 200) throw new Exception("HTTP " + codigo);
            InputStream in = c.getInputStream();
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            byte[] buf = new byte[16384];
            int n;
            while ((n = in.read(buf)) > 0) out.write(buf, 0, n);
            in.close();
            c.disconnect();
            return out.toString("UTF-8");
        }
        throw new Exception("demasiadas redirecciones");
    }

    /** Las fotos se guardan en la tablet: así se siguen viendo sin internet. */
    private String guardarFoto(JSONObject o, String id) throws Exception {
        String seguro = limpio(id);
        File dir = new File(getFilesDir(), "fotosc");
        dir.mkdirs();
        File f = new File(dir, seguro + ".jpg");
        byte[] datos = android.util.Base64.decode(o.getString("data"), android.util.Base64.DEFAULT);
        // primero solo las medidas; luego se abre ya reducida, para no llenar la memoria con la foto entera
        android.graphics.BitmapFactory.Options op = new android.graphics.BitmapFactory.Options();
        op.inJustDecodeBounds = true;
        android.graphics.BitmapFactory.decodeByteArray(datos, 0, datos.length, op);
        op.inJustDecodeBounds = false;
        op.inSampleSize = muestreo(op.outWidth, op.outHeight);
        op.inPreferredConfig = android.graphics.Bitmap.Config.RGB_565;
        android.graphics.Bitmap bmp = op.outWidth > 0
                ? android.graphics.BitmapFactory.decodeByteArray(datos, 0, datos.length, op) : null;
        FileOutputStream out = new FileOutputStream(f);
        if (bmp != null) {
            android.graphics.Bitmap chica = reducir(bmp);
            chica.compress(android.graphics.Bitmap.CompressFormat.JPEG, 88, out);
            if (chica != bmp) chica.recycle();
            bmp.recycle();
        } else {
            out.write(datos);
        }
        out.close();
        limpiarFotos(dir, 90);   // caben las 40 del carrusel, los 20 dibujos y las de una fiesta
        return direccionDe(f);
    }

    /** Foto pequeña para la galería: abrir muchas grandes a la vez deja sin memoria al navegador viejo. */
    private String miniatura(String id) throws Exception {
        String seguro = limpio(id);
        File dir = new File(getFilesDir(), "minis"), f = new File(dir, seguro + ".jpg");
        if (f.exists()) return direccionDe(f);
        File grande = new File(new File(getFilesDir(), "fotosc"), seguro + ".jpg");
        if (!grande.exists()) atender("foto", new JSONObject().put("id", id).toString(), "");
        android.graphics.BitmapFactory.Options op = new android.graphics.BitmapFactory.Options();
        op.inJustDecodeBounds = true;
        android.graphics.BitmapFactory.decodeFile(grande.getPath(), op);
        op.inJustDecodeBounds = false;
        op.inSampleSize = 1;
        while (Math.max(op.outWidth, op.outHeight) / (op.inSampleSize * 2) >= 400) op.inSampleSize *= 2;
        op.inPreferredConfig = android.graphics.Bitmap.Config.RGB_565;
        android.graphics.Bitmap b = android.graphics.BitmapFactory.decodeFile(grande.getPath(), op);
        if (b == null) throw new Exception("no se pudo abrir la foto");
        dir.mkdirs();
        // primero en otro archivo: si se llena la tablet o se va la luz, no queda una miniatura a medias para siempre
        File parte = File.createTempFile("mini", ".parte", dir);
        boolean bien = false;
        try {
            FileOutputStream out = new FileOutputStream(parte);
            try {
                bien = b.compress(android.graphics.Bitmap.CompressFormat.JPEG, 82, out);
                out.getFD().sync();
            } finally {
                out.close();
            }
            bien = bien && parte.renameTo(f);
        } finally {
            if (!bien) parte.delete();
            b.recycle();
        }
        if (!bien) throw new Exception("no se pudo guardar la miniatura");
        limpiarFotos(dir, 200);
        return direccionDe(f);
    }

    /** La pantalla de la Kindle Fire HD 7" mide 1280 x 800: más grande no se ve mejor, solo gasta memoria. */
    private static final int LADO_LARGO = 1280, LADO_CORTO = 800;

    /** Cuánto achicar al abrir (potencia de 2), sin quedar por debajo de la pantalla. */
    private static int muestreo(int w, int h) {
        int n = 1;
        if (w <= 0 || h <= 0) return n;
        int largo = Math.max(w, h), corto = Math.min(w, h);
        while (largo / (n * 2) >= LADO_LARGO && corto / (n * 2) >= LADO_CORTO) n *= 2;
        return n;
    }

    /** Las fotos van a color; se ajustan a la medida de la pantalla para que la tablet vieja no se quede sin memoria. */
    private static android.graphics.Bitmap reducir(android.graphics.Bitmap src) {
        int w = src.getWidth(), h = src.getHeight();
        float k = Math.min((float) LADO_LARGO / Math.max(w, h), (float) LADO_CORTO / Math.min(w, h));
        if (k >= 1f) return src;
        return android.graphics.Bitmap.createScaledBitmap(src, Math.round(w * k), Math.round(h * k), true);
    }

    private static android.graphics.Bitmap aTinta(android.graphics.Bitmap src) {
        int w = src.getWidth(), h = src.getHeight();
        if (w > 1024 || h > 1024) {
            float k = 1024f / Math.max(w, h);
            src = android.graphics.Bitmap.createScaledBitmap(src, Math.round(w * k), Math.round(h * k), true);
            w = src.getWidth(); h = src.getHeight();
        }
        int[] px = new int[w * h];
        src.getPixels(px, 0, w, 0, 0, w, h);
        float[] g = new float[w * h];
        for (int i = 0; i < px.length; i++) {
            int c = px[i];
            float y = 0.299f * ((c >> 16) & 255) + 0.587f * ((c >> 8) & 255) + 0.114f * (c & 255);
            g[i] = Math.min(255f, Math.max(0f, (y - 128f) * 1.12f + 128f));  // un poco más de contraste
        }
        final float paso = 255f / 15f;
        for (int yy = 0; yy < h; yy++) {
            for (int x = 0; x < w; x++) {
                int i = yy * w + x;
                float viejo = g[i];
                float nuevo = Math.round(viejo / paso) * paso;
                float err = viejo - nuevo;
                g[i] = nuevo;
                if (x + 1 < w) g[i + 1] += err * 7 / 16;
                if (yy + 1 < h) {
                    if (x > 0) g[i + w - 1] += err * 3 / 16;
                    g[i + w] += err * 5 / 16;
                    if (x + 1 < w) g[i + w + 1] += err * 1 / 16;
                }
            }
        }
        for (int i = 0; i < px.length; i++) {
            int v = Math.min(255, Math.max(0, Math.round(g[i])));
            // la "tinta" no es negro puro ni el papel blanco puro
            int t = 22 + (v * (236 - 22)) / 255;
            px[i] = 0xFF000000 | (t << 16) | (t << 8) | t;
        }
        android.graphics.Bitmap out = android.graphics.Bitmap.createBitmap(w, h, android.graphics.Bitmap.Config.ARGB_8888);
        out.setPixels(px, 0, w, 0, 0, w, h);
        return out;
    }

    private void limpiarFotos(File dir, int max) {
        File[] fs = dir.listFiles();
        if (fs == null || fs.length <= max) return;
        java.util.Arrays.sort(fs, new java.util.Comparator<File>() {
            public int compare(File a, File b) { return Long.valueOf(a.lastModified()).compareTo(b.lastModified()); }
        });
        for (int i = 0; i < fs.length - max; i++) fs[i].delete();
    }

    /** Las fotos en grises de la versión de tinta ya no se usan: se borran una vez. */
    private void borrarFotosViejas() {
        File viejas = new File(getFilesDir(), "fotos");
        File[] fs = viejas.listFiles();
        if (fs != null) for (File f : fs) f.delete();
        viejas.delete();
    }

    private void ocultarBarras() {
        web.setSystemUiVisibility(View.SYSTEM_UI_FLAG_LOW_PROFILE);
    }

    @Override
    protected void onResume() {
        super.onResume();
        alFrente = true;
        wifiDespierto(true);
        Guardia.volvio();
        ocultarBarras();
        if (luz != null) luz.abrir();
        actualizador.alVolver();
        ultimoLatido = System.currentTimeMillis();
        ui.removeCallbacks(vigilante);
        ui.postDelayed(vigilante, 60 * 1000);
        if (camara == null) camara = new Camara(new Camara.Aviso() {
            public void camara(final String tipo, final String valor) {
                ui.post(new Runnable() {
                    public void run() {
                        // un gesto de la mano solo vale en el momento: después podría callar una alarma o cerrar otra cosa
                        if ("mano".equals(tipo) && cola.enEspera(reloj())) return;
                        cola.ultimo("camara " + tipo, "window.camara&&camara(" + JSONObject.quote(tipo) + ","
                                + JSONObject.quote(valor) + ")", reloj());
                    }
                });
            }
        });
        if (quiereCamara) camara.abrir();
    }

    @Override
    protected void onPause() {
        alFrente = false;
        wifiDespierto(false);
        terminarDeEscribir();
        ui.removeCallbacks(vigilante);
        if (camara != null) camara.cerrar();   // la cámara se suelta siempre que la app no está al frente
        if (luz != null) luz.cerrar();
        pararMusica();
        super.onPause();
    }

    /** Wi-Fi sin ahorro de energía mientras el panel está a la vista (la tablet vive enchufada). */
    private void wifiDespierto(boolean si) {
        try {
            if (wifiDespierto == null) {
                wifiDespierto = ((android.net.wifi.WifiManager) getApplicationContext().getSystemService(WIFI_SERVICE))
                        .createWifiLock(android.net.wifi.WifiManager.WIFI_MODE_FULL_HIGH_PERF, "panel");
                wifiDespierto.setReferenceCounted(false);
            }
            if (si) wifiDespierto.acquire(); else wifiDespierto.release();
        } catch (Throwable t) { }   // el panel sigue igual, solo con el Wi-Fi de antes
    }

    /** Para el sonido de la fiesta y deja el volumen como estaba. */
    private void pararMusica() {
        ui.removeCallbacks(cortarMusica);
        if (musica != null) {
            try { musica.stop(); } catch (Throwable t) { }
            musica.release();
            musica = null;
        }
        if (volumenAntes >= 0) {
            try {
                ((android.media.AudioManager) getSystemService(AUDIO_SERVICE))
                        .setStreamVolume(android.media.AudioManager.STREAM_MUSIC, volumenAntes, 0);
            } catch (Throwable t) { }
            volumenAntes = -1;
        }
    }

    @Override
    protected void onDestroy() {
        if (lazaro != null) lazaro.parar();
        pararMusica();
        cola.olvidar();
        ui.removeCallbacks(vencerCola);
        ui.removeCallbacks(vigilante);
        hilos.shutdownNow();
        fotos.shutdownNow();
        ordenes.shutdownNow();
        descargas.shutdownNow();
        if (alarma != null) { try { alarma.stop(); } catch (Throwable t) { } alarma = null; }
        if (web != null) { web.destroy(); web = null; }
        super.onDestroy();
    }

    /** Si la app se cae por un error, se vuelve a abrir sola a los pocos segundos. */
    private void reabrirSiFalla() {
        final Thread.UncaughtExceptionHandler antes = Thread.getDefaultUncaughtExceptionHandler();
        if (antes instanceof Reabrir) return;
        Thread.setDefaultUncaughtExceptionHandler(new Reabrir(getApplicationContext(), antes));
    }

    private static final class Reabrir implements Thread.UncaughtExceptionHandler {
        private final android.content.Context c;
        private final Thread.UncaughtExceptionHandler antes;
        Reabrir(android.content.Context c, Thread.UncaughtExceptionHandler antes) { this.c = c; this.antes = antes; }
        public void uncaughtException(Thread t, Throwable e) {
            try {
                android.content.Intent i = new android.content.Intent(c, MainActivity.class);
                i.addFlags(android.content.Intent.FLAG_ACTIVITY_NEW_TASK);
                android.app.PendingIntent pi = android.app.PendingIntent.getActivity(c, 0, i,
                        android.app.PendingIntent.FLAG_CANCEL_CURRENT);
                ((android.app.AlarmManager) c.getSystemService(android.content.Context.ALARM_SERVICE))
                        .set(android.app.AlarmManager.RTC, System.currentTimeMillis() + 4000, pi);
            } catch (Throwable ignorar) { }
            if (antes != null) antes.uncaughtException(t, e);
            else System.exit(2);
        }
    }

    @Override
    public void onWindowFocusChanged(boolean foco) {
        super.onWindowFocusChanged(foco);
        if (foco) { ocultarBarras(); return; }
        // alguien bajó la barra de avisos o abrió las apps recientes: con el bloqueo prendido se cierran
        if (alFrente && Guardia.bloqueado(this))
            sendBroadcast(new android.content.Intent(android.content.Intent.ACTION_CLOSE_SYSTEM_DIALOGS));
    }

    @Override
    public void onBackPressed() {
        terminarDeEscribir();
        cola.respuesta("window.atras&&atras()", reloj());
    }
}
