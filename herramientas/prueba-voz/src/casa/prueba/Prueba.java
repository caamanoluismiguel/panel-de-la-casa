package casa.prueba;

import android.app.Activity;
import android.bluetooth.BluetoothAdapter;
import android.content.Intent;
import android.content.IntentFilter;
import android.content.pm.PackageManager;
import android.content.pm.ResolveInfo;
import android.graphics.Color;
import android.media.AudioFormat;
import android.media.AudioManager;
import android.media.AudioRecord;
import android.media.AudioTrack;
import android.media.MediaRecorder;
import android.media.ToneGenerator;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.view.View;
import android.view.WindowManager;
import android.widget.Button;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.BufferedReader;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileReader;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.CountDownLatch;
import java.util.concurrent.TimeUnit;

/** Mide en la Kindle real qué sirve para un asistente de voz. Manda los resultados al Mac. */
public class Prueba extends Activity {
    static final String MAC = BuildConfig.URL_MAC;
    static final int HZ = 16000;
    static final String FRASE = "Agrega leche y pan a las tareas de mañana";

    final JSONObject res = new JSONObject();
    Handler ui;
    TextView log;
    ScrollView sv;
    volatile boolean ocupado;
    double piso = -50;
    TextToSpeech tts;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        ui = new Handler();
        LinearLayout raiz = new LinearLayout(this);
        raiz.setOrientation(LinearLayout.HORIZONTAL);
        raiz.setBackgroundColor(Color.rgb(250, 250, 247));
        LinearLayout botones = new LinearLayout(this);
        botones.setOrientation(LinearLayout.VERTICAL);
        botones.setPadding(16, 16, 16, 16);
        boton(botones, "1. Pruebas automáticas", new Runnable() { public void run() { automaticas(); } });
        boton(botones, "2. Silencio (no hables, 4 s)", new Runnable() { public void run() { silencio(); } });
        boton(botones, "3. Habla a 1 metro", new Runnable() { public void run() { cicloVoz("1m"); } });
        boton(botones, "4. Habla a 3 metros", new Runnable() { public void run() { cicloVoz("3m"); } });
        boton(botones, "5. Con TV o ruido", new Runnable() { public void run() { cicloVoz("ruido"); } });
        boton(botones, "6. Calor y CPU (2 min)", new Runnable() { public void run() { calor(); } });
        sv = new ScrollView(this);
        log = new TextView(this);
        log.setTextColor(Color.rgb(30, 30, 30));
        log.setTextSize(15);
        log.setPadding(16, 16, 16, 16);
        sv.addView(log);
        raiz.addView(botones, new LinearLayout.LayoutParams(0, -1, 2));
        raiz.addView(sv, new LinearLayout.LayoutParams(0, -1, 3));
        setContentView(raiz);
        p("Prueba de voz. Mac: " + MAC);
        p("Haz los pasos en orden. Cada resultado se manda solo al Mac.");
    }

    void boton(LinearLayout l, String texto, final Runnable r) {
        Button b = new Button(this);
        b.setText(texto);
        b.setTextSize(17);
        b.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { enHilo(r); }
        });
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, 0, 1);
        lp.setMargins(0, 6, 0, 6);
        l.addView(b, lp);
    }

    void p(final String s) {
        ui.post(new Runnable() {
            public void run() {
                log.append(s + "\n");
                sv.post(new Runnable() { public void run() { sv.fullScroll(View.FOCUS_DOWN); } });
            }
        });
    }

    void put(String k, Object v) {
        synchronized (res) { try { res.put(k, v); } catch (Exception e) { } }
    }

    void enHilo(final Runnable r) {
        if (ocupado) { p("Espera, hay una prueba en curso."); return; }
        ocupado = true;
        new Thread() {
            public void run() {
                try { r.run(); } catch (Throwable t) { p("ERROR: " + t); put("error_" + System.currentTimeMillis(), String.valueOf(t)); }
                enviar();
                ocupado = false;
            }
        }.start();
    }

    // ---------- 1. Automáticas ----------
    void automaticas() {
        p("\n== Equipo ==");
        JSONObject e = new JSONObject();
        try {
            e.put("modelo", Build.MANUFACTURER + " " + Build.MODEL);
            e.put("android", Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")");
            e.put("sistema", Build.DISPLAY);
            e.put("nucleos", Runtime.getRuntime().availableProcessors());
            e.put("mhz_max", leer("/sys/devices/system/cpu/cpu0/cpufreq/cpuinfo_max_freq"));
            e.put("cpu", lineas("/proc/cpuinfo", "Processor|Features|Hardware|CPU part"));
            e.put("memoria", lineas("/proc/meminfo", "MemTotal|MemFree|Cached"));
            PackageManager pm = getPackageManager();
            e.put("tiene_microfono", pm.hasSystemFeature("android.hardware.microphone"));
            e.put("tiene_bluetooth", pm.hasSystemFeature("android.hardware.bluetooth"));
            e.put("usb_host_otg", pm.hasSystemFeature("android.hardware.usb.host"));
            BluetoothAdapter bt = BluetoothAdapter.getDefaultAdapter();
            e.put("bluetooth", bt == null ? "no" : (bt.isEnabled() ? "encendido" : "apagado"));
            e.put("reconocedor_android", SpeechRecognizer.isRecognitionAvailable(this));
            JSONArray motores = new JSONArray();
            for (ResolveInfo ri : pm.queryIntentServices(new Intent("android.intent.action.TTS_SERVICE"), 0))
                motores.put(ri.serviceInfo.packageName);
            e.put("motores_voz", motores);
            e.put("temperaturas", temperaturas());
        } catch (Exception ex) { p("info: " + ex); }
        put("equipo", e);
        p(e.toString().replace(",\"", ",\n\""));

        p("\n== Micrófono: fuentes disponibles ==");
        JSONObject f = new JSONObject();
        int[] fuentes = {MediaRecorder.AudioSource.MIC, MediaRecorder.AudioSource.VOICE_RECOGNITION, MediaRecorder.AudioSource.VOICE_COMMUNICATION};
        String[] nombres = {"MIC", "VOICE_RECOGNITION", "VOICE_COMMUNICATION"};
        int[] tasas = {16000, 44100};
        for (int i = 0; i < fuentes.length; i++) for (int hz : tasas) {
            String k = nombres[i] + "@" + hz;
            int min = AudioRecord.getMinBufferSize(hz, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
            String r;
            if (min <= 0) r = "no soportado";
            else {
                AudioRecord ar = null;
                try {
                    ar = new AudioRecord(fuentes[i], hz, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT, Math.max(min, 8192));
                    r = ar.getState() == AudioRecord.STATE_INITIALIZED ? "ok, búfer " + min : "falla al abrir";
                } catch (Exception ex) { r = "error " + ex.getMessage(); }
                if (ar != null) ar.release();
            }
            try { f.put(k, r); } catch (Exception ex) { }
            p(k + ": " + r);
        }
        put("fuentes_micro", f);

        p("\n== Voz de la tablet (TTS) ==");
        probarTts();

        p("\n== CPU: extraer rasgos de voz (lo que hace una palabra de activación) ==");
        long t = System.nanoTime();
        int tramas = mfccBench(10);
        double s = (System.nanoTime() - t) / 1e9;
        double pct = s / 10.0 * 100;
        put("cpu_mfcc_java", "10 s de audio en " + fmt(s) + " s = " + fmt(pct) + "% de un núcleo (" + tramas + " tramas)");
        p("10 s de audio procesados en " + fmt(s) + " s → " + fmt(pct) + "% de un núcleo");

        p("\n== Red hasta el Mac ==");
        List<Double> ms = new ArrayList<Double>();
        for (int i = 0; i < 10; i++) {
            long a = System.nanoTime();
            try { http("GET", "eco", null); ms.add((System.nanoTime() - a) / 1e6); } catch (Exception ex) { p("eco: " + ex); break; }
        }
        if (!ms.isEmpty()) {
            double[] v = new double[ms.size()];
            for (int i = 0; i < v.length; i++) v[i] = ms.get(i);
            Arrays.sort(v);
            put("red_mac_ms", "mín " + fmt(v[0]) + ", mediana " + fmt(v[v.length / 2]) + ", máx " + fmt(v[v.length - 1]));
            p("Ida y vuelta: mín " + fmt(v[0]) + " ms, mediana " + fmt(v[v.length / 2]) + " ms");
        }
        p("\nListo el paso 1.");
    }

    void probarTts() {
        final CountDownLatch iniciado = new CountDownLatch(1);
        final int[] estado = {-99};
        ui.post(new Runnable() {
            public void run() {
                tts = new TextToSpeech(Prueba.this, new TextToSpeech.OnInitListener() {
                    public void onInit(int st) { estado[0] = st; iniciado.countDown(); }
                });
            }
        });
        try { iniciado.await(15, TimeUnit.SECONDS); } catch (InterruptedException e) { }
        JSONObject j = new JSONObject();
        try {
            j.put("inicio", estado[0] == TextToSpeech.SUCCESS ? "ok" : "falla (" + estado[0] + ")");
            if (estado[0] != TextToSpeech.SUCCESS) { put("tts", j); p("La tablet no inició ninguna voz."); return; }
            j.put("motor", tts.getDefaultEngine());
            Locale elegido = null;
            Locale[] ls = {new Locale("es", "MX"), new Locale("es", "US"), new Locale("es", "ES"), new Locale("es")};
            for (Locale l : ls) {
                int a = tts.isLanguageAvailable(l);
                j.put("idioma_" + l, a >= 0 ? "sí (" + a + ")" : "no (" + a + ")");
                if (a >= 0 && elegido == null) elegido = l;
            }
            if (elegido == null) { j.put("español", "no hay"); put("tts", j); p(j.toString()); return; }
            tts.setLanguage(elegido);
            final CountDownLatch empezo = new CountDownLatch(1), termino = new CountDownLatch(1);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                public void onStart(String id) { empezo.countDown(); }
                public void onDone(String id) { termino.countDown(); }
                public void onError(String id) { empezo.countDown(); termino.countDown(); }
            });
            HashMap<String, String> pr = new HashMap<String, String>();
            pr.put(TextToSpeech.Engine.KEY_PARAM_UTTERANCE_ID, "x");
            long t = System.nanoTime();
            tts.speak("Listo, agregué leche y pan a las tareas de mañana.", TextToSpeech.QUEUE_FLUSH, pr);
            boolean ok = empezo.await(10, TimeUnit.SECONDS);
            j.put("ms_hasta_sonar", ok ? Math.round((System.nanoTime() - t) / 1e6) : -1);
            termino.await(15, TimeUnit.SECONDS);
            j.put("ms_total", Math.round((System.nanoTime() - t) / 1e6));
            j.put("idioma_usado", elegido.toString());
        } catch (Exception ex) { try { j.put("error", ex.toString()); } catch (Exception e2) { } }
        put("tts", j);
        p(j.toString().replace(",\"", ",\n\""));
        p("¿Se oyó la frase? ¿Suena natural? Anótalo para Claude.");
    }

    // ---------- 2. Silencio ----------
    void silencio() {
        p("\n== Silencio: no hables por 4 s ==");
        beep();
        Grabacion g = grabar(4000, false);
        piso = g.p10;
        put("silencio", g.json());
        p("Ruido de fondo: " + fmt(g.p10) + " dBFS (más negativo = más silencioso). Fuente: " + g.fuente);
    }

    // ---------- 3-5. Ciclo de voz completo ----------
    void cicloVoz(String donde) {
        p("\n== Voz " + donde + " ==");
        p("Después del pitido di: \"" + FRASE + "\"");
        sleep(600);
        beep();
        Grabacion g = grabar(8000, true);
        JSONObject j = g.json();
        long t0 = g.finVoz;
        if (!g.hubo) { p("No oí voz. Habla más fuerte o más cerca."); put("voz_" + donde, j); return; }
        p("Oí " + fmt(g.durVoz / 1000.0) + " s de voz. Señal/ruido: " + fmt(g.p90 - g.p10) + " dB");
        try {
            byte[] pcm = g.bytes();
            JSONObject a = new JSONObject(new String(http("POST", "stt?modelo=base", pcm), "UTF-8"));
            long t1 = System.nanoTime();
            String texto = a.optString("texto");
            p("Whisper base: \"" + texto + "\" (" + a.optLong("ms") + " ms en el Mac)");
            byte[] voz = http("POST", "hablar", ("Listo, entendí: " + texto).getBytes("UTF-8"));
            long t2 = System.nanoTime();
            AudioTrack at = new AudioTrack(AudioManager.STREAM_MUSIC, HZ, AudioFormat.CHANNEL_OUT_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, Math.max(voz.length, 4096), AudioTrack.MODE_STATIC);
            at.write(voz, 0, voz.length);
            at.play();
            long t3 = System.nanoTime();
            j.put("texto_base", texto);
            j.put("ms_mac_whisper_base", a.optLong("ms"));
            j.put("ms_subir_y_transcribir", Math.round((t1 - t0) / 1e6));
            j.put("ms_voz_mac", Math.round((t2 - t1) / 1e6));
            j.put("ms_reproducir", Math.round((t3 - t2) / 1e6));
            j.put("ms_TOTAL_fin_de_hablar_a_respuesta", Math.round((t3 - t0) / 1e6));
            p("TOTAL desde que dejaste de hablar hasta oír la respuesta: " + Math.round((t3 - t0) / 1e6) + " ms");
            p("  (incluye 600 ms de espera de silencio: " + Math.round((t0 - g.ultimaVoz) / 1e6) + " ms)");
            sleep(voz.length / 32 + 300);
            at.release();
            JSONObject m = new JSONObject(new String(http("POST", "stt?modelo=medium", pcm), "UTF-8"));
            j.put("texto_medium", m.optString("texto"));
            j.put("ms_mac_whisper_medium", m.optLong("ms"));
            p("Whisper medium (más preciso): \"" + m.optString("texto") + "\" (" + m.optLong("ms") + " ms)");
        } catch (Exception ex) { p("ciclo: " + ex); try { j.put("error", ex.toString()); } catch (Exception e) { } }
        put("voz_" + donde, j);
    }

    // ---------- 6. Calor ----------
    void calor() {
        p("\n== Calor y CPU: 2 minutos escuchando y procesando como una palabra de activación ==");
        JSONObject j = new JSONObject();
        try {
            j.put("temp_antes", temperaturas());
            j.put("bateria_antes", bateria());
            long cpu0 = android.os.Process.getElapsedCpuTime(), t0 = System.currentTimeMillis();
            AudioRecord ar = abrir();
            short[] buf = new short[320];
            float[] acum = new float[HZ];
            int n = 0;
            ar.startRecording();
            while (System.currentTimeMillis() - t0 < 120000) {
                int r = ar.read(buf, 0, buf.length);
                for (int i = 0; i < r && n < acum.length; i++) acum[n++] = buf[i] / 32768f;
                if (n >= 400) { mfccTramas(acum, n); System.arraycopy(acum, n - 240, acum, 0, 240); n = 240; }
                if ((System.currentTimeMillis() - t0) % 30000 < 25) p("… " + (System.currentTimeMillis() - t0) / 1000 + " s");
            }
            ar.stop(); ar.release();
            long cpu = android.os.Process.getElapsedCpuTime() - cpu0, dur = System.currentTimeMillis() - t0;
            j.put("pct_un_nucleo", fmt(cpu * 100.0 / dur));
            j.put("temp_despues", temperaturas());
            j.put("bateria_despues", bateria());
            p("Uso de CPU: " + fmt(cpu * 100.0 / dur) + "% de un núcleo");
        } catch (Exception ex) { p("calor: " + ex); }
        put("calor", j);
        p(j.toString().replace(",\"", ",\n\""));
    }

    // ---------- Grabación ----------
    class Grabacion {
        short[] s; int n; String fuente; boolean hubo; long finVoz, ultimaVoz, durVoz;
        double p10, p90, pico; int recortes;
        byte[] bytes() {
            byte[] b = new byte[n * 2];
            for (int i = 0; i < n; i++) { b[2 * i] = (byte) s[i]; b[2 * i + 1] = (byte) (s[i] >> 8); }
            return b;
        }
        JSONObject json() {
            JSONObject j = new JSONObject();
            try {
                j.put("fuente", fuente); j.put("segundos", fmt(n / (double) HZ));
                j.put("ruido_p10_dBFS", fmt(p10)); j.put("voz_p90_dBFS", fmt(p90));
                j.put("pico_dBFS", fmt(pico)); j.put("snr_dB", fmt(p90 - p10)); j.put("muestras_saturadas", recortes);
                j.put("hubo_voz", hubo); j.put("ms_voz", durVoz);
            } catch (Exception e) { }
            return j;
        }
    }

    String fuenteUsada = "VOICE_RECOGNITION";

    AudioRecord abrir() {
        int min = AudioRecord.getMinBufferSize(HZ, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT);
        AudioRecord ar = new AudioRecord(MediaRecorder.AudioSource.VOICE_RECOGNITION, HZ, AudioFormat.CHANNEL_IN_MONO,
                AudioFormat.ENCODING_PCM_16BIT, Math.max(min * 2, 8192));
        fuenteUsada = "VOICE_RECOGNITION";
        if (ar.getState() != AudioRecord.STATE_INITIALIZED) {
            ar.release();
            ar = new AudioRecord(MediaRecorder.AudioSource.MIC, HZ, AudioFormat.CHANNEL_IN_MONO,
                    AudioFormat.ENCODING_PCM_16BIT, Math.max(min * 2, 8192));
            fuenteUsada = "MIC";
        }
        return ar;
    }

    /** Graba hasta maxMs. Con vad, corta 600 ms después de que dejas de hablar. */
    Grabacion grabar(int maxMs, boolean vad) {
        Grabacion g = new Grabacion();
        g.s = new short[HZ * maxMs / 1000];
        AudioRecord ar = abrir();
        g.fuente = fuenteUsada;
        short[] buf = new short[320]; // 20 ms
        List<Double> niveles = new ArrayList<Double>();
        int silencioTras = 0;
        long inicioVoz = 0;
        ar.startRecording();
        while (g.n + buf.length <= g.s.length) {
            int r = ar.read(buf, 0, buf.length);
            if (r <= 0) continue;
            double suma = 0;
            for (int i = 0; i < r; i++) {
                g.s[g.n++] = buf[i];
                suma += (double) buf[i] * buf[i];
                if (Math.abs(buf[i]) > 32000) g.recortes++;
            }
            double db = 10 * Math.log10(suma / r / (32768.0 * 32768.0) + 1e-12);
            niveles.add(db);
            if (db > g.pico) g.pico = db;
            if (g.n < HZ / 5) continue; // ignora el pitido y los primeros 200 ms
            if (db > piso + 12) {
                if (!g.hubo) inicioVoz = System.nanoTime();
                g.hubo = true; silencioTras = 0; g.ultimaVoz = System.nanoTime();
            } else if (g.hubo) {
                silencioTras++;
                if (vad && silencioTras >= 30) break; // 600 ms de silencio
            }
        }
        g.finVoz = System.nanoTime();
        ar.stop(); ar.release();
        if (g.hubo) g.durVoz = (g.ultimaVoz - inicioVoz) / 1000000;
        double[] v = new double[niveles.size()];
        for (int i = 0; i < v.length; i++) v[i] = niveles.get(i);
        Arrays.sort(v);
        g.p10 = v.length > 0 ? v[v.length / 10] : -99;
        g.p90 = v.length > 0 ? v[v.length * 9 / 10] : -99;
        if (g.pico == 0) g.pico = v.length > 0 ? v[v.length - 1] : -99;
        return g;
    }

    // ---------- Carga de CPU tipo palabra de activación (MFCC en Java) ----------
    int mfccBench(int segundos) {
        float[] a = new float[HZ * segundos];
        for (int i = 0; i < a.length; i++) a[i] = (float) (Math.sin(i * 0.07) * 0.3 + Math.random() * 0.05);
        return mfccTramas(a, a.length);
    }

    final float[] re = new float[512], im = new float[512], ventana = hamming(400);
    final float[] bandas = new float[40], cep = new float[13];

    int mfccTramas(float[] a, int n) {
        int tramas = 0;
        for (int ini = 0; ini + 400 <= n; ini += 160) {
            for (int i = 0; i < 512; i++) { re[i] = i < 400 ? a[ini + i] * ventana[i] : 0; im[i] = 0; }
            fft(re, im);
            Arrays.fill(bandas, 0);
            for (int k = 1; k < 256; k++) bandas[Math.min(39, (int) (40 * Math.log1p(k / 8.0) / Math.log1p(32)))] += re[k] * re[k] + im[k] * im[k];
            for (int c = 0; c < 13; c++) {
                float s = 0;
                for (int b = 0; b < 40; b++) s += Math.log(bandas[b] + 1e-9) * Math.cos(Math.PI * c * (b + 0.5) / 40);
                cep[c] = s;
            }
            tramas++;
        }
        return tramas;
    }

    static float[] hamming(int n) {
        float[] w = new float[n];
        for (int i = 0; i < n; i++) w[i] = (float) (0.54 - 0.46 * Math.cos(2 * Math.PI * i / (n - 1)));
        return w;
    }

    static void fft(float[] x, float[] y) {
        int n = x.length;
        for (int i = 1, j = 0; i < n; i++) {
            int bit = n >> 1;
            for (; (j & bit) != 0; bit >>= 1) j ^= bit;
            j ^= bit;
            if (i < j) { float t = x[i]; x[i] = x[j]; x[j] = t; t = y[i]; y[i] = y[j]; y[j] = t; }
        }
        for (int len = 2; len <= n; len <<= 1) {
            double ang = -2 * Math.PI / len;
            float wr = (float) Math.cos(ang), wi = (float) Math.sin(ang);
            for (int i = 0; i < n; i += len) {
                float cr = 1, ci = 0;
                for (int k = 0; k < len / 2; k++) {
                    int a = i + k, b = a + len / 2;
                    float tr = x[b] * cr - y[b] * ci, ti = x[b] * ci + y[b] * cr;
                    x[b] = x[a] - tr; y[b] = y[a] - ti; x[a] += tr; y[a] += ti;
                    float nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr;
                }
            }
        }
    }

    // ---------- Utilidades ----------
    void beep() {
        try { ToneGenerator tg = new ToneGenerator(AudioManager.STREAM_MUSIC, 80); tg.startTone(ToneGenerator.TONE_PROP_BEEP, 150); sleep(250); tg.release(); } catch (Exception e) { }
    }

    void sleep(long ms) { try { Thread.sleep(ms); } catch (InterruptedException e) { } }

    static String fmt(double d) { return String.format(Locale.US, "%.1f", d); }

    static String leer(String ruta) {
        try { BufferedReader r = new BufferedReader(new FileReader(ruta)); String s = r.readLine(); r.close(); return s == null ? "" : s.trim(); }
        catch (Exception e) { return "?"; }
    }

    static String lineas(String ruta, String patron) {
        StringBuilder sb = new StringBuilder();
        try {
            BufferedReader r = new BufferedReader(new FileReader(ruta));
            String s;
            while ((s = r.readLine()) != null) if (s.split(":")[0].trim().matches(patron) && sb.indexOf(s.trim()) < 0) sb.append(s.trim()).append("; ");
            r.close();
        } catch (Exception e) { }
        return sb.toString();
    }

    static String temperaturas() {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < 10; i++) {
            String t = leer("/sys/class/thermal/thermal_zone" + i + "/temp");
            if (!"?".equals(t)) sb.append(leer("/sys/class/thermal/thermal_zone" + i + "/type")).append("=").append(t).append(" ");
        }
        File h = new File("/sys/class/hwmon");
        String[] hs = h.list();
        if (hs != null) for (String x : hs) { String t = leer("/sys/class/hwmon/" + x + "/device/temp1_input"); if (!"?".equals(t)) sb.append(x).append("=").append(t).append(" "); }
        return sb.toString().trim();
    }

    String bateria() {
        Intent b = registerReceiver(null, new IntentFilter(Intent.ACTION_BATTERY_CHANGED));
        if (b == null) return "?";
        return b.getIntExtra("level", -1) + "%, " + (b.getIntExtra("temperature", 0) / 10.0) + " °C";
    }

    byte[] http(String metodo, String ruta, byte[] cuerpo) throws Exception {
        HttpURLConnection c = (HttpURLConnection) new URL(MAC + ruta).openConnection();
        c.setConnectTimeout(5000);
        c.setReadTimeout(120000);
        c.setRequestMethod(metodo);
        if (cuerpo != null) {
            c.setDoOutput(true);
            c.setFixedLengthStreamingMode(cuerpo.length);
            c.setRequestProperty("Content-Type", "application/octet-stream");
            OutputStream o = c.getOutputStream(); o.write(cuerpo); o.close();
        }
        InputStream in = c.getInputStream();
        ByteArrayOutputStream bo = new ByteArrayOutputStream();
        byte[] b = new byte[8192];
        int r;
        while ((r = in.read(b)) > 0) bo.write(b, 0, r);
        in.close();
        c.disconnect();
        return bo.toByteArray();
    }

    void enviar() {
        try {
            byte[] j;
            synchronized (res) { j = res.toString(2).getBytes("UTF-8"); }
            http("POST", "resultado", j);
            p("(resultados enviados al Mac)");
        } catch (Exception e) { p("No pude mandar al Mac: " + e.getMessage()); }
    }

    @Override
    protected void onDestroy() {
        if (tts != null) tts.shutdown();
        super.onDestroy();
    }
}
