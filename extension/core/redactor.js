const TYPE_ORDER = ["PERSON", "EMAIL", "PHONE"];

/**
 * Redact exact spans while assigning one stable placeholder to repeated values.
 * @param {string} text
 * @param {import('./detectors.js').Finding[]} findings
 * @param {(type: string, originalText: string) => string} [placeholderFor]
 */
export function redactText(text, findings, placeholderFor) {
  const placeholders = new Map();
  const counters = Object.fromEntries(TYPE_ORDER.map((type) => [type, 0]));
  const ordered = [...findings].sort((a, b) => a.start - b.start || a.end - b.end);
  let cursor = 0;
  let redactedText = "";
  const replacements = [];

  for (const finding of ordered) {
    if (finding.start < cursor || text.slice(finding.start, finding.end) !== finding.originalText) continue;

    const key = entityKey(finding.type, finding.originalText);
    if (!placeholders.has(key)) {
      if (placeholderFor) {
        placeholders.set(key, placeholderFor(finding.type, finding.originalText));
      } else {
        counters[finding.type] = (counters[finding.type] || 0) + 1;
        placeholders.set(key, `[${finding.type}_${counters[finding.type]}]`);
      }
    }

    const placeholder = placeholders.get(key);
    redactedText += text.slice(cursor, finding.start) + placeholder;
    replacements.push({ ...finding, placeholder });
    cursor = finding.end;
  }

  redactedText += text.slice(cursor);
  return { redactedText, replacements };
}

export function entityKey(type, value) {
  return `${type}:${normalizeEntity(type, value)}`;
}

function normalizeEntity(type, value) {
  if (type === "PHONE") return value.replace(/\D/g, "").replace(/^1(?=\d{10}$)/, "");
  return value.trim().replace(/\s+/g, " ").toLocaleLowerCase("en-US");
}
