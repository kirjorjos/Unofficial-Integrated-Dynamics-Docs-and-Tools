#!/usr/bin/env node

import { existsSync } from "node:fs";
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import {
  identifiersIntact,
  restoreIdentifiers,
  stripIdentifierTokens,
} from "./i18n/identifiers.mjs";
import {
  buildAliasArray,
  hasTranslatableAliases,
  isAliasArrayKey,
  isNamedArray,
  validateArrayResult,
} from "./i18n/aliases.mjs";
import {
  isPureTokenMask,
  isTokenLeaf,
  maskFromLeaf,
  maskToTokenLeaf,
  resolveTokenLeaf,
} from "./i18n/leaf.mjs";
import { LOCALES } from "./i18n/locales.mjs";
import { newlineIntact } from "./i18n/markup.mjs";
import { loadState } from "./i18n/state.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);

const getArg = (name, fallback) => {
  const prefix = `--${name}=`;
  const match = args.find((arg) => arg.startsWith(prefix));
  return match === undefined ? fallback : match.slice(prefix.length);
};

const hasFlag = (name) => args.includes(`--${name}`);

const reference = "en_US";
const scope = ["ui", "docs", "operators", "aspects", "messages"];
const langDir = path.resolve(root, getArg("lang-dir", "src/lib/i18n/lang"));
const engineName = getArg("engine", process.env.MT_ENGINE ?? "gemini");
const stateFile = path.resolve(
  root,
  getArg("state", "scripts/i18n/mt-state.json")
);
const write = hasFlag("write");
const limit = Number.parseInt(getArg("limit", "0"), 10);
const batchSize = Number.parseInt(getArg("batch", "40"), 10);

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

const readJson = async (file) => JSON.parse(await readFile(file, "utf8"));

const listFiles = async (directory, prefix = "") => {
  const files = [];

  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;

    if (entry.isDirectory()) {
      files.push(
        ...(await listFiles(path.join(directory, entry.name), relative))
      );
      continue;
    }

    if (entry.name.endsWith(".json")) files.push(relative);
  }

  return files.sort();
};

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

const translatable = (value) =>
  typeof value === "string" &&
  value.trim() !== "" &&
  /\p{L}/u.test(value) &&
  !/^[\d\s\p{P}]+$/u.test(value);

const tokensFromMask = (mask) =>
  Object.fromEntries(
    [...mask.tokens.entries()].map(([token, original]) => [
      token.slice(1, -1),
      original,
    ])
  );

const resolveReferenceLeaf = (leaf) => {
  if (isTokenLeaf(leaf)) return resolveTokenLeaf(leaf);
  return typeof leaf === "string" ? leaf : "";
};

const allEntriesUntranslated = (targetValue, order) => {
  const targetEntries =
    isPlainObject(targetValue) && isPlainObject(targetValue.entries)
      ? targetValue.entries
      : {};

  return (
    order.every(
      (id) => targetEntries[id] === null || targetEntries[id] === undefined
    ) &&
    Object.values(targetEntries).every(
      (value) => value === null || value === undefined
    )
  );
};

const collect = (referenceNode, targetNode, at = []) => {
  const entries = [];

  for (const key of Object.keys(referenceNode)) {
    const referenceValue = referenceNode[key];
    const targetValue =
      isPlainObject(targetNode) && Object.hasOwn(targetNode, key)
        ? targetNode[key]
        : undefined;
    const untranslated = targetValue === null || targetValue === undefined;

    if (isNamedArray(referenceValue) && isAliasArrayKey(key)) {
      if (allEntriesUntranslated(targetValue, referenceValue.order)) {
        const sourceValues = referenceValue.order.map((id) =>
          resolveReferenceLeaf(referenceValue.entries[id])
        );

        if (hasTranslatableAliases(key, sourceValues)) {
          let fallbackDisplay = null;

          if (key === "nicknames" && at[0] === "aspect") {
            const targetDisplay = isPlainObject(targetNode)
              ? targetNode.displayName
              : undefined;
            const displayLeaf = isTokenLeaf(targetDisplay)
              ? targetDisplay
              : isTokenLeaf(referenceNode.displayName)
                ? referenceNode.displayName
                : null;

            if (displayLeaf !== null) {
              fallbackDisplay = resolveTokenLeaf(displayLeaf);
            }
          }

          entries.push({
            kind: "array",
            arrayKind: key,
            path: [...at, key],
            source: JSON.stringify(sourceValues),
            sourceValues,
            orderIds: [...referenceValue.order],
            displayPath: [...at, "displayName"].join("."),
            fallbackDisplay,
          });
        }
      }
      continue;
    }

    if (isTokenLeaf(referenceValue)) {
      if (untranslated) {
        const source = resolveTokenLeaf(referenceValue);
        const mask = maskFromLeaf(referenceValue);
        if (translatable(source) && !isPureTokenMask(mask)) {
          entries.push({
            path: [...at, key],
            source,
            mask,
          });
        }
      }
      continue;
    }

    if (isPlainObject(referenceValue)) {
      entries.push(
        ...collect(
          referenceValue,
          isPlainObject(targetValue) ? targetValue : {},
          [...at, key]
        )
      );
      continue;
    }

    if (untranslated && translatable(referenceValue)) {
      const mask = maskFromLeaf(referenceValue);
      if (!isPureTokenMask(mask)) {
        entries.push({
          path: [...at, key],
          source: referenceValue,
          mask,
        });
      }
    }
  }

  return entries;
};

