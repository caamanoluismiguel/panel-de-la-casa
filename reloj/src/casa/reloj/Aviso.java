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
import android.view.Gravity;
import android.view.View;
import android.view.ViewGroup;
import android.view.inputmethod.EditorInfo;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.text.SimpleDateFormat;
import java.util.ArrayList;
import java.util.Date;
import java.util.Locale;

/**
 * Aviso al panel de la casa desde el reloj: dictado, teclado o una frase rápida.
 * Va directo a Google, sin el Mac. Al enviar muestra una confirmación y se cierra sola.
 * Deslizar hacia la derecha o el botón de atrás también la cierran.
 */
public class Aviso extends Activity {
    static final String[] RAPIDOS = {"Ya voy llegando", "Ya llegué", "Bajen a comer", "Llámame cuando puedas", "Voy en camino, 15 minutos"};
    static final int DICTAR = 1;
    static final int AZUL = 0xFF3D8BFF, VERDE = 0xFF30D158, ROJO = 0xFFFF453A, CHIP = 0xFF1F2024, GRIS = 0xFF9AA0A6;

    final Handler ui = new Handler();
    FrameLayout raiz;
    ScrollView lista;
    LinearLayout capa;

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        raiz = new FrameLayout(this);
        raiz.setBackgroundColor(Color.BLACK);

        lista = new ScrollView(this);
        lista.setVerticalScrollBarEnabled(false);
        lista.setFocusable(true);
        lista.setFocusableInTouchMode(true);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        int lado = Math.round(getResources().getDisplayMetrics().widthPixels * 0.12f);
        l.setPadding(lado, dp(14), lado, dp(56));

        l.addView(texto(new SimpleDateFormat("HH:mm", Locale.US).format(new Date()), 14, GRIS, false));

        Icono mic = new Icono(this, Icono.MIC, AZUL);
        LinearLayout.LayoutParams lpm = new LinearLayout.LayoutParams(dp(78), dp(78));
        lpm.topMargin = dp(12);
        mic.setLayoutParams(lpm);
        mic.setOnClickListener(new View.OnClickListener() { public void onClick(View v) { dictar(); } });
        l.addView(mic);
        TextView td = texto("Dictar un aviso", 16, Color.WHITE, true);
        td.setPadding(0, dp(8), 0, 0);
        l.addView(td);
        l.addView(texto("Suena en el panel de la casa", 12, GRIS, false));

        l.addView(chip("Escribir con el teclado", 0xFF2A2B30, true, new View.OnClickListener() {
            public void onClick(View v) { escribir(); }
        }), margen(dp(14)));

        TextView r = texto("Rápidos", 12, GRIS, true);
        r.setPadding(0, dp(16), 0, dp(2));
        l.addView(r);
        for (final String s : RAPIDOS) l.addView(chip(s, CHIP, false, new View.OnClickListener() {
            public void onClick(View v) { enviar(s); }
        }), margen(dp(6)));

