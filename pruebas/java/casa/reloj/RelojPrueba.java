package casa.reloj;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.HashSet;
import java.util.List;

/** Lo que el reloj promete: no perder textos, no avisar dos veces, no decir «Enviado» sin prueba. Sin Android. */
public class RelojPrueba {
    static void igual(Object a, Object b, String que) {
        if (a == null ? b != null : !a.equals(b)) throw new AssertionError(que + ": esperaba " + b + " y dio " + a);
    }
    static void si(boolean b, String que) { if (!b) throw new AssertionError(que); }

    static class Memoria implements Guardado.Caja {
        String s = "";
        public String leer() { return s; }
        public boolean guardar(String x) { s = x; return true; }
    }

    // ---------------------------------------------------------------- red de mentiras
    static class Red implements Envio.Red {
        final List<Envio.Respuesta> van = new ArrayList<>();
        final List<String> pedidos = new ArrayList<>();
        Red(Envio.Respuesta... r) { van.addAll(Arrays.asList(r)); }
        public Envio.Respuesta pedir(String accion, String... p) {
            pedidos.add(accion + " " + String.join("|", p));
            if (van.isEmpty()) throw new AssertionError("petición de más: " + accion);
            return van.remove(0);
        }
    }
    static Envio.Respuesta noSale() { return new Envio.Respuesta(); }
    static Envio.Respuesta callada() { Envio.Respuesta r = noSale(); r.salio = true; return r; }
    static Envio.Respuesta dice() { Envio.Respuesta r = callada(); r.llego = true; return r; }
    static Envio.Respuesta ok() { Envio.Respuesta r = dice(); r.ok = true; return r; }
    static Envio.Respuesta motivo(String m) { Envio.Respuesta r = dice(); r.motivo = m; return r; }
    static Envio.Respuesta error(String e) { Envio.Respuesta r = dice(); r.error = e; return r; }
    static Envio.Respuesta datos(Envio.Fila... f) { Envio.Respuesta r = dice(); r.tareas = Arrays.asList(f); r.mensajes = r.tareas; return r; }
    static Envio.Fila fila(String id, String texto, boolean hecha) { return new Envio.Fila(id, texto, "Ana", hecha); }

    static Cola.Item charla(String re) { Cola.Item i = Cola.Item.nuevo(Cola.CHARLA, "Leo", re); i.texto = "Sí, dale"; return i; }
    static Cola.Item lista(String tipo) { Cola.Item i = Cola.Item.nuevo(tipo, "Ana", ""); i.texto = "Comprar pan"; i.antes = "viejo1"; return i; }

    static void cola() {
        Memoria m = new Memoria();
        Cola.Item i = charla("abc12345");
        i.texto = "Tab\t, renglón\n y | ; 💛 & ñ"; i.igual = true; i.duda = true;
        si(i.id.matches("[A-Za-z0-9_-]{8,40}"), "id del contrato");
        si(!i.id.equals(Cola.idNuevo()), "ids distintos");
        new Cola(m).poner(i);
        Cola.Item j = new Cola(m).buscar(i.id);   // otra Cola: como si la app se hubiera cerrado
        igual(j.linea(), i.linea(), "va y vuelve");
        igual(j.texto, i.texto, "texto intacto");
        igual(j.antes, null, "antes sin saber");
        si(!m.s.matches("(?s).*\\s.*"), "sin espacios ni saltos: Android los cambia al releer las preferencias");
        j.antes = ""; igual(Cola.Item.de(j.linea()).antes, "", "antes vacío no es lo mismo que no saber");
        j.estado = Cola.Estado.ENVIANDO;
        Cola c = new Cola(m);
        c.poner(j);
        igual(c.lista().size(), 1, "mismo id, no se repite");
        igual(c.abandonados(new HashSet<>(Collections.singleton(j.id))).size(), 0, "se está enviando");
        igual(c.abandonados(new HashSet<String>()).size(), 1, "la app se cerró en la mitad");
        igual(c.buscar(j.id).estado, Cola.Estado.DUDA, "no se sabe");
        si(c.buscar(j.id).duda, "queda anotada la duda");
        for (int k = 0; k < 60; k++) c.poner(charla(""));
        igual(c.buscar(j.id).texto, i.texto, "nunca bota uno viejo");
        c.quitar(j.id);
        igual(c.buscar(j.id), null, "quitado");
    }

