import type { DocSpan } from "../transformers/inputDocs";
import { parseMarkup } from "./markup";
import { localizeRuntimeOptional } from "./runtime";

const rawDocString = (key: string): string => {
  const [namespace] = key.split(".");

  if (namespace !== "docs") {
    throw new Error(`Not a docs key: ${key}`);
  }

  const value = localizeRuntimeOptional(key);

  if (value === undefined) {
    throw new Error(`Missing docs key: ${key}`);
  }

  return value;
};

export const localizeDoc = (key: string): DocSpan[] =>
  parseMarkup(rawDocString(key)).spans as DocSpan[];

export const localize = (key: string): string =>
  localizeDoc(key)
    .map((span) => span.text)
    .join("");
