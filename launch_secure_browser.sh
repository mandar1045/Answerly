#!/bin/bash
# Launches Google Chrome with the X11 screen capture stealth hook enabled.
# The InterHack windows will appear as black boxes to anyone watching the screen share.

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" &> /dev/null && pwd)"
PRELOAD_LIB="$SCRIPT_DIR/src/hide/libx11hide.so"
PROFILE_DIR="${INTERHACK_CHROME_PROFILE_DIR:-$SCRIPT_DIR/.chrome-profile}"
LOG_DIR="${INTERHACK_STATE_DIR:-$SCRIPT_DIR/.state}"
LOG_FILE="$LOG_DIR/secure-browser.log"
HIDE_DEBUG_LOG="$LOG_DIR/x11hide-debug.log"

if [[ ! -f "$PRELOAD_LIB" ]]; then
    echo "[!] Missing stealth hook: $PRELOAD_LIB"
    echo "[!] Build it first with: (cd \"$SCRIPT_DIR/src/hide\" && make)"
    exit 1
fi

mkdir -p "$PROFILE_DIR" "$LOG_DIR"

export LD_PRELOAD="$PRELOAD_LIB"
export INTERHACK_HIDE_PRELOAD="$PRELOAD_LIB"
export CHROME_LOG_FILE="$LOG_FILE"
export INTERHACK_HIDE_DEBUG="${INTERHACK_HIDE_DEBUG:-1}"
export INTERHACK_HIDE_DEBUG_LOG="${INTERHACK_HIDE_DEBUG_LOG:-$HIDE_DEBUG_LOG}"
export GTK_USE_PORTAL=0

: > "$LOG_FILE"
: > "$INTERHACK_HIDE_DEBUG_LOG"

echo "[*] Launching Google Chrome with InterHack X11 Stealth Hook active..."
echo "[*] Any screen share from this browser will NOT see your InterHack windows."
echo "[*] Chrome logs are being written to: $LOG_FILE"
echo "[*] X11 hide debug logs are being written to: $INTERHACK_HIDE_DEBUG_LOG"

google-chrome \
    --user-data-dir="$PROFILE_DIR" \
    --ozone-platform=x11 \
    --disable-gpu \
    --disable-gpu-compositing \
    --disable-accelerated-2d-canvas \
    --disable-accelerated-video-decode \
    --disable-accelerated-video-encode \
    --use-gl=swiftshader \
    --disable-features=WebRtcPipeWireCapturer,WebRTCPipeWireCapturer \
    --log-level=3 \
    "$@" \
    >>"$LOG_FILE" 2>&1 < /dev/null &

disown
