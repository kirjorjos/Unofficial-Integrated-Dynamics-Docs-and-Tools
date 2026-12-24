#!/usr/bin/env node

import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { build } from "esbuild";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const langDir = path.join(root, "src/lib/i18n/lang");
const validatorPath = path.join(root, "src/lib/i18n/validate.ts");

const loadValidator = async () => {
  const result = await build({
    stdin: {
      contents:
        'export * from "./src/lib/i18n/resolve";\nexport * from "./src/lib/i18n/validate";\n',
      resolveDir: root,
      sourcefile: "i18n-check.ts",
      loader: "ts",
    },
    bundle: true,
    format: "esm",
    platform: "node",
    target: "node20",
    write: false,
    logLevel: "silent",
  });
  const code = result.outputFiles[0].text;
  return import(
    `data:text/javascript;base64,${Buffer.from(code).toString("base64")}`
  );
};

const readModules = async (directory, prefix = "") => {
  const modules = {};

  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;

    if (entry.isDirectory()) {
      Object.assign(
        modules,
        await readModules(path.join(directory, entry.name), relative)
      );
      continue;
    }

    if (!entry.name.endsWith(".json") || entry.name === "meta.json") {
      continue;
    }

    const file = path.join(directory, entry.name);

    try {
      modules[relative] = JSON.parse(await readFile(file, "utf8"));
    } catch (error) {
      throw new Error(`${relative}: ${error.message}`);
    }
  }

  return modules;
};

const main = async () => {
  const validator = await loadValidator();
  let folderEntries;

  try {
    folderEntries = await readdir(langDir, { withFileTypes: true });
  } catch (error) {
    if (error.code === "ENOENT") {
      console.log("i18n: no locale folder at src/lib/i18n/lang");
      return 0;
    }

    throw error;
  }

  const locales = folderEntries
    .filter((entry) => entry.isDirectory())
    .map((entry) => entry.name)
    .sort();

  if (locales.length === 0) {
    console.log("i18n: no locales");
    return 0;
  }

  const trees = new Map();
  const failures = [];

  for (const code of locales) {
    const directory = path.join(langDir, code);
    const metaFile = path.join(directory, "meta.json");
    let meta;

    try {
      meta = JSON.parse(await readFile(metaFile, "utf8"));
    } catch (error) {
      if (error.code === "ENOENT") {
        failures.push(`${code}: missing meta.json`);
        continue;
      }

      failures.push(`${code}: meta.json: ${error.message}`);
      continue;
    }

    for (const issue of validator.validateLocaleMeta(meta, code, locales)) {
      failures.push(`${code}: ${issue.path}: ${issue.message}`);
    }

    let tree;

    try {
      tree = validator.mergeLocaleModules(await readModules(directory));
    } catch (error) {
      failures.push(`${code}: ${error.message}`);
      continue;
    }

    trees.set(code, tree);

    const issues = validator.validateLocaleTree(tree, { locale: code });

    for (const issue of issues) {
      failures.push(`${code}: ${issue.path}: ${issue.message}`);
    }

    console.log(`${code}: ${validator.flattenScalars(tree).size} string(s)`);
  }

  const referenceCode = process.env.I18N_REFERENCE_LOCALE || "en_US";
  const reference = trees.get(referenceCode);

  if (reference === undefined) {
    failures.push(`${referenceCode}: reference locale is missing`);
  } else {
    for (const [code, tree] of trees) {
      if (code === referenceCode) {
        continue;
      }

      for (const issue of validator.validateLocaleTrees(reference, tree, {
        locale: code,
      })) {
        failures.push(`${code}: ${issue.path}: ${issue.message}`);
      }
    }
  }

  if (failures.length > 0) {
    for (const failure of failures) {
      console.error(failure);
    }

    console.error(`i18n: ${failures.length} issue(s)`);
    return 1;
  }

  console.log(`i18n: checked ${locales.length} locale(s)`);
  return 0;
};

process.exitCode = await main();