const setAt = (node, at, value) => {
  let cursor = node;
  for (const key of at.slice(0, -1)) {
    cursor = cursor[key];
  }
  cursor[at.at(-1)] = value;
};

const loadEngines = async () => {
  const directory = path.join(root, "scripts/i18n/engines");
  const engines = new Map();

  if (!existsSync(directory)) {
    throw new Error(
      `no engines directory at ${path.relative(root, directory)} ` +
        "(this branch predates the translation framework)"
    );
  }

  for (const entry of (await readdir(directory)).sort()) {
    if (!entry.endsWith(".mjs")) continue;

    const module = await import(
      pathToFileURL(path.join(directory, entry)).href
    );

    if (typeof module.translate !== "function") {
      throw new Error(`${entry} does not export translate()`);
    }

    engines.set(module.name ?? entry.slice(0, -".mjs".length), module);
  }

  return engines;
};

const translateEntries = async (entries, locale, translateBatch) => {
  const results = new Map();
  let rejected = 0;

  for (let start = 0; start < entries.length; start += batchSize) {
    const batch = entries.slice(start, start + batchSize);

    let translated;
    try {
      translated = await translateBatch(
        batch.map((entry) =>
          entry.kind === "array" ? entry.source : entry.mask.text
        ),
        locale
      );
    } catch (error) {
      if (error.exhausted === true) throw error;

      console.error(
        `  batch failed (${batch.length} strings): ${error.message}`
      );
      rejected += batch.length;
      continue;
    }

    batch.forEach((entry, index) => {
      const maskedValue = translated?.[index];
      if (typeof maskedValue !== "string" || maskedValue.trim() === "") {
        rejected += 1;
        return;
      }
      if (entry.kind === "array") {
        let parsed;
        try {
          parsed = JSON.parse(maskedValue);
        } catch {
          rejected += 1;
          return;
        }
        if (entry.arrayKind === "stringDisplayNames" && Array.isArray(parsed)) {
          parsed = [
            ...new Set(
              parsed.map((value) =>
                typeof value === "string" ? value.toLowerCase() : value
              )
            ),
          ];
        }
        const check = validateArrayResult(
          entry.arrayKind,
          entry.sourceValues,
          parsed
        );
        if (!check.ok) {
          rejected += 1;
          return;
        }
        if (entry.fallbackDisplay !== null) {
          const displayResult = results.get(entry.displayPath);
          const required = isTokenLeaf(displayResult)
            ? resolveTokenLeaf(displayResult)
            : entry.fallbackDisplay;
          if (!parsed.includes(required)) {
            rejected += 1;
            return;
          }
        }
        results.set(entry.path.join("."), { array: parsed });
        return;
      }
      if (!identifiersIntact(maskedValue, entry.mask)) {
        rejected += 1;
        return;
      }
      if (!newlineIntact(entry.mask.text, maskedValue)) {
        rejected += 1;
        return;
      }
      if (
        !samePlaceholders(
          stripIdentifierTokens(entry.mask.text, entry.mask),
          stripIdentifierTokens(maskedValue, entry.mask)
        )
      ) {
        rejected += 1;
        return;
      }
      results.set(entry.path.join("."), {
        rawString: maskedValue,
        tokens: tokensFromMask(entry.mask),
      });
    });
  }

  return { results, rejected };
};

