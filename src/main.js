const path = require("path");
const fs = require("fs");
const { app, BrowserWindow, ipcMain, screen, globalShortcut } = require("electron");

loadEnvFile();
app.setName("InterHack");

const TEXT_MODEL = process.env.OPENAI_TEXT_MODEL || "gpt-4.1-mini";
const TRANSCRIPTION_MODEL =
  process.env.OPENAI_TRANSCRIPTION_MODEL || "gpt-4o-mini-transcribe";
const TOGGLE_VISIBILITY_SHORTCUT = "CommandOrControl+Shift+H";
const TOGGLE_VISIBILITY_SHORTCUT_LABEL =
  process.platform === "darwin" ? "Cmd+Shift+H" : "Ctrl+Shift+H";
const CAPTURE_POLL_INTERVAL_MS = 1000;
let mainWindow = null;
let hudWindow = null;
let codeWindow = null;
let privacyMode = false;
let popupMode =
  process.argv.includes("--popup") || process.env.INTERVIEW_ASSISTANT_POPUP === "1";
const hudMode = process.argv.includes("--hud") || process.env.INTERVIEW_ASSISTANT_HUD === "1";
let normalBounds = null;
let activeAnswerStreamController = null;
let hiddenWindowKeys = new Set();
let captureHiddenWindowKeys = new Set();
let toggleVisibilityShortcutRegistered = false;
let captureMonitor = null;
let capturePrivacyAutoHidden = false;
const captureState = {
  detected: false,
  windowKeys: []
};
const codeWindowState = {
  title: "Generated Code",
  language: "python",
  code: "",
  question: "",
  answer: ""
};
const hudState = {
  transcriptions: [
    {
      id: "t_1",
      timestamp: new Date().toISOString(),
      text: "HUD ready. Live transcriptions will appear here."
    }
  ],
  insights: [
    {
      id: "i_1",
      title: "Startup",
      detail: "Insights panel is ready for real-time summaries and highlights."
    }
  ]
};

ipcMain.handle("hud:clear-state", async () => {
  hudState.transcriptions = [];
  hudState.insights = [];
  broadcastHudState();
  return hudState;
});

function loadEnvFile() {
  const envPath = path.join(__dirname, "..", ".env");

  if (!fs.existsSync(envPath)) {
    return;
  }

  const raw = fs.readFileSync(envPath, "utf8");

  for (const line of raw.split(/\r?\n/)) {
    const trimmed = line.trim();

    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }

    const separatorIndex = trimmed.indexOf("=");

    if (separatorIndex === -1) {
      continue;
    }

    const key = trimmed.slice(0, separatorIndex).trim();
    const value = trimmed.slice(separatorIndex + 1).trim();

    if (!process.env[key]) {
      process.env[key] = value;
    }
  }
}

