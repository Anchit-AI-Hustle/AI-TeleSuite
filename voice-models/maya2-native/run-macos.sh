#!/usr/bin/env bash
set -euo pipefail

ROOT="$(cd "$(dirname "$0")" && pwd)"
cd "$ROOT"

if [[ "$(uname -s)" != "Darwin" || "$(uname -m)" != "arm64" ]]; then
  echo "Maya 2 Native MLX runner requires an Apple Silicon Mac (M1/M2/M3/M4)."
  exit 1
fi

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3.10+ is required. Install it with your approved package manager."
  exit 1
fi

if [[ ! -d .venv ]]; then
  python3 -m venv .venv
fi
source .venv/bin/activate
python -m pip install --upgrade pip
python -m pip install -U "mlx-audio>=0.6.3" fastapi "uvicorn[standard]" soundfile numpy

export MAYA_TTS_MODEL_ID="${MAYA_TTS_MODEL_ID:-maya-research/maya2-native}"
export MAYA_TTS_DEFAULT_VOICE="${MAYA_TTS_DEFAULT_VOICE:-Ahana}"
export TELESUITE_ORIGIN="${TELESUITE_ORIGIN:-https://ai-tele-suite.anchit-tandon.com}"

echo "Starting local Maya 2 Native TTS on http://127.0.0.1:8000"
echo "First start downloads the model weights. Keep this terminal open."
exec python -m uvicorn server_macos:app --host 127.0.0.1 --port 8000