const main = async () => {
  let engines;

  try {
    engines = await loadEngines();
  } catch (error) {
    console.error(`i18n translate: ${error.message}`);
    return 1;
  }

  const engine = engines.get(engineName);

  if (engine === undefined) {
    console.error(
      `i18n translate: unknown engine "${engineName}" ` +
        `(${[...engines.keys()].join(", ")})`
    );
    return 1;
  }

  if (typeof engine.preflight === "function") {
    try {
      await engine.preflight();
    } catch (error) {
      console.error(`i18n translate: ${error.message}`);
      return 1;
    }
  }

  const missing = (engine.env ?? []).filter(
    (name) => (process.env[name] ?? "") === ""
  );
  if (missing.length > 0) {
    console.error(
      `i18n translate: missing ${missing.join(", ")} for ${engineName}`
    );
    return 1;
  }

  if (!write) {
    console.log(
      "i18n translate: dry run (pass --write to modify locale files)"
    );
  }

  const requested = getArg("locale", "");
  const locales = hasFlag("all")
    ? Object.keys(LOCALES)
    : requested === ""
      ? []
      : [requested];

  if (locales.length === 0) {
    console.error("i18n translate: pass --locale=de_DE or --all");
    return 1;
  }

  const state = await loadState(stateFile);
  const context = {
    arg: getArg,
    state: state.scope(engineName),
    log: console,
  };
  const translateBatch = (texts, locale) =>
    engine.translate(texts, locale, context);

  const referenceFiles = (
    await Promise.all(
      scope.map(async (directory) => {
        const absolute = path.join(langDir, reference, directory);
        if (!existsSync(absolute)) return [];
        return (await listFiles(absolute)).map(
          (file) => `${directory}/${file}`
        );
      })
    )
  ).flat();

  let written = 0;
  let failed = 0;

  try {
    for (const locale of locales) {
      if (LOCALES[locale] === undefined) {
        console.error(`i18n translate: unknown locale ${locale}`);
        failed += 1;
        continue;
      }

      if (engine.supports?.(locale) === false) {
        console.warn(
          `  ${locale}: ${engineName} has no language code, skipped`
        );
        continue;
      }

      let localeWritten = 0;
      let localeFailed = 0;
      let remaining = limit > 0 ? limit : Number.POSITIVE_INFINITY;

      for (const relative of referenceFiles) {
        if (remaining <= 0) break;

        const targetFile = path.join(langDir, locale, relative);
        if (!existsSync(targetFile)) {
          console.warn(
            `  ${locale}: missing skeleton ${relative}, run i18n:skeleton`
          );
          continue;
        }

        const referenceTree = await readJson(
          path.join(langDir, reference, relative)
        );
        const targetTree = await readJson(targetFile);
        const entries = collect(referenceTree, targetTree).slice(
          0,
          Math.max(0, remaining)
        );

        if (entries.length === 0) continue;

        const { results, rejected } = await translateEntries(
          entries,
          locale,
          translateBatch
        );
        remaining -= entries.length;
        localeFailed += rejected;

        for (const entry of entries) {
          const value = results.get(entry.path.join("."));
          if (value === undefined) continue;
          if (entry.kind === "array") {
            setAt(
              targetTree,
              entry.path,
              buildAliasArray(entry.orderIds, value.array, (text) => ({
                ...maskToTokenLeaf(text),
                method: "machine",
              }))
            );
          } else {
            setAt(targetTree, entry.path, {
              rawString: value.rawString,
              tokens: value.tokens,
              method: "machine",
            });
          }
          localeWritten += 1;
        }

        if (write && localeWritten > 0) {
          await writeFile(
            targetFile,
            `${JSON.stringify(targetTree, null, 2)}\n`,
            "utf8"
          );
        }

        if (!write) {
          for (const entry of entries.slice(0, 2)) {
            const value = results.get(entry.path.join("."));
            if (value === undefined) continue;
            console.log(`  ${relative} ${entry.path.join(".")}:`);
            console.log(`    ${entry.source}`);
            if (entry.kind === "array") {
              console.log(`    ${JSON.stringify(value.array)}`);
            } else {
              console.log(
                `    ${restoreIdentifiers(value.rawString, entry.mask)}`
              );
            }
          }
        }
      }

      written += localeWritten;
      failed += localeFailed;
      console.log(
        `${locale}: ${localeWritten} translated` +
          `${localeFailed > 0 ? `, ${localeFailed} rejected` : ""}` +
          `${write ? "" : " (dry run)"}`
      );
    }
  } catch (error) {
    if (write) await state.save();

    if (error.exhausted !== true) throw error;

    console.log(`i18n translate: ${error.message}`);
    console.log(
      "i18n translate: resume on the next run; filled strings are kept"
    );
    return 0;
  }

  if (write) await state.save();

  console.log(
    `i18n translate: ${written} string(s) ${write ? "written" : "previewed"}` +
      `${failed > 0 ? `, ${failed} rejected for placeholders or errors` : ""}`
  );

  if (write) {
    console.log(
      "i18n translate: run `npx prettier --write src/lib/i18n/lang` next"
    );
  }

  return 0;
};

process.exitCode = await main();
