import {
  isPlainObject,
  isTokenString,
  isTranslatedString,
  resolveTokens,
} from "./resolve";

export const unescapeId = (id: string): string =>
  id.replaceAll("~1", ".").replaceAll("~0", "~");

export const localizeList = (value: unknown): string[] => {
  if (!isPlainObject(value)) {
    return [];
  }

  const order = value["order"];
  const entries = value["entries"];

  if (!Array.isArray(order)) {
    return [];
  }

  const table = isPlainObject(entries) ? entries : {};

  return order
    .filter((id): id is string => typeof id === "string" && id !== "")
    .map((id) => {
      const entry = table[id];

      if (typeof entry === "string") {
        return entry;
      }

      if (isTokenString(entry)) {
        return resolveTokens(entry.rawString, entry.tokens);
      }

      return isTranslatedString(entry) ? entry.translation : unescapeId(id);
    });
};
