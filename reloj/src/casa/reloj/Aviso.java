package casa.reloj;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.ColorDrawable;
import android.graphics.drawable.Drawable;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.StateListDrawable;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.provider.Settings;
import android.speech.RecognizerIntent;
import android.text.Editable;
import android.text.TextUtils;
import android.text.TextWatcher;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.window.OnBackInvokedCallback;
import android.window.OnBackInvokedDispatcher;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONArray;
import org.json.JSONObject;

import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.HashSet;
import java.util.List;
import java.util.Locale;
import java.util.Set;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * El panel de la casa en el reloj, con el mismo diseño que la tablet de noche:
 * avisos (dictado, teclado o frase rápida), mensajes de la familia (leer, responder, escribir) y las tareas de hoy.
 * Habla directo con el script de Google, sin el Mac. Deslizar a la derecha o atrás la cierran.
 * Todo lo que se dicta o se escribe pasa primero por la Cola, así que no se pierde si algo falla o la app se cierra.
 */
public class Aviso extends Activity {
    static final String[] RAPIDOS = {"Ya voy llegando", "Ya llegué", "Bajen a comer", "Llámame cuando puedas", "Voy en camino, 15 minutos"};
    static final String[] TOQUES = {"Te mando un abrazo", "Pensando en ti", "Te quiero mucho"};
    static final String[] RESPUESTAS = {"Ya vamos", "Llámame", "Sí, dale", "Ahora no", "Te quiero mucho"};
    static final int DICTAR = 1, PERMISO_AL_ABRIR = 7, PERMISO_TOCADO = 8;
    static final int A_LA_VISTA = 3, TAREAS_CORTAS = 5;
    // los colores del panel: tarjetas de la noche, grises y el color de cada persona
    static final int TARJETA = 0xFF1C1C1E, TARJETA2 = 0xFF2C2C2E, GRIS = 0xFF9C9CA4, GRIS2 = 0xFF636366,
            BORDE = 0xFF48484A, VERDE = 0xFF10A37F, ROJO = 0xFFFF453A;
    static final int[] PERSONA = {0xFF0A6CFF, 0xFFE5336D, 0xFFAF52DE, 0xFFF07B00};

