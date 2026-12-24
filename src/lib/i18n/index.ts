/// <reference types="vite/client" />

import { ref } from "vue";
import meta from "./lang/en_US/meta.json";
import { DEFAULT_LOCALE } from "./locale";
import { clearAspectStringCache } from "./aspects";
import { clearOperatorStringCache } from "./operators";
import { createI18n, I18nError, mergeLocaleModules } from "./resolve";
import { configureUiI18n, setUiLocale } from "./ui";
import { validateLocaleMeta, validateLocaleTree } from "./validate";
import type { LocaleCode, LocaleMeta, LocaleTree } from "./types";

const IS_DEV = import.meta.env.DEV;

const metaModules = import.meta.glob("./lang/*/meta.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

const defaultModules = import.meta.glob("./lang/en_US/**/*.json", {
  eager: true,
  import: "default",
}) as Record<string, unknown>;

const lazyModules = import.meta.glob(
  ["./lang/*/**/*.json", "!./lang/en_US/**", "!./lang/*/meta.json"],
  { import: "default" }
) as Record<string, () => Promise<unknown>>;

export {
  DEFAULT_LOCALE,
  hasLocalePrefix,
  localeHref,
  localePath,
  normalizeLocaleCode,
  resolveLocaleFromPath,
  stripBasePath,
} from "./locale";

const metas: Record<LocaleCode, LocaleMeta> = {};
const loaders: Record<LocaleCode, Record<string, () => Promise<unknown>>> = {};
const defaultFiles: Record<string, unknown> = {};

for (const [path, data] of Object.entries(metaModules)) {
  const match = /^\.\/lang\/([^/]+)\/meta\.json$/.exec(path);

  if (match === null) {
    throw new I18nError(`Unexpected locale meta path: ${path}`);
  }

  metas[match[1]!] = data as LocaleMeta;
}

for (const [path, data] of Object.entries(defaultModules)) {
  const match = /^\.\/lang\/en_US\/(.+)$/.exec(path);

  if (match !== null && match[1] !== "meta.json") {
    defaultFiles[match[1]!] = data;
  }
}

for (const [path, load] of Object.entries(lazyModules)) {
  const match = /^\.\/lang\/([^/]+)\/(.+)$/.exec(path);

  if (match === null) {
    throw new I18nError(`Unexpected locale file path: ${path}`);
  }

  const code = match[1]!;
  const relative = match[2]!;

  if (relative === "meta.json") {
    continue;
  }

  const files = loaders[code] ?? (loaders[code] = {});
  files[relative] = load;
}

const trees: Record<LocaleCode, LocaleTree> = Object.create(null);
trees[DEFAULT_LOCALE] = mergeLocaleModules(defaultFiles);

export const loadLocale = async (code: LocaleCode): Promise<void> => {
  if (Object.hasOwn(trees, code)) {
    return;
  }

  if (!Object.hasOwn(metas, code)) {
    throw new I18nError(`Unknown locale: ${code}`);
  }

  const files: Record<string, unknown> = {};

  for (const [relative, load] of Object.entries(loaders[code] ?? {})) {
    files[relative] = await load();
  }

  const tree = mergeLocaleModules(files);

  if (IS_DEV) {
    const issues = validateLocaleTree(tree, { locale: code });

    if (issues.length > 0) {
      throw new I18nError(
        issues.map((issue) => `${issue.path}: ${issue.message}`).join("\n")
      );
    }
  }

  trees[code] = tree;
};

configureUiI18n(
  trees,
  DEFAULT_LOCALE,
  Object.fromEntries(
    Object.entries(metas).map(([code, localeMeta]) => [
      code,
      localeMeta.fallback,
    ])
  )
);

export const LOCALES = trees;
export const LOCALE_META = Object.freeze(metas);

if (IS_DEV) {
  const issues = [
    ...validateLocaleMeta(meta, DEFAULT_LOCALE, Object.keys(metas)),
    ...Object.entries(trees).flatMap(([code, tree]) =>
      validateLocaleTree(tree, { locale: code })
    ),
  ];

  if (issues.length > 0) {
    throw new I18nError(
      issues.map((issue) => `${issue.path}: ${issue.message}`).join("\n")
    );
  }
}

const i18n = createI18n(trees, DEFAULT_LOCALE, {
  dev: IS_DEV,
  onWarning: (message) => console.warn(`[i18n] ${message}`),
});

const activeLocale = ref<LocaleCode>(DEFAULT_LOCALE);

if (typeof document !== "undefined") {
  document.documentElement.lang = DEFAULT_LOCALE.replace("_", "-");
  document.documentElement.dir = metas[DEFAULT_LOCALE]?.direction ?? "ltr";
}

export const getAvailableLocales = (): readonly LocaleCode[] =>
  Object.keys(metas).sort((left, right) => {
    if (left === DEFAULT_LOCALE) return -1;
    if (right === DEFAULT_LOCALE) return 1;
    return left.localeCompare(right);
  });

export const localize = (key: string, ...args: unknown[]): string => {
  void activeLocale.value;
  return i18n.localize(key, ...args);
};

export const tOptional = (
  key: string,
  ...args: unknown[]
): string | undefined => i18n.tOptional(key, ...args);

export const raw = (key: string): string | null => i18n.raw(key);

export const tn = (key: string, count: number, ...args: unknown[]): string =>
  i18n.tn(key, count, ...args);

export const format = (template: string, ...args: unknown[]): string =>
  i18n.format(template, ...args);

export const getActiveLocale = (): LocaleCode => activeLocale.value;

export const setActiveLocale = (code: LocaleCode): void => {
  if (!Object.hasOwn(metas, code)) {
    throw new I18nError(`Unknown locale: ${code}`);
  }

  if (!Object.hasOwn(trees, code)) {
    throw new I18nError(
      `Locale not loaded: ${code}; await loadLocale("${code}") first`
    );
  }

  i18n.setActiveLocale(code);
  activeLocale.value = code;
  setUiLocale(code);
  clearAspectStringCache();
  clearOperatorStringCache();

  if (typeof document !== "undefined") {
    document.documentElement.lang = code.replace("_", "-");
    document.documentElement.dir = metas[code]?.direction ?? "ltr";
  }
};

export {
  getAspectStrings,
  tryGetAspectStrings,
  type AspectStrings,
} from "./aspects";

export {
  getOperatorStrings,
  tryGetOperatorStrings,
  type OperatorStrings,
} from "./operators";
