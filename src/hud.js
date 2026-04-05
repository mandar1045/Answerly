const PRESETS = {
  behavioral_story:
    "Answer this in STAR format. Keep it specific, concise, and easy to say aloud in under two minutes.",
  coding_explain:
    "Use Python by default. Explain the brute-force idea briefly, then the optimal approach, then provide complete interview-ready code and complexity.",
  system_tradeoffs:
    "Focus on requirements, core components, bottlenecks, tradeoffs, and how to scale safely."
};

const START_THRESHOLD = 0.08;
const SILENCE_THRESHOLD = 0.032;
const SILENCE_MS_TO_STOP = 650;
const MAX_RECORDING_MS = 20000;
const AUTO_GENERATE_DEBOUNCE_MS = 180;
const ANSWER_PLACEHOLDER = "Your drafted answer will appear here.";

const state = {
  config: null,
  sessions: [],
  currentSessionId: null,
  hudState: {
    transcriptions: [],
    insights: []
  },
  privacyMode: false,
  captureState: {
    detected: false,
    windowKeys: []
  },
  mediaStream: null,
  mediaRecorder: null,
  audioContext: null,
  analyser: null,
  animationFrame: null,
  chunks: [],
  speaking: false,
  recordingStarted: false,
  lastSpeechAt: 0,
  hardStopTimer: null,
  activeRequestId: null,
  autoGenerateTimer: null,
  answerText: ""
};

const dom = {
  apiStatus: document.querySelector("#apiStatus"),
  modelStatus: document.querySelector("#modelStatus"),
  privacyStatus: document.querySelector("#privacyStatus"),
  captureStatus: document.querySelector("#captureStatus"),
  storageStatus: document.querySelector("#storageStatus"),
  shortcutHint: document.querySelector("#shortcutHint"),
  privacyToggle: document.querySelector("#privacyToggle"),
  sessionCount: document.querySelector("#sessionCount"),
  sessionList: document.querySelector("#sessionList"),
  newSessionButton: document.querySelector("#newSessionButton"),
  saveSessionButton: document.querySelector("#saveSessionButton"),
  copyButton: document.querySelector("#copyButton"),
  titleInput: document.querySelector("#titleInput"),
  modeSelect: document.querySelector("#modeSelect"),
  languageSelect: document.querySelector("#languageSelect"),
  contextInput: document.querySelector("#contextInput"),
  questionInput: document.querySelector("#questionInput"),
  notesInput: document.querySelector("#notesInput"),
  codeWindowButton: document.querySelector("#codeWindowButton"),
  generateButton: document.querySelector("#generateButton"),
  answerState: document.querySelector("#answerState"),
  answerOutput: document.querySelector("#answerOutput"),
  recordingState: document.querySelector("#recordingState"),
  recordingHint: document.querySelector("#recordingHint"),
  meterFill: document.querySelector("#meterFill"),
  armButton: document.querySelector("#armButton"),
  stopButton: document.querySelector("#stopButton"),
  transcriptionInput: document.querySelector("#transcriptionInput"),
  addTranscriptionButton: document.querySelector("#addTranscriptionButton"),
  pasteTranscriptionButton: document.querySelector("#pasteTranscriptionButton"),
  transcriptions: document.querySelector("#transcriptions"),
  transcriptionCount: document.querySelector("#transcriptionCount"),
  insightTitleInput: document.querySelector("#insightTitleInput"),
  insightDetailInput: document.querySelector("#insightDetailInput"),
  addInsightButton: document.querySelector("#addInsightButton"),
  demoButton: document.querySelector("#demoButton"),
  clearButton: document.querySelector("#clearButton"),
  insights: document.querySelector("#insights"),
  insightCount: document.querySelector("#insightCount"),
  presetButtons: Array.from(document.querySelectorAll("[data-preset]"))
};

bootstrap().catch((error) => {
  setAnswerState(`Startup failed: ${error.message}`);
  setAnswerContent(`Error: ${error.message}`);
});

