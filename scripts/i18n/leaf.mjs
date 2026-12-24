import {
  maskFormatPlaceholders,
  maskIdentifiers,
  stripIdentifierTokens,
} from "./identifiers.mjs";

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const tokenKey = (token) => token.slice(1, -1);

const LITERAL_TOKEN = "literal";
const OPAQUE_DOC_LEAVES = new Set([
  "href",
  "kind",
  "operator",
  "output",
  "code",
  "text",
]);

export const isOpaqueLeafPath = (trail) =>
  trail.length >= 2 &&
  trail[0] === "docs" &&
  OPAQUE_DOC_LEAVES.has(trail[trail.length - 1]);

export const opaqueTokenLeaf = (source) => ({
  rawString: `{${LITERAL_TOKEN}}`,
  tokens: { [LITERAL_TOKEN]: source },
});

export const maskToTokenLeaf = (source, { opaque = false } = {}) => {
  if (opaque) return opaqueTokenLeaf(source);

  const mask = maskIdentifiers(source);
  const tokens = {};

  for (const [token, original] of mask.tokens) {
    tokens[tokenKey(token)] = original;
  }

  return { rawString: mask.text, tokens };
};

export const isTokenLeaf = (value) =>
  isPlainObject(value) &&
  typeof value["rawString"] === "string" &&
  isPlainObject(value["tokens"]) &&
  Object.values(value["tokens"]).every((item) => typeof item === "string");

const tokenMapFromLeaf = (leaf) =>
  new Map(
    Object.entries(leaf.tokens).map(([key, original]) => [`{${key}}`, original])
  );

export const upgradeFormatTokens = (leaf) => {
  if (typeof leaf.rawString !== "string" || !leaf.rawString.includes("%")) {
    return leaf;
  }

  const { text, tokens } = maskFormatPlaceholders(
    leaf.rawString,
    tokenMapFromLeaf(leaf)
  );

  if (text === leaf.rawString) return leaf;

  const nextTokens = {};
  for (const [token, original] of tokens) {
    nextTokens[tokenKey(token)] = original;
  }

  const upgraded = { rawString: text, tokens: nextTokens };
  if (Object.hasOwn(leaf, "method")) upgraded.method = leaf.method;
  return upgraded;
};

export const isTranslatedLeaf = (value) =>
  isTokenLeaf(value) && Object.hasOwn(value, "method");

export const isLegacyTranslatedLeaf = (value) =>
  isPlainObject(value) &&
  typeof value["translation"] === "string" &&
  Object.hasOwn(value, "method");

export const resolveTokenLeaf = (leaf) => {
  const tokens = leaf.tokens;
  return leaf.rawString.replace(/\{([A-Za-z0-9_.#-]+)\}/g, (match, key) =>
    Object.hasOwn(tokens, key) ? tokens[key] : match
  );
};

export const maskFromLeaf = (leaf) =>
  isTokenLeaf(leaf)
    ? {
        text: leaf.rawString,
        tokens: new Map(
          Object.entries(leaf.tokens).map(([key, original]) => [
            `{${key}}`,
            original,
          ])
        ),
      }
    : maskIdentifiers(leaf);

const PURE_TOKEN_RE = /\{[A-Za-z0-9_.#-]+\}|%(\d+\$)?s|\{\{|\}\}/g;

export const isPureTokenMask = (mask) => {
  const stripped = stripIdentifierTokens(mask.text, mask).replace(
    PURE_TOKEN_RE,
    ""
  );

  return !/\p{L}/u.test(stripped);
};

export const wrapTreeLeaves = (node, trail = []) => {
  if (typeof node === "string") {
    return maskToTokenLeaf(node, { opaque: isOpaqueLeafPath(trail) });
  }

  if (node === null || typeof node !== "object") return node;
  if (Array.isArray(node)) return node;

  const output = {};

  for (const key of Object.keys(node)) {
    output[key] = wrapTreeLeaves(node[key], [...trail, key]);
  }

  return output;
};

export const migrateLocaleTree = (node, reference, trail = []) => {
  const opaque = isOpaqueLeafPath(trail);

  if (isTokenLeaf(node)) return upgradeFormatTokens(node);

  if (typeof node === "string") {
    const leaf = maskToTokenLeaf(node, { opaque });
    return reference ? leaf : { ...leaf, method: "machine" };
  }

  if (node === null || typeof node !== "object" || Array.isArray(node)) {
    return node;
  }

  if (isLegacyTranslatedLeaf(node)) {
    if (opaque && !reference && node.method === "machine") return null;

    return {
      ...maskToTokenLeaf(node.translation, { opaque }),
      method: node.method,
    };
  }

  const output = {};

  for (const key of Object.keys(node)) {
    output[key] = migrateLocaleTree(node[key], reference, [...trail, key]);
  }

  return output;
};
