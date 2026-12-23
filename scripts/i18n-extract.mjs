import { mkdirSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { wrapTreeLeaves } from "./i18n/leaf.mjs";
import path from "node:path";
import ts from "typescript";

const OPERATOR_DIR = "src/lib/IntegratedDynamicsClasses/operators/operators";
const LANG_DIR = "src/lib/i18n/lang/en_US/operators";
const GENERATED_LOADER = "src/lib/i18n/operators.generated.ts";
const GOLDEN_SNAPSHOT =
  "src/lib/tests/i18n/fixtures/operator-strings.golden.json";

const LOCALIZED_FIELDS = [
  "displayName",
  "fullDisplayName",
  "tooltipInfo",
  "nicknames",
  "stringDisplayNames",
  "signatureNames",
];
const ARRAY_FIELDS = new Set([
  "nicknames",
  "stringDisplayNames",
  "signatureNames",
]);
const REQUIRE_ALL_LOCALIZED = [
  "displayName",
  "fullDisplayName",
  "nicknames",
  "stringDisplayNames",
  "signatureNames",
];

const dryRun = process.argv.includes("--dry-run");

const fail = (message) => {
  console.error(`i18n-extract: ${message}`);
  process.exit(1);
};

const capitalize = (value) =>
  value.length === 0 ? value : `${value[0].toUpperCase()}${value.slice(1)}`;

const humanizeIdentifier = (value) =>
  value
    .split(/[_\s]+/g)
    .filter(Boolean)
    .map((part) => capitalize(part))
    .join(" ");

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

const staticFields = (classNode, sourceFile) => {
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

const readOperators = () => {
  const files = readdirSync(OPERATOR_DIR)
    .filter((file) => file.endsWith(".ts"))
    .sort();
  const records = [];

  for (const file of files) {
    const fullPath = path.join(OPERATOR_DIR, file);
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

    if (classes.length !== 1) {
      fail(`${file}: expected exactly one class declaration`);
    }

    const classNode = classes[0];
    const className = classNode.name.text;
    const fields = staticFields(classNode, sourceFile);
    const values = {};
    const localized = [];

    for (const field of LOCALIZED_FIELDS) {
      const member = fields.get(field);
      if (!member) continue;

      const context = `${file}: ${field}`;
      values[field] = ARRAY_FIELDS.has(field)
        ? readStringArray(member.initializer, context)
        : readString(member.initializer, context);
      localized.push(member);
    }

    if (localized.length === 0) continue;

    for (const field of REQUIRE_ALL_LOCALIZED) {
      if (!Object.hasOwn(values, field)) {
        fail(`${file}: missing static ${field}`);
      }
    }

    const kind = unescapeStatic(fields, "kind", file);
    const operatorName = unescapeStatic(fields, "operatorName", file);
    const internalName = unescapeStatic(fields, "internalName", file);

    records.push({
      file,
      fullPath,
      source,
      className,
      kind,
      operatorName,
      internalName,
      operatorNameEnd: fields.get("operatorName").getEnd(),
      localizedMembers: localized,
      displayName: values.displayName,
      fullDisplayName: values.fullDisplayName,
      tooltipInfo: values.tooltipInfo,
      nicknames: values.nicknames,
      stringDisplayNames: values.stringDisplayNames,
      signatureNames: values.signatureNames,
    });
  }

  return records;
};

const unescapeStatic = (fields, name, file) => {
  const member = fields.get(name);
  if (!member?.initializer) fail(`${file}: missing static ${name}`);

  const value = unwrap(member.initializer);
  if (ts.isStringLiteral(value) || ts.isNoSubstitutionTemplateLiteral(value)) {
    return value.text;
  }

  fail(`${file}: static ${name} must be a string literal`);
};

const stripFields = (record, extraFields) => {
  const source = record.source;
  const edits = record.localizedMembers.map((member) => {
    const start = member.getStart();
    const end = member.getEnd();
    const lineStart = source.lastIndexOf("\n", start - 1) + 1;
    const lineEnd = source.indexOf("\n", end);

    return [lineStart, lineEnd === -1 ? end : lineEnd + 1, ""];
  });

  for (const field of extraFields) {
    edits.push([record.operatorNameEnd, record.operatorNameEnd, field]);
  }

  let output = source;
  for (const [start, end, text] of edits.sort(
    (left, right) => right[0] - left[0]
  )) {
    output = `${output.slice(0, start)}${text}${output.slice(end)}`;
  }

  if (
    /static\s+(?:override\s+)?(displayName|fullDisplayName|tooltipInfo|nicknames|stringDisplayNames|signatureNames)\b/.test(
      output
    )
  ) {
    fail(`${record.file}: a localized static survived extraction`);
  }

  return output;
};

const deriveBasenames = (recordsByKind) => {
  const basenames = new Map();

  const candidates = (record) => {
    const results = new Set();
    if (!record.displayName) return results;

    let index = record.fullDisplayName.indexOf(record.displayName);
    while (index !== -1) {
      results.add(
        `${record.fullDisplayName.slice(0, index)}%s${record.fullDisplayName.slice(
          index + record.displayName.length
        )}`
      );
      index = record.fullDisplayName.indexOf(record.displayName, index + 1);
    }

    return results;
  };

  for (const [kind, records] of recordsByKind) {
    let common = candidates(records[0]);

    for (const record of records.slice(1)) {
      const next = candidates(record);
      common = new Set([...common].filter((value) => next.has(value)));
    }

    if (common.size === 0) {
      const literals = new Set(records.map((record) => record.fullDisplayName));

      if (literals.size !== 1) {
        fail(
          `kind "${kind}": cannot derive a basename template from displayName/fullDisplayName pairs`
        );
      }

      const [literal] = literals;
      if (literal === "" || literal.includes("%")) {
        fail(`kind "${kind}": unsupported literal basename "${literal}"`);
      }

      basenames.set(kind, literal);
      continue;
    }

    if (common.size > 1) {
      fail(
        `kind "${kind}": ambiguous basename templates: ${[...common].join(" | ")}`
      );
    }

    const [basename] = common;
    const placeholders = basename.split("%s").length - 1;
    if (placeholders !== 1 || basename.replace("%s", "").includes("%")) {
      fail(`kind "${kind}": unsupported basename template "${basename}"`);
    }

    basenames.set(kind, basename);
  }

  return basenames;
};

const escapeId = (value) => value.replaceAll("~", "~0").replaceAll(".", "~1");

const normalizeDisplayNames = (values) => [
  ...new Set(values.map((value) => value.toLowerCase())),
];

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

const buildKindNode = (records) => {
  const node = {};

  const ordered = [...records].sort((left, right) =>
    left.operatorName.localeCompare(right.operatorName)
  );

  for (const record of ordered) {
    node[record.stringsKey] = {
      displayName: record.displayName,
      tooltipInfo: record.tooltipInfo ?? null,
      nicknames: namedArray(record.nicknames, `${record.className}: nicknames`),
      stringDisplayNames: namedArray(
        normalizeDisplayNames(record.stringDisplayNames),
        `${record.className}: stringDisplayNames`
      ),
      signatureNames: namedArray(
        record.signatureNames,
        `${record.className}: signatureNames`
      ),
    };
  }

  return node;
};

const main = () => {
  const records = readOperators();

  if (records.length === 0) {
    fail("no operator statics found; the extraction has already run");
  }

  const seenClassNames = new Set();
  const recordsByKind = new Map();
  const operatorNameCounts = new Map();

  for (const record of records) {
    if (seenClassNames.has(record.className)) {
      fail(`duplicate class name ${record.className}`);
    }
    seenClassNames.add(record.className);

    const nameKey = `${record.kind}\u0000${record.operatorName}`;
    operatorNameCounts.set(nameKey, (operatorNameCounts.get(nameKey) ?? 0) + 1);

    const list = recordsByKind.get(record.kind) ?? [];
    list.push(record);
    recordsByKind.set(record.kind, list);
  }

  for (const record of records) {
    const nameKey = `${record.kind}\u0000${record.operatorName}`;

    record.stringsKey =
      operatorNameCounts.get(nameKey) === 1
        ? record.operatorName
        : `${record.operatorName}__${record.className
            .replace(/^OPERATOR_/, "")
            .toLowerCase()}`;
  }

  for (const [kind, list] of recordsByKind) {
    const keys = new Set();
    for (const record of list) {
      if (keys.has(record.stringsKey)) {
        fail(
          `${record.file}: duplicate operator key "${record.stringsKey}" in kind "${kind}"`
        );
      }
      keys.add(record.stringsKey);
    }
  }

  const basenames = deriveBasenames(recordsByKind);
  const kinds = [...recordsByKind.keys()].sort();

  console.log(
    `i18n-extract: ${records.length} operator(s) in ${kinds.length} kind(s)`
  );
  for (const kind of kinds) {
    const basename = basenames.get(kind);
    console.log(
      `  ${kind}: ${recordsByKind.get(kind).length} operator(s), basename "${basename}"`
    );
  }

  if (dryRun) {
    console.log("i18n-extract: dry run, nothing written");
    return;
  }

  mkdirSync(LANG_DIR, { recursive: true });

  for (const kind of kinds) {
    const tree = {
      operator: {
        integrateddynamics: {
          categories: {
            [kind]: {
              name: humanizeIdentifier(kind),
              basename: basenames.get(kind),
            },
          },
          [kind]: buildKindNode(recordsByKind.get(kind)),
        },
      },
    };

    writeFileSync(
      path.join(LANG_DIR, `${kind}.json`),
      `${JSON.stringify(wrapTreeLeaves(tree), null, 2)}\n`
    );
  }

  const loaderImports = kinds
    .map((kind) => `import ${kind} from "./lang/en_US/operators/${kind}.json";`)
    .join("\n");
  const loaderEntries = kinds
    .map((kind) => `  ${kind}: ${kind}.operator.integrateddynamics.${kind},`)
    .join("\n");
  const categoryEntries = kinds
    .map(
      (kind) =>
        `  ${kind}: ${kind}.operator.integrateddynamics.categories.${kind},`
    )
    .join("\n");

  writeFileSync(
    GENERATED_LOADER,
    `// Generated by scripts/i18n-extract.mjs. Do not edit by hand.\n${loaderImports}\n\nexport const OPERATOR_STRINGS = {\n${loaderEntries}\n} as const;\n\nexport const OPERATOR_CATEGORIES = {\n${categoryEntries}\n} as const;\n`
  );

  const golden = {};
  for (const record of [...records].sort((left, right) =>
    left.className.localeCompare(right.className)
  )) {
    golden[record.className] = {
      internalName: record.internalName,
      kind: record.kind,
      operatorName: record.operatorName,
      stringsKey: record.stringsKey,
      displayName: record.displayName,
      fullDisplayName: record.fullDisplayName,
      tooltipInfo: record.tooltipInfo ?? null,
      nicknames: record.nicknames,
      stringDisplayNames: normalizeDisplayNames(record.stringDisplayNames),
      signatureNames: record.signatureNames,
    };
  }

  mkdirSync(path.dirname(GOLDEN_SNAPSHOT), { recursive: true });
  writeFileSync(GOLDEN_SNAPSHOT, `${JSON.stringify(golden, null, 2)}\n`);

  for (const record of records) {
    const extraFields =
      record.stringsKey === record.operatorName
        ? []
        : [`\n  static override stringsKey = "${record.stringsKey}" as const;`];
    const strippedSource = stripFields(record, extraFields);

    if (strippedSource !== record.source) {
      writeFileSync(record.fullPath, strippedSource);
    }
  }

  console.log(
    `i18n-extract: wrote ${kinds.length} locale file(s), the golden snapshot and the loader; stripped ${records.length} class(es)`
  );
};

main();
