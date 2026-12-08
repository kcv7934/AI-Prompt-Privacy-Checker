const COMPOSER_SELECTORS = [
  "#prompt-textarea",
  "textarea[data-testid='prompt-textarea']",
  "textarea[placeholder*='Message']",
  "div.ProseMirror[contenteditable='true']",
  "[contenteditable='true'][role='textbox']",
  "[contenteditable='true'][data-testid*='prompt']"
];

const ASSISTANT_SELECTORS = [
  "[data-message-author-role='assistant']",
  "article[data-testid*='conversation-turn'][data-message-author-role='assistant']",
  "[data-testid*='conversation-turn'] [data-message-author-role='assistant']",
  "[data-testid*='work-output']",
  "[data-testid*='output-card']"
];

const RESPONSE_PLACEHOLDER_PATTERN = /\[(?:PERSON|EMAIL|PHONE)_\d+\]/;

let root = null;
let attachedComposer = null;
let lastScanText = "";
let lastResult = null;
let enabled = true;
let autoScanTimer = 0;
let responseScanTimer = 0;
let scanRevision = 0;
let suppressComposerInput = false;
let highlightLayer = null;
let lastDecorations = [];
let lastDecorationText = "";
let composerResizeObserver = null;
const responseSources = new WeakMap();
const responseRevisions = new WeakMap();

chrome.storage.local.get({ enabled: true }, (state) => {
  enabled = state.enabled;
  attachOrUpdate();
  if (enabled) {
    scheduleAutoScan(120);
    scheduleResponseScan();
  }
});

chrome.storage.onChanged.addListener((changes, area) => {
  if (area !== "local" || !changes.enabled) return;
  enabled = changes.enabled.newValue;
  lastResult = null;
  attachOrUpdate();

  if (enabled) {
    setStatus("Live protection active", "idle");
    scheduleAutoScan(50);
    scheduleResponseScan();
  } else {
    document.querySelectorAll(".appc-resolved-card").forEach((card) => card.remove());
    clearEntityDecorations();
  }
});

const observer = new MutationObserver(() => {
  // Highlight drawing mutates its own overlay. Never reposition/redraw in
  // response to every page mutation or the overlay can feed this observer.
  if (!attachedComposer?.isConnected || !root?.isConnected) attachOrUpdate();
  if (enabled) scheduleResponseScan();
});
observer.observe(document.documentElement, { childList: true, subtree: true, characterData: true });
window.addEventListener("resize", syncComposerChrome);
window.addEventListener("scroll", syncComposerChrome, true);
attachOrUpdate();

function findComposer() {
  for (const selector of COMPOSER_SELECTORS) {
    const candidate = document.querySelector(selector);
    if (candidate instanceof HTMLElement && candidate.getClientRects().length > 0) return candidate;
  }
  return null;
}

function attachOrUpdate() {
  const composer = findComposer();
  if (!composer) return;

  if (!root || !root.isConnected) root = createPanel();
  if (attachedComposer !== composer) {
    attachedComposer?.removeEventListener("input", onComposerInput, true);
    composerResizeObserver?.disconnect();
    attachedComposer = composer;
    attachedComposer.addEventListener("input", onComposerInput, true);
    if (!root.isConnected) document.documentElement.append(root);
    if ("ResizeObserver" in window) {
      composerResizeObserver = new ResizeObserver(syncComposerChrome);
      composerResizeObserver.observe(composer);
    }
    scheduleAutoScan(120);
  } else if (!root.isConnected) {
    document.documentElement.append(root);
  }

  root.hidden = !enabled;
  syncComposerChrome();
  if (enabled && !root.querySelector(".appc-status-copy").textContent) {
    setStatus("Live protection active", "idle");
  }
}

