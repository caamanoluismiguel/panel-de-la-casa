#!/bin/bash
# Construye panel.apk sin Gradle: aapt2 + javac + d8 + apksigner.
# Lee de ../google/despliegue.env (copia despliegue.env.example y llénalo):
#   URL_SCRIPT=https://script.google.com/macros/s/.../exec   dirección del script de Google
#   CLAVE=...                                                clave de la tablet (la da `configurar`)
#   URL_AYUDANTE=http://192.168.1.50:8080/                   computador de la casa con server.py (opcional)
#   WIFI_CLAVE=...                                           clave del Wi-Fi para el QR de invitados (opcional)
#   WIFI_INVITADOS=...                                       nombre de la red de invitados del router (opcional;
#                                                            sin él, el QR es de la red donde está la tablet)
#   MIIO_IP=... / MIIO_TOKEN=...                             aspiradora Xiaomi (opcional; si no, de ~/projects/aspiradora/.env)
#   CIELO_CLAVE=...                                          clave que muestra la app «Estación del cielo» (opcional)
# El asistente Lázaro (opcional) no va ahí: se leen huella y clave de ~/.config/lazaro/enlace, que crea su propio proyecto.
# Los nombres de los equipos del Wi-Fi salen de ../config.json (nombres_dispositivos, ocultar_dispositivos).
# Uso: ./construir.sh            (APK final en ../data/panel.apk)
#      ./construir.sh --prueba   (solo comprueba que compila, con datos de relleno)
set -euo pipefail
cd "$(dirname "$0")"

if [ "${1:-}" = "--prueba" ]; then
  URL_SCRIPT="https://script.google.com/macros/s/PRUEBA/exec"; CLAVE="prueba"; URL_AYUDANTE=""; SALIDA=build/prueba.apk
  CIELO_CLAVE=""; LAZARO_ENLACE=/nada; WIFI_CLAVE=""; WIFI_INVITADOS=""; MIIO_IP=""; MIIO_TOKEN=""; ASPIRADORA_ENV=/nada
else
  # shellcheck disable=SC1091
  source ../google/despliegue.env
  SALIDA=../data/panel.apk
fi
URL_MAC="${URL_AYUDANTE:-http://127.0.0.1:8080/}"
CIELO_CLAVE="${CIELO_CLAVE:-}"
LAZARO_ENLACE="${LAZARO_ENLACE:-$HOME/.config/lazaro/enlace}"
LAZARO_HUELLA=$(cat "$LAZARO_ENLACE/huella" 2>/dev/null || true); LAZARO_CLAVE=$(cat "$LAZARO_ENLACE/clave" 2>/dev/null || true)
WIFI_CLAVE="${WIFI_CLAVE:-}"
WIFI_INVITADOS="${WIFI_INVITADOS:-}"
ZONA="${ZONA:-America/Bogota}"   # zona horaria de la casa (la de la tablet puede estar mal)
# aspiradora Xiaomi (opcional): IP y token del equipo, de projects/aspiradora/.env o de despliegue.env
ASP_ENV="${ASPIRADORA_ENV:-$HOME/projects/aspiradora/.env}"
if [ -z "${MIIO_IP:-}" ] && [ -f "$ASP_ENV" ]; then
  MIIO_IP=$(grep '^MIIO_IP=' "$ASP_ENV" | cut -d= -f2- || true)
  MIIO_TOKEN=$(grep '^MIIO_TOKEN=' "$ASP_ENV" | cut -d= -f2- || true)
fi
MIIO_IP="${MIIO_IP:-}"; MIIO_TOKEN="${MIIO_TOKEN:-}"
# nombres de los equipos del Wi-Fi (config.json, fuera de git)
NOMBRES=$(python3 -c 'import json,sys;c=json.load(open(sys.argv[1]));print(json.dumps(c.get("nombres_dispositivos",{}),ensure_ascii=False))' ../config.json 2>/dev/null || echo '{}')
OCULTAR=$(python3 -c 'import json,sys;c=json.load(open(sys.argv[1]));print(json.dumps(c.get("ocultar_dispositivos",[]),ensure_ascii=False))' ../config.json 2>/dev/null || echo '[]')
case "$URL_MAC" in */) ;; *) URL_MAC="$URL_MAC/";; esac

SDK="$HOME/Library/Android/sdk"
BT="$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)"
JAR="$SDK/platforms/$(ls "$SDK/platforms" | sort -V | tail -1)/android.jar"
export JAVA_HOME="/opt/homebrew/opt/openjdk@21"
export PATH="$JAVA_HOME/bin:$PATH"