    static void charla() {
        Cola.Item i = charla("abc12345");
        Red r = new Red(ok());
        igual(Envio.intentar(i, "Ana", r), Envio.Fin.ENVIADO, "ok");
        igual(r.pedidos.get(0), "charla_enviar id|" + i.id + "|de|Ana|para|Leo|texto|Sí, dale|re|abc12345", "petición");

        igual(Envio.intentar(charla(""), "Ana", new Red(dice())), Envio.Fin.RECHAZADO, "sin ok:true nunca es Enviado");
        igual(Envio.intentar(charla(""), "Ana", new Red(motivo("datos"))), Envio.Fin.RECHAZADO, "datos");
        igual(Envio.intentar(charla(""), "Ana", new Red(error("interno"))), Envio.Fin.DUDA, "interno");

        i = charla("");
        igual(Envio.intentar(i, "Ana", new Red(motivo("espera"))), Envio.Fin.ESPERA, "espera");
        igual(i.estado, Cola.Estado.ESPERA, "estado espera");
        i.igual = true;
        r = new Red(ok());
        igual(Envio.intentar(i, null, r), Envio.Fin.ENVIADO, "igual");
        si(r.pedidos.get(0).endsWith("|igual|1") && r.pedidos.get(0).contains(i.id), "mismo id con igual=1");

        i = charla("");
        igual(Envio.intentar(i, "Ana", new Red(noSale())), Envio.Fin.NO_SALIO, "no salió");
        si(!i.duda, "no salir no es duda");
        igual(Envio.intentar(i, "Ana", new Red(callada())), Envio.Fin.DUDA, "sin respuesta no es falla");
        igual(Envio.intentar(i, "Ana", new Red(noSale())), Envio.Fin.DUDA, "un reintento que no sale no quita la duda");
        r = new Red(ok());
        Envio.intentar(i, "Ana", r);
        si(r.pedidos.get(0).contains("id|" + i.id + "|"), "reintenta con el mismo id");
    }

    static void scriptViejo() {
        Cola.Item i = charla("");
        Red r = new Red(error("accion"), ok());
        igual(Envio.intentar(i, "Ana", r), Envio.Fin.ENVIADO, "toque");
        igual(r.pedidos.get(1), "toque para|Leo|texto|Sí, dale", "toque a esa persona");
        i = charla(""); i.para = "";
        r = new Red(error("accion"), callada());
        igual(Envio.intentar(i, null, r), Envio.Fin.DUDA, "toque sin respuesta");
        igual(r.pedidos.get(1), "toque para|Ambos|texto|Sí, dale", "sin saber a quién, como antes");
        si(i.sinId, "se avisa que puede quedar dos veces");
        igual(Envio.intentar(charla(""), "Ana", new Red(error("accion"), dice())), Envio.Fin.RECHAZADO, "toque sin ok");
    }

    static void listas() {
        Cola.Item i = lista(Cola.TAREA);
        igual(Envio.intentar(i, "Ana", new Red(datos(fila("viejo1", "Comprar pan", false), fila(i.id, "Comprar pan", false)))), Envio.Fin.ENVIADO, "script nuevo: por id");
        igual(Envio.intentar(lista(Cola.TAREA), "Ana", new Red(datos(fila("nuevo2", "Comprar  pan ", false)))), Envio.Fin.ENVIADO, "script viejo: por texto");
        i = lista(Cola.TAREA);
        igual(Envio.intentar(i, "Ana", new Red(datos(fila("viejo1", "Comprar pan", false)))), Envio.Fin.RECHAZADO, "la lista llena no agrega y no lo dice");
        igual(i.motivo, "llena", "motivo");

        // script nuevo: manda lo que dice, no el parecido de los textos
        i = lista(Cola.TAREA); i.antes = null;
        Envio.Respuesta no = datos(fila("viejo1", "Comprar pan", false)); no.rechazo = "lleno";
        igual(Envio.intentar(i, "Ana", new Red(no)), Envio.Fin.RECHAZADO, "llena, aunque haya otra igual");
        igual(i.motivo, "llena", "motivo del script nuevo");
        i = lista(Cola.TAREA);
        Envio.Respuesta si = datos(); si.recibida = i.id;
        igual(Envio.intentar(i, "Ana", new Red(si)), Envio.Fin.ENVIADO, "se guardó y alguien ya la borró: no es lista llena");

        i = lista(Cola.AVISO);
        igual(Envio.intentar(i, "Ana", new Red(callada())), Envio.Fin.DUDA, "aviso sin respuesta");
        Red r = new Red(datos(fila("nuevo2", "Comprar pan", false)));
        igual(Envio.intentar(i, "Ana", r), Envio.Fin.ENVIADO, "ya estaba: no lo manda otra vez");
        igual(r.pedidos.size(), 1, "solo miró");
        i.duda = true;
        r = new Red(datos(fila("viejo1", "Comprar pan", false)), datos(fila("nuevo2", "Comprar pan", false)));
        igual(Envio.intentar(i, "Ana", r), Envio.Fin.ENVIADO, "el de ayer no cuenta: sí lo manda");
        igual(r.pedidos.size(), 2, "miró y mandó");
        i.duda = true;
        igual(Envio.intentar(i, "Ana", new Red(noSale())), Envio.Fin.DUDA, "si no puede mirar, no repite");
        igual(Envio.conEseTexto("pan", datos(fila("a", "pan ", false), fila("b", "x", false), fila("c", "pan", true)).tareas), "a,c", "ids de antes");
        igual(Envio.conEseTexto("pan", null), null, "sin datos");
    }