async function bootstrap() {
  state.config = await window.practiceApp.getConfig();
  state.sessions = await window.practiceApp.listSessions();
  state.hudState = await window.practiceApp.getHudState();
  state.privacyMode = Boolean(state.config.privacyMode);
  state.captureState = state.config.captureState || {
    detected: false,
    windowKeys: []
  };

  dom.apiStatus.textContent = state.config.hasApiKey ? "API key detected" : "API key missing";
  dom.apiStatus.classList.toggle("muted", !state.config.hasApiKey);
  dom.modelStatus.textContent = `Text: ${state.config.textModel} | Speech: ${state.config.transcriptionModel}`;
  dom.storageStatus.textContent = `Storage: ${state.config.storagePath}`;
  if (dom.shortcutHint) {
    const shortcut = state.config.toggleVisibilityShortcut || "Ctrl+Shift+H";
    dom.shortcutHint.textContent = state.config.toggleVisibilityShortcutRegistered
      ? `Press ${shortcut} to hide or restore the assistant.`
      : `Hide shortcut unavailable. Tried ${shortcut}.`;
  }

  applyPrivacyMode(state.privacyMode);
  applyCaptureState(state.captureState);
  renderSessionList();
  renderHudState(state.hudState);
  renderAnswerOutput();
  wireActions();
  wireAutoGeneration();

  window.practiceApp.onHudStateUpdated((payload) => {
    state.hudState = payload;
    renderHudState(payload);
  });
  window.practiceApp.onPrivacyModeChanged((enabled) => {
    applyPrivacyMode(enabled);
  });
  window.practiceApp.onCaptureStateChanged((payload) => {
    applyCaptureState(payload);
  });
  window.practiceApp.onAnswerStreamEvent((payload) => {
    void handleAnswerStreamEvent(payload);
  });
}

function wireActions() {
  dom.newSessionButton.addEventListener("click", () => {
    void createNewSession();
  });
  dom.saveSessionButton.addEventListener("click", () => {
    void saveCurrentSession();
  });
  dom.copyButton.addEventListener("click", () => {
    void copyAnswer();
  });
  dom.codeWindowButton?.addEventListener("click", () => {
    void openCodeWindow();
  });
  dom.generateButton?.addEventListener("click", () => {
    void generateAnswer();
  });
  dom.privacyToggle.addEventListener("change", async () => {
    const result = await window.practiceApp.setPrivacyMode(dom.privacyToggle.checked);
    applyPrivacyMode(result.enabled);
  });
  dom.armButton.addEventListener("click", () => {
    void armMicrophone();
  });
  dom.stopButton.addEventListener("click", () => {
    if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
      state.mediaRecorder.stop();
      return;
    }

    cleanupAudio();
    setRecordingState("Idle", "Microphone stopped.");
  });
  dom.addTranscriptionButton.addEventListener("click", () => {
    void submitTranscription(dom.transcriptionInput.value);
  });
  dom.pasteTranscriptionButton.addEventListener("click", () => {
    void pasteTranscription();
  });
  dom.addInsightButton.addEventListener("click", () => {
    void submitInsight(dom.insightTitleInput.value, dom.insightDetailInput.value);
  });
  dom.demoButton.addEventListener("click", () => {
    void loadDemoData();
  });
  dom.clearButton.addEventListener("click", () => {
    void clearHud();
  });

  dom.presetButtons.forEach((button) => {
    button.addEventListener("click", () => applyPreset(button.dataset.preset));
  });

  dom.sessionList.addEventListener("click", (event) => {
    const target = event.target.closest("[data-session-id]");

    if (!target) {
      return;
    }

    const { sessionId, action } = target.dataset;

    if (!sessionId) {
      return;
    }

    if (action === "delete") {
      void deleteSession(sessionId);
      return;
    }

    void loadSession(sessionId);
  });

  dom.transcriptionInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void submitTranscription(dom.transcriptionInput.value);
    }
  });
  dom.insightDetailInput.addEventListener("keydown", (event) => {
    if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void submitInsight(dom.insightTitleInput.value, dom.insightDetailInput.value);
    }
  });
}

function wireAutoGeneration() {
  dom.questionInput.addEventListener("input", () => scheduleAutoGeneration());
  dom.contextInput.addEventListener("input", () => scheduleAutoGeneration());
  dom.modeSelect.addEventListener("change", () => scheduleAutoGeneration(200));
  dom.languageSelect.addEventListener("change", () => scheduleAutoGeneration(200));
}

function renderHudState(payload) {
  renderTranscriptions(payload.transcriptions || []);
  renderInsights(payload.insights || []);
}

