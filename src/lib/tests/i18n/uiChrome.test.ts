import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { parse } from "vue/compiler-sfc";
import { isTokenString } from "lib/i18n/resolve";

const SRC_ROOT = path.resolve(__dirname, "../../..");
const LOCALE_DIR = path.join(SRC_ROOT, "lib/i18n/lang/en_US");

const TEXT_NODE = 2;
const ELEMENT_NODE = 1;
const ATTRIBUTE_NODE = 6;
const ALLOWED_TEXT = new Set<string>();
const ALLOWED_ATTRIBUTES = new Set<string>();

const LOCALIZABLE_ATTRIBUTES = new Set([
  "title",
  "aria-label",
  "placeholder",
  "alt",
]);

interface TemplateAttribute {
  type: number;
  name: string;
  value?: { content: string } | null;
}

interface TemplateNode {
  type: number;
  content?: string;
  children?: TemplateNode[];
  props?: TemplateAttribute[];
}

const listVueFiles = (directory: string): string[] => {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      files.push(...listVueFiles(full));
    } else if (entry.name.endsWith(".vue")) {
      files.push(full);
    }
  }

  return files.sort();
};

const flattenKeys = (
  node: unknown,
  trail: string[],
  out: Set<string>
): void => {
  if (node === null || typeof node === "string" || isTokenString(node)) {
    out.add(trail.join("."));
    return;
  }

  if (typeof node !== "object") return;

  for (const [key, child] of Object.entries(node as Record<string, unknown>)) {
    flattenKeys(child, [...trail, key], out);
  }
};

const listJsonFiles = (directory: string): string[] =>
  readdirSync(directory, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(directory, entry.name);

    if (entry.isDirectory()) return listJsonFiles(full);
    return entry.name.endsWith(".json") ? [full] : [];
  });

const loadEnglishKeys = (): Set<string> => {
  const keys = new Set<string>();

  for (const file of listJsonFiles(LOCALE_DIR).sort()) {
    if (path.basename(file) === "meta.json") continue;
    flattenKeys(JSON.parse(readFileSync(file, "utf8")), [], keys);
  }

  return keys;
};

const collectOffenders = (node: TemplateNode, out: string[]): void => {
  if (node.type === TEXT_NODE) {
    const text = (node.content ?? "").trim();

    if (text !== "" && !ALLOWED_TEXT.has(text) && /\p{L}{2,}/u.test(text)) {
      out.push(`text: ${JSON.stringify(text)}`);
    }

    return;
  }

  if (node.type !== ELEMENT_NODE) return;

  for (const prop of node.props ?? []) {
    if (
      prop.type !== ATTRIBUTE_NODE ||
      !LOCALIZABLE_ATTRIBUTES.has(prop.name)
    ) {
      continue;
    }

    const value = prop.value?.content ?? "";
    const literal = `${prop.name}="${value}"`;

    if (ALLOWED_ATTRIBUTES.has(literal)) continue;
    if (value.trim() === "" || !/\p{L}/u.test(value)) continue;

    out.push(`attribute: ${literal}`);
  }

  for (const child of node.children ?? []) {
    collectOffenders(child, out);
  }
};

const listSourceFiles = (directory: string): string[] => {
  const files: string[] = [];

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const full = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (entry.name === "lang" || entry.name === "tests") continue;
      files.push(...listSourceFiles(full));
      continue;
    }

    if (
      (entry.name.endsWith(".ts") || entry.name.endsWith(".vue")) &&
      entry.name !== "registry.ts"
    ) {
      files.push(full);
    }
  }

  return files.sort();
};

const TOOLTIP_TEXT_LITERAL_RE =
  /["'`][^"'`\n]*§[0-9a-fk-or][^"'`\n]*\s+[A-Za-z][^"'`\n]*["'`]/;

describe("UiSourceHasNoLiteralMinecraftTooltipText", () => {
  it.each(
    listSourceFiles(SRC_ROOT).map((file) => [
      path.relative(SRC_ROOT, file),
      file,
    ])
  )("%s has no literal tooltip label", (_relative, file) => {
    const source = readFileSync(file, "utf8");
    expect(source.match(TOOLTIP_TEXT_LITERAL_RE)?.[0] ?? "").toBe("");
  });
});

describe("UiChromeNoLiteralEnglish", () => {
  const files = listVueFiles(SRC_ROOT);
  const englishKeys = loadEnglishKeys();

  it("testScansEveryVueFile", () => {
    expect(files.length).toBeGreaterThanOrEqual(40);
  });

  it.each(files.map((file) => [path.relative(SRC_ROOT, file), file]))(
    "%s has no literal template text",
    (_relative, file) => {
      const source = readFileSync(file, "utf8");
      const { descriptor, errors } = parse(source, { filename: file });

      expect(errors.map((error) => String(error.message ?? error))).toEqual([]);

      const ast = descriptor.template?.ast as unknown as
        | TemplateNode
        | undefined;
      if (ast === undefined) return;

      const offenders: string[] = [];
      collectOffenders(ast, offenders);

      expect(offenders).toEqual([]);
    }
  );

  it("testResolvesEveryUiKeyUsedByAVueFile", () => {
    const missing: string[] = [];
    const keyRe =
      /\b(?:localize|localizeDoc|localizeUi|localizeMessage|tOptional)\(\s*["']((?:ui|docs|message)\.[^"']+)["']/g;

    for (const file of files) {
      const source = readFileSync(file, "utf8");

      for (const match of source.matchAll(keyRe)) {
        const key = match[1]!;

        if (!englishKeys.has(key)) {
          missing.push(`${path.relative(SRC_ROOT, file)}: ${key}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });
});