function createPanel() {
  const panel = document.createElement("div");
  panel.id = "appc-root";
  panel.setAttribute("aria-label", "AI Prompt Privacy Checker");
  panel.innerHTML = `
    <div class="appc-shell">
      <button class="appc-trigger" type="button" aria-expanded="false" title="Accord prompt privacy">
        <span class="appc-mark" aria-hidden="true"><i></i></span>
        <span class="appc-trigger-summary">Accord active</span>
      </button>
      <section class="appc-popover" hidden>
        <div class="appc-topline">
          <div class="appc-brand">
            <span class="appc-mark" aria-hidden="true"><i></i></span>
            <span><strong>Accord</strong><small>Prompt Privacy</small></span>
          </div>
          <button class="appc-close" type="button" aria-label="Close Accord details">×</button>
        </div>
        <div class="appc-state-row">
          <div class="appc-state-copy">
            <span class="appc-status-icon" aria-hidden="true"></span>
            <p class="appc-status-copy" aria-live="polite"></p>
          </div>
          <span class="appc-count" hidden></span>
        </div>
        <ul class="appc-findings"></ul>
        <div class="appc-actions">
          <button class="appc-button appc-button-quiet" type="button" data-action="scan">Scan now</button>
          <button class="appc-button appc-button-primary" type="button" data-action="redact" disabled>Protect prompt</button>
        </div>
        <p class="appc-boundary">Live local scan · Nothing is submitted automatically</p>
      </section>
    </div>
  `;
  const trigger = panel.querySelector(".appc-trigger");
  const popover = panel.querySelector(".appc-popover");
  const setOpen = (open) => {
    popover.hidden = !open;
    trigger.setAttribute("aria-expanded", String(open));
  };
  trigger.addEventListener("click", (event) => {
    event.stopPropagation();
    setOpen(popover.hidden);
  });
  panel.querySelector(".appc-close").addEventListener("click", () => setOpen(false));
  document.addEventListener("click", (event) => {
    if (!panel.contains(event.target)) setOpen(false);
  });
  panel.querySelector('[data-action="scan"]').addEventListener("click", () => scanCurrentPrompt(true));
  panel.querySelector('[data-action="redact"]').addEventListener("click", redactCurrentPrompt);
  return panel;
}

function syncComposerChrome() {
  if (!root || !attachedComposer || !root.isConnected) return;
  const shell = findComposerShell(attachedComposer);
  const rect = (shell || attachedComposer).getBoundingClientRect();
  const controlAnchor = findComposerControlAnchor(shell);
  const rootRect = root.getBoundingClientRect();
  const width = rootRect.width || 110;
  const height = root.querySelector(".appc-trigger")?.getBoundingClientRect().height || 32;
  const anchorRect = controlAnchor?.getBoundingClientRect();
  const desiredLeft = anchorRect ? anchorRect.right + 7 : rect.left + 76;
  const desiredTop = anchorRect ? anchorRect.top + (anchorRect.height - height) / 2 : rect.bottom - height - 28;
  root.style.left = `${clamp(desiredLeft, 8, window.innerWidth - width - 8)}px`;
  root.style.top = `${clamp(desiredTop, 8, window.innerHeight - height - 8)}px`;
  drawStoredDecorations();
}

function findComposerShell(composer) {
  return composer.closest("form") ||
    composer.closest("[data-testid*='composer']") ||
    composer.closest("[class*='composer']") ||
    composer.parentElement;
}

function findComposerControlAnchor(shell) {
  if (!shell) return null;
  return Array.from(shell.querySelectorAll("button")).find((button) => {
    if (!(button instanceof HTMLElement) || button.getClientRects().length === 0) return false;
    const label = [
      button.getAttribute("aria-label"),
      button.getAttribute("title"),
      button.getAttribute("data-testid")
    ].filter(Boolean).join(" ");
    return /\b(?:add|attach|attachment|upload|tool)s?\b/i.test(label);
  }) || null;
}

function onComposerInput() {
  if (!enabled || suppressComposerInput) return;
  lastResult = null;
  root.querySelector('[data-action="redact"]').disabled = true;
  clearEntityDecorations();
  setStatus("Checking as you type…", "scanning");
  scheduleAutoScan(360);
}

function scheduleAutoScan(delay = 360) {
  window.clearTimeout(autoScanTimer);
  autoScanTimer = window.setTimeout(() => scanCurrentPrompt(false), delay);
}