function renderSessionList() {
  dom.sessionCount.textContent = `${state.sessions.length} saved`;

  if (!state.sessions.length) {
    dom.sessionList.innerHTML =
      '<div class="hud-entry"><p class="hud-entry-body">No saved sessions yet.</p></div>';
    return;
  }

  dom.sessionList.innerHTML = state.sessions
    .map((session) => {
      const activeClass = session.id === state.currentSessionId ? " active" : "";

      return `
        <article class="session-item${activeClass}">
          <button class="session-open" type="button" data-session-id="${escapeHtml(session.id)}">
            <strong>${escapeHtml(session.title || "Untitled practice session")}</strong>
            <span>${escapeHtml(session.mode || "general")} | ${escapeHtml(session.language || "Python")}</span>
            <span>${escapeHtml(formatDate(session.updatedAt))}</span>
          </button>
          <button
            class="session-delete"
            type="button"
            data-session-id="${escapeHtml(session.id)}"
            data-action="delete"
            aria-label="Delete session ${escapeHtml(session.title || "Untitled practice session")}"
          >
            Delete
          </button>
        </article>
      `;
    })
    .join("");
}

function renderTranscriptions(entries) {
  dom.transcriptionCount.textContent = `${entries.length} item${entries.length === 1 ? "" : "s"}`;

  if (!entries.length) {
    dom.transcriptions.innerHTML =
      '<div class="hud-entry"><p class="hud-entry-body">No live transcriptions yet.</p></div>';
    return;
  }

  dom.transcriptions.innerHTML = entries
    .slice()
    .reverse()
    .map(
      (entry) => `
        <article class="hud-entry">
          <p class="hud-entry-meta">${escapeHtml(formatTimestamp(entry.timestamp))}</p>
          <p class="hud-entry-body">${escapeHtml(entry.text || "")}</p>
        </article>
      `
    )
    .join("");
}

function renderInsights(entries) {
  dom.insightCount.textContent = `${entries.length} item${entries.length === 1 ? "" : "s"}`;

  if (!entries.length) {
    dom.insights.innerHTML =
      '<div class="hud-entry"><p class="hud-entry-body">No insights yet.</p></div>';
    return;
  }

  dom.insights.innerHTML = entries
    .map(
      (entry) => `
        <article class="hud-entry">
          <p class="hud-entry-title">${escapeHtml(entry.title || "Insight")}</p>
          <p class="hud-entry-body">${escapeHtml(entry.detail || "")}</p>
        </article>
      `
    )
    .join("");
}

async function createNewSession() {
  state.currentSessionId = null;
  dom.titleInput.value = "";
  dom.modeSelect.value = "coding";
  dom.languageSelect.value = "Python";
  dom.contextInput.value = "";
  dom.questionInput.value = "";
  dom.notesInput.value = "";
  setAnswerContent("");
  setAnswerState("Started a new session");
  await window.practiceApp.cancelAnswerStream();
  renderSessionList();
}

async function loadSession(sessionId) {
  const session = state.sessions.find((item) => item.id === sessionId);

  if (!session) {
    return;
  }

  state.currentSessionId = session.id;
  dom.titleInput.value = session.title || "";
  dom.modeSelect.value = session.mode || "general";
  dom.languageSelect.value = session.language || "Python";
  dom.contextInput.value = session.context || "";
  dom.questionInput.value = session.question || "";
  dom.notesInput.value = session.notes || "";
  setAnswerContent(session.answer || "");
  setAnswerState("Loaded saved session");
  renderSessionList();
}

async function saveCurrentSession() {
  const saved = await window.practiceApp.saveSession({
    id: state.currentSessionId,
    title: dom.titleInput.value.trim() || inferTitle(),
    mode: dom.modeSelect.value,
    language: dom.languageSelect.value,
    context: dom.contextInput.value.trim(),
    notes: dom.notesInput.value.trim(),
    question: dom.questionInput.value.trim(),
    answer: state.answerText.trim()
  });

  state.currentSessionId = saved.id;
  dom.titleInput.value = saved.title;
  state.sessions = await window.practiceApp.listSessions();
  renderSessionList();
  setAnswerState("Session saved");
}

async function deleteSession(sessionId) {
  await window.practiceApp.deleteSession(sessionId);

  if (state.currentSessionId === sessionId) {
    state.currentSessionId = null;
  }

  state.sessions = await window.practiceApp.listSessions();
  renderSessionList();
  setAnswerState("Session deleted");
}

