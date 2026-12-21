package casa.reloj;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.res.ColorStateList;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.graphics.Path;
import android.graphics.RectF;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.graphics.drawable.RippleDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.RecognizerIntent;
import android.text.TextUtils;
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Calendar;
import java.util.Date;
import java.util.Locale;

/**
 * El panel de la casa en el reloj, con el mismo diseño que la tablet de noche:
 * avisos (dictado, teclado o frase rápida) y las tareas de hoy (ver, tachar, agregar por voz).
 * Habla directo con el script de Google, sin el Mac. Deslizar a la derecha o atrás la cierran.
 */
public class Aviso extends Activity {
    static final String[] RAPIDOS = {"Ya voy llegando", "Ya llegué", "Bajen a comer", "Llámame cuando puedas", "Voy en camino, 15 minutos"};
    static final int DICTAR_AVISO = 1, DICTAR_TAREA = 2, DICTAR_TOQUE = 3;
    static final String[] TOQUES = {"Te mando un abrazo", "Pensando en ti", "Te quiero mucho"};
    // los colores del panel: tarjetas de la noche, grises y el color de cada persona
    static final int TARJETA = 0xFF1C1C1E, TARJETA2 = 0xFF2C2C2E, GRIS = 0xFF9C9CA4, GRIS2 = 0xFF636366,
            BORDE = 0xFF48484A, VERDE = 0xFF10A37F, ROJO = 0xFFFF453A;
    static final int[] PERSONA = {0xFF0A6CFF, 0xFFE5336D, 0xFFAF52DE, 0xFFF07B00};

