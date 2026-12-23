#!/usr/bin/env node

import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import {
  isOpaqueLeafPath,
  isPureTokenMask,
  isTokenLeaf,
  maskFromLeaf,
  maskToTokenLeaf,
  resolveTokenLeaf,
} from "./i18n/leaf.mjs";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const langDir = path.join(root, "src/lib/i18n/lang");
const reference = "en_US";

const args = process.argv.slice(2);
const getArg = (name, fallback) => {
  const prefix = `--${name}=`;
  const match = args.find((arg) => arg.startsWith(prefix));
  return match === undefined ? fallback : match.slice(prefix.length);
};

const hasFlag = (name) => args.includes(`--${name}`);
const reposDir = getArg("repos", "");
const write = hasFlag("write");
const reportPath = getArg("report", "");

if (reposDir === "") {
  console.error(
    "i18n upstream: pass --repos=<directory with CyclopsMC clones>"
  );
  process.exit(1);
}

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

const listJson = async (directory, prefix = "") => {
  const files = [];

  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;

    if (entry.isDirectory()) {
      files.push(
        ...(await listJson(path.join(directory, entry.name), relative))
      );
      continue;
    }

    if (entry.name.endsWith(".json")) files.push(relative);
  }

  return files.sort();
};

const flatten = (node, at = [], out = []) => {
  for (const [key, value] of Object.entries(node)) {
    if (isPlainObject(value)) {
      flatten(value, [...at, key], out);
    } else {
      out.push({ path: [...at, key], value });
    }
  }

  return out;
};

const folderFor = (code) =>
  code
    .toLowerCase()
    .replace(/_([a-z]{2})$/, (_, region) => `_${region.toUpperCase()}`);

const placeholders = (value) => {
  const found = [];
  const re = /\{\{|\}\}|\{([A-Za-z0-9_.#-]+)\}|%(\d+\$)?s/g;
  let match;

  while ((match = re.exec(value)) !== null) {
    found.push(match[0].replace(/\s+/g, ""));
  }

  return found;
};

const samePlaceholders = (left, right) => {
  const a = placeholders(left);
  const b = placeholders(right);
  if (a.length !== b.length) return false;
  return a.every((token, index) => token === b[index]);
};

const findLangDirs = async (directory) => {
  const dirs = [];

  const walk = async (current) => {
    for (const entry of await readdir(current, { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (entry.name === ".git" || entry.name === "node_modules") continue;
        await walk(path.join(current, entry.name));
      } else if (entry.name.toLowerCase() === "en_us.json") {
        dirs.push(path.dirname(path.join(current, entry.name)));
      }
    }
  };

  await walk(directory);
  return dirs.sort();
};

const buildIndex = async (dirs) => {
  const index = new Map();
  let englishValues = 0;

  for (const dir of dirs) {
    const english = await readJson(path.join(dir, "en_us.json"));
    const files = new Map();

    for (const name of await readdir(dir)) {
      const match = /^([a-zA-Z]{2,3}_[a-zA-Z]{2,4})\.json$/.exec(name);
      if (match !== null && match[1].toLowerCase() !== "en_us") {
        files.set(folderFor(match[1]), path.join(dir, name));
      }
    }

    for (const entry of flatten(english)) {
      if (typeof entry.value !== "string") continue;
      englishValues += 1;

      for (const [locale, file] of files) {
        const tree = await readJson(file);
        let cursor = tree;

        for (const key of entry.path) {
          cursor = isPlainObject(cursor) ? cursor[key] : undefined;
          if (cursor === undefined) break;
        }

        if (typeof cursor !== "string" || cursor.trim() === "") continue;
        if (cursor === entry.value) continue;

        if (!index.has(entry.value)) index.set(entry.value, new Map());
        const perLocale = index.get(entry.value);
        const values = perLocale.get(locale) ?? new Set();
        values.add(cursor);
        perLocale.set(locale, values);
      }
    }
  }

  return { index, englishValues };
};

const main = async () => {
  if (!existsSync(reposDir)) {
    console.error(`i18n upstream: no directory at ${reposDir}`);
    return 1;
  }

  const dirs = await findLangDirs(reposDir);
  const { index, englishValues } = await buildIndex(dirs);

  console.log(
    `i18n upstream: ${dirs.length} lang dirs, ${englishValues} English values, ${index.size} used by this project`
  );

  const locales = (await readdir(langDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory() && entry.name !== reference)
    .map((entry) => entry.name)
    .sort();

  const report = { reposDir, locales: {}, total: 0 };

  for (const locale of locales) {
    const files = await listJson(path.join(langDir, locale));
    const filled = [];
    const skipped = { ambiguous: 0, placeholders: 0, absent: 0 };

    for (const relative of files) {
      if (relative === "meta.json") continue;

      const englishFile = path.join(langDir, reference, relative);
      if (!existsSync(englishFile)) continue;

      const english = await readJson(englishFile);
      const target = await readJson(path.join(langDir, locale, relative));
      let fileFilled = 0;

      const visit = (node, englishNode, trail) => {
        for (const key of Object.keys(node)) {
          const value = node[key];
          const englishValue = isPlainObject(englishNode)
            ? englishNode[key]
            : undefined;

          if (Array.isArray(value)) continue;

          if (isPlainObject(value)) {
            if (Object.hasOwn(value, "translation") || isTokenLeaf(value)) {
              continue;
            }
            visit(value, englishValue, [...trail, key]);
            continue;
          }

          if (value !== null) continue;
          const leafPath = [...trail, key];
          if (isOpaqueLeafPath(leafPath)) continue;
          if (
            isTokenLeaf(englishValue) &&
            isPureTokenMask(maskFromLeaf(englishValue))
          ) {
            continue;
          }
          const englishText = isTokenLeaf(englishValue)
            ? resolveTokenLeaf(englishValue)
            : englishValue;
          if (typeof englishText !== "string") continue;

          const candidates = index.get(englishText)?.get(locale);

          if (candidates === undefined || candidates.size === 0) continue;

          if (candidates.size > 1) {
            skipped.ambiguous += 1;
            continue;
          }

          const [translation] = candidates;

          if (!samePlaceholders(englishText, translation)) {
            skipped.placeholders += 1;
            continue;
          }

          node[key] = {
            ...maskToTokenLeaf(translation, {
              opaque: isOpaqueLeafPath(leafPath),
            }),
            method: "upstream",
          };
          fileFilled += 1;
          filled.push({
            file: relative,
            path: [...trail, key].join("."),
            source: englishText,
            translation,
          });
        }
      };

      visit(target, english, []);

      if (write && fileFilled > 0) {
        await writeFile(
          path.join(langDir, locale, relative),
          `${JSON.stringify(target, null, 2)}\n`,
          "utf8"
        );
      }
    }

    report.locales[locale] = {
      filled: filled.length,
      skipped,
      samples: filled.slice(0, 5),
    };
    report.total += filled.length;

    console.log(
      `${locale}: ${filled.length} filled` +
        `${skipped.ambiguous > 0 ? `, ${skipped.ambiguous} ambiguous` : ""}` +
        `${skipped.placeholders > 0 ? `, ${skipped.placeholders} placeholder mismatch` : ""}`
    );
  }

  console.log(
    `i18n upstream: ${report.total} string(s) ${write ? "written" : "previewed"}`
  );

  if (reportPath !== "") {
    await writeFile(reportPath, `${JSON.stringify(report, null, 2)}\n`, "utf8");
  }

  if (!write) {
    console.log("i18n upstream: dry run (pass --write to modify locale files)");
  }

  return 0;
};

process.exitCode = await main();
