import assert from "node:assert/strict";
import { test } from "node:test";
import { alignWordPieces, mergePersonTokens } from "../extension/core/ner-offsets.js";
import { scanPrompt } from "../extension/core/scanner.js";

test("aligns WordPieces after an emoji and preserves exact name offsets", () => {
  const text = "🙂 Jordan Lee";
  const pieces = { "🙂": ["[UNK]"], Jordan: ["Jordan"], Lee: ["L", "##ee"] };
  const offsets = alignWordPieces(text, ["[UNK]", "Jordan", "L", "##ee"], (piece) => pieces[piece]);
  const labels = ["O", "B-PERSON", "I-PERSON", "I-PERSON"];
  const findings = mergePersonTokens(text, offsets.map((span, i) => ({ ...span, label: labels[i], score: 0.9 })));
  assert.deepEqual(findings, [{ type: "PERSON", method: "ner", originalText: "Jordan Lee", start: 3, end: 13 }]);
  assert.equal(alignWordPieces(text, ["Jordan"], (piece) => pieces[piece]), null);
});

test("a successful empty NER result skips the heuristic and email wins overlaps", () => {
  assert.equal(scanPrompt("Contact Jordan Lee", { personFindings: [] }).findings.length, 0);
  const text = "jordan@example.com";
  const person = { type: "PERSON", method: "ner", originalText: "jordan", start: 0, end: 6 };
  const result = scanPrompt(text, { personFindings: [person] });
  assert.equal(result.detectorSummary.PERSON, "local NER");
  assert.equal(result.redactedText, "[EMAIL_1]");
});