function applyPreset(presetKey) {
  const presetText = PRESETS[presetKey];

  if (!presetText) {
    return;
  }

  const existing = dom.contextInput.value.trim();
  dom.contextInput.value = existing ? `${existing}\n\n${presetText}` : presetText;
  setAnswerState("Preset added to session notes");
  scheduleAutoGeneration(120);
}

async function armMicrophone() {
  if (!state.config?.hasApiKey) {
    setAnswerState("Add OPENAI_API_KEY to .env before recording.");
    return;
  }

  cleanupAudio();

  try {
    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        echoCancellation: true,
        noiseSuppression: true,
        autoGainControl: true
      }
    });

    const mimeType = pickMimeType();
    const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
    const audioContext = new AudioContext();
    const analyser = audioContext.createAnalyser();
    analyser.fftSize = 2048;

    const source = audioContext.createMediaStreamSource(stream);
    source.connect(analyser);

    state.mediaStream = stream;
    state.mediaRecorder = recorder;
    state.audioContext = audioContext;
    state.analyser = analyser;
    state.chunks = [];
    state.speaking = false;
    state.recordingStarted = false;
    state.lastSpeechAt = 0;

    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) {
        state.chunks.push(event.data);
      }
    });

    recorder.addEventListener("stop", async () => {
      try {
        if (!state.chunks.length) {
          setRecordingState("Idle", "No speech clip was captured.");
          cleanupAudio();
          return;
        }

        setRecordingState("Transcribing", "Sending the captured clip for transcription.");
        const clip = new Blob(state.chunks, {
          type: recorder.mimeType || "audio/webm"
        });
        const transcription = await transcribeClip(clip, recorder.mimeType || "audio/webm");

        if (transcription) {
          dom.questionInput.value = transcription;
          await window.practiceApp.addHudTranscription({
            text: transcription,
            timestamp: new Date().toISOString()
          });
          setRecordingState("Ready", "Transcript captured. Auto-drafting an answer.");
          scheduleAutoGeneration(40);
        } else {
          setRecordingState("Ready", "The clip was processed but returned an empty transcript.");
        }
      } catch (error) {
        setRecordingState("Error", error.message);
      } finally {
        cleanupAudio();
      }
    });

    setRecordingState("Listening", "Microphone is armed. Speak to start recording.");
    dom.armButton.disabled = true;
    dom.stopButton.disabled = false;
    monitorAudio();
  } catch (error) {
    setRecordingState("Error", `Microphone access failed: ${error.message}`);
    cleanupAudio();
  }
}

function monitorAudio() {
  if (!state.analyser) {
    return;
  }

  const sample = new Uint8Array(state.analyser.fftSize);

  const tick = () => {
    if (!state.analyser) {
      return;
    }

    state.analyser.getByteTimeDomainData(sample);

    let sumSquares = 0;
    for (const value of sample) {
      const normalized = (value - 128) / 128;
      sumSquares += normalized * normalized;
    }

    const rms = Math.sqrt(sumSquares / sample.length);
    updateMeter(rms);

    const now = Date.now();

    if (rms > START_THRESHOLD) {
      state.lastSpeechAt = now;

      if (!state.recordingStarted && state.mediaRecorder?.state === "inactive") {
        state.mediaRecorder.start();
        state.recordingStarted = true;
        state.speaking = true;
        setRecordingState("Recording", "Speech detected. Recording until you pause.");
        state.hardStopTimer = window.setTimeout(() => {
          if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
            state.mediaRecorder.stop();
          }
        }, MAX_RECORDING_MS);
      }
    }

    if (state.recordingStarted) {
      if (rms > SILENCE_THRESHOLD) {
        state.lastSpeechAt = now;
        state.speaking = true;
      } else if (state.speaking && now - state.lastSpeechAt > SILENCE_MS_TO_STOP) {
        state.speaking = false;
        if (state.mediaRecorder && state.mediaRecorder.state !== "inactive") {
          state.mediaRecorder.stop();
        }
      }
    }

    state.animationFrame = window.requestAnimationFrame(tick);
  };

  tick();
}

async function transcribeClip(blob, mimeType) {
  const arrayBuffer = await blob.arrayBuffer();
  const bytes = new Uint8Array(arrayBuffer);
  const base64 = uint8ToBase64(bytes);
  const fileExtension = mimeType.includes("ogg") ? "ogg" : "webm";

  const result = await window.practiceApp.transcribeAudio({
    audioBase64: base64,
    mimeType,
    fileName: `question.${fileExtension}`
  });

  return result.text?.trim() || "";
}

