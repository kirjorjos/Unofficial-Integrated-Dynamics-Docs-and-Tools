const SIMPLE_PLACEHOLDER = /^\{[A-Za-z0-9_.]+\}$/;
const FORMAT_PLACEHOLDER = /%%|%(\d+\$)?s/g;
const SECTION_CODE = /§[0-9a-fk-or]/g;
const SINGLE_LETTER_IDS = new Set(["I", "K"]);
const KEYBIND =
  /^(?:F\d+|Ctrl|Control|Shift|Alt|Cmd|Command|Option|Meta)(?:\+[A-Za-z0-9]+)+$/;

const CANDIDATE =
  /(?<![A-Za-z0-9_])(?:(?:F\d+|Ctrl|Control|Shift|Alt|Cmd|Command|Option|Meta)(?:\+[A-Za-z0-9]+)+|[a-z][a-z0-9_]*(?::(?!\/\/)[a-z0-9_./-]*[a-z0-9_])+|[A-Za-z_][A-Za-z0-9_]*(?:\.[A-Za-z0-9_]+)+|[A-Za-z0-9]+(?:_[A-Za-z0-9]+)+|[A-Za-z_][A-Za-z0-9_]*[a-z][A-Z][A-Za-z0-9]*|[IK]|[A-Z]{2,})(?![A-Za-z0-9_])/g;

const isIdentifier = (token) => {
  if (SINGLE_LETTER_IDS.has(token)) return true;
  if (KEYBIND.test(token)) return true;

  if (token.includes(":")) {
    const [namespace, ...rest] = token.split(":");
    const name = rest.join(":");
    return (
      namespace.length >= 2 &&
      name.length >= 2 &&
      /[A-Za-z]/.test(name) &&
      /^[a-z][a-z0-9_]*$/.test(namespace)
    );
  }

  if (token.includes(".")) {
    const parts = token.split(".");
    return !(
      parts.every((part) => part.length === 1) ||
      parts.some((part) => /^[0-9]+$/.test(part))
    );
  }

  if (token.includes("_")) return /[A-Za-z]/.test(token);

  if (/^[A-Z]{2,}$/.test(token)) return true;

  return /[a-z]/.test(token) && /[A-Z]/.test(token.slice(1));
};

const isEscaped = (text, index) => {
  let backslashes = 0;

  for (let i = index - 1; i >= 0 && text[i] === "\\"; i -= 1) {
    backslashes += 1;
  }

  return backslashes % 2 === 1;
};

const braceSpans = (text) => {
  const spans = [];

  for (let start = 0; start < text.length; start += 1) {
    if (text[start] !== "{" || isEscaped(text, start)) continue;

    let depth = 0;
    let end = -1;

    for (let i = start; i < text.length; i += 1) {
      if (isEscaped(text, i)) continue;

      if (text[i] === "{") {
        depth += 1;
      } else if (text[i] === "}") {
        depth -= 1;
        if (depth === 0) {
          end = i;
          break;
        }
      }
    }

    if (end === -1) continue;

    spans.push({
      start,
      end: end + 1,
      text: text.slice(start, end + 1),
    });
    start = end;
  }

  return spans;
};

const uniqueToken = (baseName, tokens, source, preferredNumber = null) => {
  let number = preferredNumber;
  let token = number === null ? `{${baseName}}` : `{${baseName}#${number}}`;

  if (number === null && (tokens.has(token) || source.includes(token))) {
    number = 1;
    token = `{${baseName}#${number}}`;
  }

  while (tokens.has(token) || source.includes(token)) {
    number += 1;
    token = `{${baseName}#${number}}`;
  }

  return token;
};

const formatMatches = (source, skipRanges = []) => {
  const matches = [];

  for (const match of source.matchAll(FORMAT_PLACEHOLDER)) {
    if (match[0] === "%%") continue;

    const start = match.index;
    const end = start + match[0].length;

    if (skipRanges.some(([from, to]) => start < to && end > from)) continue;

    matches.push({
      start,
      end,
      text: match[0],
      positional: match[1] === undefined ? null : Number.parseInt(match[1], 10),
    });
  }

  return matches;
};

const addFormatReplacements = (source, matches, tokens, replacements) => {
  const counts = new Map();

  for (const match of matches) {
    counts.set(match.text, (counts.get(match.text) ?? 0) + 1);
  }

  const seen = new Map();

  for (const match of matches) {
    const total = counts.get(match.text);
    const occurrence = (seen.get(match.text) ?? 0) + 1;
    seen.set(match.text, occurrence);

    const baseName =
      match.positional === null ? "format_s" : `format_${match.positional}_s`;
    const token = uniqueToken(
      baseName,
      tokens,
      source,
      total > 1 ? occurrence : null
    );

    tokens.set(token, match.text);
    replacements.push({ start: match.start, end: match.end, token });
  }
};

