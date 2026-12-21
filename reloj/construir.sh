#!/bin/bash
# App del Galaxy Watch (Wear OS) para mandar avisos al panel. Sin Gradle.
# Uso: ./construir.sh NOMBRE     (usa CLAVE_RELOJ_<NOMBRE> de ../google/despliegue.env) → ../data/reloj-<nombre>.apk
#      ./construir.sh --prueba   (solo comprueba que compila, con datos de relleno) → build/prueba.apk
#        URL_PRUEBA=http://10.0.2.2:PUERTO/exec la apunta a un script de mentiras en este computador (emulador)
set -euo pipefail
cd "$(dirname "$0")"
PRUEBA=""; MANIFIESTO=AndroidManifest.xml
if [ "${1:-}" = "--prueba" ]; then
  PRUEBA=si; set -- ana; CLAVE="prueba"; URL_SCRIPT="${URL_PRUEBA:-https://panel.invalid/exec}"
else
  N=$(printf '%s' "${1:?nombre: ana, leo… o --prueba}" | tr '[:lower:]' '[:upper:]')
  source ../google/despliegue.env
  VAR="CLAVE_RELOJ_$N"; CLAVE="${!VAR:?falta $VAR en despliegue.env}"
fi
SDK="$HOME/Library/Android/sdk"
BT="$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)"
JAR="$SDK/platforms/$(ls "$SDK/platforms" | sort -V | tail -1)/android.jar"
export JAVA_HOME="/opt/homebrew/opt/openjdk@21"; export PATH="$JAVA_HOME/bin:$PATH"
rm -rf build && mkdir -p build/gen/casa/reloj build/clases build/dex
cat > build/gen/casa/reloj/BuildConfig.java <<EOT
package casa.reloj;
final class BuildConfig { static final String URL_SCRIPT = "$URL_SCRIPT"; static final String CLAVE = "$CLAVE"; static final String NOMBRE = "$(printf %s "$1" | python3 -c "import sys;print(sys.stdin.read().strip().capitalize())")"; }
EOT
if [ -n "$PRUEBA" ]; then   # solo la de prueba puede hablar sin cifrar, con el script de mentiras
  MANIFIESTO=build/AndroidManifest.xml
  sed 's/<application /<application android:debuggable="true" android:usesCleartextTraffic="true" /' AndroidManifest.xml > "$MANIFIESTO"
fi
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/base.apk -I "$JAR" --manifest "$MANIFIESTO" -A assets -R build/res.zip --auto-add-overlay --min-sdk-version 30 --target-sdk-version 34 \
  --version-code $(( $(date +%s) / 60 )) --version-name "$(date +%Y.%m.%d)"
# core-lambda-stubs: lo que javac necesita para las funciones cortas (->); d8 las traduce
javac -encoding UTF-8 -source 8 -target 8 -bootclasspath "$BT/core-lambda-stubs.jar:$JAR" -classpath "$JAR" -Xlint:-options -nowarn -d build/clases src/casa/reloj/*.java build/gen/casa/reloj/BuildConfig.java
"$BT/d8" --min-api 30 --lib "$JAR" --output build/dex $(find build/clases -name '*.class')
(cd build/dex && zip -q ../base.apk classes*.dex)
"$BT/zipalign" -f 4 build/base.apk build/alineado.apk
if [ -n "$PRUEBA" ]; then   # llave desechable: esta no se instala encima de la app de verdad
  keytool -genkeypair -keystore build/prueba.keystore -alias prueba -keyalg RSA -keysize 2048 -validity 30 \
    -storepass prueba -keypass prueba -dname "CN=Prueba" >/dev/null 2>&1
  "$BT/apksigner" sign --ks build/prueba.keystore --ks-pass pass:prueba --out build/prueba.apk build/alineado.apk
  echo "Compila: reloj/build/prueba.apk"
  exit 0
fi
KS=../android/panel.keystore; CLAVEKS=$(cat ../android/.clave-keystore)
SALIDA="../data/reloj-$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]').apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$CLAVEKS" --out "$SALIDA" build/alineado.apk
echo "Listo: $SALIDA"
