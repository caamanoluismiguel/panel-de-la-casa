package casa.panel;

import java.util.ArrayList;
import java.util.Arrays;
import java.util.List;

/** Prueba de ColaPantalla con el JDK, sin Android. La corre pruebas/teclado.test.js. */
final class ColaPantallaPrueba {
    private static List<String> salio;
    private static ColaPantalla nueva() {
        salio = new ArrayList<String>();
        return new ColaPantalla(new ColaPantalla.Salida() { public void mandar(String js) { salio.add(js); } });
    }
    private static void igual(String que, String... espera) {
        if (!salio.equals(Arrays.asList(espera))) throw new AssertionError(que + ": salió " + salio);
        System.out.println("bien: " + que);
    }

    public static void main(String[] a) {
        ColaPantalla c = nueva();
        c.respuesta("r1", 0); c.ultimo("luz", "l1", 0);
        igual("sin escribir, todo sale de una vez", "r1", "l1");

        c = nueva();
        c.escribiendo(true, 0);
        c.ultimo("luz", "l1", 10); c.respuesta("r1", 20); c.ultimo("mov", "m1", 30);
        c.ultimo("luz", "l2", 40); c.respuesta("r2", 50);
        igual("escribiendo no sale nada");
        c.escribiendo(false, 60);
        igual("al terminar: respuestas en orden y solo el último aviso de cada clase", "r1", "r2", "l2", "m1");
        c.respuesta("r3", 70); c.escribiendo(false, 80);
        igual("después sigue normal y no se repite nada", "r1", "r2", "l2", "m1", "r3");

        c = nueva();
        c.escribiendo(true, 0); c.respuesta("r1", 10);
        c.escribiendo(true, 50000);
        if (!c.enEspera(109999)) throw new AssertionError("cada tecla renueva el minuto");
        igual("cada tecla renueva el minuto");
        c.enEspera(110000);
        igual("se vence sola aunque falte el aviso de terminar", "r1");
        c.respuesta("r2", 110001);
        igual("vencida, ya no espera", "r1", "r2");

        c = nueva();
        c.escribiendo(true, 0); c.respuesta("vieja", 10); c.respuesta("nueva", 70000);
        igual("si una respuesta la encuentra vencida, salen en orden", "vieja", "nueva");

        c = nueva();
        c.escribiendo(true, 0); c.respuesta("r1", 10); c.olvidar(); c.escribiendo(false, 20); c.respuesta("r2", 30);
        igual("al recargar la página se olvida lo guardado", "r2");

        c = nueva();
        c.respuesta("f(\"a\u2028b\u2029c\")", 0);
        igual("los saltos U+2028 y U+2029 van escapados", "f(\"a\\u2028b\\u2029c\")");
    }
}