    static void marcas() {
        Marcas m = new Marcas();
        si(m.tocar("t", false), "primer toque");
        si(!m.tocar("t", false), "segundo toque mientras guarda");
        si(m.hecha("t", false), "se ve tachada de una vez");
        Red r = new Red(datos(fila("t", "x", true)));
        si(m.cerrar("t", Envio.marcar("t", true, false, r)), "quedó");
        igual(r.pedidos.get(0), "tarea_marcar id|t|hecha|1", "petición");
        igual(m.estado("t"), Marcas.Estado.NADA, "limpio");

        m.tocar("t", false);
        si(!m.cerrar("t", Envio.marcar("t", true, false, new Red(noSale()))), "no salió");
        igual(m.estado("t"), Marcas.Estado.NO_QUEDO, "se dice");
        si(!m.hecha("t", false), "se ve como está en el panel");
        m.tocar("t", false);
        si(m.quiere("t"), "reintenta lo mismo");
        // el script viejo la volteó al revés, porque alguien ya la había tachado en la tablet
        si(!m.cerrar("t", Envio.marcar("t", true, false, new Red(datos(fila("t", "x", false))))), "quedó al revés");
        igual(m.estado("t"), Marcas.Estado.NO_QUEDO, "al revés no es listo");
        m.tocar("t", false);
        si(!m.cerrar("t", Envio.marcar("t", true, false, new Red(callada(), noSale()))), "sin respuesta");
        igual(m.estado("t"), Marcas.Estado.DUDA, "duda");
        m.tocar("t", false);
        r = new Red(datos(fila("t", "x", true)));
        si(m.cerrar("t", Envio.marcar("t", true, true, r)), "sí había quedado");
        igual(r.pedidos.get(0), "datos ", "con duda, primero mira: el script viejo la destacharía");
        m.tocar("t", false);
        si(m.cerrar("t", Envio.marcar("t", true, false, new Red(datos()))), "alguien la borró");
        m.tocar("t", false);
        si(!m.cerrar("t", Envio.marcar("t", true, false, new Red(error("interno"), datos(fila("t", "x", false))))), "error interno");
        igual(m.estado("t"), Marcas.Estado.NO_QUEDO, "miró y no quedó");
    }

    // ---------------------------------------------------------------- recibir
    static class Muneca implements Entrega.Reloj {
        boolean puede = true;
        int vibro;
        final List<String> mostro = new ArrayList<>(), confirmo = new ArrayList<>();
        public boolean mostrar(Bandeja.Carta c) { if (puede) mostro.add(c.texto); return puede; }
        public void vibrar() { vibro++; }
        public void confirmar(List<String> ids) { si(ids.size() <= Entrega.POR_LLAMADA, "de a pocos"); confirmo.addAll(ids); }
    }
    static Bandeja.Carta nueva(String id) { return Bandeja.Carta.de(id, "Sara", "hola " + id, 1000, true); }

