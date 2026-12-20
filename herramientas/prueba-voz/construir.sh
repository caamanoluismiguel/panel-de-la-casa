#!/bin/bash
# Construye prueba-voz.apk (sin Gradle). El Mac debe correr servidor.py de esta carpeta (puerto 8090).
# Toma la IP del Mac de URL_AYUDANTE en ../../google/despliegue.env.
set -euo pipefail
cd "$(dirname "$0")"
source ../../google/despliegue.env
HOST=$(printf '%s' "${URL_AYUDANTE:-http://127.0.0.1:8080/}" | sed -E 's#^https?://([^:/]+).*#\1#')
URL_MAC="http://$HOST:8090/"
SDK="$HOME/Library/Android/sdk"
BT="$SDK/build-tools/$(ls "$SDK/build-tools" | sort -V | tail -1)"
JAR="$SDK/platforms/$(ls "$SDK/platforms" | sort -V | tail -1)/android.jar"
export JAVA_HOME="/opt/homebrew/opt/openjdk@21"; export PATH="$JAVA_HOME/bin:$PATH"
rm -rf build && mkdir -p build/gen/casa/prueba build/clases build/dex
cat > build/gen/casa/prueba/BuildConfig.java <<EOT
package casa.prueba;
final class BuildConfig { static final String URL_MAC = "$URL_MAC"; }
EOT
"$BT/aapt2" link -o build/base.apk -I "$JAR" --manifest AndroidManifest.xml --min-sdk-version 15 --target-sdk-version 17 --version-code 1 --version-name 1
javac -source 8 -target 8 -bootclasspath "$JAR" -classpath "$JAR" -Xlint:-options -nowarn -d build/clases src/casa/prueba/*.java build/gen/casa/prueba/BuildConfig.java
"$BT/d8" --min-api 15 --lib "$JAR" --output build/dex $(find build/clases -name '*.class')
(cd build/dex && zip -q ../base.apk classes*.dex)
"$BT/zipalign" -f 4 build/base.apk build/alineado.apk
[ -f build-prueba.keystore ] || keytool -genkeypair -keystore build-prueba.keystore -alias p -keyalg RSA -keysize 2048 -validity 10000 -storepass prueba123 -keypass prueba123 -dname "CN=Prueba" >/dev/null 2>&1
"$BT/apksigner" sign --ks build-prueba.keystore --ks-pass pass:prueba123 --min-sdk-version 15 --out prueba-voz.apk build/alineado.apk
echo "Listo: prueba-voz.apk para $URL_MAC"
