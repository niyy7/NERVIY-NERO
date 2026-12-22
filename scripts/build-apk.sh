#!/usr/bin/env bash
set -euo pipefail

echo "=================================================="
echo " NERVIY-NERO — Standalone Android APK Build       "
echo "=================================================="

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ANDROID_DIR="${ROOT_DIR}/android"
PUBLIC_DIR="${ROOT_DIR}/public/downloads"
KEYSTORE_PATH="${ANDROID_DIR}/keystore/nexus-beta-release.jks"
: "${NEXUS_APK_KS_PASS:?Configure NEXUS_APK_KS_PASS in the secure build environment.}"
: "${NEXUS_APK_KEY_PASS:?Configure NEXUS_APK_KEY_PASS in the secure build environment.}"
: "${NEXUS_APK_KEY_ALIAS:?Configure NEXUS_APK_KEY_ALIAS in the secure build environment.}"
KS_PASS="${NEXUS_APK_KS_PASS}"
KEY_PASS="${NEXUS_APK_KEY_PASS}"
KEY_ALIAS="${NEXUS_APK_KEY_ALIAS}"

if [ ! -s "${KEYSTORE_PATH}" ]; then
  echo "Error: persistent release keystore not found at ${KEYSTORE_PATH}; APK signing is blocked." >&2
  exit 1
fi
if ! keytool -list -keystore "${KEYSTORE_PATH}" -storepass "${KS_PASS}" -alias "${KEY_ALIAS}" >/dev/null 2>&1; then
  echo "Error: keystore password or release alias is invalid." >&2
  exit 1
fi

SDK_ROOT="${ANDROID_HOME:-${ANDROID_SDK_ROOT:-/usr/lib/android-sdk}}"

# Add latest installed Android build-tools to PATH if available
if [ -d "${SDK_ROOT}/build-tools" ]; then
  LATEST_BT="$(ls -1 "${SDK_ROOT}/build-tools" 2>/dev/null | sort -V | tail -n 1 || true)"
  if [ -n "${LATEST_BT}" ]; then
    export PATH="${SDK_ROOT}/build-tools/${LATEST_BT}:${PATH}"
  fi
fi

ANDROID_JAR=""
for ver in android-34 android-33 android-31 android-30 android-23; do
  if [ -f "${SDK_ROOT}/platforms/${ver}/android.jar" ]; then
    ANDROID_JAR="${SDK_ROOT}/platforms/${ver}/android.jar"
    break
  fi
done
if [ -z "${ANDROID_JAR}" ] && [ -d "${SDK_ROOT}/platforms" ]; then
  ANDROID_JAR="$(find "${SDK_ROOT}/platforms" -maxdepth 2 -name android.jar | sort -V | tail -n 1 || true)"
fi

if [ -z "${ANDROID_JAR}" ] || [ ! -f "${ANDROID_JAR}" ]; then
  echo "Error: Android SDK platform android.jar not found under ${SDK_ROOT}/platforms" >&2
  exit 1
fi

echo "Using SDK Platform: ${ANDROID_JAR}"

mkdir -p "${ANDROID_DIR}/gen"
mkdir -p "${ANDROID_DIR}/bin/classes"
mkdir -p "${ANDROID_DIR}/keystore"
mkdir -p "${PUBLIC_DIR}"

echo "[1/8] Bundling standalone NEXUS web UI into android/assets/www..."
node "${ROOT_DIR}/scripts/prepare-android-web.mjs"

STRINGS_XML="${ANDROID_DIR}/res/values/strings.xml"
STRINGS_BACKUP=""
if [ -n "${NEXUS_PUBLIC_SERVER_URL:-}" ] && [ -f "${STRINGS_XML}" ]; then
  STRINGS_BACKUP="$(mktemp)"
  cp "${STRINGS_XML}" "${STRINGS_BACKUP}"
  cleanup_strings() {
    if [ -n "${STRINGS_BACKUP}" ] && [ -f "${STRINGS_BACKUP}" ]; then
      mv "${STRINGS_BACKUP}" "${STRINGS_XML}"
    fi
  }
  trap cleanup_strings EXIT
  node -e '
    const fs = require("node:fs");
    const file = process.argv[1];
    const url = String(process.argv[2] || "").trim().replace(/\/+$/, "");
    if (/^https?:\/\//i.test(url) && !/ais-(?:dev|pre)-|\.run\.app|nexus-axiom\.app|nexus-axiom\.local/i.test(url) && !/^https?:\/\/(?:localhost|127\.|10\.|192\.168\.|172\.(?:1[6-9]|2\d|3[01])\.)/i.test(url)) {
      const esc = url.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
      let xml = fs.readFileSync(file, "utf8");
      xml = xml.replace(/<string name="nexus_server_url">.*?<\/string>/, `<string name="nexus_server_url">${esc}</string>`);
      fs.writeFileSync(file, xml, "utf8");
    }
  ' "${STRINGS_XML}" "${NEXUS_PUBLIC_SERVER_URL}"
