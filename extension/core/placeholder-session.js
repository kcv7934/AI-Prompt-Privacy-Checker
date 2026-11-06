import { entityKey } from "./redactor.js";

export function createPlaceholderSession(initialValues = {}) {
  const counters = { PERSON: 0, EMAIL: 0, PHONE: 0 };
  const entityToPlaceholder = new Map();
  const placeholderToOriginal = new Map(Object.entries(initialValues));

  for (const [placeholder, originalText] of placeholderToOriginal) {
    const match = placeholder.match(/^\[(PERSON|EMAIL|PHONE)_(\d+)\]$/);
    if (!match) continue;
    const [, type, rawIndex] = match;
    counters[type] = Math.max(counters[type], Number(rawIndex));
    entityToPlaceholder.set(entityKey(type, originalText), placeholder);
  }

  return {
    assign(type, originalText) {
      const key = entityKey(type, originalText);
      if (entityToPlaceholder.has(key)) return entityToPlaceholder.get(key);

      counters[type] = (counters[type] || 0) + 1;
      const placeholder = `[${type}_${counters[type]}]`;
      entityToPlaceholder.set(key, placeholder);
      placeholderToOriginal.set(placeholder, originalText);
      return placeholder;
    },

    store(placeholder, originalText) {
      placeholderToOriginal.set(placeholder, originalText);
    },

    get values() {
      return placeholderToOriginal;
    },

    get size() {
      return placeholderToOriginal.size;
    },

    snapshot() {
      return Object.fromEntries(placeholderToOriginal);
    }
  };
}