async function scanCurrentPrompt(manual = false) {
  if (!enabled || !attachedComposer) return;
  const text = getComposerText(attachedComposer);
  const revision = ++scanRevision;
  lastScanText = text;

  if (!text.trim()) {
    lastResult = { findings: [], redactedText: text };
    renderFindings([], "Type a prompt to begin checking.");
    return;
  }

  setBusy(true, manual);
  try {
    const response = await withTimeout(
      chrome.runtime.sendMessage({ type: "SCAN_PROMPT", text }),
      28000,
      "Local scan timed out. Try reloading the extension."
    );
    if (revision !== scanRevision || getComposerText(attachedComposer) !== text) return;
    if (!response?.ok) throw new Error(response?.error || "Scan failed.");
    lastResult = response.result;
    renderFindings(lastResult.findings);
    const nameScanNotice = {
      fallback: "Name model unavailable. Used basic name rules.",
      limited: "Name model checked only the first 510 tokens."
    }[lastResult.nameScanStatus];
    if (nameScanNotice) {
      setStatus(nameScanNotice, "warning");
      root.querySelector(".appc-trigger-summary").textContent = "Limited scan";
    }
  } catch (error) {
    if (revision !== scanRevision) return;
    lastResult = null;
    clearEntityDecorations();
    setStatus(error instanceof Error ? error.message : "Scan failed.", "error");
  } finally {
    if (revision === scanRevision) setBusy(false, manual);
  }
}

async function redactCurrentPrompt() {
  const currentText = getComposerText(attachedComposer);
  if (!lastResult || currentText !== lastScanText) {
    await scanCurrentPrompt(true);
    if (!lastResult || getComposerText(attachedComposer) !== lastScanText) return;
  }
  if (!lastResult.findings.length) return;

  const result = lastResult;
  const stored = await chrome.runtime.sendMessage({
    type: "STORE_PLACEHOLDERS",
    replacements: result.findings.map(({ placeholder, originalText }) => ({ placeholder, originalText }))
  });
  if (!stored?.ok) {
    setStatus("Could not create the local restoration map.", "error");
    return;
  }

  if (lastResult !== result || getComposerText(attachedComposer) !== currentText) return;
  const protectedCount = result.findings.length;
  suppressComposerInput = true;
  setComposerText(attachedComposer, result.redactedText);
  suppressComposerInput = false;
  lastScanText = result.redactedText;
  lastResult = null;
  clearFindings();
  clearEntityDecorations();
  setStatus(`${protectedCount} identifier${protectedCount === 1 ? "" : "s"} replaced. Review before sending.`, "protected");
  scheduleResponseScan();
}

function renderFindings(findings, emptyMessage = "No sensitive identifiers detected.") {
  const list = root.querySelector(".appc-findings");
  list.replaceChildren();

  const unique = [...new Map(findings.map((finding) => [finding.placeholder, finding])).values()];
  for (const finding of unique) {
    const item = document.createElement("li");
    const type = document.createElement("span");
    const value = document.createElement("span");
    const arrow = document.createElement("span");
    const placeholder = document.createElement("code");
    type.className = "appc-entity-type";
    value.className = "appc-entity-value";
    arrow.className = "appc-arrow";
    type.textContent = finding.type;
    value.textContent = finding.originalText;
    arrow.textContent = "→";
    placeholder.textContent = finding.placeholder;
    item.append(type, value, arrow, placeholder);
    list.append(item);
  }

  const count = root.querySelector(".appc-count");
  count.hidden = findings.length === 0;
  count.textContent = `${findings.length} protected`;
  root.querySelector('[data-action="redact"]').disabled = findings.length === 0;
  if (findings.length) setEntityDecorations(findings, lastScanText);
  else clearEntityDecorations();
  setStatus(
    findings.length ? `${findings.length} identifier${findings.length === 1 ? "" : "s"} ready to protect` : emptyMessage,
    findings.length ? "warning" : "safe"
  );
  root.querySelector(".appc-trigger-summary").textContent = findings.length
    ? `${findings.length} protected`
    : "Accord active";
}

function clearFindings() {
  root.querySelector(".appc-findings").replaceChildren();
  const count = root.querySelector(".appc-count");
  count.hidden = true;
  root.querySelector('[data-action="redact"]').disabled = true;
}

function getComposerText(composer) {
  if (composer instanceof HTMLTextAreaElement) return composer.value;
  return (composer?.innerText || composer?.textContent || "").replace(/\n$/, "");
}