fi

echo "[2/8] Generating launcher mipmap drawables..."
CUSTOM_ICONS_DIR="${ROOT_DIR}/.data/launcher-icons"
if [ -f "${CUSTOM_ICONS_DIR}/mipmap-xxxhdpi.png" ]; then
  for d in mdpi hdpi xhdpi xxhdpi xxxhdpi; do
    if [ -f "${CUSTOM_ICONS_DIR}/mipmap-${d}.png" ]; then
      cp "${CUSTOM_ICONS_DIR}/mipmap-${d}.png" "${ANDROID_DIR}/res/mipmap-${d}/ic_launcher.png"
    fi
  done
elif command -v rsvg-convert >/dev/null 2>&1 && [ -f "${ROOT_DIR}/assets/icon.svg" ]; then
  rsvg-convert "${ROOT_DIR}/assets/icon.svg" -w 48 -h 48 -o "${ANDROID_DIR}/res/mipmap-mdpi/ic_launcher.png"
  rsvg-convert "${ROOT_DIR}/assets/icon.svg" -w 72 -h 72 -o "${ANDROID_DIR}/res/mipmap-hdpi/ic_launcher.png"
  rsvg-convert "${ROOT_DIR}/assets/icon.svg" -w 96 -h 96 -o "${ANDROID_DIR}/res/mipmap-xhdpi/ic_launcher.png"
  rsvg-convert "${ROOT_DIR}/assets/icon.svg" -w 144 -h 144 -o "${ANDROID_DIR}/res/mipmap-xxhdpi/ic_launcher.png"
  rsvg-convert "${ROOT_DIR}/assets/icon.svg" -w 192 -h 192 -o "${ANDROID_DIR}/res/mipmap-xxxhdpi/ic_launcher.png"
fi

echo "[3/8] Generating R.java via aapt..."
aapt package -m -J "${ANDROID_DIR}/gen" \
  -M "${ANDROID_DIR}/AndroidManifest.xml" \
  -S "${ANDROID_DIR}/res" \
  -I "${ANDROID_JAR}"

echo "[4/8] Compiling Java source files with javac..."
javac -source 1.8 -target 1.8 \
  -bootclasspath "${ANDROID_JAR}" \
  -cp "${ANDROID_JAR}" \
  -d "${ANDROID_DIR}/bin/classes" \
  "${ANDROID_DIR}/gen/com/nexus/axiom/R.java" \
  "${ANDROID_DIR}/src/com/nexus/axiom"/*.java

echo "[5/8] Generating Dalvik Executable (classes.dex)..."
if command -v d8 >/dev/null 2>&1; then
  CLASS_FILES=()
  while IFS= read -r -d '' f; do
    CLASS_FILES+=("$f")
  done < <(find "${ANDROID_DIR}/bin/classes" -name '*.class' -print0)
  d8 --release --min-api 21 --lib "${ANDROID_JAR}" --output "${ANDROID_DIR}/bin" "${CLASS_FILES[@]}"
else
  DX_BIN="$(command -v dx || command -v dalvik-exchange || true)"
  if [ -z "${DX_BIN}" ]; then
    echo "Error: neither d8, dx, nor dalvik-exchange found in PATH" >&2
    exit 1
  fi
  "${DX_BIN}" --dex --output="${ANDROID_DIR}/bin/classes.dex" "${ANDROID_DIR}/bin/classes"
fi

echo "[6/8] Packaging resources & bundled web assets into APK..."
rm -f "${ANDROID_DIR}/bin/app-unaligned.apk" "${ANDROID_DIR}/bin/app-aligned.apk"
aapt package -f \
  -M "${ANDROID_DIR}/AndroidManifest.xml" \
  -S "${ANDROID_DIR}/res" \
  -A "${ANDROID_DIR}/assets" \
  -I "${ANDROID_JAR}" \
  -F "${ANDROID_DIR}/bin/app-unaligned.apk"

(cd "${ANDROID_DIR}/bin" && aapt add app-unaligned.apk classes.dex)

echo "[7/8] Aligning APK with zipalign..."
zipalign -v -p 4 "${ANDROID_DIR}/bin/app-unaligned.apk" "${ANDROID_DIR}/bin/app-aligned.apk"

echo "[8/8] Signing APK with the configured persistent release key..."
OUTPUT_APK="${PUBLIC_DIR}/nexus-axiom-beta.apk"
apksigner sign \
  --ks "${KEYSTORE_PATH}" \
  --ks-key-alias "${KEY_ALIAS}" \
  --ks-pass "pass:${KS_PASS}" \
  --key-pass "pass:${KEY_PASS}" \
  --out "${OUTPUT_APK}" \
  "${ANDROID_DIR}/bin/app-aligned.apk"

echo "Verifying signature..."
apksigner verify -v "${OUTPUT_APK}"

echo "=================================================="
echo " Build Succeeded! APK ready at: ${OUTPUT_APK}"
ls -lh "${OUTPUT_APK}"
echo "=================================================="
