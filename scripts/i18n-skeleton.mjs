#!/usr/bin/env node

import { existsSync } from "node:fs";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const langDir = path.join(root, "src/lib/i18n/lang");
const REFERENCE = "en_US";
const DEFAULT_SCOPE = ["ui", "docs"];
const checkOnly = process.argv.includes("--check");
const everyTree = process.argv.includes("--all");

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

    if (entry.name.endsWith(".json")) {
      files.push(relative);
    }
  }

  return files.sort();
};

const isLeafObject = (value) =>
  isPlainObject(value) &&
  (typeof value["rawString"] === "string" ||
    typeof value["translation"] === "string");

const isNamedArray = (value) =>
  isPlainObject(value) &&
  Array.isArray(value["order"]) &&
  isPlainObject(value["entries"]);

const mergeSkeleton = (reference, candidate) => {
  const merged = {};

  for (const key of Object.keys(reference)) {
    const referenceValue = reference[key];
    const candidateValue =
      isPlainObject(candidate) && Object.hasOwn(candidate, key)
        ? candidate[key]
        : undefined;

    if (isNamedArray(referenceValue)) {
      merged[key] = isNamedArray(candidateValue)
        ? candidateValue
        : mergeSkeleton(referenceValue, {});
      continue;
    }

    if (isPlainObject(referenceValue) && !isLeafObject(referenceValue)) {
      merged[key] = mergeSkeleton(
        referenceValue,
        isPlainObject(candidateValue) ? candidateValue : {}
      );
      continue;
    }

    if (Array.isArray(referenceValue)) {
      merged[key] = Array.isArray(candidateValue)
        ? candidateValue
        : referenceValue;
      continue;
    }

    merged[key] = candidateValue === undefined ? null : candidateValue;
  }

  if (isPlainObject(candidate)) {
    for (const key of Object.keys(candidate)) {
      if (!(key in merged)) merged[key] = candidate[key];
    }
  }

  return merged;
};

const countMissing = (reference, candidate) => {
  let missing = 0;

  const walk = (referenceNode, candidateNode) => {
    for (const key of Object.keys(referenceNode)) {
      const referenceValue = referenceNode[key];
      const candidateValue =
        isPlainObject(candidateNode) && Object.hasOwn(candidateNode, key)
          ? candidateNode[key]
          : undefined;

      if (isNamedArray(referenceValue)) {
        if (!isNamedArray(candidateValue)) missing += 1;
        continue;
      }

      if (isPlainObject(referenceValue) && !isLeafObject(referenceValue)) {
        walk(
          referenceValue,
          isPlainObject(candidateValue) ? candidateValue : {}
        );
        continue;
      }

      if (candidateValue === undefined) missing += 1;
    }
  };

  walk(reference, candidate);
  return missing;
};

const isTranslatedString = (value) =>
  isPlainObject(value) &&
  (typeof value["translation"] === "string" ||
    typeof value["rawString"] === "string") &&
  Object.hasOwn(value, "method");

const countLeaves = (node) => {
  let total = 0;
  let translated = 0;

  const walk = (value) => {
    if (isLeafObject(value)) {
      total += 1;
      if (isTranslatedString(value)) translated += 1;
      return;
    }

    if (isPlainObject(value)) {
      for (const child of Object.values(value)) walk(child);
      return;
    }

    total += 1;
    if (value !== null) translated += 1;
  };

  walk(node);
  return { total, translated };
};

const main = async () => {
  if (!existsSync(langDir)) {
    console.error(`i18n skeleton: no locale directory at ${langDir}`);
    return 1;
  }

  const locales = (await readdir(langDir, { withFileTypes: true }))
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .filter((name) => name !== REFERENCE)
    .sort();

  const scopes = everyTree
    ? (await readdir(path.join(langDir, REFERENCE), { withFileTypes: true }))
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name)
        .sort()
    : DEFAULT_SCOPE;

  const referenceFiles = (
    await Promise.all(
      scopes.map(async (scope) => {
        const directory = path.join(langDir, REFERENCE, scope);
        if (!existsSync(directory)) return [];
        const files = await listFiles(directory);
        return files.map((file) => `${scope}/${file}`);
      })
    )
  ).flat();

  if (referenceFiles.length === 0) {
    console.error("i18n skeleton: reference locale has no curated files");
    return 1;
  }

  let behind = 0;

  for (const locale of locales) {
    const rows = [];

    for (const relative of referenceFiles) {
      const reference = await readJson(path.join(langDir, REFERENCE, relative));
      const target = path.join(langDir, locale, relative);
      const candidate = existsSync(target) ? await readJson(target) : {};
      const merged = mergeSkeleton(reference, candidate);
      const referenceCounts = countLeaves(reference);
      const counts = countLeaves(merged);

      rows.push({
        relative,
        missing: countMissing(reference, candidate),
        total: referenceCounts.total,
        translated: counts.translated,
        changed: JSON.stringify(merged) !== JSON.stringify(candidate),
      });

      if (!checkOnly && rows.at(-1).changed) {
        await mkdir(path.dirname(target), { recursive: true });
        await writeFile(target, `${JSON.stringify(merged, null, 2)}\n`, "utf8");
      }
    }

    const total = rows.reduce((sum, row) => sum + row.total, 0);
    const translated = rows.reduce((sum, row) => sum + row.translated, 0);
    const missing = rows.reduce((sum, row) => sum + row.missing, 0);
    const nulls = total - translated;
    behind += missing;

    const percent = total === 0 ? 100 : Math.round((translated / total) * 100);
    console.log(
      `${locale}: ${translated}/${total} (${percent}%) translated, ` +
        `${nulls} null, ${missing} missing` +
        `${checkOnly ? "" : " — skeleton written"}`
    );
  }

  if (checkOnly) {
    if (behind > 0) {
      console.error(
        `i18n skeleton: ${behind} key(s) missing from locale files; run \`npm run i18n:skeleton\``
      );
      return 1;
    }

    console.log("i18n skeleton: every locale mirrors the reference keys");
  }

  return 0;
};

process.exitCode = await main();
