import type { LocaleCode, LocaleTree, TranslationNode } from "./types";
import {
  analyzePlaceholders,
  flattenScalars,
  isNamedArrayNode,
  isPlainObject,
  lookupNode,
} from "./resolve";
import { MarkupError, parseMarkup } from "./markup";

export interface ValidationIssue {
  path: string;
  message: string;
}

export const LOCALE_CODE_RE = /^[a-z]{2}_[A-Z]{2}$/;
export const DEFAULT_MAX_STRING_LENGTH = 10_000;
export const MAX_NICKNAMES = 32;

const ALLOWED_DOMAINS = new Set([
  "operator",
  "aspect",
  "registry",
  "ui",
  "docs",
  "message",
]);
const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);
const BIDI_RE = /[\u202A-\u202E\u2066-\u2069]/;
const CONTROL_RE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/;

export interface ValidateOptions {
  locale?: LocaleCode;
  checkMarkup?: boolean;
  maxStringLength?: number;
}

export function validateLocaleTree(
  tree: LocaleTree,
  options: ValidateOptions = {}
): ValidationIssue[] {
  const issues: ValidationIssue[] = [];
  const maxStringLength = options.maxStringLength ?? DEFAULT_MAX_STRING_LENGTH;
  const checkMarkup = options.checkMarkup ?? true;

  const report = (path: string, message: string): void => {
    issues.push({ path, message });
  };

  const checkString = (
    value: string,
    path: string,
    checkPlaceholders = true
  ): void => {
    if (value.length > maxStringLength) {
      report(path, `string exceeds ${maxStringLength} characters`);
    }

    if (CONTROL_RE.test(value)) {
      report(path, "control characters are not allowed");
    }

    if (BIDI_RE.test(value)) {
      report(path, "bidi override characters are not allowed");
    }

    if (!checkPlaceholders) {
      return;
    }

    for (const token of analyzePlaceholders(value).invalid) {
      report(path, `unsupported placeholder "${token}"`);
    }

    if (checkMarkup && path.startsWith("docs.")) {
      try {
        parseMarkup(value);
      } catch (error) {
        if (error instanceof MarkupError) {
          report(path, error.message);
          return;
        }

        throw error;
      }
    }
  };

  const validateNamedArray = (
    node: Record<string, unknown>,
    trail: string[]
  ): void => {
    const path = trail.join(".");
    const hasOrder = Object.hasOwn(node, "order");
    const hasEntries = Object.hasOwn(node, "entries");

    if (!hasOrder || !hasEntries) {
      report(path, "named arrays need both order and entries");
      return;
    }

    const order = node["order"];
    const entries = node["entries"];

    if (
      !Array.isArray(order) ||
      !order.every((id): id is string => typeof id === "string")
    ) {
      report(`${path}.order`, "order must be an array of strings");
      return;
    }

    if (!isPlainObject(entries)) {
      report(`${path}.entries`, "entries must be an object");
      return;
    }

    const ids: string[] = order;
    const seen = new Set<string>();

    for (const id of ids) {
      if (id === "") {
        report(`${path}.order`, "order entries must not be empty");
      }

      if (seen.has(id)) {
        report(`${path}.order`, `duplicate id "${id}"`);
      }

      seen.add(id);

      if (!Object.hasOwn(entries, id)) {
        report(`${path}.entries`, `missing entry "${id}"`);
      }

      if (id.includes(".")) {
        report(`${path}.order`, `canonical id "${id}" must escape "." as "~1"`);
      }
    }

    for (const id of Object.keys(entries)) {
      if (!seen.has(id)) {
        report(`${path}.entries`, `entry "${id}" is not listed in order`);
      }

      const value = entries[id];

      if (typeof value === "string") {
        checkString(value, `${path}.entries.${id}`, false);
      } else if (value !== null) {
        report(`${path}.entries.${id}`, "entry values must be strings or null");
      }
    }

    if (trail[trail.length - 1] === "nicknames" && ids.length > MAX_NICKNAMES) {
      report(`${path}.order`, `more than ${MAX_NICKNAMES} nicknames`);
    }
  };

  const visit = (node: TranslationNode, trail: string[]): void => {
    const path = trail.join(".");

    if (typeof node === "string") {
      checkString(node, path);
      return;
    }

    if (node === null) {
      return;
    }

    if (Array.isArray(node)) {
      report(path, "bare arrays are only allowed as a named array's order");
      return;
    }

    if (!isPlainObject(node)) {
      report(path, `unsupported value type "${typeof node}"`);
      return;
    }

    if (isNamedArrayNode(node)) {
      validateNamedArray(node, trail);
      return;
    }

    if (trail.length === 0) {
      for (const key of Object.keys(node)) {
        if (!ALLOWED_DOMAINS.has(key)) {
          report(key, `unknown top-level domain "${key}"`);
        }
      }
    }

    for (const key of Object.keys(node)) {
      if (FORBIDDEN_KEYS.has(key)) {
        report([...trail, key].join("."), "forbidden key");
        continue;
      }

      const child = node[key];

      if (child !== undefined) {
        visit(child, [...trail, key]);
      }
    }
  };

  visit(tree, []);

  return issues;
}

