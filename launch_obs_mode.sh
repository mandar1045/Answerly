#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" &> /dev/null && pwd)"
STATE_DIR="$SCRIPT_DIR/.state"
HUD_LOG="$STATE_DIR/obs-hud.log"
OBS_CONFIG_HOME="$SCRIPT_DIR/.obs-config"
SCENE_FILE="$OBS_CONFIG_HOME/obs-studio/basic/scenes/InterHackSafeShare.json"
PROFILE_FILE="$OBS_CONFIG_HOME/obs-studio/basic/profiles/InterHackSafeShare/basic.ini"

mkdir -p "$STATE_DIR"

if ! command -v obs >/dev/null 2>&1; then
    echo "[!] OBS Studio is not installed or not on PATH."
    exit 1
fi

if ! pgrep -af "electron .*--hud" >/dev/null 2>&1; then
    echo "[*] Starting InterHack HUD..."
    nohup "$SCRIPT_DIR/run_hud.sh" >>"$HUD_LOG" 2>&1 &
    sleep 2
else
    echo "[*] InterHack HUD is already running."
fi
mkdir -p "$(dirname "$SCENE_FILE")" "$(dirname "$PROFILE_FILE")"

export INTERHACK_OBS_SCENE_FILE="$SCENE_FILE"
export INTERHACK_OBS_PROFILE_FILE="$PROFILE_FILE"
export INTERHACK_OBS_DISPLAY="${DISPLAY:-:0}"

scene_summary="$(
node <<'EOF'
const fs = require("fs");
const { execSync } = require("child_process");

const sceneFile = process.env.INTERHACK_OBS_SCENE_FILE;
const profileFile = process.env.INTERHACK_OBS_PROFILE_FILE;
const display = process.env.INTERHACK_OBS_DISPLAY || ":0";

function run(command) {
  return execSync(command, {
    encoding: "utf8",
    env: { ...process.env, DISPLAY: display },
    stdio: ["ignore", "pipe", "ignore"]
  });
}

function parseRootGeometry() {
  const root = run("xwininfo -root");
  const widthMatch = root.match(/Width:\s+(\d+)/);
  const heightMatch = root.match(/Height:\s+(\d+)/);
  return {
    width: widthMatch ? Number(widthMatch[1]) : 1920,
    height: heightMatch ? Number(heightMatch[1]) : 1080
  };
}

function excluded(className, title) {
  const loweredClass = (className || "").toLowerCase();
  const loweredTitle = (title || "").toLowerCase();
  if (loweredClass.startsWith("obs.")) return true;
  if (loweredClass.startsWith("antigravity.")) return true;
  if (loweredClass === "gjs.gjs") return true;
  if (loweredTitle.includes("interhack")) return true;
  if (loweredTitle.includes("productivity hud")) return true;
  if (loweredTitle.startsWith("obs ")) return true;
  return false;
}

function getWindowMeta(id, fallbackTitle) {
  let instance = "unknown";
  let title = fallbackTitle || "Window";

  try {
    const rawClass = run(`xprop -id ${id} WM_CLASS`);
    const classMatch = rawClass.match(/"([^"]+)"/);
    if (classMatch) instance = classMatch[1];
  } catch {}

  try {
    const rawName = run(`xprop -id ${id} _NET_WM_NAME WM_NAME`);
    const nameMatch = rawName.match(/"([^"]+)"/);
    if (nameMatch) title = nameMatch[1];
  } catch {}

  return { instance, title };
}

function makeAudioSource(name, uuid, id) {
  return {
    prev_ver: 536936448,
    name,
    uuid,
    id,
    versioned_id: id,
    settings: { device_id: "default" },
    mixers: 255,
    sync: 0,
    flags: 0,
    volume: 1,
    balance: 0.5,
    enabled: true,
    muted: true,
    "push-to-mute": false,
    "push-to-mute-delay": 0,
    "push-to-talk": false,
    "push-to-talk-delay": 0,
    hotkeys: {
      "libobs.mute": [],
      "libobs.unmute": [],
      "libobs.push-to-mute": [],
      "libobs.push-to-talk": []
    },
    deinterlace_mode: 0,
    deinterlace_field_order: 0,
    monitoring_type: 0,
    private_settings: {}
  };
}

const wmctrl = run("wmctrl -lxG");
const lines = wmctrl.split(/\r?\n/).filter(Boolean);
const windows = [];

for (const line of lines) {
  const parts = line.trim().split(/\s+/);
  if (parts.length < 8) continue;
  const [hexId, desktop, x, y, width, height, wmClass, host, ...titleParts] = parts;
  const title = titleParts.join(" ");
  if (desktop === "-1") continue;
  if (Number(width) <= 0 || Number(height) <= 0) continue;
  if (excluded(wmClass, title)) continue;

  const meta = getWindowMeta(hexId, title);
  windows.push({
    id: Number(hexId),
    x: Number(x),
    y: Number(y),
    width: Number(width),
    height: Number(height),
    className: meta.instance,
    title: meta.title
  });
}

windows.sort((a, b) => {
  if (a.y !== b.y) return a.y - b.y;
  if (a.x !== b.x) return a.x - b.x;
  return a.id - b.id;
});

const root = parseRootGeometry();
const sources = [
  makeAudioSource("Desktop Audio", "bfdb1ef8-5a60-494b-9525-639d86809520", "pulse_output_capture"),
  makeAudioSource("Mic/Aux", "edd14e8a-4b32-43a8-b554-4f7796cc54b9", "pulse_input_capture")
];

const sceneItems = [];

