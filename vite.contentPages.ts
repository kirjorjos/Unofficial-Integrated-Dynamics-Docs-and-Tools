import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { build, type Plugin } from "esbuild";
import type { LocaleTree } from "./src/lib/i18n/types";

export type OperatorPageData = {
  segments: string[];
  displayName: string;
  symbol: string;
  internalName: string;
  description: string;
  signature: string;
  namedSignature: string;
};

export type ReaderPageData = {
  segments: string[];
  displayName: string;
  readerName: string;
  aspectKey: string;
  outputType: string;
  description: string;
};

const root = path.dirname(fileURLToPath(import.meta.url));

const ENTRY = `
import { operatorRegistry } from "lib";
import {
  configureRuntime,
  localizeRuntimeOptional,
  setRuntimeLocale,
} from "lib/i18n/runtime";
import {
  clearOperatorStringCache,
  operatorFallbackLabel,
  tryGetOperatorStringsForClass,
} from "lib/i18n/operators";
import { readerRegistry } from "lib/IntegratedDynamicsClasses/readers/readerRegistry";
import {
  clearAspectStringCache,
  getAspectStrings,
} from "lib/i18n/aspects";
import { operatorSegments, readerSegments } from "./src/lib/siteRoutes";

const ARROW = "\\u2192";

const signatureText = (root) => {
  const slotNumbers = new Map();
  let nextSlot = 1;

  const assign = (node) => {
    switch (node.type) {
      case "Function":
        assign(node.from);
        assign(node.to);
        return;
      case "Operator":
        slotNumbers.set(node, nextSlot++);
        assign(node.obscured);
        return;
      case "List":
        assign(node.listType);
        return;
      default:
        return;
    }
  };

  const render = (node, isReturnPosition = false) => {
    switch (node.type) {
      case "Function": {
        const body = render(node.from) + " " + ARROW + " " + render(node.to, true);
        return isReturnPosition ? "(" + body + ")" : body;
      }
      case "Operator":
        return "Operator<" + (slotNumbers.get(node) ?? "?") + ">";
      case "List":
        return "List<" + render(node.listType) + ">";
      default:
        return node.type;
    }
  };

  assign(root);

  const chain = chainOf(root);
  return {
    text: render(root),
    types: chain.map((node) => render(node)),
  };
};

const chainOf = (root) => {
  const chain = [];
  let node = root;
  while (node.type === "Function") {
    chain.push(node.from);
    node = node.to;
  }
  chain.push(node);
  return chain;
};

export const collect = (trees, fallbacks, locale) => {
  // Mirror the app: en_US stays the fallback tree, the locale only becomes
  // active, so missing translations fall back exactly like they do at runtime.
  configureRuntime(trees, "en_US", fallbacks);
  setRuntimeLocale(locale);
  clearOperatorStringCache();

  const pages = [];

  for (const key of Object.keys(operatorRegistry)) {
    if (key === "find" || key === "operatorByNickname") continue;

    const operatorClass = operatorRegistry[key];
    if (typeof operatorClass !== "function") continue;

    const strings = tryGetOperatorStringsForClass(operatorClass);
    let signature = "";
    let namedSignature = "";

    try {
      const operator = new operatorClass(false);
      const ast = operator.getParsedSignature().getAst();
      const rendered = signatureText(ast);
      signature = rendered.text;

      const names = strings?.signatureNames ?? [];
      if (names.length === rendered.types.length) {
        namedSignature = rendered.types
          .map((type, index) =>
            index === rendered.types.length - 1 ? type : type + " " + names[index]
          )
          .join(" " + ARROW + " ");
      }
    } catch {
      // A page without a readable signature still gets indexed by name.
    }

    pages.push({
      segments: operatorSegments(operatorClass.kind ?? "misc", key),
      displayName: strings?.fullDisplayName || operatorFallbackLabel(operatorClass),
      symbol: operatorClass.symbol ?? "",
      internalName: operatorClass.internalName ?? "",
      description: strings?.tooltipInfo ?? "",
      signature,
      namedSignature,
    });
  }

  return pages;
};

export const collectReaders = (trees, fallbacks, locale) => {
  configureRuntime(trees, "en_US", fallbacks);
  setRuntimeLocale(locale);
  clearAspectStringCache();

  const pages = [];

  for (const readerClass of Object.values(readerRegistry)) {
    const reader = readerClass;
    const aspects = reader.aspects ?? {};

    for (const aspectKey of Object.keys(aspects)) {
      const strings = getAspectStrings(reader.shortName, aspectKey);

      pages.push({
        segments: readerSegments(reader.shortName, aspectKey),
        displayName: strings.fullDisplayName || strings.displayName || aspectKey,
        readerName:
          localizeRuntimeOptional("ui.readers.titles." + reader.shortName) ||
          reader.typeName ||
          reader.shortName,
        aspectKey,
        outputType: aspects[aspectKey]?.outputType ?? "",
        description: strings.tooltipInfo ?? "",
      });
    }
  }

  return pages;
};
`;

const re2Stub: Plugin = {
  name: "re2-stub",
  setup(pluginBuild) {
    pluginBuild.onResolve({ filter: /^(re2|re2-wasm)$/ }, () => ({
      path: "re2-stub",
      namespace: "re2",
    }));
    pluginBuild.onLoad({ filter: /.*/, namespace: "re2" }, () => ({
      contents:
        "export class RE2 { constructor(pattern) { this.pattern = pattern; } exec() { return null; } }\nexport default RE2;",
      loader: "js" as const,
    }));
  },
};

type Collectors = {
  collect: (
    trees: Record<string, LocaleTree>,
    fallbacks: Record<string, string>,
    locale: string
  ) => OperatorPageData[];
  collectReaders: (
    trees: Record<string, LocaleTree>,
    fallbacks: Record<string, string>,
    locale: string
  ) => ReaderPageData[];
};

let collector: Promise<Collectors> | null = null;

const loadCollector = async () => {
  const result = await build({
    stdin: {
      contents: ENTRY,
      loader: "ts",
      resolveDir: root,
      sourcefile: "content-pages-entry.ts",
    },
    bundle: true,
    write: false,
    platform: "node",
    format: "esm",
    target: "node20",
    logLevel: "silent",
    alias: {
      lib: path.join(root, "src/lib"),
      "pages-lib": path.join(root, "src/pages/lib"),
    },
    plugins: [re2Stub],
  });

  const code = result.outputFiles[0]!.text;
  const cacheDirectory = path.join(root, "node_modules/.cache");
  mkdirSync(cacheDirectory, { recursive: true });
  const outfile = path.join(cacheDirectory, "content-pages.mjs");
  writeFileSync(outfile, code);

  const module = await import(`${pathToFileURL(outfile).href}?v=${Date.now()}`);
  return {
    collect: module.collect as Collectors["collect"],
    collectReaders: module.collectReaders as Collectors["collectReaders"],
  };
};

export const loadOperatorPages = async (
  trees: Record<string, LocaleTree>,
  fallbacks: Record<string, string>,
  locales: readonly string[]
): Promise<Map<string, OperatorPageData[]>> => {
  collector ??= loadCollector();
  const { collect } = await collector;

  return new Map(
    locales.map((locale) => [locale, collect(trees, fallbacks, locale)])
  );
};

export const loadReaderPages = async (
  trees: Record<string, LocaleTree>,
  fallbacks: Record<string, string>,
  locales: readonly string[]
): Promise<Map<string, ReaderPageData[]>> => {
  collector ??= loadCollector();
  const { collectReaders } = await collector;

  return new Map(
    locales.map((locale) => [locale, collectReaders(trees, fallbacks, locale)])
  );
};