function scheduleAutoGeneration(delay = AUTO_GENERATE_DEBOUNCE_MS) {
  if (state.autoGenerateTimer) {
    window.clearTimeout(state.autoGenerateTimer);
  }

  state.autoGenerateTimer = window.setTimeout(() => {
    void generateAnswer();
  }, delay);
}

async function generateAnswer() {
  const question = dom.questionInput.value.trim();

  if (!question) {
    setAnswerState("Add or record a question first.");
    setAnswerContent("");
    await window.practiceApp.cancelAnswerStream();
    return;
  }

  if (!state.config?.hasApiKey) {
    setAnswerState("Add OPENAI_API_KEY to .env before generating answers.");
    return;
  }

  const requestId = Date.now();
  state.activeRequestId = requestId;
  setAnswerContent("");
  setAnswerState("Auto drafting...");

  try {
    await window.practiceApp.startAnswerStream({
      requestId,
      mode: dom.modeSelect.value,
      language: dom.languageSelect.value,
      context: dom.contextInput.value.trim(),
      question
    });
  } catch (error) {
    setAnswerContent(`Error: ${error.message}`);
    setAnswerState("Generation failed");
  }
}

async function handleAnswerStreamEvent(payload) {
  if (payload.requestId !== state.activeRequestId) {
    return;
  }

  if (payload.type === "started") {
    setAnswerContent("");
    setAnswerState("Auto drafting...");
    return;
  }

  if (payload.type === "delta") {
    appendAnswerDelta(payload.delta || "");
    setAnswerState("Drafting...");
    return;
  }

  if (payload.type === "completed") {
    setAnswerState("Answer ready");
    if (dom.questionInput.value.trim()) {
      await saveCurrentSession();
    }
    return;
  }

  if (payload.type === "cancelled") {
    setAnswerState("Draft cancelled");
    return;
  }

  if (payload.type === "error") {
    setAnswerContent(`Error: ${payload.error}`);
    setAnswerState("Generation failed");
  }
}

async function submitTranscription(text) {
  const trimmed = text.trim();

  if (!trimmed) {
    return;
  }

  await window.practiceApp.addHudTranscription({
    text: trimmed,
    timestamp: new Date().toISOString()
  });

  dom.transcriptionInput.value = "";
  dom.questionInput.value = trimmed;

  if (!dom.insightTitleInput.value.trim()) {
    dom.insightTitleInput.value = "Transcription note";
  }
  if (!dom.insightDetailInput.value.trim()) {
    dom.insightDetailInput.value = trimmed;
  }

  scheduleAutoGeneration(40);
}

async function pasteTranscription() {
  try {
    const text = await navigator.clipboard.readText();

    if (!text.trim()) {
      return;
    }

    dom.transcriptionInput.value = text;
    await submitTranscription(text);
  } catch (_error) {
    dom.transcriptionInput.placeholder = "Clipboard access failed. Paste manually here.";
  }
}

async function submitInsight(title, detail) {
  const trimmedDetail = detail.trim();

  if (!trimmedDetail) {
    return;
  }

  await window.practiceApp.addHudInsight({
    title: title.trim() || "Insight",
    detail: trimmedDetail
  });

  dom.insightTitleInput.value = "";
  dom.insightDetailInput.value = "";
}

async function loadDemoData() {
  await window.practiceApp.addHudTranscription({
    text: "Describe a time you reduced production incidents after a risky deployment.",
    timestamp: new Date().toISOString()
  });
  await window.practiceApp.addHudInsight({
    title: "Suggested focus",
    detail: "Use STAR: incident pattern, mitigation you introduced, and the measurable drop in incidents."
  });

  dom.modeSelect.value = "behavioral";
  dom.questionInput.value = "Describe a time you reduced production incidents after a risky deployment.";
  scheduleAutoGeneration(40);
}

async function clearHud() {
  await window.practiceApp.clearHudState();
}

async function copyAnswer() {
  const text = state.answerText.trim();

  if (!text) {
    setAnswerState("Nothing to copy yet.");
    return;
  }

  try {
    await navigator.clipboard.writeText(text);
    setAnswerState("Answer copied to clipboard");
  } catch (error) {
    setAnswerState(`Copy failed: ${error.message}`);
  }
}

