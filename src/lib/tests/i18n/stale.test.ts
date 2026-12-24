import { execFileSync, spawnSync } from "node:child_process";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";

const PROJECT_ROOT = process.cwd();
const SCRIPT = path.join(PROJECT_ROOT, "scripts/i18n-stale.mjs");

let repo: string;

const git = (args: string[]): string =>
  execFileSync("git", args, { cwd: repo, encoding: "utf8" });

const writeLocale = (
  locale: string,
  relative: string,
  value: unknown
): void => {
  const file = path.join(repo, "src/lib/i18n/lang", locale, relative);
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, "utf8");
};

const commit = (message: string): string => {
  git(["add", "-A"]);
  git(["commit", "-m", message]);
  return git(["rev-parse", "HEAD"]).trim();
};

const runStale = (base: string, head: string) => {
  const reportPath = path.join(repo, "stale-report.json");
  const markdownPath = path.join(repo, "stale-report.md");
  const result = spawnSync(
    process.execPath,
    [
      SCRIPT,
      `--root=${repo}`,
      `--base=${base}`,
      `--head=${head}`,
      `--report=${reportPath}`,
      `--markdown=${markdownPath}`,
    ],
    { cwd: PROJECT_ROOT, encoding: "utf8" }
  );

  if (result.status !== 0) {
    throw new Error(`i18n-stale failed: ${result.stderr || result.stdout}`);
  }

  return {
    report: JSON.parse(readFileSync(reportPath, "utf8")) as {
      count: number;
      entries: Array<Record<string, unknown>>;
    },
    markdown: readFileSync(markdownPath, "utf8"),
  };
};

const leaf = (
  rawString: string,
  extra: Record<string, unknown> = {}
): Record<string, unknown> => ({
  rawString,
  tokens: {},
  ...extra,
});

beforeEach(() => {
  repo = mkdtempSync(path.join(PROJECT_ROOT, ".stale-test-"));
  git(["init", "-q"]);
  git(["config", "user.name", "Test"]);
  git(["config", "user.email", "test@example.com"]);
});

afterEach(() => {
  rmSync(repo, { recursive: true, force: true });
});

describe("i18n stale contributor translations", () => {
  test("reports contributor translations when English text changes", () => {
    writeLocale("en_US", "messages/demo.json", {
      message: {
        author: leaf("Old text {item}", { tokens: { item: "item" } }),
        unattributed: leaf("Old unattributed", {}),
        machine: leaf("Old machine", {}),
        upstream: leaf("Old upstream", {}),
        unchanged: leaf("Same {item}", { tokens: { item: "item" } }),
      },
    });
    writeLocale("nl_NL", "messages/demo.json", {
      message: {
        author: {
          rawString: "Oude tekst {item}",
          tokens: { item: "item" },
          method: { author: "Alice" },
        },
        unattributed: leaf("Oude tekst zonder auteur"),
        machine: leaf("Oude machine", { method: "machine" }),
        upstream: leaf("Oude upstream", { method: "upstream" }),
        unchanged: leaf("Zelfde {item}", {
          tokens: { item: "item" },
          method: { author: "Bob" },
        }),
      },
    });
    const base = commit("base");

    writeLocale("en_US", "messages/demo.json", {
      message: {
        author: leaf("New text {item}", { tokens: { item: "item" } }),
        unattributed: leaf("New unattributed", {}),
        machine: leaf("New machine", {}),
        upstream: leaf("New upstream", {}),
        unchanged: leaf("{same}", { tokens: { same: "Same item" } }),
      },
    });
    const head = commit("changed");

    const { report, markdown } = runStale(base, head);

    expect(report.count).toBe(2);
    expect(report.entries).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          locale: "nl_NL",
          file: "messages/demo.json",
          path: "message.author",
          kind: "text",
          author: "Alice",
          before: "Old text item",
          after: "New text item",
          translation: "Oude tekst item",
        }),
        expect.objectContaining({
          locale: "nl_NL",
          path: "message.unattributed",
          author: "unattributed",
          translation: "Oude tekst zonder auteur",
        }),
      ])
    );
    expect(report.entries.map((entry) => entry["path"]).sort()).toEqual([
      "message.author",
      "message.unattributed",
    ]);
    expect(markdown).toContain("message.author");
    expect(markdown).toContain("author: Alice");
    expect(markdown).not.toContain("message.machine");
    expect(markdown).not.toContain("message.upstream");
    expect(markdown).not.toContain("message.unchanged");
  });

  test("reports contributor translated named arrays when English arrays change", () => {
    writeLocale("en_US", "operators/demo.json", {
      operator: {
        nicknames: {
          order: ["a"],
          entries: { a: leaf("A") },
        },
        machine: {
          order: ["m"],
          entries: { m: leaf("M") },
        },
      },
    });
    writeLocale("nl_NL", "operators/demo.json", {
      operator: {
        nicknames: {
          order: ["x"],
          entries: {
            x: leaf("X", { method: { author: "Carol" } }),
          },
        },
        machine: {
          order: ["m"],
          entries: {
            m: leaf("M", { method: "machine" }),
          },
        },
      },
    });
    const base = commit("base");

    writeLocale("en_US", "operators/demo.json", {
      operator: {
        nicknames: {
          order: ["a", "b"],
          entries: { a: leaf("A"), b: leaf("B") },
        },
        machine: {
          order: ["m", "n"],
          entries: { m: leaf("M"), n: leaf("N") },
        },
      },
    });
    const head = commit("changed");

    const { report, markdown } = runStale(base, head);

    expect(report.count).toBe(1);
    expect(report.entries[0]).toMatchObject({
      locale: "nl_NL",
      file: "operators/demo.json",
      path: "operator.nicknames",
      kind: "array",
      author: "Carol",
      before: ["A"],
      after: ["A", "B"],
      translation: ["X"],
    });
    expect(markdown).toContain("operator.nicknames");
    expect(markdown).not.toContain("operator.machine");
  });

  test("skips added or removed English leaves and missing base revisions", () => {
    writeLocale("en_US", "ui/demo.json", {
      ui: { kept: leaf("Kept") },
    });
    const base = commit("base");

    writeLocale("en_US", "ui/demo.json", {
      ui: { kept: leaf("Kept"), added: leaf("Added") },
    });
    const head = commit("added");

    const { report } = runStale(base, head);
    expect(report.count).toBe(0);

    const zero = runStale("0".repeat(40), head);
    expect(zero.report.count).toBe(0);
  });
});