    final Handler ui = new Handler();
    Typeface sans, sansFuerte, sansNegra, serif;
    int acento;
    FrameLayout raiz;
    ScrollView lista;
    LinearLayout capa, tareasCaja;
    TextView faltan;
    JSONObject datos;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        sans = fuente("InstrumentSans-400.ttf");
        sansFuerte = fuente("InstrumentSans-600.ttf");
        sansNegra = fuente("InstrumentSans-700.ttf");
        serif = fuente("InstrumentSerif-Regular.ttf");
        acento = acentoDelMomento();

        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.BLACK);
        lista = new ScrollView(this);
        lista.setVerticalScrollBarEnabled(false);
        lista.setFocusable(true);
        lista.setFocusableInTouchMode(true);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        int lado = Math.round(getResources().getDisplayMetrics().widthPixels * 0.11f);
        l.setPadding(lado, dp(12), lado, dp(60));

        // la hora grande, como en el panel
        TextView hora = texto(new SimpleDateFormat("HH:mm", Locale.US).format(new Date()), 30, acento, sansFuerte);
        hora.setLetterSpacing(-0.03f);
        l.addView(hora);

        // avisos
        Icono mic = new Icono(this, Icono.MIC, acento);
        LinearLayout.LayoutParams lpm = new LinearLayout.LayoutParams(dp(74), dp(74));
        lpm.topMargin = dp(8);
        l.addView(mic, lpm);
        mic.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { dictar(DICTAR_AVISO); } });
        TextView td = texto("Dictar un aviso", 16, Color.WHITE, sansFuerte);
        td.setPadding(0, dp(8), 0, 0);
        l.addView(td);
        l.addView(texto("Suena en el panel de la casa", 12, GRIS, sans));

        // tareas de hoy: la misma tarjeta que en la tablet
        LinearLayout tarjeta = new LinearLayout(this);
        tarjeta.setOrientation(LinearLayout.VERTICAL);
        tarjeta.setPadding(dp(14), dp(12), dp(12), dp(6));
        tarjeta.setBackground(redondo(TARJETA, 22));
        LinearLayout cab = new LinearLayout(this);
        cab.setGravity(Gravity.BOTTOM);
        TextView hoy = texto("Hoy", 20, Color.WHITE, sansNegra);
        hoy.setGravity(Gravity.START);
        cab.addView(hoy);
        faltan = texto("", 12, GRIS, sansFuerte);
        faltan.setPadding(dp(8), 0, 0, dp(3));
        cab.addView(faltan);
        tarjeta.addView(cab);
        tareasCaja = new LinearLayout(this);
        tareasCaja.setOrientation(LinearLayout.VERTICAL);
        tarjeta.addView(tareasCaja);
        tareasCaja.addView(fila("Cargando…", GRIS, null));
        TextView agregar = texto("+ Agregar tarea", 15, acento, sansFuerte);
        agregar.setGravity(Gravity.START | Gravity.CENTER_VERTICAL);
        agregar.setPadding(0, dp(10), 0, dp(10));
        agregar.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { dictar(DICTAR_TAREA); } });
        tarjeta.addView(agregar);
        LinearLayout.LayoutParams lpt = new LinearLayout.LayoutParams(-1, -2);
        lpt.topMargin = dp(16);
        l.addView(tarjeta, lpt);

        // toques: le vibra el reloj a la otra persona en unos 10 minutos
        TextView tq = texto("Mandar un toque", 12, GRIS, sansFuerte);
        tq.setPadding(0, dp(18), 0, dp(2));
        l.addView(tq);
        for (final String s : TOQUES) l.addView(chip("💛  " + s, TARJETA, Color.WHITE, false, new View.OnClickListener() {
            public void onClick(View v) { enviarToque(s); }
        }), margen(dp(6)));
        l.addView(chip("Dictar un recordatorio", TARJETA2, Color.WHITE, true, new View.OnClickListener() {
            public void onClick(View v) { dictar(DICTAR_TOQUE); }
        }), margen(dp(6)));

        // más formas de avisar
        TextView r = texto("Avisos al panel", 12, GRIS, sansFuerte);
        r.setPadding(0, dp(18), 0, dp(2));
        l.addView(r);
        for (final String s : RAPIDOS) l.addView(chip(s, TARJETA, Color.WHITE, false, new View.OnClickListener() {
            public void onClick(View v) { enviarAviso(s); }
        }), margen(dp(6)));
        l.addView(chip("Escribir un aviso", TARJETA2, Color.WHITE, true, new View.OnClickListener() {
            public void onClick(View v) { escribir(DICTAR_AVISO); }
        }), margen(dp(10)));

        lista.addView(l);
        raiz.addView(lista);
        setContentView(raiz);

        Revisar.programar(this);
        if (checkSelfPermission("android.permission.POST_NOTIFICATIONS") != android.content.pm.PackageManager.PERMISSION_GRANTED)
            requestPermissions(new String[]{"android.permission.POST_NOTIFICATIONS"}, 7);
    }

    @Override
    protected void onResume() {
        super.onResume();
        lista.requestFocus();  // el bisel desplaza la lista
        if (capa == null) pedir("datos", null, false);
        final Context c = this;
        new Thread() { public void run() { try { Revisar.revisar(c); } catch (Throwable t) { } } }.start();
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
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(50));
        lp.topMargin = arriba;
        return lp;
    }

    TextView chip(String s, int fondo, int color, boolean centrado, View.OnClickListener f) {
        TextView t = texto(s, 15, color, centrado ? sansFuerte : sans);
        t.setGravity(Gravity.CENTER_VERTICAL | (centrado ? Gravity.CENTER_HORIZONTAL : Gravity.START));
        t.setPadding(dp(18), 0, dp(14), 0);
        t.setSingleLine(true);
        t.setEllipsize(TextUtils.TruncateAt.END);
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), redondo(fondo, 25), null));
        t.setClickable(true);
        t.setOnClickListener(f);
        return t;
    }

    /** Una tarea: círculo para tachar, texto y para quién (en su color). */
    View fila(String txt, int color, final JSONObject t) {
        LinearLayout f = new LinearLayout(this);
        f.setGravity(Gravity.CENTER_VERTICAL);
        f.setPadding(0, dp(9), 0, dp(9));
        if (t != null) {
            final boolean hecha = t.optBoolean("hecha");
            Icono c = new Icono(this, hecha ? Icono.HECHA : Icono.PENDIENTE, hecha ? acento : BORDE);
            LinearLayout.LayoutParams lc = new LinearLayout.LayoutParams(dp(22), dp(22));
            lc.rightMargin = dp(10);
            f.addView(c, lc);
            f.setOnClickListener(new View.OnClickListener() {
                public void onClick(View v) {
                    try { t.put("hecha", !hecha); } catch (Exception e) { }
                    pintarTareas();  // se ve al instante; Google confirma después
                    pedir("tarea_marcar", "&id=" + cod(t.optString("id")), false);
                }
            });
        }
        LinearLayout textos = new LinearLayout(this);
        textos.setOrientation(LinearLayout.VERTICAL);
        TextView tx = texto(txt, 15, t != null && t.optBoolean("hecha") ? GRIS2 : color, sans);
        tx.setGravity(Gravity.START);
        tx.setMaxLines(2);
        tx.setEllipsize(TextUtils.TruncateAt.END);
        textos.addView(tx);
        if (t != null) {
            String para = t.optString("para");
            JSONArray ps = datos == null ? new JSONArray() : datos.optJSONArray("personas");
            if (ps != null && ps.length() > 1 && !para.isEmpty()) {
                int i = indice(ps, para);
                TextView q = texto("Ambos".equals(para) ? (ps.length() == 2 ? "los dos" : "todos") : para, 12, "Ambos".equals(para) ? VERDE : PERSONA[Math.max(0, i) % 4], sansFuerte);
                q.setGravity(Gravity.START);
                q.setPadding(0, dp(2), 0, 0);
                textos.addView(q);
            }
        }
        f.addView(textos, new LinearLayout.LayoutParams(0, -2, 1));
        return f;
    }

    static int indice(JSONArray a, String s) {
        for (int i = 0; i < a.length(); i++) if (s.equalsIgnoreCase(a.optString(i))) return i;
        return -1;
    }

    void pintarTareas() {
        tareasCaja.removeAllViews();
        JSONArray ts = datos == null ? null : datos.optJSONArray("tareas");
        if (ts == null) { tareasCaja.addView(fila("Sin conexión con el panel", GRIS, null)); faltan.setText(""); return; }
        int pend = 0;
        for (int i = 0; i < ts.length(); i++) {
            JSONObject t = ts.optJSONObject(i);
            if (!t.optBoolean("hecha")) pend++;
            if (i > 0) {
                View linea = new View(this);
                linea.setBackgroundColor(TARJETA2);
                tareasCaja.addView(linea, new LinearLayout.LayoutParams(-1, 1));
            }
            tareasCaja.addView(fila(t.optString("texto"), Color.WHITE, t));
        }
        if (ts.length() == 0) tareasCaja.addView(fila("Nada pendiente", GRIS, null));
        faltan.setText(pend == 0 ? "" : pend == 1 ? "1 pendiente" : pend + " pendientes");
    }

    // ---------------------------------------------------------------- dictar y escribir
    void dictar(int para) {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO");
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, para == DICTAR_TAREA ? "Dicta la tarea" : para == DICTAR_TOQUE ? "¿Qué le recuerdas?" : "Dicta el aviso");
        try { startActivityForResult(i, para); } catch (ActivityNotFoundException e) { escribir(para); }
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (res != RESULT_OK || data == null) return;
        ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (r == null || r.isEmpty() || r.get(0).trim().isEmpty()) return;
        String s = r.get(0).trim();
        s = Character.toUpperCase(s.charAt(0)) + s.substring(1);
        if (req == DICTAR_TAREA) elegirPersona(s); else if (req == DICTAR_TOQUE) enviarToque(s); else enviarAviso(s);
    }

    /** Pantalla propia para escribir, con un botón grande. La tecla de acción del teclado también sirve. */
    void escribir(final int para) {
        LinearLayout c = nuevaCapa(true);
        c.addView(texto(para == DICTAR_TAREA ? "Escribe la tarea" : "Escribe el aviso", 13, GRIS, sans));
        final EditText e = new EditText(this);
        e.setTextColor(Color.WHITE);
        e.setTextSize(17);
        e.setTypeface(sans);
        e.setGravity(Gravity.CENTER);
        e.setHint("Toca para escribir");
        e.setHintTextColor(GRIS2);
        e.setBackgroundTintList(ColorStateList.valueOf(acento));
        e.setImeOptions(EditorInfo.IME_ACTION_SEND);
        e.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        final Runnable listo = new Runnable() {
            public void run() {
                String s = e.getText().toString().trim();
                if (s.isEmpty()) return;
                if (para == DICTAR_TAREA) elegirPersona(s); else enviarAviso(s);
            }
        };
        e.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            public boolean onEditorAction(TextView v, int id, android.view.KeyEvent k) { listo.run(); return true; }
        });
        LinearLayout.LayoutParams lpe = new LinearLayout.LayoutParams(-1, -2);
        lpe.topMargin = dp(6);
        c.addView(e, lpe);
        c.addView(chip(para == DICTAR_TAREA ? "Siguiente" : "Enviar", acento, Color.WHITE, true, new View.OnClickListener() {
            public void onClick(View v) { listo.run(); }
        }), margen(dp(14)));
        e.requestFocus();
        ui.postDelayed(new Runnable() {
            public void run() {
                InputMethodManager im = (InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
                if (im != null) im.showSoftInput(e, 0);
            }
        }, 200);
    }

    /** ¿Para quién es la tarea? Para mí primero, luego los demás y los dos. */
    void elegirPersona(final String tarea) {
        LinearLayout c = nuevaCapa(true);
        TextView t = texto(tarea, 15, Color.WHITE, sansFuerte);
        t.setMaxLines(2);
        t.setEllipsize(TextUtils.TruncateAt.END);
        c.addView(t);
        c.addView(texto("¿Para quién?", 12, GRIS, sans));
        JSONArray ps = datos == null ? null : datos.optJSONArray("personas");
        ArrayList<String> orden = new ArrayList<String>();
        orden.add(BuildConfig.NOMBRE);
        if (ps != null) for (int i = 0; i < ps.length(); i++)
            if (!ps.optString(i).equalsIgnoreCase(BuildConfig.NOMBRE)) orden.add(ps.optString(i));
        for (final String p : orden) {
            int i = ps == null ? 0 : Math.max(0, indice(ps, p));
            String nombre = p.equalsIgnoreCase(BuildConfig.NOMBRE) ? "Para mí" : "Para " + p;
            c.addView(chip(nombre, TARJETA, PERSONA[i % 4], true, new View.OnClickListener() {
                public void onClick(View v) { agregarTarea(tarea, p); }
            }), margen(dp(8)));
        }
        c.addView(chip(ps != null && ps.length() > 2 ? "Para todos" : "Para los dos", TARJETA, VERDE, true, new View.OnClickListener() {
            public void onClick(View v) { agregarTarea(tarea, "Ambos"); }
        }), margen(dp(8)));
    }

    // ---------------------------------------------------------------- capas: enviando, listo, error
    LinearLayout nuevaCapa(boolean desplazable) {
        cerrarCapa();
        capa = new LinearLayout(this);
        capa.setOrientation(LinearLayout.VERTICAL);
        capa.setGravity(Gravity.CENTER);
        capa.setBackgroundColor(Color.BLACK);
        capa.setClickable(true);
        int pad = Math.round(getResources().getDisplayMetrics().widthPixels * 0.13f);
        capa.setPadding(pad, dp(36), pad, dp(36));
        if (desplazable) {
            ScrollView sv = new ScrollView(this);
            sv.setVerticalScrollBarEnabled(false);
            sv.setFillViewport(true);
            sv.addView(capa);
            raiz.addView(sv, new FrameLayout.LayoutParams(-1, -1));
            capa.setTag(sv);
        } else {
            raiz.addView(capa, new FrameLayout.LayoutParams(-1, -1));
        }
        return capa;
    }

    void cerrarCapa() {
        if (capa == null) return;
        View v = capa.getTag() instanceof View ? (View) capa.getTag() : capa;
        raiz.removeView(v);
        capa = null;
        lista.requestFocus();
    }

    /** 0 enviando, 1 listo, 2 error (tocar para volver). */
    void estado(int tipo, String titulo, String detalle) {
        LinearLayout c = nuevaCapa(false);
        View icono;
        if (tipo == 0) {
            ProgressBar pb = new ProgressBar(this);
            pb.setIndeterminateTintList(ColorStateList.valueOf(acento));
            icono = pb;
        } else {
            icono = new Icono(this, tipo == 1 ? Icono.LISTO : Icono.ERROR, tipo == 1 ? VERDE : ROJO);
        }
        c.addView(icono, new LinearLayout.LayoutParams(dp(64), dp(64)));
        TextView t = texto(titulo, 22, Color.WHITE, serif);
        t.setPadding(0, dp(12), 0, dp(4));
        c.addView(t);
        TextView d = texto(detalle, 13, GRIS, sans);
        d.setMaxLines(3);
        d.setEllipsize(TextUtils.TruncateAt.END);
        c.addView(d);
        if (tipo == 2) c.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { cerrarCapa(); } });
    }

    void vibrar(boolean bien) {
        Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
        if (v != null) v.vibrate(VibrationEffect.createOneShot(bien ? 60 : 300, VibrationEffect.DEFAULT_AMPLITUDE));
    }

    // ---------------------------------------------------------------- Google
    static String cod(String s) {
        try { return URLEncoder.encode(s, "UTF-8"); } catch (Exception e) { return ""; }
    }

    void enviarAviso(final String texto) {
        estado(0, "Enviando", texto);
        pedir("mensaje_nuevo", "&texto=" + cod(texto), true, new Runnable() {
            public void run() {
                estado(1, "Enviado", texto);
                ui.postDelayed(new Runnable() { public void run() { finish(); } }, 1600);
            }
        });
    }

    /** "Ambos": el script se lo deja a todos menos a quien lo manda (en casa de dos, a la otra persona). */
    void enviarToque(final String texto) {
        estado(0, "Enviando", texto);
        pedir("toque", "&para=Ambos&texto=" + cod(texto), true, new Runnable() {
            public void run() {
                estado(1, "Toque enviado", "Le vibra el reloj en unos minutos");
                ui.postDelayed(new Runnable() { public void run() { finish(); } }, 1800);
            }
        });
    }

    void agregarTarea(final String texto, String para) {
        estado(0, "Agregando", texto);
        pedir("tarea_nueva", "&texto=" + cod(texto) + "&para=" + cod(para), true, new Runnable() {
            public void run() {
                estado(1, "Agregada", texto);
                ui.postDelayed(new Runnable() { public void run() { cerrarCapa(); } }, 1300);
            }
        });
    }

    void pedir(String accion, String extra, boolean avisar) { pedir(accion, extra, avisar, null); }

    /** Pide al script; las respuestas traen los datos al día (tareas incluidas). */
    void pedir(final String accion, final String extra, final boolean avisar, final Runnable bien) {
        new Thread() {
            public void run() {
                JSONObject o = null;
                try {
                    String url = BuildConfig.URL_SCRIPT + "?a=" + accion + "&k=" + cod(BuildConfig.CLAVE) + (extra == null ? "" : extra);
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    if (c.getResponseCode() == 200) {
                        InputStream in = c.getInputStream();
                        java.io.ByteArrayOutputStream bo = new java.io.ByteArrayOutputStream();
                        byte[] buf = new byte[8192];
                        int n;
                        while ((n = in.read(buf)) > 0) bo.write(buf, 0, n);
                        in.close();
                        o = new JSONObject(bo.toString("UTF-8"));
                        if (o.has("error")) o = null;
                    }
                } catch (Exception e) {
                    o = null;
                }
                final JSONObject r = o;
                ui.post(new Runnable() {
                    public void run() {
                        if (r != null && r.has("tareas")) { datos = r; pintarTareas(); }
                        else if (r == null && datos == null) pintarTareas();
                        if (!avisar) return;
                        vibrar(r != null);
                        if (r != null && bien != null) bien.run();
                        else if (r == null) estado(2, "No se pudo", "Revisa la conexión del reloj. Toca para volver.");
                    }
                });
            }
        }.start();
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
