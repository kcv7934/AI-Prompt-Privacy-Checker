const EMAIL_PATTERN = /\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/gi;

// Common US forms: 212-555-0147, (212) 555-0147, 212.555.0147,
// 212 555 0147, and optional +1/1 country code.
const PHONE_PATTERN = /(?<!\d)(?:\+?1[\s.-]?)?(?:(?:\(\d{3}\)|\d{3})[\s.-]\d{3}[\s.-]\d{4}|\d{10})\b/g;

const NAME_PATTERNS = [
  /\b(?:[Mm]y name is|I am|I'm|[Cc]ontact|[Aa]sk|[Tt]ell|[Ee]mail|[Cc]all|[Ff]rom|[Ff]or|[Ss]igned by)\s+([A-Z][\p{L}\p{M}'’-]+(?:\s+[A-Z][\p{L}\p{M}'’-]+){1,2})\b/gu,
  /\b(?:Mr|Mrs|Ms|Miss|Dr|Professor)\.?\s+([A-Z][\p{L}\p{M}'’-]+(?:\s+[A-Z][\p{L}\p{M}'’-]+){0,2})\b/gu
];

/**
 * @typedef {'EMAIL'|'PHONE'|'PERSON'} EntityType
 * @typedef {{type: EntityType, originalText: string, start: number, end: number, method: 'regex'|'heuristic'|'ner'}} Finding
 */

/** @param {string} text @returns {Finding[]} */
export function detectIdentifiers(text, personFindings) {
  if (typeof text !== "string" || !text) return [];

  const candidates = [
    ...regexFindings(text, EMAIL_PATTERN, "EMAIL"),
    ...regexFindings(text, PHONE_PATTERN, "PHONE"),
    ...(personFindings ?? detectPersonNames(text))
  ];

  return removeOverlaps(candidates);
}

/** @param {string} text @returns {Finding[]} */
export function detectPersonNames(text) {
  const findings = [];

  for (const pattern of NAME_PATTERNS) {
    pattern.lastIndex = 0;
    for (const match of text.matchAll(pattern)) {
      const name = match[1];
      if (!name || match.index === undefined) continue;
      const relativeStart = match[0].lastIndexOf(name);
      const start = match.index + relativeStart;
      findings.push({
        type: "PERSON",
        originalText: name,
        start,
        end: start + name.length,
        method: "heuristic"
      });
    }
  }

  // A contextual match is the conservative seed. Once seeded, exact repeated
  // occurrences in the same prompt are included so placeholder reuse works.
  const seededNames = [...new Set(findings.map((finding) => finding.originalText))];
  for (const name of seededNames) {
    let start = text.indexOf(name);
    while (start >= 0) {
      const end = start + name.length;
      const hasBoundaries = !isNameCharacter(text[start - 1]) && !isNameCharacter(text[end]);
      if (hasBoundaries && !findings.some((finding) => finding.start === start && finding.end === end)) {
        findings.push({ type: "PERSON", originalText: name, start, end, method: "heuristic" });
      }
      start = text.indexOf(name, end);
    }
  }

  return findings;
}

/**
 * Prefer complete regex email/phone spans over overlapping PERSON spans.
 * @param {Finding[]} candidates
 * @returns {Finding[]}
 */
export function removeOverlaps(candidates) {
  const priority = { EMAIL: 0, PHONE: 1, PERSON: 2 };
  const sorted = [...candidates].sort((a, b) =>
    Number(a.type === "PERSON") - Number(b.type === "PERSON") ||
    a.start - b.start || priority[a.type] - priority[b.type] || b.end - a.end
  );
  const accepted = [];

  for (const candidate of sorted) {
    if (!isValidFinding(candidate)) continue;
    if (accepted.some((item) => spansOverlap(item, candidate))) continue;
    accepted.push(candidate);
  }

  return accepted.sort((a, b) => a.start - b.start || a.end - b.end);
}

function regexFindings(text, pattern, type) {
  pattern.lastIndex = 0;
  return Array.from(text.matchAll(pattern), (match) => ({
    type,
    originalText: match[0],
    start: match.index,
    end: match.index + match[0].length,
    method: "regex"
  }));
}

function isValidFinding(finding) {
  return Number.isInteger(finding.start) &&
    Number.isInteger(finding.end) &&
    finding.start >= 0 &&
    finding.end > finding.start &&
    finding.originalText.length === finding.end - finding.start;
}

function spansOverlap(a, b) {
  return a.start < b.end && b.start < a.end;
}

function isNameCharacter(value) {
  return typeof value === "string" && /[\p{L}\p{M}'’-]/u.test(value);
}