export function validateLocaleTrees(
  reference: LocaleTree,
  candidate: LocaleTree,
  options: ValidateOptions = {}
): ValidationIssue[] {
  const issues = validateLocaleTree(candidate, options);
  const referenceValues = flattenScalars(reference);
  const candidateValues = flattenScalars(candidate);

  for (const [key, value] of referenceValues) {
    const candidateValue = candidateValues.get(key);

    if (
      value === null ||
      candidateValue === null ||
      candidateValue === undefined
    ) {
      continue;
    }

    const expected = analyzePlaceholders(value);
    const actual = analyzePlaceholders(candidateValue);

    if (expected.sequential !== actual.sequential) {
      issues.push({
        path: key,
        message: `placeholder count mismatch: expected ${expected.sequential}, found ${actual.sequential}`,
      });
    }

    const expectedPositional = [...new Set(expected.positional)].sort(
      (left, right) => left - right
    );
    const actualPositional = [...new Set(actual.positional)].sort(
      (left, right) => left - right
    );

    if (expectedPositional.join(",") !== actualPositional.join(",")) {
      issues.push({
        path: key,
        message: "positional placeholders do not match the reference locale",
      });
    }
  }

  for (const [key, value] of candidateValues) {
    if (referenceValues.has(key)) continue;

    if (value === null && lookupNode(reference, key) !== undefined) {
      continue;
    }

    issues.push({
      path: key,
      message: "key does not exist in the reference locale",
    });
  }

  return issues;
}

export function validateLocaleMeta(
  meta: unknown,
  folder: LocaleCode,
  knownLocales: readonly string[] = []
): ValidationIssue[] {
  if (!isPlainObject(meta)) {
    return [{ path: "meta.json", message: "must be a JSON object" }];
  }

  const issues: ValidationIssue[] = [];
  const { code, name, direction, fallback, translators } = meta;

  if (typeof code !== "string" || !LOCALE_CODE_RE.test(code)) {
    issues.push({
      path: "meta.code",
      message: 'expected a code like "en_US"',
    });
  } else if (code !== folder) {
    issues.push({
      path: "meta.code",
      message: `"${code}" does not match the folder "${folder}"`,
    });
  }

  if (typeof name !== "string" || name === "") {
    issues.push({ path: "meta.name", message: "expected a non-empty string" });
  }

  if (direction !== "ltr" && direction !== "rtl") {
    issues.push({
      path: "meta.direction",
      message: 'expected "ltr" or "rtl"',
    });
  }

  if (typeof fallback !== "string" || !LOCALE_CODE_RE.test(fallback)) {
    issues.push({
      path: "meta.fallback",
      message: 'expected a locale code like "en_US"',
    });
  } else if (knownLocales.length > 0 && !knownLocales.includes(fallback)) {
    issues.push({
      path: "meta.fallback",
      message: `"${fallback}" is not a known locale`,
    });
  }

  if (
    !Array.isArray(translators) ||
    !translators.every(
      (translator): translator is string => typeof translator === "string"
    )
  ) {
    issues.push({
      path: "meta.translators",
      message: "expected an array of names",
    });
  }

  return issues;
}
