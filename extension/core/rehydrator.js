const PLACEHOLDER_PATTERN = /\[(?:PERSON|EMAIL|PHONE)_\d+\]/g;

/**
 * Restore known placeholders in text. Unknown placeholders remain protected.
 * @param {string} text
 * @param {Map<string, string>|Record<string, string>} values
 */
export function rehydrateText(text, values) {
  const getValue = values instanceof Map
    ? (placeholder) => values.get(placeholder)
    : (placeholder) => values[placeholder];
  const replacements = [];
  const unresolvedPlaceholders = new Set();
  let cursor = 0;
  let resolvedText = "";

  for (const match of text.matchAll(PLACEHOLDER_PATTERN)) {
    const placeholder = match[0];
    const originalText = getValue(placeholder);
    resolvedText += text.slice(cursor, match.index);

    if (typeof originalText === "string") {
      const start = resolvedText.length;
      resolvedText += originalText;
      replacements.push({ placeholder, originalText, start, end: resolvedText.length });
    } else {
      resolvedText += placeholder;
      unresolvedPlaceholders.add(placeholder);
    }

    cursor = match.index + placeholder.length;
  }

  resolvedText += text.slice(cursor);
  return {
    resolvedText,
    replacements,
    resolvedCount: replacements.length,
    unresolvedPlaceholders: [...unresolvedPlaceholders]
  };
}