function applyPrivacyMode(enabled) {
  state.privacyMode = Boolean(enabled);
  dom.privacyToggle.checked = state.privacyMode;
  syncProtectionUi();
}

function applyCaptureState(payload = {}) {
  state.captureState = {
    detected: Boolean(payload.detected),
    windowKeys: Array.isArray(payload.windowKeys) ? payload.windowKeys : []
  };
  syncProtectionUi();
}

function syncProtectionUi() {
  const captureDetected = Boolean(state.captureState.detected);

  document.body.classList.toggle("privacy-mode", state.privacyMode);
  document.body.classList.toggle("capture-detected", captureDetected);
  dom.privacyStatus.textContent = state.privacyMode ? "Privacy mode on" : "Privacy mode off";
  dom.privacyStatus.classList.toggle("muted", !state.privacyMode);

  if (dom.captureStatus) {
    dom.captureStatus.textContent = captureDetected
      ? "Screen capture detected. Privacy mode will hide this HUD."
      : "No capture detected.";
  }
}

function setRecordingState(title, hint) {
  dom.recordingState.textContent = title;
  dom.recordingHint.textContent = hint;
}

function setAnswerState(message) {
  dom.answerState.textContent = message;
}

function setAnswerContent(text) {
  state.answerText = text || "";
  renderAnswerOutput();
  void syncCodeWindow();
}

function appendAnswerDelta(delta) {
  if (!delta) {
    return;
  }

  state.answerText += delta;
  renderAnswerOutput();
  void syncCodeWindow();
}

function renderAnswerOutput() {
  const answer = state.answerText;

  if (!answer.trim()) {
    dom.answerOutput.innerHTML = `<div class="hud-answer-placeholder">${escapeHtml(ANSWER_PLACEHOLDER)}</div>`;
    return;
  }

  const blocks = parseAnswerBlocks(answer);
  dom.answerOutput.innerHTML = blocks.map((block) => renderAnswerBlock(block, "hud")).join("");
}

function parseAnswerBlocks(text) {
  const fencedBlocks = parseFencedAnswerBlocks(text);

  if (fencedBlocks.some((block) => block.type === "code")) {
    return fencedBlocks;
  }

  return parseStructuredAnswerBlocks(text);
}

function parseFencedAnswerBlocks(text) {
  const blocks = [];
  const pattern = /```([\w#+.-]*)\n?([\s\S]*?)```/g;
  let cursor = 0;
  let match;

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > cursor) {
      blocks.push({
        type: "text",
        content: text.slice(cursor, match.index)
      });
    }

    blocks.push({
      type: "code",
      language: match[1] || "",
      content: match[2] || ""
    });
    cursor = pattern.lastIndex;
  }

  if (cursor < text.length) {
    blocks.push({
      type: "text",
      content: text.slice(cursor)
    });
  }

  return blocks.filter((block) => block.content.trim());
}

function parseStructuredAnswerBlocks(text) {
  const blocks = [];
  const lines = text.replace(/\r\n/g, "\n").split("\n");
  let paragraphLines = [];
  let index = 0;

  const flushParagraph = () => {
    const content = paragraphLines.join("\n").trim();

    if (content) {
      blocks.push({
        type: "text",
        content
      });
    }

    paragraphLines = [];
  };

  while (index < lines.length) {
    const line = lines[index];

    if (isCodeSectionHeading(line)) {
      flushParagraph();
      blocks.push({
        type: "text",
        content: line.trim()
      });

      index += 1;
      const codeLines = [];

      while (index < lines.length && !isTopLevelSectionHeading(lines[index])) {
        codeLines.push(lines[index]);
        index += 1;
      }

      const content = codeLines.join("\n").trim();

      if (content) {
        blocks.push({
          type: "code",
          language: inferLanguageFromHeading(line),
          content
        });
      }

      continue;
    }

    paragraphLines.push(line);
    index += 1;
  }

  flushParagraph();
  return blocks.filter((block) => block.content.trim());
}

function isCodeSectionHeading(line) {
  return /^\s*(?:\d+\.\s*)?code\b/i.test(line);
}

function isTopLevelSectionHeading(line) {
  return /^\s*\d+\.\s+[A-Za-z]/.test(line);
}

function inferLanguageFromHeading(line) {
  const match = line.match(/\(([^)]+)\)/);
  return match?.[1]?.trim() || dom.languageSelect.value || "python";
}

