const { contextBridge, ipcRenderer } = require("electron");

contextBridge.exposeInMainWorld("practiceApp", {
  getConfig: () => ipcRenderer.invoke("app:get-config"),
  getCaptureState: () => ipcRenderer.invoke("capture:get-state"),
  onCaptureStateChanged: (callback) =>
    ipcRenderer.on("capture:changed", (_event, payload) => callback(payload)),
  getPrivacyMode: () => ipcRenderer.invoke("privacy:get-mode"),
  setPrivacyMode: (enabled) => ipcRenderer.invoke("privacy:set-mode", enabled),
  onPrivacyModeChanged: (callback) =>
    ipcRenderer.on("privacy:changed", (_event, enabled) => callback(enabled)),
  getPopupMode: () => ipcRenderer.invoke("window:get-popup-mode"),
  setPopupMode: (enabled) => ipcRenderer.invoke("window:set-popup-mode", enabled),
  onPopupModeChanged: (callback) =>
    ipcRenderer.on("window:popup-changed", (_event, enabled) => callback(enabled)),
  getHudState: () => ipcRenderer.invoke("hud:get-state"),
  addHudTranscription: (payload) => ipcRenderer.invoke("hud:add-transcription", payload),
  addHudInsight: (payload) => ipcRenderer.invoke("hud:add-insight", payload),
  clearHudState: () => ipcRenderer.invoke("hud:clear-state"),
  onHudStateUpdated: (callback) =>
    ipcRenderer.on("hud:state-updated", (_event, payload) => callback(payload)),
  transcribeAudio: (payload) => ipcRenderer.invoke("ai:transcribe-audio", payload),
  startAnswerStream: (payload) => ipcRenderer.invoke("ai:start-answer-stream", payload),
  cancelAnswerStream: () => ipcRenderer.invoke("ai:cancel-answer-stream"),
  onAnswerStreamEvent: (callback) =>
    ipcRenderer.on("ai:answer-stream-event", (_event, payload) => callback(payload)),
  generateAnswer: (payload) => ipcRenderer.invoke("ai:generate-answer", payload),
  getCodeWindowState: () => ipcRenderer.invoke("code-window:get-state"),
  openCodeWindow: (payload) => ipcRenderer.invoke("code-window:open", payload),
  updateCodeWindow: (payload) => ipcRenderer.invoke("code-window:update", payload),
  onCodeWindowStateChanged: (callback) =>
    ipcRenderer.on("code-window:state-changed", (_event, payload) => callback(payload)),
  listSessions: () => ipcRenderer.invoke("sessions:list"),
  saveSession: (payload) => ipcRenderer.invoke("sessions:save", payload),
  deleteSession: (sessionId) => ipcRenderer.invoke("sessions:delete", sessionId)
});
