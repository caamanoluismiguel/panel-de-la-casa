package casa.panel;

import org.json.JSONArray;
import org.json.JSONObject;

import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.InetAddress;
import java.net.SocketTimeoutException;
import java.security.MessageDigest;

import javax.crypto.Cipher;
import javax.crypto.spec.IvParameterSpec;
import javax.crypto.spec.SecretKeySpec;

/**
 * La aspiradora Xiaomi E5 por el Wi-Fi de la casa, sin nube y sin el Mac (protocolo miIO,
 * puerto UDP 54321, cifrado AES con el token del equipo). Mismas órdenes que projects/aspiradora.
 */
final class Aspiradora {
    private static final String[] ESTADO = {"", "Quieta", "Limpiando", "En pausa", "Con un problema", "Cargando", "Volviendo a la base", "Carga completa"};
    private static final String[] FALLA = {"", "Rueda izquierda trabada", "Rueda derecha trabada", "Parachoques trabado",
            "Cepillo lateral enredado", "Sensor de caída: ¿un borde o escalón?", "Una rueda en el aire", "Error del ventilador",
            "Batería baja", "Error de carga", "Atrapada, no puede salir", "Error en la rueda izquierda", "Error en la rueda derecha",
            "Error del cepillo lateral", "Error de batería", "Piso inclinado"};

    private final byte[] token, clave, iv;
    private final InetAddress ip;
    private int id = (int) (System.currentTimeMillis() % 10000);

    Aspiradora() throws Exception {
        if (BuildConfig.MIIO_IP.isEmpty() || BuildConfig.MIIO_TOKEN.length() != 32) throw new Exception("aspiradora sin configurar");
        ip = InetAddress.getByName(BuildConfig.MIIO_IP);
        token = hex(BuildConfig.MIIO_TOKEN);
        clave = md5(token);
        iv = md5(unir(clave, token));
    }

    /**
     * orden: estado | limpiar | bordes | punto | pausa | seguir | parar | base | encontrar | potencia0, 1 o 2
     * Si la orden falla, el mensaje dice qué se sabe: "no salió" (no llegó a mandarse) o "sin confirmar"
     * (se mandó y no contestó: puede que la haya hecho). Una orden que ya salió nunca se repite sola.
     */
    String hacer(String orden) throws Exception {
        if ("estado".equals(orden)) return estado().toString();
        if (orden.matches("potencia[012]")) poner(2, 5, orden.charAt(8) - '0');
        else if ("limpiar".equals(orden) || "bordes".equals(orden) || "punto".equals(orden)) {
            poner(2, 4, "limpiar".equals(orden) ? 1 : "punto".equals(orden) ? 2 : 3);
            accion(2, 1);
        } else if ("pausa".equals(orden)) accion(2, 3);
        else if ("seguir".equals(orden)) accion(2, 4);
        else if ("parar".equals(orden)) accion(2, 2);
        else if ("base".equals(orden)) accion(2, 8);
        else if ("encontrar".equals(orden)) accion(4, 1);
        else throw new Exception("orden desconocida");
        try {
            return estado().put("aceptada", true).toString();
        } catch (Exception e) {
            return "{\"aceptada\":true}";   // aceptó la orden, pero todavía no dice cómo está
        }
    }

    /** Cambia un ajuste. No mueve la aspiradora, así que se puede repetir. */
    private void poner(int siid, int piid, int valor) throws Exception {
        JSONObject o;
        try {
            o = enviar("set_properties", new JSONArray().put(prop(siid, piid).put("value", valor)), true);
        } catch (Exception e) {
            throw new Exception("no salió: " + e.getMessage());
        }
        JSONArray r = o.optJSONArray("result");
        if (r != null && r.length() > 0 && r.getJSONObject(0).optInt("code", 0) != 0) throw new Exception("la aspiradora no aceptó la orden");
    }

    private JSONObject estado() throws Exception {
        int[][] pares = {{2, 1}, {2, 2}, {2, 4}, {2, 6}, {2, 7}, {3, 1}, {3, 2}, {6, 1}, {7, 1}, {2, 5}};
        JSONArray pedir = new JSONArray();
        for (int[] p : pares) pedir.put(prop(p[0], p[1]));
        JSONArray r = enviar("get_properties", pedir, true).getJSONArray("result");
        int[] v = new int[pares.length];
        for (int i = 0; i < r.length(); i++) {
            JSONObject x = r.getJSONObject(i);
            for (int k = 0; k < pares.length; k++)
                if (x.optInt("siid") == pares[k][0] && x.optInt("piid") == pares[k][1]) v[k] = x.optInt("value", 0);
        }
        return new JSONObject()
                .put("codigo", v[0])
                .put("estado", v[0] > 0 && v[0] < ESTADO.length ? ESTADO[v[0]] : "Estado " + v[0])
                .put("falla", v[1] > 0 && v[1] < FALLA.length ? FALLA[v[1]] : "")
                .put("modo", v[2] == 2 ? "punto" : v[2] == 3 ? "bordes" : "zigzag")
                .put("m2", v[3]).put("minutos", v[4])
                .put("bateria", v[5]).put("carga", v[6])
                .put("filtro", v[7]).put("cepillo", v[8]).put("potencia", v[9]);
    }

