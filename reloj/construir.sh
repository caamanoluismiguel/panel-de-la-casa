#!/bin/bash
# App del Galaxy Watch (Wear OS) para mandar avisos al panel. Sin Gradle.
# Uso: ./construir.sh NOMBRE   (usa CLAVE_RELOJ_<NOMBRE> de ../google/despliegue.env) → reloj-<nombre>.apk
set -euo pipefail
cd "$(dirname "$0")"
N=$(printf '%s' "${1:?nombre: luis, ale…}" | tr '[:lower:]' '[:upper:]')
source ../google/despliegue.env
VAR="CLAVE_RELOJ_$N"; CLAVE="${!VAR:?falta $VAR en despliegue.env}"
SDK="$HOME/Library/Android/sdk"
BT="$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)"
JAR="$SDK/platforms/$(ls "$SDK/platforms" | sort -V | tail -1)/android.jar"
export JAVA_HOME="/opt/homebrew/opt/openjdk@21"; export PATH="$JAVA_HOME/bin:$PATH"
rm -rf build && mkdir -p build/gen/casa/reloj build/clases build/dex
cat > build/gen/casa/reloj/BuildConfig.java <<EOT
package casa.reloj;
final class BuildConfig { static final String URL_SCRIPT = "$URL_SCRIPT"; static final String CLAVE = "$CLAVE"; static final String NOMBRE = "$(printf %s "$1" | python3 -c "import sys;print(sys.stdin.read().strip().capitalize())")"; }
EOT
"$BT/aapt2" compile --dir res -o build/res.zip
"$BT/aapt2" link -o build/base.apk -I "$JAR" --manifest AndroidManifest.xml -A assets -R build/res.zip --auto-add-overlay --min-sdk-version 30 --target-sdk-version 34 \
  --version-code $(( $(date +%s) / 60 )) --version-name "$(date +%Y.%m.%d)"
javac -source 8 -target 8 -bootclasspath "$JAR" -classpath "$JAR" -Xlint:-options -nowarn -d build/clases src/casa/reloj/*.java build/gen/casa/reloj/BuildConfig.java
"$BT/d8" --min-api 30 --lib "$JAR" --output build/dex $(find build/clases -name '*.class')
(cd build/dex && zip -q ../base.apk classes*.dex)
"$BT/zipalign" -f 4 build/base.apk build/alineado.apk
KS=../android/panel.keystore; CLAVEKS=$(cat ../android/.clave-keystore)
SALIDA="../data/reloj-$(printf '%s' "$1" | tr '[:upper:]' '[:lower:]').apk"
"$BT/apksigner" sign --ks "$KS" --ks-pass "pass:$CLAVEKS" --out "$SALIDA" build/alineado.apk
echo "Listo: $SALIDA"
