#!/usr/bin/env node
import { readdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { migrateLocaleTree } from "./i18n/leaf.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const langDir = path.join(root, "src/lib/i18n/lang");
const reference = process.env.I18N_REFERENCE_LOCALE || "en_US";
const write = process.argv.includes("--write");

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

const main = async () => {
  let locales;

  try {
    locales = (await readdir(langDir, { withFileTypes: true }))
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch (error) {
    if (error.code === "ENOENT") {
      console.error(`i18n migrate-tokens: no locale folder at ${langDir}`);
      return 1;
    }
    throw error;
  }

  let changedFiles = 0;

  for (const locale of locales) {
    const files = await listFiles(path.join(langDir, locale));

    for (const relative of files) {
      if (relative === "meta.json") continue;

      const file = path.join(langDir, locale, relative);
      const before = JSON.parse(await readFile(file, "utf8"));
      const after = migrateLocaleTree(before, locale === reference);

      if (JSON.stringify(after) === JSON.stringify(before)) continue;

      changedFiles += 1;
      console.log(`${locale}/${relative}`);
      if (write) {
        await writeFile(file, `${JSON.stringify(after, null, 2)}\n`, "utf8");
      }
    }
  }

  console.log(
    `i18n migrate-tokens: ${changedFiles} file(s) ${write ? "written" : "would change (pass --write)"}`
  );
  return 0;
};

process.exitCode = await main();
