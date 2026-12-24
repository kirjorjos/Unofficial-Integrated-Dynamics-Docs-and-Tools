import { isNamedArray } from "./aliases.mjs";
import { isTokenLeaf, resolveTokenLeaf } from "./leaf.mjs";

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const isLeafLike = (value) =>
  typeof value === "string" ||
  isTokenLeaf(value) ||
  (isPlainObject(value) && typeof value["translation"] === "string");

export const resolvedLeaf = (value) => {
  if (typeof value === "string") return value;
  if (isTokenLeaf(value)) return resolveTokenLeaf(value);
  if (isPlainObject(value) && typeof value["translation"] === "string") {
    return value["translation"];
  }

  return null;
};

export const isContributorMethod = (method) =>
  isPlainObject(method) &&
  typeof method["author"] === "string" &&
  method["author"].trim() !== "";

const contributorLabel = (value) => {
  if (!isLeafLike(value)) return null;

  if (isPlainObject(value) && Object.hasOwn(value, "method")) {
    return isContributorMethod(value["method"])
      ? value["method"]["author"]
      : null;
  }

  return "unattributed";
};

export const namedArrayValues = (value) => {
  if (!isNamedArray(value)) return null;

  return value.order.map((id) => resolvedLeaf(value.entries[id]));
};

export const arrayContributors = (value) => {
  if (!isNamedArray(value)) return [];

  const seen = new Set();

  for (const id of value.order) {
    const label = contributorLabel(value.entries[id]);
    if (label !== null) seen.add(label);
  }

  return [...seen].sort();
};

export const nodeAtPath = (node, wholePath) => {
  let cursor = node;

  for (const key of wholePath) {
    if (!isPlainObject(cursor) || !Object.hasOwn(cursor, key)) {
      return undefined;
    }
    cursor = cursor[key];
  }

  return cursor;
};

export const diffEnglishTrees = (before, after, at = [], out = []) => {
  if (!isPlainObject(before) || !isPlainObject(after)) return out;

  const keys = new Set([...Object.keys(before), ...Object.keys(after)]);

  for (const key of [...keys].sort()) {
    const oldValue = before[key];
    const newValue = after[key];

    if (oldValue === undefined || newValue === undefined) continue;

    const wholePath = [...at, key];

    if (isNamedArray(oldValue) && isNamedArray(newValue)) {
      const oldValues = namedArrayValues(oldValue);
      const newValues = namedArrayValues(newValue);

      if (JSON.stringify(oldValues) !== JSON.stringify(newValues)) {
        out.push({
          path: wholePath,
          kind: "array",
          before: oldValues,
          after: newValues,
        });
      }
      continue;
    }

    if (isLeafLike(oldValue) && isLeafLike(newValue)) {
      const oldText = resolvedLeaf(oldValue);
      const newText = resolvedLeaf(newValue);

      if (oldText !== null && newText !== null && oldText !== newText) {
        out.push({
          path: wholePath,
          kind: "text",
          before: oldText,
          after: newText,
        });
      }
      continue;
    }

    if (
      isPlainObject(oldValue) &&
      isPlainObject(newValue) &&
      !isNamedArray(oldValue) &&
      !isNamedArray(newValue)
    ) {
      diffEnglishTrees(oldValue, newValue, wholePath, out);
    }
  }

  return out;
};

export const staleTranslation = (value, change) => {
  if (change.kind === "array") {
    const authors = arrayContributors(value);
    if (authors.length === 0) return null;

    return {
      author: authors.join(", "),
      translation: namedArrayValues(value),
    };
  }

  if (change.kind === "text") {
    const author = contributorLabel(value);
    if (author === null) return null;

    const translation = resolvedLeaf(value);
    if (translation === null) return null;

    return { author, translation };
  }

  return null;
};