    final Handler ui = new Handler();
    /** Datos y tareas van en fila, para que una respuesta vieja no pise a una nueva. */
    final ExecutorService fila = Executors.newSingleThreadExecutor();
    static volatile boolean visible;
    Typeface sans, sansFuerte, sansNegra, serif;
    int acento;
    FrameLayout raiz;
    ScrollView lista;
    LinearLayout capa, tareasCaja, todasCaja, pendientesCaja, charlaCaja;
    Runnable alCerrar;       // guarda el borrador de la capa abierta
    final Runnable guardarBorrador = () -> { if (alCerrar != null) alCerrar.run(); };
    TextView faltan;
    JSONObject datos;
    boolean sinConexion;
    Cola cola;
    Cola.Item dictando;
    final Marcas marcas = new Marcas();
    final Set<String> tachadasAhora = new HashSet<>();

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        cola = Google.cola(this);
        if (b != null && b.getString("dictando") != null) dictando = Cola.Item.de(b.getString("dictando"));
        sans = fuente("InstrumentSans-400.ttf");
        sansFuerte = fuente("InstrumentSans-600.ttf");
        sansNegra = fuente("InstrumentSans-700.ttf");
        serif = fuente("InstrumentSerif-Regular.ttf");
        acento = acentoDelMomento();

        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.BLACK);
        lista = desplazable();
        LinearLayout l = columna();
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        int lado = Math.round(getResources().getDisplayMetrics().widthPixels * 0.11f);
        l.setPadding(lado, dp(12), lado, dp(60));

        // la hora grande, como en el panel
        TextView hora = texto(new SimpleDateFormat("HH:mm", Locale.US).format(new Date()), 30, acento, sansFuerte);
        hora.setLetterSpacing(-0.03f);
        l.addView(hora);

        // lo que necesita atención: notificaciones apagadas, lo que no salió y los mensajes sin responder
        pendientesCaja = columna();
        l.addView(pendientesCaja, new LinearLayout.LayoutParams(-1, -2));

        // avisos al panel
        Icono mic = new Icono(this, Icono.MIC, acento);
        mic.setContentDescription("Dictar un aviso");
        LinearLayout.LayoutParams lpm = new LinearLayout.LayoutParams(dp(74), dp(74));
        lpm.topMargin = dp(8);
        l.addView(mic, lpm);
        alTocar(mic, () -> dictar(Cola.Item.nuevo(Cola.AVISO, "", "")));
        TextView td = texto("Dictar un aviso", 16, Color.WHITE, sansFuerte);
        td.setPadding(0, dp(8), 0, 0);
        l.addView(td);
        l.addView(texto("Suena en el panel", 14, GRIS, sans));
        for (int i = 0; i < A_LA_VISTA; i++) l.addView(chipAviso(RAPIDOS[i]), margen(dp(i == 0 ? 12 : 6)));
        final LinearLayout mas = columna();
        final TextView verMas = chip("Más avisos", TARJETA2, Color.WHITE, true, null);
        alTocar(verMas, () -> {
            verMas.setVisibility(View.GONE);
            for (int i = A_LA_VISTA; i < RAPIDOS.length; i++) mas.addView(chipAviso(RAPIDOS[i]), margen(dp(6)));
            mas.addView(chip("Escribir un aviso", TARJETA2, Color.WHITE, true, () -> escribir(Cola.Item.nuevo(Cola.AVISO, "", ""))), margen(dp(6)));
        });
        l.addView(verMas, margen(dp(6)));
        l.addView(mas, new LinearLayout.LayoutParams(-1, -2));

        // mensajes a la otra persona
        charlaCaja = columna();
        l.addView(charlaCaja, new LinearLayout.LayoutParams(-1, -2));
        pintarCharla();

        // tareas de hoy: la misma tarjeta que en la tablet
        LinearLayout tarjeta = columna();
        tarjeta.setPadding(dp(14), dp(12), dp(12), dp(6));
        tarjeta.setBackground(redondo(TARJETA, 22));
        LinearLayout cab = new LinearLayout(this);
        cab.setGravity(Gravity.BOTTOM);
        TextView hoy = texto("Hoy", 20, Color.WHITE, sansNegra);
        hoy.setGravity(Gravity.START);
        cab.addView(hoy);
        faltan = texto("", 14, GRIS, sansFuerte);
        faltan.setPadding(dp(8), 0, 0, dp(2));
        cab.addView(faltan);
        tarjeta.addView(cab);
        tareasCaja = columna();
        tarjeta.addView(tareasCaja);
        tareasCaja.addView(renglon("Cargando…"));
        tarjeta.addView(enlace("+ Agregar tarea", () -> dictar(Cola.Item.nuevo(Cola.TAREA, "", ""))));
        LinearLayout.LayoutParams lpt = new LinearLayout.LayoutParams(-1, -2);
        lpt.topMargin = dp(16);
        l.addView(tarjeta, lpt);

        lista.addView(l);
        raiz.addView(lista);
        setContentView(raiz);

        Revisar.programar(this);
        if (b == null && !abrirDesde(getIntent()) && !tienePermiso())
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, PERMISO_AL_ABRIR);
    }

    @Override
    protected void onNewIntent(Intent i) {
        super.onNewIntent(i);
        setIntent(i);
        abrirDesde(i);
    }

    /** Se tocó una notificación: responder ese mensaje, o atender lo que no salió. */
    boolean abrirDesde(Intent i) {
        String carta = i.getStringExtra("carta"), pendiente = i.getStringExtra("cola");
        if (carta != null) {
            Bandeja.Carta c = Google.bandeja(this).buscar(carta);
            if (c == null || !c.familia) return false;
            conversar(c, c.de);
            return true;
        }
        Cola.Item it = pendiente == null ? null : cola.buscar(pendiente);
        if (it == null || Revisar.EN_VUELO.contains(it.id)) return false;
        atender(it);
        return true;
    }

    @Override
    protected void onSaveInstanceState(Bundle b) {
        super.onSaveInstanceState(b);
        if (dictando != null) b.putString("dictando", dictando.linea());
    }

    @Override
    protected void onResume() {
        super.onResume();
        visible = true;
        dictando = null;   // el resultado del dictado, si lo hubo, ya llegó
        if (capa == null) lista.requestFocus();  // el bisel desplaza la lista
        tachadasAhora.clear();
        cola.abandonados(Revisar.EN_VUELO);
        pintarPendientes();
        pedirDatos();
        final Context c = getApplicationContext();
        new Thread(() -> {
            try { Revisar.revisar(c, true); } catch (Throwable t) { /* la próxima vuelta */ }
            ui.post(this::pintarPendientes);
        }).start();
    }

    @Override
    protected void onPause() {
        visible = false;
        if (alCerrar != null) alCerrar.run();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        fila.shutdown();   // lo que ya está en fila termina
        super.onDestroy();
    }

    // ---------------------------------------------------------------- notificaciones apagadas
    boolean tienePermiso() { return checkSelfPermission("android.permission.POST_NOTIFICATIONS") == PackageManager.PERMISSION_GRANTED; }

    void prenderNotificaciones() {
        if (!tienePermiso()) requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, PERMISO_TOCADO);
        else abrirAjustes();
    }

    @Override
    public void onRequestPermissionsResult(int pedido, String[] permisos, int[] r) {
        super.onRequestPermissionsResult(pedido, permisos, r);
        // Android no vuelve a preguntar después de dos «no»: toca en los ajustes
        if (pedido == PERMISO_TOCADO && !tienePermiso()) abrirAjustes();
        pintarPendientes();
    }

    void abrirAjustes() {
        Intent[] van = {new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, getPackageName()),
                new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.fromParts("package", getPackageName(), null))};
        for (Intent i : van) try { startActivity(i); return; } catch (Exception e) { /* el siguiente */ }
        estado(2, "Hazlo en Ajustes", "Ajustes, Notificaciones, Panel. Toca para volver.");
    }

    // ---------------------------------------------------------------- diseño
    Typeface fuente(String f) {
        try { return Typeface.createFromAsset(getAssets(), "fuentes/" + f); } catch (Exception e) { return Typeface.DEFAULT; }
    }

    /** Mañana azul, tarde naranja, atardecer violeta, noche rojo suave: como el panel. */
    static int acentoDelMomento() {
        int h = Calendar.getInstance().get(Calendar.HOUR_OF_DAY);
        if (h >= 21 || h < 6) return 0xFFFF6961;
        if (h < 12) return 0xFF3D8BFF;
        if (h < 18) return 0xFFF07B00;
        return 0xFFA45EE5;
    }

    int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    GradientDrawable redondo(int color, int radio) {
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(radio));
        return g;
    }

    /** Cambia de color en el mismo instante en que se toca. */
    static Drawable alPresionar(Drawable normal, Drawable presionado) {
        StateListDrawable s = new StateListDrawable();
        s.addState(new int[]{android.R.attr.state_pressed}, presionado);
        s.addState(new int[]{}, normal);
        return s;
    }

    /** Todo lo que se toca responde con una vibración corta. */
    void alTocar(View v, final Runnable f) {
        v.setClickable(true);
        v.setDefaultFocusHighlightEnabled(false);   // el cuadro gris de Android alrededor de lo redondo
        v.setOnClickListener(x -> { vibrarMs(25); f.run(); });
    }

    /** Lista que muestra el toque de una vez, sin esperar a saber si es un desplazamiento. */
    ScrollView desplazable() {
        ScrollView s = new ScrollView(this) {
            @Override public boolean shouldDelayChildPressedState() { return false; }
        };
        s.setVerticalScrollBarEnabled(false);
        s.setFocusable(true);
        s.setFocusableInTouchMode(true);
        return s;
    }

    LinearLayout columna() {
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        return l;
    }

    TextView texto(String s, int sp, int color, Typeface tf) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setTypeface(tf);
        t.setGravity(Gravity.CENTER);
        t.setIncludeFontPadding(false);
        return t;
    }

    LinearLayout.LayoutParams margen(int arriba) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.WRAP_CONTENT);
        lp.topMargin = arriba;
        return lp;
    }

    TextView chip(String s, int fondo, int color, boolean centrado, Runnable f) {
        TextView t = texto(s, 15, color, centrado ? sansFuerte : sans);
        t.setGravity(Gravity.CENTER_VERTICAL | (centrado ? Gravity.CENTER_HORIZONTAL : Gravity.START));
        t.setPadding(dp(centrado ? 10 : 18), dp(6), dp(centrado ? 10 : 14), dp(6));
        t.setMinHeight(dp(50));
        t.setMaxLines(2);   // una frase cortada no se sabe qué dice
        t.setEllipsize(TextUtils.TruncateAt.END);
        t.setBackground(alPresionar(redondo(fondo, 25), redondo(fondo == acento ? GRIS2 : BORDE, 25)));
        if (f != null) alTocar(t, f);
        return t;
    }

    TextView chipAviso(final String s) {
        return chip(s, TARJETA, Color.WHITE, false, () -> enviar(conTexto(Cola.Item.nuevo(Cola.AVISO, "", ""), s)));
    }

    /** Tarjeta de dos renglones para lo que necesita atención. */
    View tarjetita(String titulo, String detalle, int color, Runnable f) {
        LinearLayout l = columna();
        l.setPadding(dp(16), dp(10), dp(14), dp(10));
        l.setMinimumHeight(dp(52));
        l.setGravity(Gravity.CENTER_VERTICAL);
        l.setBackground(alPresionar(redondo(TARJETA, 22), redondo(BORDE, 22)));
        TextView a = texto(titulo, 14, color, sansFuerte);
        a.setGravity(Gravity.START);
        l.addView(a);
        TextView b = texto(detalle, 15, Color.WHITE, sans);
        b.setGravity(Gravity.START);
        b.setPadding(0, dp(3), 0, 0);
        b.setMaxLines(4);
        b.setEllipsize(TextUtils.TruncateAt.END);
        l.addView(b);
        if (f != null) alTocar(l, f);
        return l;
    }

    TextView enlace(String s, Runnable f) {
        TextView t = texto(s, 15, acento, sansFuerte);
        t.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        t.setMinHeight(dp(48));
        t.setBackground(alPresionar(new ColorDrawable(Color.TRANSPARENT), redondo(TARJETA2, 12)));
        alTocar(t, f);
        return t;
    }

    // ---------------------------------------------------------------- lo que necesita atención
    void pintarPendientes() {
        pendientesCaja.removeAllViews();
        if (!Revisar.puedeAvisar(this))
            pendientesCaja.addView(tarjetita("Sin notificaciones", "El reloj no te avisa cuando te escriben. Toca para prenderlas.",
                    ROJO, this::prenderNotificaciones), separado(8));
        for (final Cola.Item it : cola.lista()) if (!Revisar.EN_VUELO.contains(it.id))
            pendientesCaja.addView(tarjetita(it.estado == Cola.Estado.DUDA ? "No sabemos si se envió" : "Sin enviar",
                    it.texto, ROJO, () -> atender(it)), separado(8));
        for (final Bandeja.Carta c : Google.bandeja(this).paraVer(System.currentTimeMillis(), 2))
            pendientesCaja.addView(tarjetita(c.de, c.texto, colorDe(c.de), c.familia ? () -> conversar(c, c.de) : null), separado(8));
    }

    LinearLayout.LayoutParams separado(int arriba) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, -2);
        lp.topMargin = dp(arriba);
        return lp;
    }

    int colorDe(String persona) {
        int i = Google.personas(this).indexOf(persona);
        return i < 0 ? GRIS : claro(PERSONA[i % 4]);
    }

    /** El azul de la tablet se lee mal en letra pequeña sobre negro. */
    static int claro(int color) { return color == PERSONA[0] ? 0xFF3D8BFF : color == PERSONA[2] ? 0xFFC47BEF : color; }

    void pintarCharla() {
        charlaCaja.removeAllViews();
        List<String> gente = Google.personas(this);
        if (gente.isEmpty()) {
            charlaCaja.addView(chip("Mandar un mensaje", TARJETA2, Color.WHITE, true, () -> conversar(null, "")), margen(dp(16)));
            return;
        }
        for (final String p : Gente.otros(gente, Google.yo(this)))
            charlaCaja.addView(chip("Escribirle a " + p, TARJETA2, claro(PERSONA[gente.indexOf(p) % 4]), true, () -> conversar(null, p)),
                    margen(dp(charlaCaja.getChildCount() == 0 ? 16 : 6)));
    }

    /** Responder un mensaje (`carta`) o escribir uno nuevo: dictar, una frase, o el teclado. */
    void conversar(final Bandeja.Carta carta, final String para) {
        LinearLayout c = nuevaCapa(true);
        c.addView(texto(carta != null ? "Responder a " + para : para.isEmpty() ? "Mandar un mensaje" : "Escribirle a " + para, 16, Color.WHITE, sansFuerte));
        if (carta != null) {
            TextView t = texto(carta.texto, 15, GRIS, sans);
            t.setPadding(0, dp(6), 0, 0);
            c.addView(t);
        }
        // una respuesta a un script viejo no tiene id que citar
        final String re = carta == null || carta.vieja ? "" : carta.id;
        final String tipo = Cola.CHARLA;
        c.addView(chip("Dictar", acento, Color.WHITE, true, () -> dictar(Cola.Item.nuevo(tipo, para, re))), margen(dp(12)));
        for (final String s : carta != null ? RESPUESTAS : TOQUES)
            c.addView(chip(s, TARJETA, Color.WHITE, false, () -> enviar(conTexto(Cola.Item.nuevo(tipo, para, re), s))), margen(dp(6)));
        c.addView(chip("Escribir", TARJETA2, Color.WHITE, true, () -> escribir(Cola.Item.nuevo(tipo, para, re))), margen(dp(6)));
    }

    // ---------------------------------------------------------------- tareas
    TextView renglon(String s) {
        TextView t = texto(s, 15, GRIS, sans);
        t.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        t.setMinHeight(dp(44));
        return t;
    }

    /** Una tarea: círculo para tachar, texto y para quién (en su color), o cómo va el guardado. */
    View tarea(final JSONObject t) {
        final String id = t.optString("id");
        final boolean enElPanel = t.optBoolean("hecha"), hecha = marcas.hecha(id, enElPanel);
        LinearLayout f = new LinearLayout(this);
        f.setGravity(Gravity.CENTER_VERTICAL);
        f.setPadding(0, dp(9), 0, dp(9));
        f.setMinimumHeight(dp(52));
        f.setBackground(alPresionar(new ColorDrawable(Color.TRANSPARENT), redondo(TARJETA2, 12)));
        LinearLayout.LayoutParams lc = new LinearLayout.LayoutParams(dp(24), dp(24));
        lc.rightMargin = dp(10);
        f.addView(new Icono(this, hecha ? Icono.HECHA : Icono.PENDIENTE, hecha ? acento : GRIS2), lc);
        alTocar(f, () -> tachar(t));

        LinearLayout textos = columna();
        TextView tx = texto(t.optString("texto"), 15, hecha ? GRIS : Color.WHITE, sans);
        tx.setGravity(Gravity.START);
        tx.setMaxLines(2);
        tx.setEllipsize(TextUtils.TruncateAt.END);
        textos.addView(tx);

        String para = t.optString("para"), abajo = "";
        List<String> ps = Google.personas(this);
        int color = GRIS;
        if (ps.size() > 1 && !para.isEmpty()) {
            abajo = "Ambos".equals(para) ? (ps.size() == 2 ? "los dos" : "todos") : para;
            color = "Ambos".equals(para) ? VERDE : colorDe(para);
        }
        if (!esDeHoy(t)) abajo = (abajo.isEmpty() ? "" : abajo + ", ") + cuando(t.optString("desde"));
        Marcas.Estado e = marcas.estado(id);
        if (e == Marcas.Estado.GUARDANDO) { abajo = "Guardando"; color = GRIS; }
        if (e == Marcas.Estado.NO_QUEDO) { abajo = "No quedó guardada. Toca para reintentar"; color = ROJO; }
        if (e == Marcas.Estado.DUDA) { abajo = "No sabemos si quedó. Toca para revisar"; color = ROJO; }
        if (!abajo.isEmpty()) {
            TextView q = texto(abajo, 14, color, sansFuerte);
            q.setGravity(Gravity.START);
            q.setPadding(0, dp(2), 0, 0);
            textos.addView(q);
        }
        f.addView(textos, new LinearLayout.LayoutParams(0, -2, 1));
        return f;
    }

    /** Las que son para otro día, o «después», no cuentan hoy. */
    static boolean esDeHoy(JSONObject t) {
        String d = t.isNull("desde") ? "" : t.optString("desde");
        return d.isEmpty() || (!"despues".equals(d) && d.compareTo(new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(new Date())) <= 0);
    }

    static String cuando(String desde) {
        String[] p = desde.split("-");
        return p.length == 3 ? "desde el " + p[2] + "/" + p[1] : "después";
    }

    void tachar(final JSONObject t) {
        final String id = t.optString("id");
        final boolean enDuda = marcas.estado(id) == Marcas.Estado.DUDA;
        if (!marcas.tocar(id, t.optBoolean("hecha"))) return;   // ya se está guardando
        tachadasAhora.add(id);
        pintarTareas();  // se ve al instante; Google confirma después
        final boolean quiere = marcas.quiere(id);
        fila.execute(() -> {
            final Envio.Respuesta r = Envio.marcar(id, quiere, enDuda, new Google(90000));
            ui.post(() -> {
                boolean quedo = marcas.cerrar(id, r);
                vibrar(quedo);
                if (!aplicar(r)) pintarTareas();
            });
        });
    }

    void pintarTareas() {
        tareasCaja.removeAllViews();
        if (todasCaja != null) todasCaja.removeAllViews();
        JSONArray ts = datos == null ? null : datos.optJSONArray("tareas");
        if (ts == null) {
            tareasCaja.addView(sinConexion ? enlace("Sin conexión con el panel. Toca para reintentar", this::reintentarDatos) : renglon("Cargando…"));
            faltan.setText("");
            return;
        }
        int pend = 0, puestas = 0, todas = 0;
        List<JSONObject> luego = new ArrayList<>();
        for (int i = 0; i < ts.length(); i++) {
            JSONObject t = ts.optJSONObject(i);
            if (t == null) continue;
            todas++;
            if (!esDeHoy(t)) { luego.add(t); continue; }
            boolean pendiente = !marcas.hecha(t.optString("id"), t.optBoolean("hecha"));
            if (pendiente) pend++;
            if ((pendiente || tachadasAhora.contains(t.optString("id"))) && puestas < TAREAS_CORTAS) {
                poner(tareasCaja, tarea(t));
                puestas++;
            }
            if (todasCaja != null) poner(todasCaja, tarea(t));
        }
        if (todasCaja != null) for (JSONObject t : luego) poner(todasCaja, tarea(t));
        if (puestas == 0) tareasCaja.addView(renglon("Nada pendiente"));
        if (todas > puestas) tareasCaja.addView(enlace("Ver todas (" + todas + ")", this::verTodas));
        if (sinConexion) tareasCaja.addView(enlace("Sin conexión: puede haber cambios. Toca para reintentar", this::reintentarDatos));
        faltan.setText(pend == 0 ? "" : pend == 1 ? "1 pendiente" : pend + " pendientes");
    }

    void poner(LinearLayout caja, View v) {
        if (caja.getChildCount() > 0) {
            View linea = new View(this);
            linea.setBackgroundColor(TARJETA2);
            caja.addView(linea, new LinearLayout.LayoutParams(-1, 1));
        }
        caja.addView(v);
    }

    void verTodas() {
        LinearLayout c = nuevaCapa(true);
        c.addView(texto("Todas las tareas", 16, Color.WHITE, sansFuerte));
        LinearLayout caja = columna();
        caja.setPadding(0, dp(8), 0, 0);
        c.addView(caja, new LinearLayout.LayoutParams(-1, -2));
        todasCaja = caja;
        pintarTareas();
        c.addView(chip("Volver", TARJETA2, Color.WHITE, true, this::cerrarCapa), margen(dp(10)));
    }

    // ---------------------------------------------------------------- dictar y escribir
    static Cola.Item conTexto(Cola.Item it, String s) { it.texto = s; return it; }

    void dictar(Cola.Item it) {
        if (dictando != null) return;   // doble toque: ya se está abriendo el dictado
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO");
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, Cola.TAREA.equals(it.tipo) ? "Dicta la tarea" : Cola.CHARLA.equals(it.tipo) ? "Dicta el mensaje" : "Dicta el aviso");
        dictando = it;
        try { startActivityForResult(i, DICTAR); } catch (ActivityNotFoundException e) { dictando = null; escribir(it); }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != DICTAR) return;
        Cola.Item it = dictando;
        dictando = null;
        if (res != RESULT_OK || data == null) return;
        ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (r == null || r.isEmpty() || r.get(0).trim().isEmpty()) return;
        String s = r.get(0).trim();
        s = Character.toUpperCase(s.charAt(0)) + s.substring(1);
        boolean perdido = it == null;   // Android cerró la app y no se sabe para quién era: que la persona lo vea antes
        if (perdido) it = Cola.Item.nuevo(Cola.AVISO, "", "");
        it.texto = s;
        cola.poner(it);   // guardado antes que nada: dictarlo otra vez es lo que más molesta
        if (perdido) escribir(it); else seguir(it);
    }

    /** Ya hay texto: si se pasa del máximo hay que recortarlo; una tarea además necesita para quién. */
    void seguir(Cola.Item it) {
        if (it.texto.length() > it.maximo()) escribir(it);
        else if (Cola.TAREA.equals(it.tipo)) elegirPersona(it);
        else enviar(it);
    }

    /** Pantalla propia para escribir, con un botón grande. La tecla de acción del teclado también sirve. */
    void escribir(final Cola.Item it) {
        LinearLayout c = nuevaCapa(true);
        final boolean esTarea = Cola.TAREA.equals(it.tipo);
        final String titulo = esTarea ? "Escribe la tarea" : Cola.CHARLA.equals(it.tipo) ? "Escribe el mensaje" : "Escribe el aviso";
        final TextView arriba = texto(titulo, 14, GRIS, sans);
        c.addView(arriba);
        final EditText e = new EditText(this);
        e.setTextColor(Color.WHITE);
        e.setTextSize(17);
        e.setTypeface(sans);
        e.setGravity(Gravity.CENTER);
        e.setHint("Toca para escribir");
        e.setHintTextColor(GRIS);
        e.setBackgroundTintList(ColorStateList.valueOf(acento));
        e.setImeOptions(EditorInfo.IME_ACTION_SEND);
        e.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        if (it.texto.length() > 0) {   // para corregir hay que verlo completo
            e.setHorizontallyScrolling(false);
            e.setMaxLines(6);
        }
        final Runnable contar = () -> {
            int sobran = e.getText().toString().trim().length() - it.maximo();
            arriba.setText(sobran > 0 ? "Muy largo: quita " + sobran + (sobran == 1 ? " letra" : " letras") : titulo);
            arriba.setTextColor(sobran > 0 ? ROJO : GRIS);
        };
        e.addTextChangedListener(new TextWatcher() {
            public void beforeTextChanged(CharSequence s, int a, int b, int n) { }
            public void onTextChanged(CharSequence s, int a, int b, int n) { }
            public void afterTextChanged(Editable s) {
                contar.run();
                ui.removeCallbacks(guardarBorrador);
                ui.postDelayed(guardarBorrador, 500);
            }
        });
        e.setText(it.texto);
        e.setSelection(e.getText().length());
        final Runnable listo = () -> {
            String s = e.getText().toString().trim();
            if (s.isEmpty()) return;
            it.texto = s;
            if (s.length() > it.maximo()) { vibrar(false); return; }
            cola.poner(it);
            alCerrar = null;
            seguir(it);
        };
        e.setOnEditorActionListener((v, id, k) -> { listo.run(); return true; });
        c.addView(e, separado(6));
        c.addView(chip(esTarea ? "Siguiente" : "Enviar", acento, Color.WHITE, true, listo), margen(dp(14)));
        alCerrar = () -> {   // salir sin enviar no bota lo escrito: queda arriba, en «Sin enviar»
            it.texto = e.getText().toString().trim();
            if (it.texto.isEmpty()) cola.quitar(it.id); else cola.poner(it);
        };
        e.requestFocus();
        ui.postDelayed(() -> {
            InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
            if (im != null) im.showSoftInput(e, 0);
        }, 200);
    }

    /** ¿Para quién es la tarea? Para mí primero, luego los demás y los dos. */
    void elegirPersona(final Cola.Item it) {
        LinearLayout c = nuevaCapa(true);
        TextView t = texto(it.texto, 15, Color.WHITE, sansFuerte);
        t.setMaxLines(2);
        t.setEllipsize(TextUtils.TruncateAt.END);
        c.addView(t);
        c.addView(texto("¿Para quién?", 14, GRIS, sans));
        List<String> ps = Google.personas(this);
        String sabido = Google.yo(this);
        final String yo = sabido == null ? BuildConfig.NOMBRE : sabido;
        List<String> orden = new ArrayList<>();
        orden.add(yo);
        orden.addAll(Gente.otros(ps, sabido));
        if (!Google.scriptViejo(this)) orden.addAll(Google.ninos(this));
        for (final String p : orden) {
            int i = ps.indexOf(p);
            c.addView(chip(p.equals(yo) ? "Para mí" : "Para " + p, TARJETA, i < 0 ? Color.WHITE : claro(PERSONA[i % 4]), true,
                    () -> agregar(it, p)), margen(dp(8)));
        }
        c.addView(chip(ps.size() > 2 ? "Para todos" : "Para los dos", TARJETA, VERDE, true, () -> agregar(it, "Ambos")), margen(dp(8)));
    }

    void agregar(Cola.Item it, String para) {
        it.para = para;
        enviar(it);
    }

    // ---------------------------------------------------------------- capas: enviando, listo, error
    LinearLayout nuevaCapa(boolean desplaza) {
        cerrarCapa();
        capa = columna();
        atenderAtras(true);
        capa.setGravity(Gravity.CENTER);
        capa.setBackgroundColor(Color.BLACK);
        capa.setClickable(true);
        int pad = Math.round(getResources().getDisplayMetrics().widthPixels * 0.13f);
        capa.setPadding(pad, dp(36), pad, dp(36));
        if (desplaza) {
            ScrollView sv = desplazable();
            sv.setFillViewport(true);
            sv.addView(capa);
            raiz.addView(sv, new FrameLayout.LayoutParams(-1, -1));
            capa.setTag(sv);
            sv.requestFocus();   // el bisel desplaza lo que se está viendo
        } else {
            raiz.addView(capa, new FrameLayout.LayoutParams(-1, -1));
        }
        return capa;
    }

    void cerrarCapa() {
        if (capa == null) return;
        if (alCerrar != null) alCerrar.run();
        alCerrar = null;
        todasCaja = null;
        View v = capa.getTag() instanceof View ? (View) capa.getTag() : capa;
        InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
        if (im != null) im.hideSoftInputFromWindow(raiz.getWindowToken(), 0);
        raiz.removeView(v);
        capa = null;
        atenderAtras(false);
        lista.requestFocus();
        pintarPendientes();
    }

    /** 0 enviando, 1 listo, 2 error (tocar para volver). */
    void estado(int tipo, String titulo, String detalle) {
        LinearLayout c = nuevaCapa(false);
        c.addView(dibujo(tipo), new LinearLayout.LayoutParams(dp(64), dp(64)));
        TextView t = texto(titulo, 22, Color.WHITE, serif);
        t.setPadding(0, dp(12), 0, dp(4));
        c.addView(t);
        TextView d = texto(detalle, 14, GRIS, sans);
        d.setMaxLines(3);
        d.setEllipsize(TextUtils.TruncateAt.END);
        c.addView(d);
        if (tipo == 2) alTocar(c, this::cerrarCapa);
    }

    View dibujo(int tipo) {
        if (tipo != 0) return new Icono(this, tipo == 1 ? Icono.LISTO : Icono.ERROR, tipo == 1 ? VERDE : ROJO);
        ProgressBar pb = new ProgressBar(this);
        pb.setIndeterminateTintList(ColorStateList.valueOf(acento));
        return pb;
    }

    void vibrar(boolean bien) { vibrarMs(bien ? 60 : 300); }

    void vibrarMs(int ms) {
        Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (v != null) v.vibrate(VibrationEffect.createOneShot(ms, VibrationEffect.DEFAULT_AMPLITUDE));
    }

    // ---------------------------------------------------------------- enviar
    void enviar(final Cola.Item it) {
        final boolean tarea = Cola.TAREA.equals(it.tipo);
        if (it.antes == null && datos != null && !it.duda)
            it.antes = Envio.conEseTexto(it.texto, Google.filas(datos.optJSONArray(tarea ? "tareas" : "mensajes")));
        it.estado = Cola.Estado.ENVIANDO;
        Revisar.EN_VUELO.add(it.id);
        cola.poner(it);
        Revisar.quitar(this, it.id);
        estado(0, tarea ? "Agregando" : "Enviando", it.texto);
        final View pantalla = capa;
        final Context app = getApplicationContext();
        new Thread(() -> {
            Envio.Fin fin;
            try {
                Google g = new Google(90000);
                if (Cola.CHARLA.equals(it.tipo) && it.para.isEmpty()) {   // recién instalada: todavía no sabe quiénes son
                    Envio.Respuesta r = g.pedir("datos");
                    if (r.llego && r.error.isEmpty()) Google.recordar(app, (JSONObject) r.crudo);
                    it.para = String.join(",", Gente.otros(Google.personas(app), Google.yo(app)));
                }
                fin = Envio.intentar(it, Google.yo(app), g);
            } catch (Throwable t) {
                fin = Envio.Fin.DUDA;
                it.duda = true;
                it.estado = Cola.Estado.DUDA;
            }
            if (fin == Envio.Fin.ENVIADO) {
                cola.quitar(it.id);
                if (!it.re.isEmpty()) {
                    Google.bandeja(app).respondida(it.re);
                    Revisar.quitar(app, it.re);
                }
            } else {
                cola.poner(it);
            }
            Revisar.EN_VUELO.remove(it.id);
            if (fin != Envio.Fin.ENVIADO && !visible) Revisar.avisarPendiente(app, it);
            final Envio.Fin f = fin;
            ui.post(() -> termino(it, f, pantalla));
        }).start();
    }

    void termino(final Cola.Item it, Envio.Fin fin, View pantalla) {
        if (isFinishing() || isDestroyed()) return;
        boolean tarea = Cola.TAREA.equals(it.tipo), bien = fin == Envio.Fin.ENVIADO;
        if (visible) vibrar(bien);
        if (tarea && bien) pedirDatos();
        if (capa != pantalla) {   // cerró la pantalla de «Enviando» y está en otra cosa
            Toast.makeText(this, bien ? (tarea ? "Agregada" : "Enviado") : "No se envió: mira arriba, en «Sin enviar»", Toast.LENGTH_LONG).show();
            pintarPendientes();
            return;
        }
        if (!bien) { atender(it); return; }
        estado(1, tarea ? "Agregada" : "Enviado", Cola.CHARLA.equals(it.tipo) && !it.para.isEmpty() ? "Quedó guardado para " + it.para.replace(",", " y ") : it.texto);
        final View lista = capa;
        ui.postDelayed(() -> { if (capa == lista) { if (tarea) cerrarCapa(); else finish(); } }, tarea ? 1300 : 1600);
    }

    /** Algo que quedó sin enviar: decir qué pasó, con el texto a la vista, y qué se puede hacer. */
    void atender(final Cola.Item it) {
        if (it.estado == Cola.Estado.BORRADOR) { if (Cola.TAREA.equals(it.tipo)) seguir(it); else escribir(it); return; }
        String titulo, detalle, boton = "Reintentar";
        boolean charla = Cola.CHARLA.equals(it.tipo), viejo = Google.scriptViejo(this);
        if (it.estado == Cola.Estado.ESPERA) {
            titulo = "Ya le escribiste";
            detalle = "Todavía no hay respuesta.";
            boton = "Enviar de todos modos";
        } else if (it.estado == Cola.Estado.DUDA) {
            titulo = "No sabemos si se envió";
            boolean puedeRepetir = charla ? it.sinId || viejo : it.antes == null && (viejo || !Cola.TAREA.equals(it.tipo));
            detalle = puedeRepetir ? "El panel no contestó. Si reintentas, puede quedar dos veces." : "El panel no contestó. Puedes reintentar: no queda dos veces.";
        } else if (it.estado == Cola.Estado.RECHAZADO) {
            titulo = Cola.TAREA.equals(it.tipo) ? "No se agregó" : "No se envió";
            detalle = "llena".equals(it.motivo) ? "La lista de tareas del panel está llena."
                    : "lleno".equals(it.motivo) ? "Hay muchos mensajes por entregar. Intenta más tarde." : "clave".equals(it.motivo) ? "El panel no reconoce este reloj."
                    : "El panel no lo aceptó.";
        } else {
            titulo = "No se envió";
            detalle = "Revisa la conexión del reloj. El texto está guardado.";
        }
        LinearLayout c = nuevaCapa(true);
        if (it.estado != Cola.Estado.ESPERA) c.addView(dibujo(2), new LinearLayout.LayoutParams(dp(40), dp(40)));
        TextView t = texto(titulo, 20, Color.WHITE, serif);
        t.setPadding(0, dp(6), 0, dp(4));
        c.addView(t);
        c.addView(texto(detalle, 14, GRIS, sans));
        c.addView(chip(boton, acento, Color.WHITE, true, () -> {
            if (it.estado == Cola.Estado.ESPERA) it.igual = true;
            enviar(it);
        }), margen(dp(10)));
        TextView x = texto(it.texto, 15, Color.WHITE, sans);
        x.setPadding(0, dp(12), 0, dp(2));
        c.addView(x);
        c.addView(chip("Dejarlo para después", TARJETA2, Color.WHITE, true, this::cerrarCapa), margen(dp(8)));
        c.addView(chip("Borrar", TARJETA2, ROJO, true, () -> {
            cola.quitar(it.id);
            Revisar.quitar(this, it.id);
            cerrarCapa();
        }), margen(dp(6)));
    }

    // ---------------------------------------------------------------- datos
    void reintentarDatos() {
        sinConexion = false;
        faltan.setText("Actualizando");
        pedirDatos();
    }

    void pedirDatos() {
        if (fila.isShutdown()) return;
        fila.execute(() -> {
            final Envio.Respuesta r = new Google(60000).pedir("datos");
            ui.post(() -> { if (!aplicar(r)) { sinConexion = true; pintarTareas(); } });
        });
    }

    /** Pone en pantalla lo que respondió el script, si trae las tareas. */
    boolean aplicar(Envio.Respuesta r) {
        if (!r.llego || !r.error.isEmpty() || r.tareas == null) return false;
        datos = (JSONObject) r.crudo;
        sinConexion = false;
        Google.recordar(this, datos);
        pintarTareas();
        pintarCharla();
        pintarPendientes();
        return true;
    }

    private Object atras;

    /** Desde Wear OS 6 el sistema ya no llama a onBackPressed: hay que apuntarse mientras haya una capa abierta. */
    void atenderAtras(boolean si) {
        if (Build.VERSION.SDK_INT < 33) return;
        if (si && atras == null) {
            OnBackInvokedCallback f = this::cerrarCapa;
            getOnBackInvokedDispatcher().registerOnBackInvokedCallback(OnBackInvokedDispatcher.PRIORITY_DEFAULT, f);
            atras = f;
        } else if (!si && atras != null) {
            getOnBackInvokedDispatcher().unregisterOnBackInvokedCallback((OnBackInvokedCallback) atras);
            atras = null;
        }
    }

    /** Atrás cierra la capa abierta; si no hay, sale. */
    @Override
    public void onBackPressed() {
        if (capa != null) { cerrarCapa(); return; }
        super.onBackPressed();
    }

    // ---------------------------------------------------------------- íconos dibujados
    static class Icono extends View {
        static final int MIC = 0, LISTO = 1, ERROR = 2, PENDIENTE = 3, HECHA = 4;
        final int tipo, color;
        final Paint p = new Paint(Paint.ANTI_ALIAS_FLAG);

        Icono(Context c, int tipo, int color) {
            super(c);
            this.tipo = tipo;
            this.color = color;
            if (tipo == MIC) setClickable(true);
        }

        @Override
        protected void onDraw(Canvas c) {
            float s = Math.min(getWidth(), getHeight()), cx = getWidth() / 2f, cy = getHeight() / 2f;
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
            if (tipo == PENDIENTE) {
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(s * 0.1f);
                p.setColor(color);
                c.drawCircle(cx, cy, s / 2f - s * 0.06f, p);
                return;
            }
            p.setStyle(Paint.Style.FILL);
            p.setColor(isPressed() ? (color & 0x00FFFFFF) | 0xBB000000 : color);
            c.drawCircle(cx, cy, s / 2f, p);
            p.setColor(Color.WHITE);
            if (tipo == MIC) {
                float w = s * 0.2f, h = s * 0.32f, top = cy - s * 0.25f;
                c.drawRoundRect(new RectF(cx - w / 2, top, cx + w / 2, top + h), w / 2, w / 2, p);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(s * 0.05f);
                float r = s * 0.17f, centro = top + h - w / 2;
                c.drawArc(new RectF(cx - r, centro - r, cx + r, centro + r), 0, 180, false, p);
                c.drawLine(cx, centro + r, cx, centro + r + s * 0.08f, p);
                c.drawLine(cx - s * 0.08f, centro + r + s * 0.08f, cx + s * 0.08f, centro + r + s * 0.08f, p);
            } else if (tipo == LISTO || tipo == HECHA) {
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(s * (tipo == HECHA ? 0.11f : 0.08f));
                Path k = new Path();
                k.moveTo(cx - s * 0.2f, cy + s * 0.01f);
                k.lineTo(cx - s * 0.05f, cy + s * 0.15f);
                k.lineTo(cx + s * 0.22f, cy - s * 0.14f);
                c.drawPath(k, p);
            } else {
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(s * 0.08f);
                c.drawLine(cx, cy - s * 0.2f, cx, cy + s * 0.05f, p);
                p.setStyle(Paint.Style.FILL);
                c.drawCircle(cx, cy + s * 0.18f, s * 0.045f, p);
            }
        }

        @Override
        protected void drawableStateChanged() {
            super.drawableStateChanged();
            invalidate();
        }
    }
}