function setComposerText(composer, text) {
  if (!composer) return;
  composer.focus();

  if (composer instanceof HTMLTextAreaElement) {
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
    setter?.call(composer, text);
  } else {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(composer);
    selection?.removeAllRanges();
    selection?.addRange(range);
    const inserted = document.execCommand("insertText", false, text);
    if (!inserted) composer.textContent = text;
    selection?.removeAllRanges();
  }

  composer.dispatchEvent(new InputEvent("input", { bubbles: true, composed: true, inputType: "insertText", data: text }));
  composer.dispatchEvent(new Event("change", { bubbles: true }));
}

function setBusy(busy, manual) {
  const scanButton = root.querySelector('[data-action="scan"]');
  scanButton.disabled = busy;
  scanButton.textContent = busy && manual ? "Scanning…" : "Scan now";
  root.dataset.scanning = String(busy);
  if (busy) setStatus(manual ? "Scanning locally…" : "Checking as you type…", "scanning");
  root.querySelector('[data-action="redact"]').disabled = busy || !lastResult?.findings?.length;
}

function setStatus(message, state) {
  if (!root) return;
  const status = root.querySelector(".appc-status-copy");
  if (status.textContent === message && status.dataset.state === state) return;
  status.textContent = message;
  status.dataset.state = state;
  root.dataset.state = state;
  const summary = root.querySelector(".appc-trigger-summary");
  if (state === "scanning") summary.textContent = "Checking";
  else if (state === "protected") summary.textContent = "Protected";
  else if (state === "error") summary.textContent = "Check failed";
  else if (state !== "warning") summary.textContent = "Accord active";
}

function setEntityDecorations(decorations, draftText) {
  lastDecorations = decorations
    .filter((decoration) => decoration.start >= 0 && decoration.end > decoration.start)
    .sort((a, b) => a.start - b.start || a.end - b.end);
  lastDecorationText = draftText;
  drawStoredDecorations();
}

function clearEntityDecorations() {
  lastDecorations = [];
  lastDecorationText = "";
  highlightLayer?.replaceChildren();
}

function drawStoredDecorations() {
  if (!lastDecorations.length || !lastDecorationText || !attachedComposer) {
    highlightLayer?.replaceChildren();
    return;
  }

  const layer = ensureHighlightLayer();
  layer.replaceChildren();

  if (attachedComposer instanceof HTMLTextAreaElement) {
    drawTextareaDecorations(layer, attachedComposer, lastDecorations, lastDecorationText);
  } else {
    drawContentEditableDecorations(layer, attachedComposer, lastDecorations, lastDecorationText);
  }
}

function ensureHighlightLayer() {
  if (highlightLayer?.isConnected) return highlightLayer;
  const existing = document.querySelector(".appc-highlight-layer");
  if (existing) {
    highlightLayer = existing;
    return existing;
  }
  const layer = document.createElement("div");
  layer.className = "appc-highlight-layer";
  layer.setAttribute("aria-hidden", "true");
  document.documentElement.append(layer);
  highlightLayer = layer;
  return layer;
}

function drawContentEditableDecorations(layer, composer, decorations, draftText) {
  const segments = collectTextSegments(composer);
  const sourceText = segments.map((segment) => segment.node.data.replace(/\u00a0/g, " ")).join("");
  if (!segments.length || !sourceText.trim()) return;

  for (const mapped of mapDecorationsToSource(sourceText, draftText, decorations)) {
    const range = rangeFromOffsets(segments, mapped.start, mapped.end);
    if (!range) continue;
    paintRange(layer, range);
    range.detach();
  }
}

function drawTextareaDecorations(layer, textarea, decorations, draftText) {
  const rect = textarea.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return;

  const mirror = document.createElement("div");
  const spans = [];
  mirror.className = "appc-textarea-mirror";
  copyTextareaLayout(textarea, mirror, rect);

  let cursor = 0;
  for (const decoration of decorations) {
    if (decoration.start < cursor || decoration.end > draftText.length) continue;
    mirror.append(document.createTextNode(draftText.slice(cursor, decoration.start)));
    const span = document.createElement("span");
    span.textContent = draftText.slice(decoration.start, decoration.end) || " ";
    mirror.append(span);
    spans.push(span);
    cursor = decoration.end;
  }
  mirror.append(document.createTextNode(draftText.slice(cursor) || " "));
  layer.append(mirror);

  for (const span of spans) {
    for (const spanRect of Array.from(span.getClientRects())) {
      const clipped = intersectRects(spanRect, rect);
      if (clipped) paintClientRect(layer, clipped);
    }
  }
  mirror.remove();
}

