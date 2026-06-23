#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
PORT="${1:-8082}"
PORT_FILE="$ROOT_DIR/node_modules/expo/node_modules/@expo/cli/build/src/utils/port.js"

if [[ -f "$PORT_FILE" ]] && ! grep -q "EXPO_SKIP_PORT_CHECK" "$PORT_FILE"; then
  python3 - "$PORT_FILE" <<'PY'
from pathlib import Path
import sys

path = Path(sys.argv[1])
text = path.read_text()
needle = "async function choosePortAsync(projectRoot, { defaultPort, host, reuseExistingPort }) {\n"
replacement = needle + "    if (process.env.EXPO_SKIP_PORT_CHECK === '1') {\n        return defaultPort;\n    }\n"
if needle in text and "EXPO_SKIP_PORT_CHECK" not in text:
    path.write_text(text.replace(needle, replacement, 1))
PY
fi

cd "$ROOT_DIR"
unset CI
EXPO_SKIP_PORT_CHECK=1 RCT_METRO_PORT="$PORT" npx expo start --dev-client --host lan --port "$PORT" --clear
