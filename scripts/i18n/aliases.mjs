import { maskIdentifiers } from "./identifiers.mjs";

export const MAX_NICKNAMES = 32;
export const MAX_STRING_DISPLAY_NAMES = 1024;

const NICKNAME_RE = /^(?!.*--)(?!.*::)(?!.*=>)(?!.*->)[^()[\]\\,"\s@;]+$/;

const isPlainObject = (value) =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export const isNamedArray = (value) =>
  isPlainObject(value) &&
  Array.isArray(value["order"]) &&
  isPlainObject(value["entries"]);

export const isAliasArrayKey = (key) =>
  key === "nicknames" ||
  key === "stringDisplayNames" ||
  key === "signatureNames";

export const isNaturalAlias = (value) =>
  typeof value === "string" && /^[a-z]{2,}$/.test(value);

export const isNaturalDisplayName = (value) =>
  typeof value === "string" && /[a-z]{2,}/.test(value);

export const isNickname = (value) =>
  typeof value === "string" &&
  value !== "" &&
  value === value.trim() &&
  NICKNAME_RE.test(value);

export const isDisplayName = (value) =>
  typeof value === "string" &&
  value !== "" &&
  value === value.trim() &&
  !/[\u0000-\u001F\u007F]/.test(value);

export const hasTranslatableAliases = (arrayKind, sourceValues) => {
  if (arrayKind === "nicknames") return sourceValues.some(isNaturalAlias);
  if (arrayKind === "stringDisplayNames") {
    return sourceValues.some(isNaturalDisplayName);
  }
  if (arrayKind === "signatureNames") {
    return sourceValues.some(isNaturalDisplayName);
  }
  return false;
};

export const escapeAliasId = (value) =>
  value.replaceAll("~", "~0").replaceAll(".", "~1");

const identifierValues = (value) => [...maskIdentifiers(value).tokens.values()];

const validateUnique = (result) => {
  if (new Set(result).size !== result.length) {
    return { ok: false, reason: "duplicate entries" };
  }
  return null;
};

export const validateNicknameArray = (sourceValues, result) => {
  if (!Array.isArray(result)) {
    return { ok: false, reason: "not a JSON array" };
  }

  if (result.length === 0) {
    return { ok: false, reason: "empty array" };
  }

  if (result.length > MAX_NICKNAMES) {
    return {
      ok: false,
      reason: `more than ${MAX_NICKNAMES} nicknames`,
    };
  }

  for (const value of result) {
    if (!isNickname(value)) {
      return {
        ok: false,
        reason: `invalid nickname ${JSON.stringify(value)}`,
      };
    }
  }

  if (new Set(result).size !== result.length) {
    return { ok: false, reason: "duplicate nicknames" };
  }

  const missing = sourceValues
    .filter((value) => !isNaturalAlias(value))
    .filter((value) => !result.includes(value));

  if (missing.length > 0) {
    return {
      ok: false,
      reason: `missing existing alias(es) ${missing.map((v) => JSON.stringify(v)).join(", ")}`,
    };
  }

  return { ok: true };
};

export const validateDisplayNameArray = (sourceValues, result) => {
  if (!Array.isArray(result)) {
    return { ok: false, reason: "not a JSON array" };
  }

  if (result.length === 0) {
    return { ok: false, reason: "empty array" };
  }

  if (result.length > MAX_STRING_DISPLAY_NAMES) {
    return {
      ok: false,
      reason: `more than ${MAX_STRING_DISPLAY_NAMES} display names`,
    };
  }

  for (const value of result) {
    if (!isDisplayName(value)) {
      return {
        ok: false,
        reason: `invalid display name ${JSON.stringify(value)}`,
      };
    }
  }

  const duplicate = validateUnique(result);
  if (duplicate !== null) return duplicate;

  const missingStructural = sourceValues
    .filter((value) => !isNaturalDisplayName(value))
    .filter((value) => !result.includes(value));
  if (missingStructural.length > 0) {
    return {
      ok: false,
      reason: `missing structural display name(s) ${missingStructural
        .map((value) => JSON.stringify(value))
        .join(", ")}`,
    };
  }

  const identifiers = new Set(
    sourceValues.flatMap((value) => identifierValues(value))
  );
  const missingIdentifiers = [...identifiers].filter(
    (identifier) => !result.some((value) => value.includes(identifier))
  );
  if (missingIdentifiers.length > 0) {
    return {
      ok: false,
      reason: `missing existing identifier(s) ${missingIdentifiers
        .map((value) => JSON.stringify(value))
        .join(", ")}`,
    };
  }

  return { ok: true };
};

export const validateSignatureNameArray = (sourceValues, result) => {
  if (!Array.isArray(result)) {
    return { ok: false, reason: "not a JSON array" };
  }

  if (result.length !== sourceValues.length) {
    return {
      ok: false,
      reason: `expected ${sourceValues.length} signature name(s), got ${result.length}`,
    };
  }

  for (const value of result) {
    if (!isDisplayName(value)) {
      return {
        ok: false,
        reason: `invalid signature name ${JSON.stringify(value)}`,
      };
    }
  }

  const duplicate = validateUnique(result);
  if (duplicate !== null) return duplicate;

  for (let index = 0; index < sourceValues.length; index += 1) {
    const missingIdentifier = identifierValues(sourceValues[index]).find(
      (identifier) => !result[index].includes(identifier)
    );
    if (missingIdentifier !== undefined) {
      return {
        ok: false,
        reason: `signature name ${index} is missing identifier ${JSON.stringify(missingIdentifier)}`,
      };
    }
  }

  return { ok: true };
};

export const validateArrayResult = (arrayKind, sourceValues, result) => {
  if (arrayKind === "nicknames") {
    return validateNicknameArray(sourceValues, result);
  }
  if (arrayKind === "stringDisplayNames") {
    return validateDisplayNameArray(sourceValues, result);
  }
  if (arrayKind === "signatureNames") {
    return validateSignatureNameArray(sourceValues, result);
  }
  return { ok: false, reason: `unknown array kind ${arrayKind}` };
};

export const buildAliasArray = (referenceOrder, values, makeLeaf) => {
  const order = [];
  const entries = {};
  const used = new Set();

  values.forEach((value, index) => {
    let id = referenceOrder[index];

    if (id === undefined || used.has(id)) {
      const base = escapeAliasId(value) || "alias";
      id = base;
      let suffix = 1;
      while (used.has(id)) {
        suffix += 1;
        id = `${base}_${suffix}`;
      }
    }

    used.add(id);
    order.push(id);
    entries[id] = makeLeaf(value);
  });

  return { order, entries };
};