function collectTextSegments(composer) {
  const segments = [];
  const walker = document.createTreeWalker(composer, NodeFilter.SHOW_TEXT);
  let offset = 0;
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const length = node.data.length;
    if (!length) continue;
    segments.push({ node, start: offset, end: offset + length });
    offset += length;
  }
  return segments;
}

function mapDecorationsToSource(sourceText, draftText, decorations) {
  const mapped = [];
  let cursor = 0;
  for (const decoration of decorations) {
    const target = draftText.slice(decoration.start, decoration.end).replace(/\u00a0/g, " ");
    if (!target.trim()) continue;
    const exactStart = sourceText.slice(decoration.start, decoration.end) === target ? decoration.start : -1;
    const nearStart = Math.max(0, Math.min(sourceText.length, decoration.start - 80));
    const afterCursorStart = sourceText.indexOf(target, Math.max(cursor, nearStart));
    const nearMatchStart = sourceText.indexOf(target, nearStart);
    const anyMatchStart = sourceText.indexOf(target);
    const start = [exactStart, afterCursorStart, nearMatchStart, anyMatchStart].find((value) => value >= 0) ?? -1;
    if (start < 0) continue;
    cursor = start + target.length;
    mapped.push({ start, end: start + target.length });
  }
  return mapped;
}

function rangeFromOffsets(segments, start, end) {
  const startPoint = pointFromOffset(segments, start);
  const endPoint = pointFromOffset(segments, end);
  if (!startPoint || !endPoint) return null;
  const range = document.createRange();
  range.setStart(startPoint.node, startPoint.offset);
  range.setEnd(endPoint.node, endPoint.offset);
  return range;
}

function pointFromOffset(segments, offset) {
  for (const segment of segments) {
    if (offset >= segment.start && offset <= segment.end) {
      return { node: segment.node, offset: clamp(offset - segment.start, 0, segment.node.data.length) };
    }
  }
  return null;
}

function paintRange(layer, range) {
  for (const rect of Array.from(range.getClientRects())) paintClientRect(layer, rect);
}

function paintClientRect(layer, rect) {
  if (rect.width <= 1 || rect.height <= 4) return;
  const marker = document.createElement("div");
  marker.className = "appc-entity-highlight";
  marker.style.left = `${rect.left}px`;
  marker.style.top = `${rect.top}px`;
  marker.style.width = `${rect.width}px`;
  marker.style.height = `${rect.height}px`;
  layer.append(marker);
}

function copyTextareaLayout(textarea, mirror, rect) {
  const style = getComputedStyle(textarea);
  Object.assign(mirror.style, {
    borderStyle: style.borderStyle,
    borderWidth: style.borderWidth,
    boxSizing: style.boxSizing,
    font: style.font,
    height: "auto",
    left: `${rect.left}px`,
    letterSpacing: style.letterSpacing,
    lineHeight: style.lineHeight,
    minHeight: `${rect.height + textarea.scrollTop}px`,
    opacity: "0",
    overflowWrap: "break-word",
    padding: style.padding,
    position: "fixed",
    tabSize: style.tabSize,
    top: `${rect.top - textarea.scrollTop}px`,
    whiteSpace: "pre-wrap",
    width: `${rect.width}px`
  });
}

function intersectRects(first, second) {
  const left = Math.max(first.left, second.left);
  const top = Math.max(first.top, second.top);
  const right = Math.min(first.right, second.right);
  const bottom = Math.min(first.bottom, second.bottom);
  if (right <= left || bottom <= top) return null;
  return { left, top, width: right - left, height: bottom - top };
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function withTimeout(promise, timeoutMs, message) {
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      window.setTimeout(() => reject(new Error(message)), timeoutMs);
    })
  ]);
}

function scheduleResponseScan() {
  window.clearTimeout(responseScanTimer);
  responseScanTimer = window.setTimeout(processAssistantResponses, 280);
}

