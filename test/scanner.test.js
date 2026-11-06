import test from "node:test";
import assert from "node:assert/strict";
import { detectIdentifiers, removeOverlaps } from "../extension/core/detectors.js";
import { scanPrompt } from "../extension/core/scanner.js";
import { rehydrateText } from "../extension/core/rehydrator.js";
import { createPlaceholderSession } from "../extension/core/placeholder-session.js";

test("detects email and common US phone formats with exact offsets", () => {
  const text = "Email alex.rivera@example.com or call (212) 555-0147, 646-555-0198, and 9175550134.";
  const findings = detectIdentifiers(text);

  assert.deepEqual(findings.map(({ type, originalText }) => ({ type, originalText })), [
    { type: "EMAIL", originalText: "alex.rivera@example.com" },
    { type: "PHONE", originalText: "(212) 555-0147" },
    { type: "PHONE", originalText: "646-555-0198" },
    { type: "PHONE", originalText: "9175550134" }
  ]);
  for (const finding of findings) {
    assert.equal(text.slice(finding.start, finding.end), finding.originalText);
  }
});

test("uses a clearly labeled contextual heuristic for person names", () => {
  const text = "Ask Jordan Lee to review this. Jordan Lee will reply.";
  const findings = detectIdentifiers(text).filter((finding) => finding.type === "PERSON");

  assert.equal(findings.length, 2);
  assert.ok(findings.every((finding) => finding.originalText === "Jordan Lee"));
  assert.ok(findings.every((finding) => finding.method === "heuristic"));
});

test("repeated entities receive consistent placeholders", () => {
  const text = "Ask Jordan Lee to email jordan@example.com. Jordan Lee can copy jordan@example.com.";
  const result = scanPrompt(text);

  assert.equal(result.redactedText, "Ask [PERSON_1] to email [EMAIL_1]. [PERSON_1] can copy [EMAIL_1].");
  assert.deepEqual(
    result.findings.map((finding) => finding.placeholder),
    ["[PERSON_1]", "[EMAIL_1]", "[PERSON_1]", "[EMAIL_1]"]
  );
});

test("overlapping spans are removed deterministically", () => {
  const candidates = [
    { type: "PERSON", originalText: "alex@example.com", start: 8, end: 24, method: "heuristic" },
    { type: "EMAIL", originalText: "alex@example.com", start: 8, end: 24, method: "regex" }
  ];

  assert.deepEqual(removeOverlaps(candidates), [candidates[1]]);
});

test("redaction preserves ordinary surrounding text", () => {
  const text = "Please send the summary to sam@example.org after lunch — thanks!";
  const result = scanPrompt(text);

  assert.equal(result.redactedText, "Please send the summary to [EMAIL_1] after lunch — thanks!");
});

test("ordinary prompt has no findings and remains unchanged", () => {
  const text = "Explain the difference between supervised and unsupervised learning.";
  const result = scanPrompt(text);

  assert.deepEqual(result.findings, []);
  assert.equal(result.redactedText, text);
});

test("known response placeholders are restored and unknown values remain protected", () => {
  const result = rehydrateText(
    "Email [PERSON_1] at [EMAIL_1]. Keep [PHONE_2] protected.",
    new Map([["[PERSON_1]", "Jordan Lee"], ["[EMAIL_1]", "jordan@example.com"]])
  );

  assert.equal(result.resolvedText, "Email Jordan Lee at jordan@example.com. Keep [PHONE_2] protected.");
  assert.equal(result.resolvedCount, 2);
  assert.deepEqual(result.unresolvedPlaceholders, ["[PHONE_2]"]);
  for (const replacement of result.replacements) {
    assert.equal(result.resolvedText.slice(replacement.start, replacement.end), replacement.originalText);
  }
});

test("a tab session keeps placeholders stable across prompts", () => {
  const session = createPlaceholderSession();
  const options = { placeholderFor: (type, originalText) => session.assign(type, originalText) };
  const first = scanPrompt("Ask Jordan Lee to email jordan@example.com.", options);
  const second = scanPrompt("Tell Jordan Lee to copy taylor@example.com.", options);

  assert.equal(first.redactedText, "Ask [PERSON_1] to email [EMAIL_1].");
  assert.equal(second.redactedText, "Tell [PERSON_1] to copy [EMAIL_2].");
  assert.equal(session.values.get("[PERSON_1]"), "Jordan Lee");
});

test("a placeholder session survives serialization and continues numbering", () => {
  const first = createPlaceholderSession();
  first.assign("EMAIL", "first@example.com");
  first.assign("EMAIL", "second@example.com");
  const restored = createPlaceholderSession(first.snapshot());

  assert.equal(restored.assign("EMAIL", "first@example.com"), "[EMAIL_1]");
  assert.equal(restored.assign("EMAIL", "third@example.com"), "[EMAIL_3]");
});