function createWindow() {
  if (hudMode) {
    createHudWindow();
    return;
  }

  const display = screen.getPrimaryDisplay();
  const initialPopupBounds = getPopupBounds(display.workArea);

  mainWindow = new BrowserWindow({
    width: popupMode ? initialPopupBounds.width : 1320,
    height: popupMode ? initialPopupBounds.height : 860,
    x: popupMode ? initialPopupBounds.x : undefined,
    y: popupMode ? initialPopupBounds.y : undefined,
    minWidth: popupMode ? 380 : 1080,
    minHeight: popupMode ? 460 : 760,
    backgroundColor: "#08131f",
    title: "Interview Practice Assistant",
    autoHideMenuBar: true,
    alwaysOnTop: popupMode,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  if (popupMode) {
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  }

  mainWindow.loadFile(path.join(__dirname, "index.html"));
  mainWindow.on("closed", () => {
    mainWindow = null;
    hiddenWindowKeys.delete("main");
    captureHiddenWindowKeys.delete("main");
  });
}

function createHudWindow() {
  const display = screen.getPrimaryDisplay();
  const bounds = getHudBounds(display.workArea);

  hudWindow = new BrowserWindow({
    width: bounds.width,
    height: bounds.height,
    x: bounds.x,
    y: bounds.y,
    minWidth: 420,
    minHeight: 360,
    maxWidth: display.workArea.width,
    maxHeight: display.workArea.height,
    frame: false,
    transparent: true,
    backgroundColor: "#00000000",
    title: "Productivity HUD",
    resizable: true,
    maximizable: true,
    minimizable: true,
    fullscreenable: false,
    alwaysOnTop: true,
    hasShadow: true,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  hudWindow.setAlwaysOnTop(true, "floating");
  hudWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  hudWindow.setContentProtection(true);
  hudWindow.loadFile(path.join(__dirname, "hud.html"));
  hudWindow.on("closed", () => {
    hudWindow = null;
    hiddenWindowKeys.delete("hud");
    captureHiddenWindowKeys.delete("hud");
  });
}

function createCodeWindow() {
  if (codeWindow && !codeWindow.isDestroyed()) {
    codeWindow.focus();
    return codeWindow;
  }

  const display = screen.getPrimaryDisplay();
  const width = Math.min(880, Math.max(620, Math.round(display.workArea.width * 0.42)));
  const height = Math.min(760, Math.max(420, Math.round(display.workArea.height * 0.72)));
  const x = display.workArea.x + display.workArea.width - width - 28;
  const y = display.workArea.y + 28;

  codeWindow = new BrowserWindow({
    width,
    height,
    x,
    y,
    minWidth: 520,
    minHeight: 320,
    backgroundColor: "#08131f",
    title: "Generated Code",
    autoHideMenuBar: true,
    resizable: true,
    maximizable: true,
    minimizable: true,
    fullscreenable: false,
    alwaysOnTop: true,
    parent: hudWindow && !hudWindow.isDestroyed() ? hudWindow : undefined,
    webPreferences: {
      preload: path.join(__dirname, "preload.js"),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false
    }
  });

  codeWindow.setAlwaysOnTop(true, "floating");
  codeWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  codeWindow.setContentProtection(true);
  codeWindow.on("closed", () => {
    codeWindow = null;
    hiddenWindowKeys.delete("code");
    captureHiddenWindowKeys.delete("code");
  });
  codeWindow.loadFile(path.join(__dirname, "code-viewer.html"));

  return codeWindow;
}

function getPopupBounds(workArea) {
  const width = 388;
  const height = 500;

  return {
    width,
    height,
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: Math.round(workArea.y + (workArea.height - height) / 2)
  };
}

function getHudBounds(workArea) {
  const width = Math.min(620, Math.max(520, workArea.width - 32));
  const height = Math.min(860, Math.max(680, workArea.height - 48));
  const topMargin = 24;

  return {
    width,
    height,
    x: Math.round(workArea.x + (workArea.width - width) / 2),
    y: workArea.y + topMargin
  };
}

function applyPopupMode(enabled) {
  if (!mainWindow || mainWindow.isDestroyed()) {
    return {
      enabled: false
    };
  }

  popupMode = Boolean(enabled);

  if (popupMode) {
    if (!normalBounds) {
      normalBounds = mainWindow.getBounds();
    }

    const display = screen.getDisplayMatching(mainWindow.getBounds());
    const bounds = getPopupBounds(display.workArea);

    mainWindow.setMinimumSize(380, 460);
    mainWindow.setAlwaysOnTop(true, "floating");
    mainWindow.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
    mainWindow.setBounds(bounds, true);
  } else {
    mainWindow.setAlwaysOnTop(false);
    mainWindow.setVisibleOnAllWorkspaces(false);
    mainWindow.setMinimumSize(1080, 760);

    if (normalBounds) {
      mainWindow.setBounds(normalBounds, true);
    }
  }

  mainWindow.webContents.send("window:popup-changed", popupMode);

  return {
    enabled: popupMode
  };
}

function getSessionStorePath() {
  return path.join(app.getPath("userData"), "practice-sessions.json");
}

function readSessionStore() {
  const storePath = getSessionStorePath();

  if (!fs.existsSync(storePath)) {
    return [];
  }

  try {
    const raw = fs.readFileSync(storePath, "utf8");
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch (_error) {
    return [];
  }
}

function writeSessionStore(sessions) {
  const storePath = getSessionStorePath();
  fs.writeFileSync(storePath, JSON.stringify(sessions, null, 2), "utf8");
}

function getManagedWindows() {
  return [
    { key: "main", window: mainWindow },
    { key: "hud", window: hudWindow },
    { key: "code", window: codeWindow }
  ].filter(({ window }) => window && !window.isDestroyed());
}

function hideManagedWindows() {
  const windowsToHide = getManagedWindows().filter(({ window }) => window.isVisible());

  if (!windowsToHide.length) {
    return false;
  }

  hiddenWindowKeys = new Set(windowsToHide.map(({ key }) => key));

  windowsToHide
    .slice()
    .reverse()
    .forEach(({ window }) => {
      window.hide();
    });

  return true;
}

function hideManagedWindowsForCapture() {
  const windowsToHide = getManagedWindows().filter(({ window }) => window.isVisible());

  if (!windowsToHide.length) {
    return false;
  }

  captureHiddenWindowKeys = new Set(windowsToHide.map(({ key }) => key));

  windowsToHide
    .slice()
    .reverse()
    .forEach(({ window }) => {
      window.hide();
    });

  return true;
}

function showManagedWindows() {
  const managedWindows = getManagedWindows();

  if (!managedWindows.length) {
    hiddenWindowKeys = new Set();
    return false;
  }

  const windowsToShow = hiddenWindowKeys.size
    ? managedWindows.filter(({ key }) => hiddenWindowKeys.has(key))
    : managedWindows.filter(({ key }) => key !== "code");

  if (!windowsToShow.length) {
    const fallbackWindow =
      managedWindows.find(({ key }) => key === "hud") ||
      managedWindows.find(({ key }) => key === "main") ||
      managedWindows[0];

    if (!fallbackWindow) {
      return false;
    }

    windowsToShow.push(fallbackWindow);
  }

  windowsToShow.forEach(({ window }) => {
    if (window.isMinimized()) {
      window.restore();
    }

    window.show();
  });

  const focusWindow =
    windowsToShow.find(({ key }) => key === "hud") ||
    windowsToShow.find(({ key }) => key === "main") ||
    windowsToShow[0];

  if (focusWindow) {
    focusWindow.window.focus();
  }

  hiddenWindowKeys = new Set();
  return true;
}

function toggleManagedWindowsVisibility() {
  const hasVisibleWindow = getManagedWindows().some(({ window }) => window.isVisible());

  if (hasVisibleWindow) {
    capturePrivacyAutoHidden = false;
    captureHiddenWindowKeys = new Set();
    return hideManagedWindows();
  }

  if (captureHiddenWindowKeys.size) {
    hiddenWindowKeys = new Set(captureHiddenWindowKeys);
  }

  capturePrivacyAutoHidden = false;
  captureHiddenWindowKeys = new Set();
  return showManagedWindows();
}

function registerGlobalShortcuts() {
  globalShortcut.unregisterAll();
  toggleVisibilityShortcutRegistered = globalShortcut.register(TOGGLE_VISIBILITY_SHORTCUT, () => {
    toggleManagedWindowsVisibility();
  });
}

function getCaptureStatePayload() {
  return {
    detected: captureState.detected,
    windowKeys: [...captureState.windowKeys]
  };
}

function readCaptureState() {
  const windowKeys = [];

  for (const { key, window } of getManagedWindows()) {
    try {
      if (window.webContents?.isBeingCaptured()) {
        windowKeys.push(key);
      }
    } catch (_error) {
      continue;
    }
  }

  return {
    detected: windowKeys.length > 0,
    windowKeys
  };
}

function hasCaptureStateChanged(nextState) {
  if (captureState.detected !== nextState.detected) {
    return true;
  }

  if (captureState.windowKeys.length !== nextState.windowKeys.length) {
    return true;
  }

  return captureState.windowKeys.some((key, index) => key !== nextState.windowKeys[index]);
}

function refreshCaptureState() {
  const nextState = readCaptureState();
  const stateChanged = hasCaptureStateChanged(nextState);

  if (!stateChanged) {
    applyCapturePrivacyMode();
    return getCaptureStatePayload();
  }

  captureState.detected = nextState.detected;
  captureState.windowKeys = [...nextState.windowKeys];
  applyCapturePrivacyMode();
  broadcastCaptureState();

  return getCaptureStatePayload();
}

function applyCapturePrivacyMode() {
  if (!privacyMode) {
    if (capturePrivacyAutoHidden && captureHiddenWindowKeys.size) {
      hiddenWindowKeys = new Set(captureHiddenWindowKeys);
      showManagedWindows();
    }

    capturePrivacyAutoHidden = false;
    captureHiddenWindowKeys = new Set();
    return;
  }

  if (captureState.detected && !capturePrivacyAutoHidden) {
    const didHide = hideManagedWindowsForCapture();

    if (didHide) {
      capturePrivacyAutoHidden = true;
    }
  }
}

function startCaptureMonitor() {
  if (captureMonitor) {
    return;
  }

  captureMonitor = setInterval(() => {
    refreshCaptureState();
  }, CAPTURE_POLL_INTERVAL_MS);

  refreshCaptureState();
}

function stopCaptureMonitor() {
  if (!captureMonitor) {
    return;
  }

  clearInterval(captureMonitor);
  captureMonitor = null;
}

app.whenReady().then(() => {
  createWindow();
  registerGlobalShortcuts();
  startCaptureMonitor();

  app.on("activate", () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

app.on("window-all-closed", () => {
  if (process.platform !== "darwin") {
    app.quit();
  }
});

app.on("will-quit", () => {
  stopCaptureMonitor();
  globalShortcut.unregisterAll();
});

ipcMain.handle("app:get-config", async () => {
  return {
    hasApiKey: Boolean(process.env.OPENAI_API_KEY),
    textModel: TEXT_MODEL,
    transcriptionModel: TRANSCRIPTION_MODEL,
    storagePath: getSessionStorePath(),
    toggleVisibilityShortcut: TOGGLE_VISIBILITY_SHORTCUT_LABEL,
    toggleVisibilityShortcutRegistered,
    privacyMode,
    popupMode,
    hudMode,
    captureState: getCaptureStatePayload()
  };
});

ipcMain.handle("capture:get-state", async () => {
  return refreshCaptureState();
});

ipcMain.handle("hud:get-state", async () => {
  return hudState;
});

ipcMain.handle("code-window:get-state", async () => {
  return codeWindowState;
});

ipcMain.handle("code-window:open", async (_event, payload) => {
  setCodeWindowState(payload);
  const win = createCodeWindow();

  if (win && !win.isDestroyed()) {
    win.show();
    win.focus();
  }

  broadcastCodeWindowState();
  return {
    opened: true
  };
});

ipcMain.handle("code-window:update", async (_event, payload) => {
  setCodeWindowState(payload);
  broadcastCodeWindowState();
  return codeWindowState;
});

ipcMain.handle("hud:add-transcription", async (_event, payload) => {
  hudState.transcriptions.push({
    id: `t_${Date.now()}`,
    timestamp: payload.timestamp || new Date().toISOString(),
    text: payload.text || ""
  });
  hudState.transcriptions.splice(0, Math.max(0, hudState.transcriptions.length - 50));
  broadcastHudState();
  return hudState;
});

ipcMain.handle("hud:add-insight", async (_event, payload) => {
  hudState.insights.unshift({
    id: `i_${Date.now()}`,
    title: payload.title || "Insight",
    detail: payload.detail || ""
  });
  hudState.insights.splice(8);
  broadcastHudState();
  return hudState;
});

ipcMain.handle("privacy:get-mode", async () => {
  return {
    enabled: privacyMode
  };
});

ipcMain.handle("privacy:set-mode", async (_event, enabled) => {
  privacyMode = Boolean(enabled);

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("privacy:changed", privacyMode);
  }

  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.webContents.send("privacy:changed", privacyMode);
  }

  if (codeWindow && !codeWindow.isDestroyed()) {
    codeWindow.webContents.send("privacy:changed", privacyMode);
  }

  applyCapturePrivacyMode();
  broadcastCaptureState();

  return {
    enabled: privacyMode
  };
});

ipcMain.handle("window:get-popup-mode", async () => {
  return {
    enabled: popupMode
  };
});

ipcMain.handle("window:set-popup-mode", async (_event, enabled) => {
  return applyPopupMode(enabled);
});

ipcMain.handle("sessions:list", async () => {
  return readSessionStore();
});

ipcMain.handle("sessions:save", async (_event, payload) => {
  const sessions = readSessionStore();
  const session = {
    id: payload.id || `session_${Date.now()}`,
    createdAt: payload.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
    title: payload.title || "Untitled practice session",
    mode: payload.mode || "general",
    language: payload.language || "Python",
    context: payload.context || "",
    notes: payload.notes || "",
    question: payload.question || "",
    answer: payload.answer || ""
  };

  const existingIndex = sessions.findIndex((item) => item.id === session.id);

  if (existingIndex >= 0) {
    sessions[existingIndex] = {
      ...sessions[existingIndex],
      ...session
    };
  } else {
    sessions.unshift(session);
  }

  writeSessionStore(sessions.slice(0, 50));

  return session;
});

ipcMain.handle("sessions:delete", async (_event, sessionId) => {
  const nextSessions = readSessionStore().filter((session) => session.id !== sessionId);
  writeSessionStore(nextSessions);

  return {
    success: true
  };
});

ipcMain.handle("ai:transcribe-audio", async (_event, payload) => {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is missing. Add it to .env before recording.");
  }

  const audioBuffer = Buffer.from(payload.audioBase64, "base64");
  const audioFile = new File([audioBuffer], payload.fileName || "question.webm", {
    type: payload.mimeType || "audio/webm"
  });

  const form = new FormData();
  form.set("file", audioFile);
  form.set("model", TRANSCRIPTION_MODEL);

  const response = await fetch("https://api.openai.com/v1/audio/transcriptions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`
    },
    body: form
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || "Transcription failed.");
  }

  return {
    text: data.text || ""
  };
});

ipcMain.handle("ai:generate-answer", async (_event, payload) => {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is missing. Add it to .env before generating answers.");
  }

  const response = await fetch("https://api.openai.com/v1/responses", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json"
    },
    body: JSON.stringify({
      model: TEXT_MODEL,
      instructions: buildInstructions(payload),
      input: [
        {
          role: "user",
          content: [
            {
              type: "input_text",
              text: buildPrompt(payload)
            }
          ]
        }
      ]
    })
  });

  const data = await response.json();

  if (!response.ok) {
    throw new Error(data.error?.message || "Answer generation failed.");
  }

  return {
    answer: data.output_text || ""
  };
});

