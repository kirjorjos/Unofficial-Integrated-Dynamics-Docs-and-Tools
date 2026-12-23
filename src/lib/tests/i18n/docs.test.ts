import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { localize, localizeDoc } from "lib/i18n/docs";
import { parseMarkup } from "lib/i18n/markup";
import { isTokenString, resolveTokens } from "lib/i18n/resolve";

const SRC_ROOT = path.resolve(__dirname, "../../..");
const DOCS_DIR = path.join(SRC_ROOT, "lib/i18n/lang/en_US/docs");

const walk = (directory: string): string[] =>
  readdirSync(directory).flatMap((entry) => {
    const full = path.join(directory, entry);
    return statSync(full).isDirectory() ? walk(full) : [full];
  });

const visit = (
  node: unknown,
  trail: string[],
  onString: (key: string, value: string) => void
): void => {
  if (typeof node === "string") {
    onString(trail.join("."), node);
    return;
  }

  if (isTokenString(node)) {
    onString(trail.join("."), resolveTokens(node.rawString, node.tokens));
    return;
  }

  if (node === null || typeof node !== "object") return;

  for (const [key, child] of Object.entries(node)) {
    visit(child, [...trail, key], onString);
  }
};

describe("DocsProse", () => {
  const docFiles = readdirSync(DOCS_DIR)
    .filter((file) => file.endsWith(".json"))
    .map((file) => path.join(DOCS_DIR, file));

  it("testHasAtLeastOneDocsModule", () => {
    expect(docFiles.length).toBeGreaterThanOrEqual(3);
  });

  it("testParsesAndResolvesEveryBlock", () => {
    const issues: string[] = [];

    for (const file of docFiles) {
      const data = JSON.parse(readFileSync(file, "utf8")) as unknown;

      visit(data, [], (key, value) => {
        let spans;

        try {
          spans = parseMarkup(value).spans;
        } catch (error) {
          issues.push(`${key}: ${(error as Error).message}`);
          return;
        }

        if (JSON.stringify(localizeDoc(key)) !== JSON.stringify(spans)) {
          issues.push(`${key}: does not resolve to the English spans`);
        }

        const text = spans.map((span) => span.text).join("");

        if (localize(key) !== text) {
          issues.push(`${key}: does not flatten to the English text`);
        }
      });
    }

    expect(issues).toEqual([]);
  });

  it("testResolvesEveryDocsKeyReferencedBySource", () => {
    const missing: string[] = [];
    const pattern = /\b(?:localize|localizeDoc)\(\s*["'](docs\.[^"']+)["']/g;

    for (const file of walk(SRC_ROOT)) {
      if (!file.endsWith(".ts") && !file.endsWith(".vue")) continue;
      if (file.includes(`${path.sep}lang${path.sep}`)) continue;

      const source = readFileSync(file, "utf8");

      for (const match of source.matchAll(pattern)) {
        const key = match[1]!;

        try {
          localizeDoc(key);
        } catch {
          missing.push(`${path.relative(SRC_ROOT, file)}: ${key}`);
        }
      }
    }

    expect(missing).toEqual([]);
  });

  it("testRemovesTheP4DeferralMarker", () => {
    const remaining: string[] = [];

    for (const file of walk(SRC_ROOT)) {
      if (!file.endsWith(".vue")) continue;
      if (readFileSync(file, "utf8").includes("data-i18n-defer")) {
        remaining.push(path.relative(SRC_ROOT, file));
      }
    }

    expect(remaining).toEqual([]);
  });
});
