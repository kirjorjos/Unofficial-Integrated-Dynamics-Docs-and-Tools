import { wrapTreeLeaves } from "./i18n/leaf.mjs";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import ts from "typescript";

const READERS_DIR = "src/lib/IntegratedDynamicsClasses/readers";
const LANG_DIR = "src/lib/i18n/lang/en_US/aspects";
const GENERATED_LOADER = "src/lib/i18n/aspects.generated.ts";
const GOLDEN_SNAPSHOT =
  "src/lib/tests/i18n/fixtures/aspect-strings.golden.json";

const LOCALIZED_FIELDS = [
  "displayName",
  "fullDisplayName",
  "nicknames",
  "tooltipInfo",
  "settingsInfo",
];
const BASE_LOCALIZED_FIELDS = ["settingsInfo"];

const dryRun = process.argv.includes("--dry-run");

const fail = (message) => {
  console.error(`i18n-extract-aspects: ${message}`);
  process.exit(1);
};

const unwrap = (node) => {
  let current = node;
  while (
    current &&
    (ts.isAsExpression(current) || ts.isParenthesizedExpression(current))
  ) {
    current = current.expression;
  }
  return current;
};

const parseSource = (fullPath) => {
  const source = readFileSync(fullPath, "utf8");
  const sourceFile = ts.createSourceFile(
    fullPath,
    source,
    ts.ScriptTarget.ES2022,
    true,
    ts.ScriptKind.TS
  );
  const classes = [];
  sourceFile.forEachChild((node) => {
    if (ts.isClassDeclaration(node) && node.name) classes.push(node);
  });

  return { fullPath, source, sourceFile, classes };
};

const staticFields = (classNode) => {
  const fields = new Map();

  for (const member of classNode.members) {
    if (!ts.isPropertyDeclaration(member)) continue;
    if (!ts.isIdentifier(member.name)) continue;
    if (
      !member.modifiers?.some((m) => m.kind === ts.SyntaxKind.StaticKeyword)
    ) {
      continue;
    }
    if (!member.initializer) continue;
    fields.set(member.name.text, member);
  }

  return fields;
};

const readString = (node, context) => {
  const value = unwrap(node);
  if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
    return value.text;
  }
  fail(`${context}: expected a string literal`);
};

const readStringArray = (node, context) => {
  const value = unwrap(node);
  if (!ts.isArrayLiteralExpression(value)) {
    fail(`${context}: expected an array literal`);
  }
  return value.elements.map((element, index) =>
    readString(element, `${context}[${index}]`)
  );
};

const readPropertyName = (name, context) => {
  if (ts.isIdentifier(name) || ts.isStringLiteral(name)) return name.text;
  fail(`${context}: expected an identifier or string property name`);
};

const readObjectLiteral = (node, context) => {
  const value = unwrap(node);
  if (!ts.isObjectLiteralExpression(value)) {
    fail(`${context}: expected an object literal`);
  }
  return value;
};

const readObjectKeys = (node, context) => {
  const value = readObjectLiteral(node, context);
  return value.properties.map((property) => {
    if (!ts.isPropertyAssignment(property)) {
      fail(`${context}: expected property assignments`);
    }
    return readPropertyName(property.name, context);
  });
};

const SETTINGS_INFO_FIELDS = new Set(["displayName", "description"]);

const readSettingsInfo = (node, context) => {
  const value = readObjectLiteral(node, context);
  const info = {};

  for (const property of value.properties) {
    if (!ts.isPropertyAssignment(property)) {
      fail(`${context}: expected property assignments`);
    }

    const key = readPropertyName(property.name, context);
    const entryContext = `${context}.${key}`;
    const entry = readObjectLiteral(property.initializer, entryContext);
    const fields = {};

    for (const field of entry.properties) {
      if (!ts.isPropertyAssignment(field)) {
        fail(`${entryContext}: expected property assignments`);
      }

      const fieldName = readPropertyName(field.name, entryContext);
      if (!SETTINGS_INFO_FIELDS.has(fieldName)) {
        fail(`${entryContext}: unsupported field "${fieldName}"`);
      }

      fields[fieldName] = readString(
        field.initializer,
        `${entryContext}.${fieldName}`
      );
    }

    if (!fields.displayName) {
      fail(`${entryContext}: missing displayName`);
    }

    info[key] = fields;
  }

  return info;
};

