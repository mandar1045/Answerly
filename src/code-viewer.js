const state = {
  code: "",
  language: "python",
  title: "Generated Code",
  question: "",
  privacyMode: false,
  captureState: {
    detected: false,
    windowKeys: []
  }
};

const dom = {
  codeTitle: document.querySelector("#codeTitle"),
  codeQuestion: document.querySelector("#codeQuestion"),
  codeLanguage: document.querySelector("#codeLanguage"),
  codeTabLabel: document.querySelector("#codeTabLabel"),
  codeGutter: document.querySelector("#codeGutter"),
  codeContent: document.querySelector("#codeContent")
};

bootstrap().catch((error) => {
  render({
    title: "Generated Code",
    question: `Startup failed: ${error.message}`,
    language: "python",
    code: `# Error\n# ${error.message}`
  });
});

async function bootstrap() {
  const config = await window.practiceApp.getConfig();
  state.captureState = config.captureState || {
    detected: false,
    windowKeys: []
  };
  applyPrivacyMode(Boolean(config.privacyMode));
  applyCaptureState(state.captureState);

  const initialState = await window.practiceApp.getCodeWindowState();
  render(initialState);

  window.practiceApp.onCodeWindowStateChanged((payload) => {
    render(payload);
  });

  window.practiceApp.onPrivacyModeChanged((enabled) => {
    applyPrivacyMode(enabled);
  });
  window.practiceApp.onCaptureStateChanged((payload) => {
    applyCaptureState(payload);
  });
}

function render(payload = {}) {
  state.title = payload.title || "Generated Code";
  state.question = payload.question || "Waiting for a generated code answer.";
  state.language = (payload.language || "python").toLowerCase();
  state.code = payload.code || "";

  document.title = state.title;
  dom.codeTitle.textContent = state.title;
  dom.codeQuestion.textContent = state.question;
  dom.codeLanguage.textContent = state.language;
  dom.codeTabLabel.textContent = inferTabLabel(state.language);

  const normalized = state.code.replace(/\r\n/g, "\n");
  const lines = (normalized || "# Generated code will appear here.").split("\n");
  dom.codeGutter.textContent = lines.map((_, index) => index + 1).join("\n");
  dom.codeContent.innerHTML = highlightCode(
    normalized || "# Generated code will appear here.",
    state.language
  );
}

function inferTabLabel(language) {
  if (language === "python") {
    return "main.py";
  }

  if (language === "javascript") {
    return "main.js";
  }

  if (language === "typescript") {
    return "main.ts";
  }

  return `main.${language || "txt"}`;
}

function applyPrivacyMode(enabled) {
  state.privacyMode = Boolean(enabled);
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
}

function highlightCode(code, language) {
  if (language === "python") {
    return highlightPython(code);
  }

  if (language === "javascript" || language === "typescript") {
    return highlightJavaScript(code, language);
  }

  return escapeHtml(code);
}

function highlightPython(code) {
  const pattern =
    /("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\.|[^"\\])*"|'(?:\\.|[^'\\])*'|#[^\n]*|@[A-Za-z_]\w*|\bdef\s+[A-Za-z_]\w*|\bclass\s+[A-Za-z_]\w*|\b(?:from|import|as|return|if|elif|else|for|while|try|except|finally|with|yield|pass|break|continue|lambda|in|is|and|or|not|raise|assert|global|nonlocal|del|async|await|match|case)\b|\b(?:True|False|None)\b|\b(?:print|len|range|enumerate|zip|map|filter|list|dict|set|tuple|int|str|float|bool|sum|min|max|sorted|reversed|open|type|isinstance|super|Counter|defaultdict|deque|List|Dict|Set|Tuple|Optional)\b|\b\d+(?:\.\d+)?\b)/g;

  return highlightByPattern(code, pattern, classifyPythonToken);
}

function highlightJavaScript(code, language) {
  const sharedBuiltins =
    language === "typescript"
      ? "Promise|Record|Partial|Pick|Omit|Readonly|ReturnType|Array|Map|Set|Date|Error|JSON|Math|Number|String|Boolean|Object|console"
      : "Promise|Array|Map|Set|Date|Error|JSON|Math|Number|String|Boolean|Object|console";
  const pattern = new RegExp(
    "(\\/\\*[\\s\\S]*?\\*\\/|\\/\\/[^\\n]*|\"(?:\\\\.|[^\"\\\\])*\"|'(?:\\\\.|[^'\\\\])*'|`(?:\\\\.|[^`\\\\])*`|\\b(?:function|return|if|else|for|while|switch|case|break|continue|const|let|var|class|extends|new|try|catch|finally|throw|import|from|export|default|async|await|typeof|instanceof|in|of)\\b|\\b(?:true|false|null|undefined)\\b|\\b(?:"
      + sharedBuiltins
      + ")\\b|\\b\\d+(?:\\.\\d+)?\\b)",
    "g"
  );

  return highlightByPattern(code, pattern, classifyJavaScriptToken);
}

function highlightByPattern(code, pattern, classifier) {
  let html = "";
  let cursor = 0;

  for (const match of code.matchAll(pattern)) {
    const token = match[0];
    const index = match.index ?? 0;

    if (index > cursor) {
      html += escapeHtml(code.slice(cursor, index));
    }

    html += wrapToken(token, classifier(token));
    cursor = index + token.length;
  }

  if (cursor < code.length) {
    html += escapeHtml(code.slice(cursor));
  }

  return html;
}

function classifyPythonToken(token) {
  if (token.startsWith("#")) {
    return "comment";
  }

  if (token.startsWith("@")) {
    return "decorator";
  }

  if (/^("""|'''|"|')/.test(token)) {
    return "string";
  }

  if (token.startsWith("def ")) {
    return "function-def";
  }

  if (token.startsWith("class ")) {
    return "class-def";
  }

  if (/^\d/.test(token)) {
    return "number";
  }

  if (/^(True|False|None)$/.test(token)) {
    return "constant";
  }

  if (/^(print|len|range|enumerate|zip|map|filter|list|dict|set|tuple|int|str|float|bool|sum|min|max|sorted|reversed|open|type|isinstance|super|Counter|defaultdict|deque|List|Dict|Set|Tuple|Optional)$/.test(token)) {
    return "builtin";
  }

  return "keyword";
}

function classifyJavaScriptToken(token) {
  if (token.startsWith("/*") || token.startsWith("//")) {
    return "comment";
  }

  if (/^("|'|`)/.test(token)) {
    return "string";
  }

  if (/^\d/.test(token)) {
    return "number";
  }

  if (/^(true|false|null|undefined)$/.test(token)) {
    return "constant";
  }

  if (/^(Promise|Record|Partial|Pick|Omit|Readonly|ReturnType|Array|Map|Set|Date|Error|JSON|Math|Number|String|Boolean|Object|console)$/.test(token)) {
    return "builtin";
  }

  return "keyword";
}

function wrapToken(token, tokenClass) {
  if (tokenClass === "function-def") {
    const [, keyword = "def", name = ""] = token.match(/^(def)(\s+[A-Za-z_]\w*)$/) || [];
    return `<span class="tok-keyword">${escapeHtml(keyword)}</span><span class="tok-function">${escapeHtml(name)}</span>`;
  }

  if (tokenClass === "class-def") {
    const [, keyword = "class", name = ""] = token.match(/^(class)(\s+[A-Za-z_]\w*)$/) || [];
    return `<span class="tok-keyword">${escapeHtml(keyword)}</span><span class="tok-class">${escapeHtml(name)}</span>`;
  }

  return `<span class="tok-${tokenClass}">${escapeHtml(token)}</span>`;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}