    private void accion(int siid, int aiid) throws Exception {
        JSONObject r = enviar("action", new JSONObject().put("did", "x").put("siid", siid).put("aiid", aiid)
                .put("in", new JSONArray()), false).optJSONObject("result");
        if (r != null && r.optInt("code", 0) != 0) throw new Exception("la aspiradora no aceptó la orden");
    }

    private static JSONObject prop(int siid, int piid) throws Exception {
        return new JSONObject().put("did", "x").put("siid", siid).put("piid", piid);
    }

    /** Saludo para saber el id del equipo y su reloj; luego la orden cifrada. Si no contesta prueba otra vez,
     *  pero una orden que mueve la aspiradora (repetible = false) no se repite después de haber salido. */
    private JSONObject enviar(String metodo, Object params, boolean repetible) throws Exception {
        Exception ultimo = null;
        for (int intento = 0; intento < 2; intento++) {
            DatagramSocket s = new DatagramSocket();
            boolean salio = false;
            try {
                s.setSoTimeout(2500);
                byte[] hola = new byte[32];
                for (int i = 0; i < 32; i++) hola[i] = (byte) 0xff;
                hola[0] = 0x21; hola[1] = 0x31; hola[2] = 0; hola[3] = 0x20;
                s.send(new DatagramPacket(hola, 32, ip, 54321));
                byte[] buf = new byte[4096];
                DatagramPacket resp = new DatagramPacket(buf, buf.length);
                s.receive(resp);
                byte[] did = sub(buf, 8, 4);
                long sello = ((buf[12] & 0xffL) << 24) | ((buf[13] & 0xffL) << 16) | ((buf[14] & 0xffL) << 8) | (buf[15] & 0xffL);

                String json = new JSONObject().put("id", siguiente()).put("method", metodo).put("params", params).toString();
                byte[] cifrado = aes(Cipher.ENCRYPT_MODE, json.getBytes("UTF-8"));
                byte[] p = new byte[32 + cifrado.length];
                p[0] = 0x21; p[1] = 0x31; p[2] = (byte) (p.length >> 8); p[3] = (byte) p.length;
                System.arraycopy(did, 0, p, 8, 4);
                long st = sello + 1;
                p[12] = (byte) (st >> 24); p[13] = (byte) (st >> 16); p[14] = (byte) (st >> 8); p[15] = (byte) st;
                System.arraycopy(cifrado, 0, p, 32, cifrado.length);
                byte[] suma = md5(unir(unir(sub(p, 0, 16), token), cifrado));
                System.arraycopy(suma, 0, p, 16, 16);
                salio = true;
                s.send(new DatagramPacket(p, p.length, ip, 54321));

                resp = new DatagramPacket(buf, buf.length);
                s.receive(resp);
                int largo = ((buf[2] & 0xff) << 8) | (buf[3] & 0xff);
                String txt = new String(aes(Cipher.DECRYPT_MODE, sub(buf, 32, largo - 32)), "UTF-8").replace("\u0000", "").trim();
                JSONObject o = new JSONObject(txt);
                if (o.has("error")) throw new Rechazo();
                return o;
            } catch (Rechazo e) {
                throw e;
            } catch (Exception e) {
                if (salio && !repetible) throw new Exception("sin confirmar: la orden salió, pero no contestó");
                ultimo = e instanceof SocketTimeoutException ? new Exception("no responde (puede estar dormida)") : e;
            } finally {
                s.close();
            }
        }
        throw repetible ? ultimo : new Exception("no salió: " + ultimo.getMessage());
    }

    private static final class Rechazo extends Exception {
        Rechazo() { super("la aspiradora no aceptó la orden"); }
    }

    private synchronized int siguiente() { return ++id; }

    private byte[] aes(int modo, byte[] datos) throws Exception {
        Cipher c = Cipher.getInstance("AES/CBC/PKCS5Padding");
        c.init(modo, new SecretKeySpec(clave, "AES"), new IvParameterSpec(iv));
        return c.doFinal(datos);
    }

    private static byte[] md5(byte[] b) throws Exception { return MessageDigest.getInstance("MD5").digest(b); }

    private static byte[] unir(byte[] a, byte[] b) {
        byte[] r = new byte[a.length + b.length];
        System.arraycopy(a, 0, r, 0, a.length);
        System.arraycopy(b, 0, r, a.length, b.length);
        return r;
    }

    private static byte[] sub(byte[] a, int desde, int n) {
        byte[] r = new byte[n];
        System.arraycopy(a, desde, r, 0, n);
        return r;
    }

    private static byte[] hex(String s) {
        byte[] r = new byte[s.length() / 2];
        for (int i = 0; i < r.length; i++) r[i] = (byte) Integer.parseInt(s.substring(2 * i, 2 * i + 2), 16);
        return r;
    }
}