        lista.addView(l);
        raiz.addView(lista);
        setContentView(raiz);
    }

    @Override
    protected void onResume() {
        super.onResume();
        lista.requestFocus();  // así el bisel o la corona desplazan la lista
    }

    // ---------------------------------------------------------------- piezas
    int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    TextView texto(String s, int sp, int color, boolean negrita) {
        TextView t = new TextView(this);
        t.setText(s);
        t.setTextSize(sp);
        t.setTextColor(color);
        t.setGravity(Gravity.CENTER);
        if (negrita) t.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        return t;
    }

    LinearLayout.LayoutParams margen(int arriba) {
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, dp(52));
        lp.topMargin = arriba;
        return lp;
    }

    TextView chip(String s, int fondo, boolean centrado, View.OnClickListener f) {
        TextView t = texto(s, 15, Color.WHITE, false);
        t.setGravity(Gravity.CENTER_VERTICAL | (centrado ? Gravity.CENTER_HORIZONTAL : Gravity.START));
        t.setPadding(dp(18), 0, dp(14), 0);
        t.setSingleLine(true);
        t.setEllipsize(android.text.TextUtils.TruncateAt.END);
        GradientDrawable g = new GradientDrawable();
        g.setColor(fondo);
        g.setCornerRadius(dp(26));
        t.setBackground(new RippleDrawable(ColorStateList.valueOf(0x33FFFFFF), g, null));
        t.setClickable(true);
        t.setOnClickListener(f);
        return t;
    }

    // ---------------------------------------------------------------- acciones
    void dictar() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO");
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Dicta el aviso");
        try { startActivityForResult(i, DICTAR); } catch (ActivityNotFoundException e) { escribir(); }
    }

    /** Pantalla propia para escribir: el texto arriba y un botón grande de Enviar. Cualquier tecla de acción también envía. */
    void escribir() {
        if (capa != null) raiz.removeView(capa);
        capa = new LinearLayout(this);
        capa.setOrientation(LinearLayout.VERTICAL);
        capa.setGravity(Gravity.CENTER);
        capa.setBackgroundColor(Color.BLACK);
        capa.setClickable(true);
        int pad = Math.round(getResources().getDisplayMetrics().widthPixels * 0.14f);
        capa.setPadding(pad, 0, pad, 0);
        capa.addView(texto("Escribe el aviso", 13, GRIS, false));
        final EditText e = new EditText(this);
        e.setTextColor(Color.WHITE);
        e.setTextSize(17);
        e.setGravity(Gravity.CENTER);
        e.setHint("Toca para escribir");
        e.setHintTextColor(0xFF5F6368);
        e.setBackgroundTintList(ColorStateList.valueOf(AZUL));
        e.setImeOptions(EditorInfo.IME_ACTION_SEND);
        e.setInputType(android.text.InputType.TYPE_CLASS_TEXT | android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        e.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            public boolean onEditorAction(TextView v, int id, android.view.KeyEvent k) {
                // Samsung manda "Listo" o Enter según el teclado: cualquiera de los dos envía
                String s = e.getText().toString().trim();
                if (!s.isEmpty()) enviar(s);
                return true;
            }
        });
        LinearLayout.LayoutParams lpe = new LinearLayout.LayoutParams(-1, -2);
        lpe.topMargin = dp(6);
        capa.addView(e, lpe);
        TextView env = chip("Enviar", AZUL, true, new View.OnClickListener() {
            public void onClick(View v) {
                String s = e.getText().toString().trim();
                if (!s.isEmpty()) enviar(s);
            }
        });
        env.setTypeface(Typeface.create("sans-serif-medium", Typeface.NORMAL));
        capa.addView(env, margen(dp(14)));
        raiz.addView(capa, new FrameLayout.LayoutParams(-1, -1));
        e.requestFocus();
        ui.postDelayed(new Runnable() {
            public void run() {
                android.view.inputmethod.InputMethodManager im =
                        (android.view.inputmethod.InputMethodManager) getSystemService(INPUT_METHOD_SERVICE);
                if (im != null) im.showSoftInput(e, 0);
            }
        }, 200);
    }

    /** Atrás cierra la pantalla de escribir o el error; si no hay ninguna, sale de la app. */
    @Override
    public void onBackPressed() {
        if (capa != null) { raiz.removeView(capa); capa = null; lista.requestFocus(); return; }
        super.onBackPressed();
    }

    @Override
    protected void onActivityResult(int req, int res, Intent data) {
        super.onActivityResult(req, res, data);
        if (req != DICTAR || res != RESULT_OK || data == null) return;
        ArrayList<String> r = data.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS);
        if (r != null && !r.isEmpty() && !r.get(0).trim().isEmpty()) {
            String s = r.get(0).trim();
            enviar(Character.toUpperCase(s.charAt(0)) + s.substring(1));
        }
    }

    /** Pantalla encima de la lista: 0 enviando, 1 enviado (y se cierra), 2 error (tocar para volver). */
    void mostrar(int tipo, String titulo, String detalle) {
        if (capa != null) raiz.removeView(capa);
        capa = new LinearLayout(this);
        capa.setOrientation(LinearLayout.VERTICAL);
        capa.setGravity(Gravity.CENTER);
        capa.setBackgroundColor(Color.BLACK);
        capa.setClickable(true);
        int pad = Math.round(getResources().getDisplayMetrics().widthPixels * 0.14f);
        capa.setPadding(pad, 0, pad, 0);
        View icono;
        if (tipo == 0) {
            ProgressBar pb = new ProgressBar(this);
            pb.setIndeterminateTintList(ColorStateList.valueOf(AZUL));
            icono = pb;
        } else {
            icono = new Icono(this, tipo == 1 ? Icono.LISTO : Icono.ERROR, tipo == 1 ? VERDE : ROJO);
        }
        capa.addView(icono, new LinearLayout.LayoutParams(dp(64), dp(64)));
        TextView t = texto(titulo, 18, Color.WHITE, true);
        t.setPadding(0, dp(12), 0, dp(4));
        capa.addView(t);
        TextView d = texto(detalle, 13, GRIS, false);
        d.setMaxLines(3);
        d.setEllipsize(android.text.TextUtils.TruncateAt.END);
        capa.addView(d);
        if (tipo == 2) capa.setOnClickListener(new View.OnClickListener() {
            public void onClick(View v) { raiz.removeView(capa); capa = null; }
        });
        raiz.addView(capa, new FrameLayout.LayoutParams(-1, -1));
    }

    void enviar(final String texto) {
        mostrar(0, "Enviando", texto);
        new Thread() {
            public void run() {
                boolean ok;
                try {
                    String url = BuildConfig.URL_SCRIPT + "?a=mensaje_nuevo&k=" + URLEncoder.encode(BuildConfig.CLAVE, "UTF-8")
                            + "&texto=" + URLEncoder.encode(texto, "UTF-8");
                    HttpURLConnection c = (HttpURLConnection) new URL(url).openConnection();
                    c.setConnectTimeout(15000);
                    c.setReadTimeout(30000);
                    int codigo = c.getResponseCode();
                    InputStream in = c.getInputStream();
                    StringBuilder sb = new StringBuilder();
                    byte[] buf = new byte[4096];
                    int n;
                    while ((n = in.read(buf)) > 0 && sb.length() < 2000) sb.append(new String(buf, 0, n, "UTF-8"));
                    in.close();
                    ok = codigo == 200 && !sb.toString().contains("\"error\"");
                } catch (Exception e) {
                    ok = false;
                }
                final boolean bien = ok;
                ui.post(new Runnable() {
                    public void run() {
                        Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
                        if (v != null) v.vibrate(VibrationEffect.createOneShot(bien ? 60 : 300, VibrationEffect.DEFAULT_AMPLITUDE));
                        if (bien) {
                            mostrar(1, "Enviado", texto);
                            ui.postDelayed(new Runnable() { public void run() { finish(); } }, 1600);
                        } else {
                            mostrar(2, "No se envió", "Revisa la conexión del reloj. Toca para volver.");
                        }
                    }
                });
            }
        }.start();
    }

    // ---------------------------------------------------------------- íconos dibujados
    static class Icono extends View {
        static final int MIC = 0, LISTO = 1, ERROR = 2;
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
            p.setStyle(Paint.Style.FILL);
            p.setColor(isPressed() ? (color & 0x00FFFFFF) | 0xBB000000 : color);
            c.drawCircle(cx, cy, s / 2f, p);
            p.setColor(Color.WHITE);
            p.setStrokeCap(Paint.Cap.ROUND);
            p.setStrokeJoin(Paint.Join.ROUND);
            if (tipo == MIC) {
                float w = s * 0.2f, h = s * 0.32f, top = cy - s * 0.25f;
                c.drawRoundRect(new RectF(cx - w / 2, top, cx + w / 2, top + h), w / 2, w / 2, p);
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(s * 0.05f);
                float r = s * 0.17f, centro = top + h - w / 2;
                c.drawArc(new RectF(cx - r, centro - r, cx + r, centro + r), 0, 180, false, p);
                c.drawLine(cx, centro + r, cx, centro + r + s * 0.08f, p);
                c.drawLine(cx - s * 0.08f, centro + r + s * 0.08f, cx + s * 0.08f, centro + r + s * 0.08f, p);
            } else if (tipo == LISTO) {
                p.setStyle(Paint.Style.STROKE);
                p.setStrokeWidth(s * 0.08f);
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
