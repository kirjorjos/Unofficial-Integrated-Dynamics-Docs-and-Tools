import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { localize, messageTemplate } from "lib/i18n/messages";
import { isTokenString, resolveTokens } from "lib/i18n/resolve";

const MESSAGES_DIR = path.resolve(__dirname, "../../i18n/lang/en_US/messages");

interface Entry {
  key: string;
  value: string;
}

const collect = (node: unknown, trail: string[], entries: Entry[]): void => {
  if (typeof node === "string") {
    entries.push({ key: trail.join("."), value: node });
    return;
  }

  if (isTokenString(node)) {
    entries.push({
      key: trail.join("."),
      value: resolveTokens(node.rawString, node.tokens),
    });
    return;
  }

  if (node === null || typeof node !== "object") return;

  for (const [key, child] of Object.entries(node)) {
    collect(child, [...trail, key], entries);
  }
};

const entries: Entry[] = [];

for (const file of readdirSync(MESSAGES_DIR)) {
  if (!file.endsWith(".json")) continue;
  collect(
    JSON.parse(readFileSync(path.join(MESSAGES_DIR, file), "utf8")),
    [],
    entries
  );
}

describe("MessageDiagnostics", () => {
  it("testHasEntries", () => {
    expect(entries.length).toBeGreaterThan(300);
  });

  it("testResolvesEveryKeyToItsCanonicalEnglishValue", () => {
    const mismatches: string[] = [];

    for (const { key, value } of entries) {
      if (messageTemplate(key) !== value) mismatches.push(key);
    }

    expect(mismatches).toEqual([]);
  });

  it("testNeverLeavesAPlaceholderOrEscapeBehind", () => {
    const issues: string[] = [];

    for (const { key, value } of entries) {
      const placeholders = value.match(/%(\d+\$)?s/g) ?? [];
      const rendered = localize(
        key,
        ...placeholders.map((_, index) => index + 1)
      );

      if (rendered.includes("%s") || rendered.includes("%%")) {
        issues.push(`${key}: ${rendered}`);
      }
    }

    expect(issues).toEqual([]);
  });

  it("testKeepsPositionalAndSequentialPlaceholdersSupported", () => {
    expect(
      localize("message.error.parser.direct-self-reference", "a", "a")
    ).toBe(
      'Delay "a" cannot take its own value directly; read it through a card instead, such as getOrDefault(a, ...)'
    );
  });
});
