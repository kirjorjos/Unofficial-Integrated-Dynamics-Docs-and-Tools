#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  diffEnglishTrees,
  nodeAtPath,
  staleTranslation,
} from "./i18n/stale.mjs";

const args = process.argv.slice(2);

const getArg = (name, fallback) => {
  const prefix = `--${name}=`;
  const match = args.find((arg) => arg.startsWith(prefix));
  return match === undefined ? fallback : match.slice(prefix.length);
};

const rootArg = getArg("root", "");
const root =
  rootArg === ""
    ? path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
    : path.resolve(rootArg);
const base = getArg("base", "");
const head = getArg("head", "HEAD");
const reportPath = getArg("report", "");
const markdownPath = getArg("markdown", "");

const git = (gitArgs, allowFailure = false) => {
  try {
    return execFileSync("git", gitArgs, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
      maxBuffer: 64 * 1024 * 1024,
    });
  } catch (error) {
    if (allowFailure) return null;
    throw error;
  }
};

const readJsonAt = (revision, file, cache) => {
  const key = `${revision}:${file}`;
  if (cache.has(key)) return cache.get(key);

  const content = git(["show", `${revision}:${file}`], true);
  const parsed = content === null ? null : JSON.parse(content);
  cache.set(key, parsed);
  return parsed;
};

const code = (value) =>
  `\`${String(value).replaceAll("`", "\\`").replaceAll("\n", "\\n")}\``;

const renderMarkdown = (report) => {
  const lines = [
    `Found ${report.count} contributor translation(s) whose English source changed between \`${report.base.slice(0, 7)}\` and \`${report.head.slice(0, 7)}\`.`,
    "",
    "Please review the current translation against the updated English source. Existing translations are not overwritten by machine translation.",
    "",
  ];

  const shown = report.entries.slice(0, 100);

  for (const entry of shown) {
    lines.push(
      `- **${entry.locale}** — \`${entry.file}\` → \`${entry.path}\` (author: ${entry.author})`
    );
    if (entry.kind === "array") {
      lines.push(`  - English was: ${code(JSON.stringify(entry.before))}`);
      lines.push(`  - English now: ${code(JSON.stringify(entry.after))}`);
      lines.push(
        `  - Current translated array: ${code(JSON.stringify(entry.translation))}`
      );
    } else {
      lines.push(`  - English was: ${code(entry.before)}`);
      lines.push(`  - English now: ${code(entry.after)}`);
      lines.push(`  - Current translation: ${code(entry.translation)}`);
    }
  }

  if (report.count > shown.length) {
    lines.push("", `…and ${report.count - shown.length} more case(s).`);
  }

  return `${lines.join("\n")}\n`;
};

const writeOutput = (file, content) => {
  if (file === "") return;
  mkdirSync(path.dirname(file), { recursive: true });
  writeFileSync(file, content, "utf8");
};

const main = () => {
  if (base === "" || /^0+$/.test(base)) {
    console.log("i18n stale: no base revision to compare, skipping");
    writeOutput(
      reportPath,
      `${JSON.stringify({ base, head, count: 0, entries: [] }, null, 2)}\n`
    );
    writeOutput(markdownPath, "");
    return 0;
  }

  if (git(["rev-parse", "--verify", `${base}^{commit}`], true) === null) {
    console.error(`i18n stale: base revision not found: ${base}`);
    return 1;
  }

  if (git(["rev-parse", "--verify", `${head}^{commit}`], true) === null) {
    console.error(`i18n stale: head revision not found: ${head}`);
    return 1;
  }

  const changedEnglishFiles = (
    git(["diff", "--name-only", base, head, "--", "src/lib/i18n/lang/en_US"]) ??
    ""
  )
    .split("\n")
    .map((line) => line.trim())
    .filter(
      (file) =>
        file !== "" && file.endsWith(".json") && !file.endsWith("/meta.json")
    );

  const locales = (
    git(["ls-tree", "-d", "--name-only", `${head}:src/lib/i18n/lang`]) ?? ""
  )
    .split("\n")
    .map((line) => path.posix.basename(line.trim()))
    .filter((locale) => locale !== "" && locale !== "en_US")
    .sort();

  const cache = new Map();
  const entries = [];

  for (const englishFile of changedEnglishFiles) {
    const relative = englishFile.slice("src/lib/i18n/lang/en_US/".length);
    const beforeContent = git(["show", `${base}:${englishFile}`], true);
    const afterContent = git(["show", `${head}:${englishFile}`], true);

    if (beforeContent === null || afterContent === null) continue;

    const changes = diffEnglishTrees(
      JSON.parse(beforeContent),
      JSON.parse(afterContent)
    );

    if (changes.length === 0) continue;

    for (const locale of locales) {
      const targetFile = `src/lib/i18n/lang/${locale}/${relative}`;
      const targetTree = readJsonAt(head, targetFile, cache);
      if (targetTree === null) continue;

      for (const change of changes) {
        const target = nodeAtPath(targetTree, change.path);
        const stale = staleTranslation(target, change);
        if (stale === null) continue;

        entries.push({
          locale,
          file: relative,
          path: change.path.join("."),
          kind: change.kind,
          author: stale.author,
          before: change.before,
          after: change.after,
          translation: stale.translation,
        });
      }
    }
  }

  const report = { base, head, count: entries.length, entries };
  writeOutput(reportPath, `${JSON.stringify(report, null, 2)}\n`);
  writeOutput(markdownPath, renderMarkdown(report));

  console.log(
    `i18n stale: ${entries.length} contributor translation(s) affected by English changes`
  );
  return 0;
};

process.exitCode = main();