ipcMain.handle("ai:start-answer-stream", async (event, payload) => {
  const apiKey = process.env.OPENAI_API_KEY;

  if (!apiKey) {
    throw new Error("OPENAI_API_KEY is missing. Add it to .env before generating answers.");
  }

  if (activeAnswerStreamController) {
    activeAnswerStreamController.abort();
  }

  const controller = new AbortController();
  activeAnswerStreamController = controller;

  void streamAnswerToRenderer({
    webContents: event.sender,
    apiKey,
    payload,
    controller
  });

  return {
    started: true
  };
});

ipcMain.handle("ai:cancel-answer-stream", async () => {
  if (activeAnswerStreamController) {
    activeAnswerStreamController.abort();
    activeAnswerStreamController = null;
  }

  return {
    cancelled: true
  };
});

function buildInstructions(payload) {
  return [
    "You are a transparent interview practice coach.",
    "The app is for legitimate mock interviews, study, and prep only.",
    "Write answers that are clear enough to speak aloud naturally.",
    "Start with the direct answer immediately.",
    "Be concise for non-coding answers, but provide substantial detail when the prompt is a coding question.",
    "If the prompt is a coding question, include a brief explanation and complete runnable code.",
    "For coding answers, prefer a polished solution over a minimal snippet.",
    "For coding answers, include edge-case handling, helper functions where useful, and clear naming.",
    buildLanguageInstruction(payload.language),
    "Do not mention cheating, bypassing rules, hidden tools, or evasion."
  ].join(" ");
}

