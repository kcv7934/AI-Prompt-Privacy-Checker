import { scanLocally } from "./core/local-scan.js";
import { rehydrateText } from "./core/rehydrator.js";
import { createPlaceholderSession } from "./core/placeholder-session.js";

const tabSessionPromises = new Map();

chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get({ enabled: true }, ({ enabled }) => {
    chrome.storage.local.set({ enabled });
  });
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!message?.type) return false;

  if (message.type === "STORE_PLACEHOLDERS") {
    void handleStorePlaceholders(message, sender)
      .then(sendResponse)
      .catch((error) => sendResponse(failure(error, "Could not store placeholders.")));
    return true;
  }

  if (message.type === "REHYDRATE_TEXT") {
    void handleRehydrate(message, sender)
      .then(sendResponse)
      .catch((error) => sendResponse(failure(error, "Could not restore placeholders.")));
    return true;
  }

  if (message.type === "SCAN_PROMPT") {
    void handleScan(message, sender)
      .then(sendResponse)
      .catch((error) => sendResponse(failure(error, "Scan failed.")));
    return true;
  }

  return false;
});

chrome.tabs?.onRemoved?.addListener((tabId) => {
  tabSessionPromises.delete(tabId);
  void chrome.storage.session.remove(storageKey(tabId));
});

async function handleStorePlaceholders(message, sender) {
  const { key, session } = await getTabSession(sender.tab?.id);
  for (const replacement of message.replacements || []) {
    if (isSupportedMapping(replacement)) session.store(replacement.placeholder, replacement.originalText);
  }
  await persistSession(key, session);
  return { ok: true, storedCount: session.size };
}

async function handleRehydrate(message, sender) {
  const { session } = await getTabSession(sender.tab?.id);
  return {
    ok: true,
    result: rehydrateText(String(message.text ?? ""), session.values)
  };
}

async function handleScan(message, sender) {
  const { enabled } = await chrome.storage.local.get({ enabled: true });
  if (!enabled) return { ok: false, error: "The privacy checker is disabled." };

  const { key, session } = await getTabSession(sender.tab?.id);
  const result = await scanLocally(String(message.text ?? ""), {
    placeholderFor: (type, originalText) => session.assign(type, originalText)
  });
  await persistSession(key, session);
  return { ok: true, result };
}

async function getTabSession(tabId) {
  const key = Number.isInteger(tabId) ? tabId : "unknown";
  if (!tabSessionPromises.has(key)) {
    tabSessionPromises.set(key, loadSession(key));
  }
  return { key, session: await tabSessionPromises.get(key) };
}

async function loadSession(key) {
  const name = storageKey(key);
  const stored = await chrome.storage.session.get(name);
  return createPlaceholderSession(stored[name] || {});
}

async function persistSession(key, session) {
  await chrome.storage.session.set({ [storageKey(key)]: session.snapshot() });
}

function storageKey(key) {
  return `appc.placeholderVault.${key}`;
}

function isSupportedMapping(value) {
  return value &&
    typeof value.originalText === "string" &&
    /^\[(?:PERSON|EMAIL|PHONE)_\d+\]$/.test(value.placeholder);
}

function failure(error, fallback) {
  return { ok: false, error: error instanceof Error ? error.message : fallback };
}