function processAssistantResponses() {
  const elements = new Set();
  for (const selector of ASSISTANT_SELECTORS) {
    document.querySelectorAll(selector).forEach((element) => elements.add(element));
  }
  const fallbackHosts = discoverPlaceholderResponseHosts();
  fallbackHosts.forEach((element) => elements.add(element));
  elements.forEach((element) => {
    // Prefer the actual assistant message node over its enclosing turn article.
    if (element.matches("article") && element.querySelector("[data-message-author-role='assistant']")) return;
    resolveAssistantResponse(element);
  });
}

function discoverPlaceholderResponseHosts() {
  const hosts = new Set();
  const roots = document.querySelectorAll("main, [role='main']");

  for (const scanRoot of roots) {
    const walker = document.createTreeWalker(scanRoot, NodeFilter.SHOW_TEXT, {
      acceptNode(node) {
        if (!RESPONSE_PLACEHOLDER_PATTERN.test(node.nodeValue || "")) return NodeFilter.FILTER_REJECT;
        const parent = node.parentElement;
        return parent && !isExcludedResponseElement(parent)
          ? NodeFilter.FILTER_ACCEPT
          : NodeFilter.FILTER_REJECT;
      }
    });

    let node = walker.nextNode();
    while (node) {
      const host = findFallbackResponseHost(node.parentElement, scanRoot);
      if (host) hosts.add(host);
      node = walker.nextNode();
    }
  }

  return hosts;
}

function findFallbackResponseHost(start, scanRoot) {
  const controlledRegion = findNearestControlledRegion(start, scanRoot);
  if (controlledRegion?.type === "user") return null;
  if (controlledRegion?.type === "response") return controlledRegion.element;

  let element = start;
  let structuralFallback = null;

  for (let depth = 0; element && depth < 14; depth += 1, element = element.parentElement) {
    if (isExcludedResponseElement(element)) return null;
    if (element.matches("[data-message-author-role='assistant']")) return element;
    if (element.matches("[data-message-author-role='user']")) return null;
    const turn = element.matches("[data-testid*='conversation-turn']");
    if (turn) {
      if (element.querySelector("[data-message-author-role='user']") &&
          !element.querySelector("[data-message-author-role='assistant']")) return null;
      return element;
    }

    if (!structuralFallback && element.matches("article, [role='article'], section, [data-testid]")) {
      structuralFallback = element;
    }

    // ChatGPT Work renders generated output as a card rather than a normal
    // assistant turn. Its card includes response controls but may not expose
    // data-message-author-role. Pick the smallest such container so we do not
    // attach a restored preview to the entire conversation.
    if (hasResponseControls(element) && RESPONSE_PLACEHOLDER_PATTERN.test(element.innerText || "")) {
      return element;
    }

    if (element === scanRoot) break;
  }

  return structuralFallback && !isExcludedResponseElement(structuralFallback)
    ? structuralFallback
    : null;
}

function findNearestControlledRegion(start, scanRoot) {
  let element = start;

  for (let depth = 0; element && depth < 14; depth += 1, element = element.parentElement) {
    const labels = getButtonLabels(element);
    if (labels.length) {
      const isUserMessage = labels.some((label) => /\bcopy message\b/i.test(label));
      const isOutput = labels.some((label) => /\b(?:open editor|expand output|create output)\b/i.test(label));

      // Stop at the smallest ancestor that owns controls. This distinguishes
      // the user's "Copy message" row from a Work output card before a broad
      // conversation container can combine both regions.
      if (isUserMessage && !isOutput) return { type: "user", element };
      if (isOutput || hasResponseControls(element)) return { type: "response", element };
    }

    if (element === scanRoot) break;
  }

  return null;
}

function getButtonLabels(element) {
  return Array.from(element.querySelectorAll("button"), (button) => [
    button.getAttribute("aria-label"),
    button.getAttribute("title"),
    button.getAttribute("data-testid"),
    button.textContent
  ].filter(Boolean).join(" "));
}