    static void recibir() {
        Memoria b = new Memoria(), v = new Memoria();
        Muneca m = new Muneca();
        igual(Entrega.vuelta(Arrays.asList(nueva("id000001"), nueva("id000002")), new Bandeja(b), new Vistos(v), m), 0, "sin fallas");
        igual(m.vibro, 1, "un latido para todos");
        igual(m.confirmo, Arrays.asList("id000001", "id000002"), "confirma los dos");
        // se perdió la confirmación y además el reloj se reinició: vuelve a llegar
        Muneca m2 = new Muneca();
        Entrega.vuelta(Arrays.asList(nueva("id000001")), new Bandeja(b), new Vistos(v), m2);
        igual(m2.vibro, 0, "no vibra otra vez");
        igual(m2.mostro.size(), 0, "no se muestra otra vez");
        igual(m2.confirmo, Arrays.asList("id000001"), "confirma otra vez");

        Muneca muda = new Muneca();
        muda.puede = false;
        igual(Entrega.vuelta(Arrays.asList(nueva("id000003")), new Bandeja(b), new Vistos(v), muda), 1, "falla");
        si(muda.confirmo.isEmpty() && muda.vibro == 0, "lo que no se mostró no se confirma ni vibra");
        si(new Bandeja(b).buscar("id000003") != null, "pero se ve dentro de la app");
        Entrega.vuelta(Arrays.asList(nueva("id000003")), new Bandeja(b), new Vistos(v), m2);
        igual(m2.confirmo.get(1), "id000003", "cuando se puede, se muestra y se confirma");
        si(m2.vibro == 1, "y ahí sí vibra");

        List<Bandeja.Carta> muchas = new ArrayList<>();
        for (int i = 0; i < 45; i++) muchas.add(nueva("lote" + (1000 + i)));
        Muneca m3 = new Muneca();
        Entrega.vuelta(muchas, new Bandeja(b), new Vistos(v), m3);
        igual(m3.confirmo.size(), 45, "todas en tandas");
        si(new Bandeja(b).lista().size() <= Bandeja.TOPE, "bandeja con tope");
        Vistos vs = new Vistos(v);
        for (int i = 0; i < 500; i++) vs.poner("x" + i);
        igual(Guardado.renglones(v).size(), Vistos.TOPE, "memoria con tope");
        si(vs.tiene("x499") && !vs.tiene("x0"), "salen los más viejos");
    }

    static void recibirDeScriptViejo() {
        Memoria b = new Memoria(), v = new Memoria();
        Muneca m = new Muneca();
        m.puede = false;
        Bandeja.Carta c = Bandeja.Carta.de("", "Panel", "La batería está caliente", 5000, false);
        si(c.vieja, "sin id");
        Entrega.vuelta(Arrays.asList(c), new Bandeja(b), new Vistos(v), m);
        // el script ya la borró: la próxima consulta llega vacía
        m.puede = true;
        Entrega.vuelta(new ArrayList<Bandeja.Carta>(), new Bandeja(b), new Vistos(v), m);
        igual(m.mostro, Arrays.asList("La batería está caliente"), "no se pierde");
        igual(m.vibro, 1, "vibra al mostrarse");
        si(m.confirmo.isEmpty(), "sin id no hay qué confirmar");
        Entrega.vuelta(new ArrayList<Bandeja.Carta>(), new Bandeja(b), new Vistos(v), m);
        igual(m.vibro, 1, "una sola vez");
    }

    static void bandeja() {
        Bandeja b = new Bandeja(new Memoria());
        long ahora = Bandeja.DOS_DIAS + 5000;
        b.guardar(Bandeja.Carta.de("id000001", "Sara", "vieja", 1, true));
        b.guardar(Bandeja.Carta.de("id000002", "Sara", "dos", ahora, true));
        b.guardar(Bandeja.Carta.de("id000003", "Cielo", "luna", ahora, false));
        igual(b.paraVer(ahora, 3).size(), 2, "las de dos días ya no");
        b.mostrada("id000003");
        igual(b.paraVer(ahora, 3).size(), 1, "un aviso del sistema ya mostrado no espera respuesta");
        b.respondida("id000002");
        igual(b.paraVer(ahora, 3).size(), 0, "respondida");
    }

    static void gente() {
        List<String> p = Arrays.asList("Ana María", "Leo");
        igual(Gente.yo(p, "Leo"), "Leo", "exacto");
        igual(Gente.yo(p, "ana maria"), "Ana María", "tildes");
        igual(Gente.yo(p, "Ana"), "Ana María", "más corto");
        igual(Gente.yo(p, "Sara"), null, "no está");
        igual(Gente.yo(Arrays.asList("Ana María", "Ana Sofía"), "Ana"), null, "no adivina entre dos");
        igual(Gente.otros(p, "Ana María"), Arrays.asList("Leo"), "la otra persona");
        igual(Gente.otros(p, null), p, "sin saber quién soy, todos");
    }

    public static void main(String[] a) {
        cola(); charla(); scriptViejo(); listas(); marcas(); recibir(); recibirDeScriptViejo(); bandeja(); gente();
        System.out.println("bien");
    }
}