const readAspectsMap = (classNode, sourceFile, context) => {
  const member = staticFields(classNode).get("aspects");

  if (!member) fail(`${context}: missing static aspects`);

  const value = readObjectLiteral(member.initializer, `${context}.aspects`);

  return value.properties.map((property) => {
    if (!ts.isPropertyAssignment(property)) {
      fail(`${context}.aspects: expected property assignments`);
    }

    const aspectKey = readPropertyName(property.name, `${context}.aspects`);
    const initializer = unwrap(property.initializer);

    if (!ts.isIdentifier(initializer)) {
      fail(`${context}.aspects.${aspectKey}: expected a class identifier`);
    }

    return { aspectKey, className: initializer.text };
  });
};

const readReaderStatics = (classNode, sourceFile, context) => {
  const fields = staticFields(classNode);

  const read = (name) => {
    const member = fields.get(name);
    if (!member) fail(`${context}: missing static ${name}`);
    return readString(member.initializer, `${context}.${name}`);
  };

  return {
    typeName: read("typeName"),
    shortName: read("shortName"),
    aspects: readAspectsMap(classNode, sourceFile, context),
  };
};

const baseClassName = (classNode, sourceFile) => {
  const clause = classNode.heritageClauses?.find(
    (entry) => entry.token === ts.SyntaxKind.ExtendsKeyword
  );
  const type = clause?.types[0];
  if (!type) return undefined;

  const expression = unwrap(type.expression);
  return ts.isIdentifier(expression) ? expression.text : undefined;
};

const escapeId = (value) => value.replaceAll("~", "~0").replaceAll(".", "~1");

const namedArray = (values, context) => {
  const order = [];
  const entries = {};

  for (const value of values) {
    const id = escapeId(value);
    if (Object.hasOwn(entries, id)) {
      fail(`${context}: duplicate alias "${value}"`);
    }
    order.push(id);
    entries[id] = value;
  }

  return { order, entries };
};

const stripFields = (record, fieldNames) => {
  const { source, classNode } = record;
  const fields = staticFields(classNode);
  const edits = [];

  for (const fieldName of fieldNames) {
    const member = fields.get(fieldName);
    if (!member) continue;

    const start = member.getStart();
    const end = member.getEnd();
    const lineStart = source.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = source.indexOf("\n", end);

    edits.push([lineStart, lineEnd === -1 ? end : lineEnd + 1, ""]);
  }

  if (edits.length === 0) return source;

  let output = source;
  for (const [start, end, text] of edits.sort((l, r) => r[0] - l[0])) {
    output = `${output.slice(0, start)}${text}${output.slice(end)}`;
  }

  return output;
};