windows.forEach((win, index) => {
  const sourceUuid = `window-source-${index + 1}`;
  const sourceName = `${win.title} (${index + 1})`;
  sources.push({
    prev_ver: 536936448,
    name: sourceName,
    uuid: sourceUuid,
    id: "xcomposite_input",
    versioned_id: "xcomposite_input",
    settings: {
      capture_window: `${win.id}\r\n${win.title}\r\n${win.className}`,
      cut_top: 0,
      cut_left: 0,
      cut_right: 0,
      cut_bot: 0,
      show_cursor: true,
      include_border: false,
      exclude_alpha: false
    },
    mixers: 0,
    sync: 0,
    flags: 0,
    volume: 1,
    balance: 0.5,
    enabled: true,
    muted: false,
    "push-to-mute": false,
    "push-to-mute-delay": 0,
    "push-to-talk": false,
    "push-to-talk-delay": 0,
    hotkeys: {},
    deinterlace_mode: 0,
    deinterlace_field_order: 0,
    monitoring_type: 0,
    private_settings: {}
  });

  sceneItems.push({
    name: sourceName,
    source_uuid: sourceUuid,
    visible: true,
    locked: false,
    rot: 0,
    scale_ref: { x: win.width, y: win.height },
    align: 5,
    bounds_type: 0,
    bounds_align: 0,
    bounds_crop: false,
    crop_left: 0,
    crop_top: 0,
    crop_right: 0,
    crop_bottom: 0,
    id: index + 1,
    group_item_backup: false,
    pos: { x: win.x, y: win.y },
    pos_rel: { x: 0, y: 0 },
    scale: { x: 1, y: 1 },
    scale_rel: { x: 1, y: 1 },
    bounds: { x: 0, y: 0 },
    bounds_rel: { x: 0, y: 0 },
    scale_filter: "disable",
    blend_method: "default",
    blend_type: "normal",
    show_transition: { duration: 0 },
    hide_transition: { duration: 0 },
    private_settings: {}
  });
});

sources.push({
  prev_ver: 536936448,
  name: "Desktop Share",
  uuid: "6cc728bd-0118-4ee2-926a-19bda222109a",
  id: "scene",
  versioned_id: "scene",
  settings: {
    id_counter: sceneItems.length,
    custom_size: true,
    cx: root.width,
    cy: root.height,
    items: sceneItems
  },
  mixers: 0,
  sync: 0,
  flags: 0,
  volume: 1,
  balance: 0.5,
  enabled: true,
  muted: false,
  "push-to-mute": false,
  "push-to-mute-delay": 0,
  "push-to-talk": false,
  "push-to-talk-delay": 0,
  hotkeys: { "OBSBasic.SelectScene": [] },
  deinterlace_mode: 0,
  deinterlace_field_order: 0,
  monitoring_type: 0,
  canvas_uuid: "6c69626f-6273-4c00-9d88-c5136d61696e",
  private_settings: {}
});

const scene = {
  name: "InterHack Safe Share",
  DesktopAudioDevice1: sources[0],
  AuxAudioDevice1: sources[1],
  sources: sources.slice(2),
  groups: [],
  scene_order: [{ name: "Desktop Share" }],
  current_scene: "Desktop Share",
  current_program_scene: "Desktop Share",
  canvases: [],
  current_transition: "Fade",
  transition_duration: 300,
  transitions: [],
  quick_transitions: [
    { name: "Cut", duration: 300, hotkeys: [], id: 1, fade_to_black: false },
    { name: "Fade", duration: 300, hotkeys: [], id: 2, fade_to_black: false },
    { name: "Fade", duration: 300, hotkeys: [], id: 3, fade_to_black: true }
  ],
  saved_projectors: [],
  preview_locked: false,
  scaling_enabled: false,
  scaling_level: 0,
  scaling_off_x: 0,
  scaling_off_y: 0,
  "virtual-camera": { type2: 3 },
  modules: {
    "scripts-tool": [],
    "output-timer": {
      streamTimerHours: 0,
      streamTimerMinutes: 0,
      streamTimerSeconds: 0,
      recordTimerHours: 0,
      recordTimerMinutes: 0,
      recordTimerSeconds: 0,
      autoStartStreamTimer: false,
      autoStartRecordTimer: false,
      pauseRecordTimer: false
    },
    "auto-scene-switcher": {
      interval: 300,
      non_matching_scene: "",
      switch_if_not_matching: false,
      active: false,
      switches: []
    }
  },
  version: 2
};

const profile = `[General]
Name=InterHack Safe Share

[Video]
BaseCX=${root.width}
BaseCY=${root.height}
OutputCX=${root.width}
OutputCY=${root.height}
FPSCommon=30
`;

fs.writeFileSync(profileFile, profile);
fs.writeFileSync(sceneFile, `${JSON.stringify(scene, null, 4)}\n`);

const summary = windows.length
  ? windows.map((win) => win.title).join(" | ")
  : "No visible non-InterHack windows detected";

process.stdout.write(summary);
EOF
)"

cat <<EOF
[*] Launching OBS Studio for an InterHack-safe share workflow.

Preloaded OBS scene:
  - Scene: Desktop Share
  - Windows: $scene_summary

Share steps:
  1. In OBS, right-click the preview and open Windowed Projector (Preview).
  2. Share that projector window in Meet/Zoom/Teams.
  3. If a window is missing, bring it onscreen and rerun ./launch_obs_mode.sh.

This keeps the InterHack HUD visible to you locally while excluding it from the shared feed.
HUD log: $HUD_LOG
EOF

exec env XDG_CONFIG_HOME="$OBS_CONFIG_HOME" obs --multi \
    --profile "InterHack Safe Share" \
    --collection "InterHack Safe Share" \
    --scene "Desktop Share" \
    "$@"
