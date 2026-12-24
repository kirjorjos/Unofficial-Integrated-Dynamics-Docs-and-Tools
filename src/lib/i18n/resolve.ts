import type {
  LocaleCode,
  LocaleTree,
  TranslationMethod,
  TranslationNode,
  TranslationScalar,
  TranslatedString,
} from "./types";
import { humanizeIdentifier } from "../HelperClasses/UtilityFunctions";

export class I18nError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "I18nError";
  }
}

const FORBIDDEN_KEYS = new Set(["__proto__", "constructor", "prototype"]);

export const isScalarNode = (value: unknown): value is TranslationScalar =>
  typeof value === "string" || value === null;

export const isTranslationMethod = (
  value: unknown
): value is TranslationMethod => {
  if (value === "upstream" || value === "machine") {
    return true;
  }

  if (!isPlainObject(value)) {
    return false;
  }

  const keys = Object.keys(value);
  return (
    keys.length === 1 &&
    typeof value["author"] === "string" &&
    value["author"].trim() !== ""
  );
};

export const isTokenString = (
  value: unknown
): value is {
  rawString: string;
  tokens: Record<string, string>;
  method?: unknown;
} => {
  if (!isPlainObject(value)) {
    return false;
  }

  const keys = Object.keys(value);
  const allowed =
    keys.length === 2 || (keys.length === 3 && Object.hasOwn(value, "method"));

  if (
    !allowed ||
    !Object.hasOwn(value, "rawString") ||
    !Object.hasOwn(value, "tokens") ||
    typeof value["rawString"] !== "string" ||
    !isPlainObject(value["tokens"])
  ) {
    return false;
  }

  if (keys.length === 3 && !isTranslationMethod(value["method"])) {
    return false;
  }

  return Object.values(value["tokens"]).every(
    (item) => typeof item === "string"
  );
};