export const maskFormatPlaceholders = (source, initialTokens = new Map()) => {
  const tokens = new Map(initialTokens);
  const matches = formatMatches(source);

  if (matches.length === 0) return { text: source, tokens };

  const replacements = [];
  addFormatReplacements(source, matches, tokens, replacements);
  replacements.sort((left, right) => left.start - right.start);

  let masked = "";
  let cursor = 0;

  for (const replacement of replacements) {
    masked += source.slice(cursor, replacement.start) + replacement.token;
    cursor = replacement.end;
  }

  masked += source.slice(cursor);

  return { text: masked, tokens };
};

export const maskIdentifiers = (source) => {
  const tokens = new Map();
  const replacements = [];
  const protectedRanges = [];

  for (const span of braceSpans(source)) {
    protectedRanges.push([span.start, span.end]);

    if (SIMPLE_PLACEHOLDER.test(span.text) || span.text === "{}") continue;

    const token = uniqueToken("NBT", tokens, source, 1);

    tokens.set(token, span.text);
    replacements.push({ start: span.start, end: span.end, token });
  }

  const sectionSpans = [];

  for (const match of source.matchAll(SECTION_CODE)) {
    const start = match.index;
    const end = start + match[0].length;

    if (isEscaped(source, start)) continue;
    if (protectedRanges.some(([from, to]) => start < to && end > from))
      continue;

    sectionSpans.push({ start, end, code: match[0] });
  }

  const sectionCounts = new Map();

  for (const { code } of sectionSpans) {
    sectionCounts.set(code, (sectionCounts.get(code) ?? 0) + 1);
  }

  const seenSections = new Map();

  for (const { start, end, code } of sectionSpans) {
    protectedRanges.push([start, end]);

    const total = sectionCounts.get(code);
    const occurrence = (seenSections.get(code) ?? 0) + 1;
    seenSections.set(code, occurrence);

    const token = uniqueToken(
      `color_${code.slice(1)}`,
      tokens,
      source,
      total > 1 ? occurrence : null
    );

    tokens.set(token, code);
    replacements.push({ start, end, token });
  }

  const formats = formatMatches(source, protectedRanges);

  for (const match of formats) {
    protectedRanges.push([match.start, match.end]);
  }

  addFormatReplacements(source, formats, tokens, replacements);

  const candidates = [];

  for (const match of source.matchAll(CANDIDATE)) {
    const start = match.index;
    const end = start + match[0].length;

    if (!isIdentifier(match[0])) continue;
    if (protectedRanges.some(([from, to]) => start < to && end > from))
      continue;

    candidates.push({ start, end, identifier: match[0] });
  }

  const counts = new Map();

  for (const candidate of candidates) {
    counts.set(
      candidate.identifier,
      (counts.get(candidate.identifier) ?? 0) + 1
    );
  }

  const seen = new Map();

  for (const { start, end, identifier } of candidates) {
    const total = counts.get(identifier);
    const occurrence = (seen.get(identifier) ?? 0) + 1;
    seen.set(identifier, occurrence);

    const sanitized = identifier.replace(/[^A-Za-z0-9_.]/g, "_");
    const baseName = KEYBIND.test(identifier)
      ? `keybind_${sanitized}`
      : sanitized;

    const token = uniqueToken(
      baseName,
      tokens,
      source,
      total > 1 ? occurrence : null
    );

    tokens.set(token, identifier);
    replacements.push({ start, end, token });
  }

  replacements.sort((left, right) => left.start - right.start);

  let masked = "";
  let cursor = 0;

  for (const replacement of replacements) {
    if (replacement.start < cursor) continue;
    masked += source.slice(cursor, replacement.start) + replacement.token;
    cursor = replacement.end;
  }

  masked += source.slice(cursor);

  return { text: masked, tokens };
};

const occurrences = (text, token) => text.split(token).length - 1;

export const identifiersIntact = (translation, mask) => {
  for (const token of mask.tokens.keys()) {
    if (occurrences(translation, token) !== occurrences(mask.text, token)) {
      return false;
    }
  }

  return true;
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const tokenPattern = (mask) => {
  const keys = [...mask.tokens.keys()].sort(
    (left, right) => right.length - left.length
  );

  if (keys.length === 0) return null;

  return new RegExp(keys.map(escapeRegex).join("|"), "g");
};

export const stripIdentifierTokens = (translation, mask) => {
  const pattern = tokenPattern(mask);
  return pattern === null ? translation : translation.replace(pattern, "");
};

export const restoreIdentifiers = (translation, mask) => {
  const pattern = tokenPattern(mask);
  return pattern === null
    ? translation
    : translation.replace(pattern, (token) => mask.tokens.get(token));
};