function buildPrompt(payload) {
  const preferredLanguage = payload.language || "Python";
  const sections = [
    `Interview mode: ${payload.mode || "general"}`,
    `Preferred coding language: ${preferredLanguage}`,
    `Target role or notes: ${payload.context || "Not provided"}`,
    "Question:",
    payload.question
  ];

  if ((payload.mode || "").toLowerCase() === "coding") {
    sections.push(
      "Provide a full interview-ready answer with proper code.",
      "Prefer a complete solution that could run as-is in a normal coding interview environment.",
      "Use the requested language as the primary implementation language.",
      "Make the code longer when needed to be correct, readable, and complete.",
      "Format the response with these headings:",
      "1. Spoken answer",
      "2. Approach",
      `3. Code (${preferredLanguage})`,
      "4. Complexity",
      "In the code section, include imports if needed, helper functions if needed, and a final working implementation.",
      `Render the code section as a fenced markdown block using triple backticks and the language name ${preferredLanguage.toLowerCase()}.`,
      "Do not leave code as plain paragraph text."
    );
  } else {
    sections.push(
      "Keep the response compact and useful.",
      "Format the response with these headings:",
      "1. Spoken answer",
      "2. Key points"
    );
  }

  return sections.join("\n\n");
}

function buildLanguageInstruction(language) {
  const preferredLanguage = (language || "Python").trim();

  if (preferredLanguage === "TypeScript") {
    return "Preferred coding language: TypeScript. Use explicit types, idiomatic modern TypeScript, and avoid plain JavaScript unless the user asks for it.";
  }

  if (preferredLanguage === "Python") {
    return "Preferred coding language: Python. Use clean Python 3 syntax, readable variable names, type hints when helpful, and straightforward standard-library solutions by default.";
  }

  return "Preferred coding language: JavaScript. Use modern JavaScript syntax and keep examples runnable in a typical interview environment.";
}

