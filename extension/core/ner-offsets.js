// Adapted from Accord's BERT WordPiece source alignment. Keep UTF-16 offsets
// into the original prompt, even when the tokenizer normalizes the input.
const sourcePiecePattern = /[\p{L}\p{M}\p{N}]+|[^\s\p{L}\p{M}\p{N}]/gu;
const continuationPrefix = "##";

export function alignWordPieces(text, modelTokens, tokenizePiece) {
  const offsets = [];
  for (const { 0: piece, index } of text.matchAll(sourcePiecePattern)) {
    const tokens = tokenizePiece(piece);
    if (!tokens.length) continue;
    if (tokens.length === 1 && tokens[0] === "[UNK]") {
      offsets.push({ token: tokens[0], start: index, end: index + piece.length });
      continue;
    }

    const codePoints = Array.from(piece);
    let cursor = 0;
    let start = index;
    for (const token of tokens) {
      const surface = token.startsWith(continuationPrefix) ? token.slice(2) : token;
      const length = Array.from(surface).length;
      if (!length || token === "[UNK]" || cursor + length > codePoints.length) return null;
      const end = start + codePoints.slice(cursor, cursor + length).join("").length;
      offsets.push({ token, start, end });
      cursor += length;
      start = end;
    }
    if (cursor !== codePoints.length) return null;
  }

  if (offsets.length !== modelTokens.length ||
      offsets.some(({ token }, index) => token !== modelTokens[index])) return null;
  return offsets;
}

export function mergePersonTokens(text, tokens, threshold = 0.5) {
  const findings = [];
  let active = null;
  const flush = () => {
    if (active && active.score / active.count >= threshold) {
      const { start, end } = active;
      const originalText = text.slice(start, end);
      if (/\p{L}/u.test(originalText)) findings.push({ type: "PERSON", originalText, start, end, method: "ner" });
    }
    active = null;
  };

  for (const { token, start, end, label, score } of tokens) {
    if (label === "B-PERSON" && !token.startsWith(continuationPrefix)) {
      flush();
      active = { start, end, score, count: 1 };
    } else if (label === "I-PERSON" && active && start >= active.end &&
        /^[\s'’-]*$/u.test(text.slice(active.end, start))) {
      active.end = end;
      active.score += score;
      active.count++;
    } else {
      flush();
    }
  }
  flush();
  return findings;
}