function hasResponseControls(element) {
  const labels = getButtonLabels(element);
  const hasOutputAction = labels.some((label) => /\b(?:open editor|expand output|create output)\b/i.test(label));
  const hasCopyAction = labels.some((label) => /\bcopy\b/i.test(label));
  const editableOutput = Array.from(element.querySelectorAll("[contenteditable='true'], textarea"))
    .some((candidate) => candidate !== attachedComposer && !attachedComposer?.contains(candidate));

  return hasOutputAction || (hasCopyAction && editableOutput);
}

function isExcludedResponseElement(element) {
  if (element.closest("#appc-root, .appc-resolved-card")) return true;

  // Work-mode answers can themselves be editable. Exclude only the actual
  // prompt composer rather than every textarea/contenteditable on the page.
  if (attachedComposer && (element === attachedComposer || attachedComposer.contains(element))) return true;
  const composerForm = attachedComposer?.closest("form");
  return Boolean(composerForm && composerForm.contains(element));
}

async function resolveAssistantResponse(element) {
  if (!(element instanceof HTMLElement)) return;
  if (element.matches("article") &&
      element.querySelector("[data-message-author-role='user']") &&
      !element.querySelector("[data-message-author-role='assistant']")) return;
  const clone = element.cloneNode(true);
  clone.querySelectorAll(".appc-resolved-card").forEach((card) => card.remove());
  const sourceText = (clone.innerText || clone.textContent || "").trim();
  if (!RESPONSE_PLACEHOLDER_PATTERN.test(sourceText)) return;
  const existing = element.querySelector(":scope > .appc-resolved-card");
  if (responseSources.get(element) === sourceText && existing) return;

  responseSources.set(element, sourceText);
  const revision = (responseRevisions.get(element) || 0) + 1;
  responseRevisions.set(element, revision);
  const response = await chrome.runtime.sendMessage({ type: "REHYDRATE_TEXT", text: sourceText });
  if (responseRevisions.get(element) !== revision || !response?.ok) return;

  const result = response.result;
  if (!result.resolvedCount) {
    existing?.remove();
    return;
  }

  const card = buildResolvedCard(result);
  if (existing) existing.replaceWith(card);
  else element.append(card);
}

function buildResolvedCard(result) {
  const card = document.createElement("aside");
  card.className = "appc-resolved-card";

  const header = document.createElement("div");
  header.className = "appc-resolved-header";
  header.innerHTML = `
    <span class="appc-mark appc-mark-small" aria-hidden="true"><i></i></span>
    <span><strong>Resolved locally</strong><small>${result.resolvedCount} private value${result.resolvedCount === 1 ? "" : "s"} restored</small></span>
  `;

  const controls = document.createElement("div");
  controls.className = "appc-resolved-controls";
  const toggle = document.createElement("button");
  const copy = document.createElement("button");
  toggle.type = copy.type = "button";
  toggle.textContent = "Hide private values";
  copy.textContent = "Copy restored";
  controls.append(toggle, copy);
  header.append(controls);

  const body = document.createElement("div");
  body.className = "appc-resolved-body";
  appendResolvedText(body, result);

  toggle.addEventListener("click", () => {
    body.hidden = !body.hidden;
    toggle.textContent = body.hidden ? "Show restored copy" : "Hide private values";
  });
  copy.addEventListener("click", async () => {
    await navigator.clipboard.writeText(result.resolvedText);
    copy.textContent = "Copied";
    window.setTimeout(() => { copy.textContent = "Copy restored"; }, 1200);
  });

  const note = document.createElement("p");
  note.className = "appc-resolved-note";
  note.textContent = result.unresolvedPlaceholders.length
    ? `${result.unresolvedPlaceholders.length} unknown placeholder${result.unresolvedPlaceholders.length === 1 ? " remains" : "s remain"} protected.`
    : "Private values are shown only in this local Accord preview.";
  card.append(header, body, note);
  return card;
}

function appendResolvedText(container, result) {
  let cursor = 0;
  for (const replacement of result.replacements) {
    container.append(document.createTextNode(result.resolvedText.slice(cursor, replacement.start)));
    const mark = document.createElement("mark");
    mark.textContent = result.resolvedText.slice(replacement.start, replacement.end);
    mark.title = `Restored from ${replacement.placeholder}`;
    container.append(mark);
    cursor = replacement.end;
  }
  container.append(document.createTextNode(result.resolvedText.slice(cursor)));
}