async function streamAnswerToRenderer({ webContents, apiKey, payload, controller }) {
  try {
    webContents.send("ai:answer-stream-event", {
      requestId: payload.requestId,
      type: "started"
    });

    const response = await fetch("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json"
      },
      body: JSON.stringify({
        model: TEXT_MODEL,
        stream: true,
        instructions: buildInstructions(payload),
        input: [
          {
            role: "user",
            content: [
              {
                type: "input_text",
                text: buildPrompt(payload)
              }
            ]
          }
        ]
      }),
      signal: controller.signal
    });

    if (!response.ok) {
      const data = await response.json().catch(() => ({}));
      throw new Error(data.error?.message || "Answer streaming failed.");
    }

    if (!response.body) {
      throw new Error("No streaming response body was returned.");
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    while (true) {
      const { done, value } = await reader.read();

      if (done) {
        break;
      }

      buffer += decoder.decode(value, { stream: true });
      const events = buffer.split("\n\n");
      buffer = events.pop() || "";

      for (const rawEvent of events) {
        const parsedEvent = parseSseEvent(rawEvent);

        if (!parsedEvent) {
          continue;
        }

        if (parsedEvent.type === "response.output_text.delta") {
          webContents.send("ai:answer-stream-event", {
            requestId: payload.requestId,
            type: "delta",
            delta: parsedEvent.delta || ""
          });
        }

        if (parsedEvent.type === "response.completed") {
          webContents.send("ai:answer-stream-event", {
            requestId: payload.requestId,
            type: "completed"
          });
        }

        if (parsedEvent.type === "error") {
          throw new Error(parsedEvent.message || "Streaming failed.");
        }
      }
    }

    webContents.send("ai:answer-stream-event", {
      requestId: payload.requestId,
      type: "completed"
    });
  } catch (error) {
    if (controller.signal.aborted) {
      webContents.send("ai:answer-stream-event", {
        requestId: payload.requestId,
        type: "cancelled"
      });
      return;
    }

    webContents.send("ai:answer-stream-event", {
      requestId: payload.requestId,
      type: "error",
      error: error.message
    });
  } finally {
    if (activeAnswerStreamController === controller) {
      activeAnswerStreamController = null;
    }
  }
}

