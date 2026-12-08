import { scanLocally, nameScanNotice } from "../extension/core/local-scan.js";
import { rehydrateText } from "../extension/core/rehydrator.js";

const prompt = document.querySelector("#prompt");
const scanButton = document.querySelector("#scan");
const redactButton = document.querySelector("#redact");
const restoreButton = document.querySelector("#restore");
const response = document.querySelector("#response");
const restored = document.querySelector("#restored");
const status = document.querySelector("#status");
const findings = document.querySelector("#findings");
let result = null;
let scannedText = "";
let scanTimer = 0;
let scanRevision = 0;
const placeholderVault = new Map();

scanButton.addEventListener("click", scan);
redactButton.addEventListener("click", async () => {
  if (!result || prompt.value !== scannedText) await scan();
  if (!result?.findings.length || prompt.value !== scannedText) return;

  for (const finding of result.findings) placeholderVault.set(finding.placeholder, finding.originalText);
  prompt.value = result.redactedText;
  result = null;
  redactButton.disabled = true;
  restoreButton.disabled = false;
  status.textContent = "Prompt protected. Review it before sending.";
});

restoreButton.addEventListener("click", () => {
  const rehydrated = rehydrateText(response.value, placeholderVault);
  restored.replaceChildren();
  if (!rehydrated.resolvedCount) {
    restored.textContent = "No known placeholders found. Protect a prompt first.";
  } else {
    appendResolvedText(restored, rehydrated);
  }
  restored.hidden = false;
});

prompt.addEventListener("input", () => {
  scanRevision++;
  result = null;
  redactButton.disabled = true;
  status.textContent = "Checking as you type…";
  window.clearTimeout(scanTimer);
  scanTimer = window.setTimeout(scan, 280);
});

scan();

async function scan() {
  window.clearTimeout(scanTimer);
  const revision = ++scanRevision;
  const text = prompt.value;
  redactButton.disabled = true;
  status.textContent = "Checking locally…";
  const scanResult = await scanLocally(text);
  if (revision !== scanRevision || prompt.value !== text) return;
  scannedText = text;
  result = scanResult;
  redactButton.disabled = result.findings.length === 0;
  const summary = result.findings.length
    ? `${result.findings.length} item${result.findings.length === 1 ? "" : "s"} found locally.`
    : "No identifiers found.";
  status.textContent = [summary, nameScanNotice(result.nameScanStatus)].filter(Boolean).join(" ");
  render(result.findings);
}

function render(items) {
  findings.replaceChildren();
  if (!items.length) {
    const empty = document.createElement("p");
    empty.textContent = "No findings.";
    findings.append(empty);
    return;
  }

  for (const item of items) {
    const card = document.createElement("article");
    const heading = document.createElement("strong");
    const detail = document.createElement("code");
    const method = document.createElement("small");
    heading.textContent = item.type;
    detail.textContent = `${item.originalText} → ${item.placeholder}`;
    method.textContent = `${item.method}; offsets ${item.start}–${item.end}`;
    card.append(heading, detail, method);
    findings.append(card);
  }
}

function appendResolvedText(container, rehydrated) {
  let cursor = 0;
  for (const replacement of rehydrated.replacements) {
    container.append(document.createTextNode(rehydrated.resolvedText.slice(cursor, replacement.start)));
    const mark = document.createElement("mark");
    mark.textContent = replacement.originalText;
    mark.title = `Restored from ${replacement.placeholder}`;
    container.append(mark);
    cursor = replacement.end;
  }
  container.append(document.createTextNode(rehydrated.resolvedText.slice(cursor)));
}