const main = () => {
  const readerDirs = readdirSync(READERS_DIR, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name.endsWith("Reader"))
    .map((entry) => entry.name)
    .sort();

  if (readerDirs.length === 0) fail("no reader directories found");

  const records = [];
  const seenShortNames = new Map();
  const seenClassNames = new Map();
  const strippedBases = new Map();

  for (const dirName of readerDirs) {
    const readerPath = path.join(READERS_DIR, dirName, `${dirName}.ts`);

    if (!existsSync(readerPath)) {
      fail(`${dirName}: missing ${dirName}.ts`);
    }

    const readerFile = parseSource(readerPath);

    if (readerFile.classes.length !== 1) {
      fail(`${dirName}: expected exactly one class declaration`);
    }

    const readerStatics = readReaderStatics(
      readerFile.classes[0],
      readerFile.sourceFile,
      dirName
    );

    if (seenShortNames.has(readerStatics.shortName)) {
      fail(
        `${dirName}: duplicate reader short name "${readerStatics.shortName}"`
      );
    }
    seenShortNames.set(readerStatics.shortName, dirName);

    const aspectsDir = path.join(READERS_DIR, dirName, "Aspects");
    const classIndex = new Map();

    for (const file of readdirSync(aspectsDir)
      .filter((entry) => entry.endsWith(".ts"))
      .sort()) {
      const fullPath = path.join(aspectsDir, file);
      const source = parseSource(fullPath);

      if (source.classes.length !== 1) {
        fail(`${dirName}/Aspects/${file}: expected exactly one class`);
      }

      const classNode = source.classes[0];
      const className = classNode.name.text;

      if (seenClassNames.has(className)) {
        fail(`duplicate aspect class name ${className}`);
      }
      seenClassNames.set(className, fullPath);

      classIndex.set(className, {
        fullPath,
        source: source.source,
        sourceFile: source.sourceFile,
        classNode,
      });
    }

    const baseIndex = new Map();
    const readBase = (className) => {
      if (baseIndex.has(className)) return baseIndex.get(className);

      const fullPath = path.join(READERS_DIR, dirName, `${className}.ts`);
      if (!existsSync(fullPath)) {
        fail(`${dirName}: missing aspect base class ${className}.ts`);
      }

      const source = parseSource(fullPath);
      if (source.classes.length !== 1) {
        fail(`${dirName}/${className}.ts: expected exactly one class`);
      }

      const record = {
        fullPath,
        source: source.source,
        sourceFile: source.sourceFile,
        classNode: source.classes[0],
        className,
        dirName,
      };
      baseIndex.set(className, record);
      strippedBases.set(fullPath, record);
      return record;
    };

    for (const { aspectKey, className } of readerStatics.aspects) {
      const record = classIndex.get(className);

      if (!record) {
        fail(
          `${dirName}: aspects map references ${className}, which has no file`
        );
      }

      const fields = staticFields(record.classNode);
      const context = `${dirName}/${className}`;

      const read = (name) => {
        const member = fields.get(name);
        return member
          ? readString(member.initializer, `${context}.${name}`)
          : undefined;
      };

      const baseName = baseClassName(record.classNode, record.sourceFile);
      const base = baseName === "AspectBase" ? undefined : readBase(baseName);

      const ownSettings = fields.get("settings");
      const baseSettings = base
        ? staticFields(base.classNode).get("settings")
        : undefined;
      const settingsKeys = ownSettings
        ? readObjectKeys(ownSettings.initializer, `${context}.settings`)
        : baseSettings
          ? readObjectKeys(
              baseSettings.initializer,
              `${context}.settings (inherited)`
            )
          : [];

      const ownSettingsInfo = fields.get("settingsInfo");
      const baseSettingsInfo = base
        ? staticFields(base.classNode).get("settingsInfo")
        : undefined;
      const settingsInfoNode = ownSettingsInfo ?? baseSettingsInfo;
      const settingsInfo = settingsInfoNode
        ? readSettingsInfo(
            settingsInfoNode.initializer,
            `${context}.settingsInfo`
          )
        : {};

      for (const settingKey of Object.keys(settingsInfo)) {
        if (!settingsKeys.includes(settingKey)) {
          fail(
            `${context}: settingsInfo key "${settingKey}" has no matching setting`
          );
        }
      }

      const displayName = read("displayName");
      const fullDisplayName = read("fullDisplayName");

      if (displayName === undefined) fail(`${context}: missing displayName`);
      if (fullDisplayName === undefined)
        fail(`${context}: missing fullDisplayName`);

      const nicknamesMember = fields.get("nicknames");
      if (!nicknamesMember) fail(`${context}: missing nicknames`);

      const nicknames = readStringArray(
        nicknamesMember.initializer,
        `${context}.nicknames`
      );

      if (!nicknames.includes(displayName)) {
        fail(
          `${context}: nicknames does not include displayName "${displayName}"`
        );
      }

      const tooltipInfo = read("tooltipInfo");

      records.push({
        ...record,
        readerDir: dirName,
        readerType: readerStatics.typeName,
        readerShort: readerStatics.shortName,
        aspectKey,
        displayName,
        fullDisplayName,
        tooltipInfo,
        nicknames,
        settingsInfo,
        base,
      });
    }
  }

  if (records.length === 0) {
    fail("no aspect statics found; the extraction has already run");
  }

  const byReader = new Map();
  for (const record of records) {
    const list = byReader.get(record.readerShort) ?? [];
    list.push(record);
    byReader.set(record.readerShort, list);
  }

  console.log(
    `i18n-extract-aspects: ${records.length} aspect(s) in ${byReader.size} reader(s)`
  );
  for (const [shortName, list] of [...byReader.entries()].sort()) {
    const settingLabels = list.reduce(
      (total, record) => total + Object.keys(record.settingsInfo).length,
      0
    );
    console.log(
      `  ${shortName}: ${list.length} aspect(s), ${settingLabels} setting label(s)`
    );
  }

  if (dryRun) {
    console.log("i18n-extract-aspects: dry run, nothing written");
    return;
  }

  mkdirSync(LANG_DIR, { recursive: true });

  const shortNames = [...byReader.keys()].sort();

  for (const shortName of shortNames) {
    const node = {};

    for (const record of [...byReader.get(shortName)].sort((left, right) =>
      left.aspectKey.localeCompare(right.aspectKey)
    )) {
      node[record.aspectKey] = {
        displayName: record.displayName,
        fullDisplayName: record.fullDisplayName,
        tooltipInfo: record.tooltipInfo ?? null,
        nicknames: namedArray(
          record.nicknames,
          `${record.readerDir}/${record.className}: nicknames`
        ),
        settings: record.settingsInfo,
      };
    }

    writeFileSync(
      path.join(LANG_DIR, `${shortName}.json`),
      `${JSON.stringify(wrapTreeLeaves({ aspect: { [shortName]: node } }), null, 2)}\n`
    );
  }

  const loaderImports = shortNames
    .map(
      (shortName) =>
        `import ${shortName} from "./lang/en_US/aspects/${shortName}.json";`
    )
    .join("\n");
  const loaderEntries = shortNames
    .map((shortName) => `  ${shortName}: ${shortName}.aspect.${shortName},`)
    .join("\n");

  writeFileSync(
    GENERATED_LOADER,
    `// Generated by scripts/i18n-extract-aspects.mjs. Do not edit by hand.\n${loaderImports}\n\nexport const ASPECT_STRINGS = {\n${loaderEntries}\n} as const;\n`
  );

  const golden = {};
  for (const record of [...records].sort((left, right) =>
    `${left.readerShort}/${left.aspectKey}`.localeCompare(
      `${right.readerShort}/${right.aspectKey}`
    )
  )) {
    golden[`${record.readerShort}/${record.aspectKey}`] = {
      reader: record.readerShort,
      readerType: record.readerType,
      aspectKey: record.aspectKey,
      className: record.className,
      displayName: record.displayName,
      fullDisplayName: record.fullDisplayName,
      tooltipInfo: record.tooltipInfo ?? null,
      nicknames: record.nicknames,
      settings: record.settingsInfo,
    };
  }

  mkdirSync(path.dirname(GOLDEN_SNAPSHOT), { recursive: true });
  writeFileSync(GOLDEN_SNAPSHOT, `${JSON.stringify(golden, null, 2)}\n`);

  for (const record of records) {
    const stripped = stripFields(record, LOCALIZED_FIELDS);

    if (stripped !== record.source) {
      writeFileSync(record.fullPath, stripped);
    }
  }

  for (const base of strippedBases.values()) {
    const stripped = stripFields(base, BASE_LOCALIZED_FIELDS);

    if (stripped !== base.source) {
      writeFileSync(base.fullPath, stripped);
    }
  }

  console.log(
    `i18n-extract-aspects: wrote ${shortNames.length} locale file(s), the golden snapshot and the loader; stripped ${records.length} aspect class(es)`
  );
};

main();