function parseSseEvent(rawEvent) {
  const lines = rawEvent
    .split("\n")
    .map((line) => line.trim())
    .filter(Boolean);

  const dataLines = lines
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim());

  if (!dataLines.length) {
    return null;
  }

  const data = dataLines.join("\n");

  if (data === "[DONE]") {
    return {
      type: "response.completed"
    };
  }

  try {
    return JSON.parse(data);
  } catch (_error) {
    return null;
  }
}

function broadcastHudState() {
  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.webContents.send("hud:state-updated", hudState);
  }
}

function setCodeWindowState(payload = {}) {
  if (typeof payload.title === "string") {
    codeWindowState.title = payload.title || "Generated Code";
  }

  if (typeof payload.language === "string") {
    codeWindowState.language = payload.language || "python";
  }

  if (typeof payload.code === "string") {
    codeWindowState.code = payload.code;
  }

  if (typeof payload.question === "string") {
    codeWindowState.question = payload.question;
  }

  if (typeof payload.answer === "string") {
    codeWindowState.answer = payload.answer;
  }

  if (codeWindow && !codeWindow.isDestroyed()) {
    codeWindow.setTitle(codeWindowState.title || "Generated Code");
  }
}

function broadcastCodeWindowState() {
  if (codeWindow && !codeWindow.isDestroyed()) {
    codeWindow.webContents.send("code-window:state-changed", codeWindowState);
  }
}

function broadcastCaptureState() {
  const payload = getCaptureStatePayload();

  if (mainWindow && !mainWindow.isDestroyed()) {
    mainWindow.webContents.send("capture:changed", payload);
  }

  if (hudWindow && !hudWindow.isDestroyed()) {
    hudWindow.webContents.send("capture:changed", payload);
  }

  if (codeWindow && !codeWindow.isDestroyed()) {
    codeWindow.webContents.send("capture:changed", payload);
  }
}
