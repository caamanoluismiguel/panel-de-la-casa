package casa.reloj;

import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Bundle;
import android.os.Handler;
import android.os.VibrationEffect;
import android.os.Vibrator;
import android.speech.RecognizerIntent;
import android.view.Gravity;
import android.view.View;
import android.view.inputmethod.EditorInfo;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ScrollView;
import android.widget.TextView;

import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.net.URLEncoder;
import java.util.ArrayList;

/** Manda un aviso al panel de la casa: dictado o una frase rápida. Va directo a Google, sin el Mac. */
public class Aviso extends Activity {
    static final String[] RAPIDOS = {"Ya voy llegando", "Ya llegué", "Bajen a comer", "Llámame cuando puedas", "Estoy en camino, 15 minutos"};
    static final int DICTAR = 1;
    TextView estado;
    final Handler ui = new Handler();

    @Override
    protected void onCreate(Bundle b) {
        super.onCreate(b);
        ScrollView sv = new ScrollView(this);
        sv.setBackgroundColor(Color.BLACK);
        LinearLayout l = new LinearLayout(this);
        l.setOrientation(LinearLayout.VERTICAL);
        l.setGravity(Gravity.CENTER_HORIZONTAL);
        int pad = dp(24);
        l.setPadding(pad, dp(30), pad, dp(48));
        TextView t = new TextView(this);
        t.setText("Aviso al panel");
        t.setTextColor(Color.WHITE);
        t.setTextSize(16);
        t.setTypeface(Typeface.DEFAULT_BOLD);
        t.setGravity(Gravity.CENTER);
        l.addView(t);
        estado = new TextView(this);
        estado.setTextColor(0xFF9C9CA4);
        estado.setTextSize(12);
        estado.setGravity(Gravity.CENTER);
        estado.setText("Se ve y suena en la casa");
        l.addView(estado);
        l.addView(boton("Dictar", 0xFF0A6CFF, new View.OnClickListener() {
            public void onClick(View v) { dictar(); }
        }));
        l.addView(boton("Escribir", 0xFF2C2C2E, new View.OnClickListener() {
            public void onClick(View v) { escribir(); }
        }));
        for (final String r : RAPIDOS) l.addView(boton(r, 0xFF1C1C1E, new View.OnClickListener() {
            public void onClick(View v) { enviar(r); }
        }));
        sv.addView(l);
        setContentView(sv);
    }

    Button boton(String txt, int color, View.OnClickListener f) {
        Button b = new Button(this);
        b.setText(txt);
        b.setAllCaps(false);
        b.setTextColor(Color.WHITE);
        b.setTextSize(15);
        GradientDrawable g = new GradientDrawable();
        g.setColor(color);
        g.setCornerRadius(dp(26));
        b.setBackground(g);
        b.setOnClickListener(f);
        LinearLayout.LayoutParams lp = new LinearLayout.LayoutParams(-1, dp(52));
        lp.topMargin = dp(8);
        b.setLayoutParams(lp);
        return b;
    }

    int dp(int v) { return Math.round(v * getResources().getDisplayMetrics().density); }

    void dictar() {
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "es-CO");
        i.putExtra(RecognizerIntent.EXTRA_PROMPT, "Dicta el aviso");
        try { startActivityForResult(i, DICTAR); } catch (ActivityNotFoundException e) { escribir(); }
    }

    /** Teclado del reloj (también trae su propio botón de voz). */
    void escribir() {
        final EditText e = new EditText(this);
        e.setTextColor(Color.WHITE);
        e.setHint("Escribe el aviso");
        e.setImeOptions(EditorInfo.IME_ACTION_SEND);
        e.setSingleLine(true);
        e.setOnEditorActionListener(new TextView.OnEditorActionListener() {
            public boolean onEditorAction(TextView v, int id, android.view.KeyEvent k) {
                String s = e.getText().toString().trim();
                if (!s.isEmpty()) enviar(s);
                return true;
            }
        });
        new android.app.AlertDialog.Builder(this).setView(e).setPositiveButton("Enviar", new android.content.DialogInterface.OnClickListener() {
            public void onClick(android.content.DialogInterface d, int w) {
                String s = e.getText().toString().trim();
                if (!s.isEmpty()) enviar(s);
            }
        }).show();
        e.requestFocus();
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

    void enviar(final String texto) {
        estado.setText("Enviando…");
        new Thread() {
            public void run() {
                String fin;
                boolean ok = false;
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
                    fin = ok ? "Enviado: " + texto : "El panel no lo aceptó";
                } catch (Exception e) {
                    fin = "Sin conexión. Inténtalo otra vez.";
                }
                final String f = fin;
                final boolean bien = ok;
                ui.post(new Runnable() {
                    public void run() {
                        estado.setText(f);
                        estado.setTextColor(bien ? 0xFF30D158 : 0xFFFF453A);
                        Vibrator v = (Vibrator) getSystemService(VIBRATOR_SERVICE);
                        if (v != null) v.vibrate(VibrationEffect.createOneShot(bien ? 60 : 300, VibrationEffect.DEFAULT_AMPLITUDE));
                    }
                });
            }
        }.start();
    }
}