async function openCodeWindow() {
  const payload = getCodeWindowPayload();
  await window.practiceApp.openCodeWindow(payload);
}

async function syncCodeWindow() {
  if (!window.practiceApp.updateCodeWindow) {
    return;
  }

  await window.practiceApp.updateCodeWindow(getCodeWindowPayload());
}

function getCodeWindowPayload() {
  const codeBlock = getPrimaryCodeBlock();
  const question = dom.questionInput.value.trim();
  const titleBase = question || inferTitle() || "Generated Code";

  return {
    title: question ? `Generated Code: ${question.slice(0, 64)}` : "Generated Code",
    language: (codeBlock?.language || dom.languageSelect.value || "Python").toLowerCase(),
    code: codeBlock?.content || "",
    question: titleBase,
    answer: state.answerText
  };
}

function getPrimaryCodeBlock() {
  return parseAnswerBlocks(state.answerText).find((block) => block.type === "code") || null;
}

function renderAnswerBlock(block, prefix) {
  if (block.type === "code") {
    return renderCodeBlock(block, prefix);
  }

  return renderTextBlock(block.content, prefix);
}

function renderTextBlock(content, prefix) {
  const parts = content
    .trim()
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);

  return parts
    .map((part) => {
      if (/^\d+\.\s+[^\n]+$/.test(part)) {
        return `<h3 class="${prefix}-answer-heading">${escapeHtml(part)}</h3>`;
      }

      return `<p class="${prefix}-answer-paragraph">${formatInlineAnswerText(part)}</p>`;
    })
    .join("");
}

function formatInlineAnswerText(text) {
  return escapeHtml(text)
    .replace(/`([^`]+)`/g, '<code class="hud-inline-code">$1</code>')
    .replace(/\n/g, "<br />");
}

function renderCodeBlock(block, prefix) {
  const language = block.language.trim() || "code";
  const normalized = block.content.replace(/\r\n/g, "\n").replace(/\n$/, "");
  const lines = normalized ? normalized.split("\n") : [""];
  const gutter = lines.map((_, index) => index + 1).join("\n");
  const escapedCode = escapeHtml(normalized || " ");

  return `
    <section class="${prefix}-code-block">
      <div class="${prefix}-code-header">
        <div class="${prefix}-code-dots" aria-hidden="true">
          <span></span><span></span><span></span>
        </div>
        <span class="${prefix}-code-language">${escapeHtml(language)}</span>
      </div>
      <div class="${prefix}-code-body">
        <div class="${prefix}-code-gutter">${gutter}</div>
        <pre class="${prefix}-code-pre"><code class="${prefix}-code-content">${escapedCode}</code></pre>
      </div>
    </section>
  `;
}

function updateMeter(level) {
  const bounded = Math.max(0.04, Math.min(level * 10, 1));
  dom.meterFill.style.width = `${bounded * 100}%`;
}

function cleanupAudio() {
  if (state.animationFrame) {
    window.cancelAnimationFrame(state.animationFrame);
    state.animationFrame = null;
  }

  if (state.hardStopTimer) {
    window.clearTimeout(state.hardStopTimer);
    state.hardStopTimer = null;
  }

  if (state.audioContext) {
    state.audioContext.close().catch(() => {});
    state.audioContext = null;
  }

  if (state.mediaStream) {
    for (const track of state.mediaStream.getTracks()) {
      track.stop();
    }
    state.mediaStream = null;
  }

  state.mediaRecorder = null;
  state.analyser = null;
  state.recordingStarted = false;
  state.speaking = false;
  dom.armButton.disabled = false;
  dom.stopButton.disabled = true;
  updateMeter(0.04);
}

function pickMimeType() {
  const candidates = ["audio/webm;codecs=opus", "audio/webm", "audio/ogg;codecs=opus"];
  return candidates.find((type) => MediaRecorder.isTypeSupported(type)) || "";
}

function uint8ToBase64(bytes) {
  let binary = "";

  for (const byte of bytes) {
    binary += String.fromCharCode(byte);
  }

  return btoa(binary);
}

function inferTitle() {
  const question = dom.questionInput.value.trim();
  return question ? question.slice(0, 56) : "Untitled practice session";
}

function formatDate(value) {
  if (!value) {
    return "Unsaved";
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unsaved" : date.toLocaleString();
}

function formatTimestamp(value) {
  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return "Now";
  }

  return date.toLocaleTimeString([], {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