export const resolveTokens = (
  rawString: string,
  tokens: Record<string, string>
): string =>
  rawString.replace(/\{([A-Za-z0-9_.#-]+)\}/g, (match, key: string) =>
    Object.hasOwn(tokens, key) ? (tokens[key] ?? match) : match
  );

export const isTranslatedString = (
  value: unknown
): value is TranslatedString => {
  if (!isPlainObject(value)) {
    return false;
  }

  const keys = Object.keys(value);
  return (
    keys.length === 2 &&
    Object.hasOwn(value, "translation") &&
    Object.hasOwn(value, "method") &&
    typeof value["translation"] === "string" &&
    isTranslationMethod(value["method"])
  );
};

export const isPlainObject = (
  value: unknown
): value is Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return false;
  }

  const prototype = Object.getPrototypeOf(value) as object | null;
  return prototype === Object.prototype || prototype === null;
};

const cloneNode = (
  value: unknown,
  trail: string[],
  file: string
): TranslationNode => {
  if (isScalarNode(value)) {
    return value;
  }

  if (isTokenString(value)) {
    const tokens = value.tokens;

    for (const key of Object.keys(tokens)) {
      if (!value.rawString.includes(`{${key}}`)) {
        throw new I18nError(
          `${trail.join(
            "."
          )}: token "${key}" is not used in rawString (${file})`
        );
      }
    }

    return resolveTokens(value.rawString, tokens);
  }

  if (isTranslatedString(value)) {
    return value.translation;
  }

  if (
    isPlainObject(value) &&
    (Object.hasOwn(value, "translation") ||
      Object.hasOwn(value, "method") ||
      Object.hasOwn(value, "rawString") ||
      Object.hasOwn(value, "tokens"))
  ) {
    throw new I18nError(
      `${trail.join(
        "."
      )}: expected { "translation": string, "method": "upstream" | "machine" | { "author": string } } (${file})`
    );
  }

  if (Array.isArray(value)) {
    return value.map((item, index) => {
      if (typeof item !== "string") {
        throw new I18nError(
          `${[...trail, String(index)].join(
            "."
          )}: arrays may only contain strings (${file})`
        );
      }

      return item;
    });
  }

  if (isPlainObject(value)) {
    const copy = Object.create(null) as LocaleTree;
    mergeNode(copy, value, trail, file);
    return copy;
  }

  throw new I18nError(`${trail.join(".")}: unsupported JSON value (${file})`);
};

const mergeNode = (
  target: Record<string, TranslationNode>,
  source: Record<string, unknown>,
  trail: string[],
  file: string
): void => {
  for (const key of Object.keys(source)) {
    const path = [...trail, key];

    if (FORBIDDEN_KEYS.has(key)) {
      throw new I18nError(`${path.join(".")}: forbidden key (${file})`);
    }

    const value = source[key];
    const existing = target[key];

    if (existing === undefined) {
      target[key] = cloneNode(value, path, file);
      continue;
    }

    if (isPlainObject(existing) && isPlainObject(value)) {
      mergeNode(existing, value, path, file);
      continue;
    }

    throw new I18nError(
      `${path.join(".")}: key is defined more than once (${file})`
    );
  }
};

export function mergeLocaleModules(
  modules: Record<string, unknown>
): LocaleTree {
  const tree = Object.create(null) as LocaleTree;

  for (const file of Object.keys(modules).sort()) {
    const data = modules[file];

    if (!isPlainObject(data)) {
      throw new I18nError(`${file}: expected a JSON object`);
    }

    mergeNode(tree, data, [], file);
  }

  return tree;
}

export const isNamedArrayNode = (
  value: unknown
): value is {
  order: TranslationNode[];
  entries: Record<string, TranslationNode>;
} =>
  isPlainObject(value) &&
  (Object.hasOwn(value, "order") || Object.hasOwn(value, "entries"));

export function lookupNode(
  tree: LocaleTree,
  key: string
): TranslationNode | undefined {
  const segments = key.split(".");
  let node: TranslationNode | undefined = tree;

  for (const segment of segments) {
    if (!isPlainObject(node)) {
      return undefined;
    }

    node = node[segment];

    if (node === undefined) {
      return undefined;
    }
  }

  return node;
}

export function lookup(
  tree: LocaleTree,
  key: string
): TranslationScalar | undefined {
  const node = lookupNode(tree, key);
  return isScalarNode(node) ? node : undefined;
}

export function flattenScalars(
  tree: LocaleTree
): Map<string, TranslationScalar> {
  const values = new Map<string, TranslationScalar>();

  const visit = (node: TranslationNode, trail: string[]): void => {
    if (isScalarNode(node)) {
      values.set(trail.join("."), node);
      return;
    }

    if (Array.isArray(node) || !isPlainObject(node)) {
      return;
    }

    if (isNamedArrayNode(node)) {
      return;
    }

    for (const key of Object.keys(node)) {
      const child = node[key];

      if (child !== undefined) {
        visit(child, [...trail, key]);
      }
    }
  };

  visit(tree, []);

  return values;
}

export interface PlaceholderSummary {
  sequential: number;
  positional: number[];
  invalid: string[];
}

export function analyzePlaceholders(template: string): PlaceholderSummary {
  const summary: PlaceholderSummary = {
    sequential: 0,
    positional: [],
    invalid: [],
  };
  let index = 0;

  while (index < template.length) {
    if (template.charAt(index) !== "%") {
      index += 1;
      continue;
    }

    const rest = template.slice(index);

    if (rest.startsWith("%%")) {
      index += 2;
      continue;
    }

    if (rest.startsWith("%s")) {
      summary.sequential += 1;
      index += 2;
      continue;
    }

    const positional = /^%(\d+)\$s/.exec(rest);

    if (positional !== null) {
      summary.positional.push(Number(positional[1]));
      index += positional[0].length;
      continue;
    }

    const token = /^%.?/.exec(rest)?.[0] ?? "%";
    summary.invalid.push(token);
    index += token.length;
  }

  return summary;
}

export interface FormatOptions {
  dev: boolean;
  warn?: (message: string) => void;
}

export function formatTemplate(
  template: string,
  args: readonly unknown[],
  options: FormatOptions
): string {
  let output = "";
  let index = 0;
  let sequential = 0;
  let missing = false;

  while (index < template.length) {
    const character = template.charAt(index);

    if (character !== "%") {
      output += character;
      index += 1;
      continue;
    }

    const rest = template.slice(index);

    if (rest.startsWith("%%")) {
      output += "%";
      index += 2;
      continue;
    }

    if (rest.startsWith("%s")) {
      const argument = args[sequential];
      sequential += 1;

      if (argument === undefined) {
        missing = true;
        output += "%s";
      } else {
        output += String(argument);
      }

      index += 2;
      continue;
    }

    const positional = /^%(\d+)\$s/.exec(rest);

    if (positional !== null) {
      const argument = args[Number(positional[1]) - 1];

      if (argument === undefined) {
        missing = true;
        output += positional[0];
      } else {
        output += String(argument);
      }

      index += positional[0].length;
      continue;
    }

    output += "%";
    index += 1;
  }

  if (missing) {
    const message = `Missing format argument for "${template}"`;

    if (options.dev) {
      throw new I18nError(message);
    }

    options.warn?.(message);
  }

  return output;
}

export interface I18nOptions {
  dev?: boolean;
  onWarning?: (message: string) => void;
  fallbacks?: Record<LocaleCode, LocaleCode>;
}

export interface I18n {
  localize(key: string, ...args: unknown[]): string;
  tOptional(key: string, ...args: unknown[]): string | undefined;
  raw(key: string): string | null;
  tn(key: string, count: number, ...args: unknown[]): string;
  format(template: string, ...args: unknown[]): string;
  getActiveLocale(): LocaleCode;
  setActiveLocale(code: LocaleCode): void;
}

export function createI18n(
  locales: Record<LocaleCode, LocaleTree>,
  defaultLocale: LocaleCode,
  options: I18nOptions = {}
): I18n {
  const dev = options.dev ?? false;
  const warn = options.onWarning ?? (() => {});
  const warned = new Set<string>();
  const fallbacks = options.fallbacks ?? {};
  let active: LocaleCode = defaultLocale;

  const warnOnce = (message: string): void => {
    if (warned.has(message)) {
      return;
    }

    warned.add(message);
    warn(message);
  };

  const resolved = (key: string): string | undefined => {
    const chain: LocaleCode[] = [];
    const seen = new Set<LocaleCode>();
    let current: LocaleCode | undefined = active;

    while (current !== undefined && !seen.has(current)) {
      chain.push(current);
      seen.add(current);
      current = fallbacks[current];
    }

    if (!seen.has(defaultLocale)) {
      chain.push(defaultLocale);
    }

    for (const locale of chain) {
      const value = lookup(locales[locale] ?? {}, key);

      if (value === "") {
        return "";
      }

      if (typeof value === "string") {
        return value;
      }
    }

    return undefined;
  };

  const missingValue = (key: string): string => {
    const segments = key.split(".");
    const last = segments[segments.length - 1] ?? key;

    if (last === "displayName" && segments.length >= 2) {
      return humanizeIdentifier(segments[segments.length - 2] ?? key);
    }

    return key;
  };

  const localize = (key: string, ...args: unknown[]): string => {
    const value = resolved(key);
    const template = value === undefined ? missingValue(key) : value;

    return args.length === 0
      ? template
      : formatTemplate(template, args, { dev, warn: warnOnce });
  };

  const tOptional = (key: string, ...args: unknown[]): string | undefined => {
    const value = resolved(key);

    if (value === undefined || value === "") {
      return undefined;
    }

    return args.length === 0
      ? value
      : formatTemplate(value, args, { dev, warn: warnOnce });
  };

  const raw = (key: string): string | null => {
    const value = lookup(locales[defaultLocale] ?? {}, key);
    return typeof value === "string" ? value : null;
  };

  return {
    localize,
    tOptional,
    raw,
    tn: (key, count, ...args) =>
      localize(`${key}.${count === 1 ? "one" : "other"}`, ...args),
    format: (template, ...args) =>
      formatTemplate(template, args, { dev, warn: warnOnce }),
    getActiveLocale: () => active,
    setActiveLocale: (code) => {
      if (!Object.hasOwn(locales, code)) {
        throw new I18nError(`Unknown locale: ${code}`);
      }

      active = code;
    },
  };
}
