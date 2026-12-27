import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";

export type TransformerFormatKey =
  | "condensed"
  | "expanded"
  | "codeline"
  | "compressed"
  | "snbt"
  | "ml";

const ML_MARKER_REGEX =
  /^(?:#(?!\d)|let(?=$|[\s(;=#])|fun(?=$|[\s(;=#])|\/\/|\/\*)/;

const DATA_GET_REGEX =
  /has the following (block data|entity data|contents):\s*\{[\s\S]*\}$/;

export const detectSnbtInput = (value: string): boolean => {
  const first = value.trim()[0];
  if (first === "/" || first === "{") return true;
  return DATA_GET_REGEX.test(value.trim());
};

const disallowedChars = BaseOperator.nicknameRegexDisallowedChars.join("");

const nicknamePrefixRegex = new RegExp(`^[^${disallowedChars}]+\\s*=(?!>)`);

const lambdaDefinitionRegex = new RegExp(
  `^[^${disallowedChars}=>]+(?:\\s+[^${disallowedChars}=>]+)+\\s*=(?!>)`
);

const lambdaValueDefinitionRegex = /^[^\s=]+\s*=(?!>)[^\n]*=>/;

const typedLambdaDefinitionRegex = /^[^\s=]+\s*\([^)]*\)\s*=(?!>)/;

const condensedCallRegex = new RegExp(`^[^${disallowedChars}]+\\(`);

const wrapperCallRegex = /^(?:materialize|dynamic|static)\s*\(/i;

const nestedCallRegex = new RegExp(`^[^${disallowedChars}]+\\(`);

const variableWrapperDefinitionRegex = /^Variable\s*\([^)]*\)\s*=/i;

const typedDefinitionRegex = new RegExp(
  `^[^${disallowedChars}]+\\s*::\\s*[^\\s=]+\\s*=`
);

const stringRegions = (line: string): boolean[] => {
  const inside = new Array<boolean>(line.length).fill(false);
  let quote: '"' | "'" | '"""' | null = null;
  let escaped = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;

    if (quote !== null) {
      inside[i] = true;
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\") {
        escaped = true;
        continue;
      }
      if (quote === '"""') {
        if (char === '"' && line[i + 1] === '"' && line[i + 2] === '"') {
          inside[i + 1] = true;
          inside[i + 2] = true;
          i += 2;
          quote = null;
        }
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }

    if (char === '"' && line[i + 1] === '"' && line[i + 2] === '"') {
      quote = '"""';
      inside[i] = true;
      inside[i + 1] = true;
      inside[i + 2] = true;
      i += 2;
      continue;
    }
    if (char === '"') {
      quote = '"';
      continue;
    }
    if (char === "'") {
      quote = "'";
      continue;
    }
  }

  return inside;
};

const stripComments = (value: string): string =>
  value
    .split("\n")
    .map((line) => {
      const inside = stringRegions(line);
      for (let i = 1; i < line.length; i++) {
        if (
          !inside[i] &&
          !inside[i - 1] &&
          line[i - 1] === "-" &&
          line[i] === "-"
        ) {
          return line.slice(0, i - 1);
        }
      }
      return line;
    })
    .join("\n");

const findTopLevel = (
  value: string,
  matches: (index: number) => boolean
): number => {
  let depth = 0;
  let quote: '"' | "'" | '"""' | null = null;
  let escaped = false;

  for (let i = 0; i < value.length; i++) {
    const char = value[i]!;

    if (quote !== null) {
      if (escaped) {
        escaped = false;
        continue;
      }
      if (char === "\\") {
        escaped = true;
        continue;
      }
      if (quote === '"""') {
        if (char === '"' && value[i + 1] === '"' && value[i + 2] === '"') {
          quote = null;
          i += 2;
        }
        continue;
      }
      if (char === quote) quote = null;
      continue;
    }

    if (char === '"') {
      if (value[i + 1] === '"' && value[i + 2] === '"') {
        quote = '"""';
        i += 2;
      } else {
        quote = '"';
      }
      continue;
    }
    if (char === "'") {
      quote = "'";
      continue;
    }

    if (char === "(" || char === "[" || char === "{") {
      depth++;
      continue;
    }
    if (char === ")" || char === "]" || char === "}") {
      if (depth > 0) depth--;
      continue;
    }

    if (depth === 0 && matches(i)) return i;
  }

  return -1;
};

const hasTopLevelAssignment = (value: string): boolean =>
  findTopLevel(value, (i) => {
    if (value[i] !== "=") return false;
    const previous = value[i - 1];
    const next = value[i + 1];
    if (next === ">") return false;
    if (
      previous === "=" ||
      previous === "!" ||
      previous === "<" ||
      previous === ">"
    ) {
      return false;
    }
    return true;
  }) !== -1;

const hasTopLevelDoubleColon = (value: string): boolean =>
  findTopLevel(value, (i) => value[i] === ":" && value[i + 1] === ":") !== -1;

const firstMeaningfulLine = (value: string): string =>
  (value.split("\n").find((line) => line.trim() !== "") ?? value).trim();

const topLevelStatements = (value: string): string[] =>
  value
    .split("\n")
    .flatMap((line) => {
      const parts: string[] = [];
      let start = 0;
      while (start <= line.length) {
        const offset = findTopLevel(
          line.slice(start),
          (index) => line[start + index] === ";"
        );
        if (offset === -1) {
          parts.push(line.slice(start));
          break;
        }
        parts.push(line.slice(start, start + offset));
        start += offset + 1;
      }
      return parts;
    })
    .map((statement) => statement.trim())
    .filter((statement) => statement !== "");

const hasCondensedCallStatement = (value: string): boolean =>
  topLevelStatements(value).some((statement) =>
    condensedCallRegex.test(statement)
  );

const detectWrapperFormat = (value: string): TransformerFormatKey | null => {
  let rest = value;
  if (!wrapperCallRegex.test(rest)) return null;
  do {
    rest = rest.replace(wrapperCallRegex, "");
  } while (wrapperCallRegex.test(rest));
  return nestedCallRegex.test(rest) ? "condensed" : "codeline";
};

export const detectInputFormat = (value: string): TransformerFormatKey => {
  value = value.trim();
  const code = stripComments(value);

  if (ML_MARKER_REGEX.test(value)) return "ml";
  if (detectSnbtInput(value)) return "snbt";

  if (value.includes("\n")) {
    if (!hasTopLevelAssignment(code)) {
      if (hasTopLevelDoubleColon(code)) return "expanded";
      const first = firstMeaningfulLine(code);
      const wrapperFormat = detectWrapperFormat(first);
      if (wrapperFormat !== null) return wrapperFormat;
      return hasCondensedCallStatement(code) ? "condensed" : "codeline";
    }
    return "expanded";
  }

  if (nicknamePrefixRegex.test(code)) return "expanded";
  if (lambdaDefinitionRegex.test(code)) return "expanded";
  if (typedLambdaDefinitionRegex.test(code)) return "expanded";
  if (lambdaValueDefinitionRegex.test(code)) return "expanded";
  if (variableWrapperDefinitionRegex.test(code)) return "expanded";
  if (typedDefinitionRegex.test(code)) return "expanded";
  if (hasTopLevelDoubleColon(code)) return "expanded";
  const wrapperFormat = detectWrapperFormat(code);
  if (wrapperFormat !== null) return wrapperFormat;
  if (hasCondensedCallStatement(code)) return "condensed";
  return "codeline";
};