# Conscrypt (TLS 1.2 para Android 4.0), versión fija
CV=2.5.2
LIB=lib/conscrypt-android-$CV
if [ ! -d "$LIB" ]; then
  mkdir -p "$LIB"
  curl -sf -o "$LIB.aar" "https://repo1.maven.org/maven2/org/conscrypt/conscrypt-android/$CV/conscrypt-android-$CV.aar"
  unzip -q -o "$LIB.aar" -d "$LIB" && rm "$LIB.aar"
fi

rm -rf build && mkdir -p build/gen/casa/panel build/clases build/dex build/apk/lib

CODIGO=$(( $(date +%s) / 60 ))
MESES=(ene feb mar abr may jun jul ago sep oct nov dic)
NOMBRE="$(date +%-d) ${MESES[$((10#$(date +%m) - 1))]}, $(date +%H:%M)"

esc() { printf '%s' "$1" | sed 's/\\/\\\\/g; s/"/\\"/g'; }
cat > build/gen/casa/panel/BuildConfig.java <<EOF
package casa.panel;
final class BuildConfig {
    static final String URL_SCRIPT = "$(esc "$URL_SCRIPT")";
    static final String CLAVE = "$(esc "$CLAVE")";
    static final String URL_MAC = "$(esc "$URL_MAC")";
    static final String CIELO_CLAVE = "$(esc "$CIELO_CLAVE")";
    static final String LAZARO_HUELLA = "$(esc "$LAZARO_HUELLA")";
    static final String LAZARO_CLAVE = "$(esc "$LAZARO_CLAVE")";
    static final String WIFI_CLAVE = "$(esc "$WIFI_CLAVE")";
    static final String WIFI_INVITADOS = "$(esc "$WIFI_INVITADOS")";
    static final String ZONA = "$(esc "$ZONA")";
    static final String MIIO_IP = "$(esc "$MIIO_IP")";
    static final String MIIO_TOKEN = "$(esc "$MIIO_TOKEN")";
    static final String NOMBRES = "$(esc "$NOMBRES")";
    static final String OCULTAR = "$(esc "$OCULTAR")";
    static final int VERSION = $CODIGO;
    static final String VERSION_NOMBRE = "$(esc "$NOMBRE")";
}
EOF

"$BT/aapt2" link -o build/base.apk -I "$JAR" --manifest AndroidManifest.xml -A assets \
  --min-sdk-version 15 --target-sdk-version 17 --version-code "$CODIGO" --version-name "$NOMBRE"

javac -source 8 -target 8 -bootclasspath "$JAR" -classpath "$JAR:$LIB/classes.jar" -Xlint:-options -nowarn \
  -d build/clases src/casa/panel/*.java build/gen/casa/panel/BuildConfig.java

"$BT/d8" --min-api 15 --lib "$JAR" --output build/dex $(find build/clases -name '*.class') "$LIB/classes.jar"
cp -R "$LIB/jni/armeabi-v7a" build/apk/lib/
(cd build/dex && zip -q ../base.apk classes*.dex)
(cd build/apk && zip -q -r ../base.apk lib)
"$BT/zipalign" -f 4 build/base.apk build/alineado.apk

if [ ! -f panel.keystore ]; then
  CLAVEKS=$(openssl rand -hex 16); echo "$CLAVEKS" > .clave-keystore; chmod 600 .clave-keystore
  keytool -genkeypair -keystore panel.keystore -alias panel -keyalg RSA -keysize 2048 \
    -validity 10000 -storepass "$CLAVEKS" -keypass "$CLAVEKS" -dname "CN=Panel casa" >/dev/null 2>&1
fi
CLAVEKS=$(cat .clave-keystore)
"$BT/apksigner" sign --ks panel.keystore --ks-pass "pass:$CLAVEKS" --min-sdk-version 15 \
  --v1-signing-enabled true --v2-signing-enabled true --out "$SALIDA" build/alineado.apk
"$BT/apksigner" verify --min-sdk-version 15 "$SALIDA" && echo "Listo: $SALIDA ($(du -h "$SALIDA" | cut -f1))"
if [ "$SALIDA" = ../data/panel.apk ]; then
  # para actualizar sin el computador, estos dos archivos van a la carpeta de Drive "Panel de la casa (app)"
  printf '{"codigo": %s, "nombre": "%s", "tam": %s, "sha256": "%s"}\n' "$CODIGO" "$(esc "$NOMBRE")" \
    "$(wc -c < "$SALIDA" | tr -d ' ')" "$(shasum -a 256 "$SALIDA" | cut -d' ' -f1)" > ../data/version.json
fi
