import { localize } from "lib/i18n/messages";
import { StructuralParseError } from "lib/transformers/parseErrors";

export type MlTokenKind =
  | "Name"
  | "LParen"
  | "RParen"
  | "Equals"
  | "Semicolon"
  | "Arrow"
  | "EOI";

export interface MlToken {
  kind: MlTokenKind;
  text: string;
  line: number;
  column: number;
}

export const mlParseError = (
  line: number,
  column: number,
  expectedKey: string
): StructuralParseError =>
  new StructuralParseError(
    localize(
      "message.error.parser.ml-parse-error",
      line,
      column,
      localize(`message.error.parser.${expectedKey}`)
    )
  );

const isWhitespace = (char: string): boolean =>
  char === " " || char === "\t" || char === "\r" || char === "\n";

const isNameDelimiter = (char: string): boolean =>
  char === "(" || char === ")" || char === "=" || char === ";" || char === "#";

export const tokenizeMl = (source: string): MlToken[] => {
  const tokens: MlToken[] = [];
  let index = 0;
  let line = 1;
  let column = 1;

  const advance = (): string => {
    const char = source[index++]!;
    if (char === "\r") {
      if (source[index] === "\n") index++;
      line += 1;
      column = 1;
    } else if (char === "\n") {
      line += 1;
      column = 1;
    } else {
      column += 1;
    }
    return char;
  };

  while (index < source.length) {
    const char = source[index]!;

    if (isWhitespace(char)) {
      advance();
      continue;
    }

    if (char === "#") {
      while (
        index < source.length &&
        source[index] !== "\n" &&
        source[index] !== "\r"
      ) {
        advance();
      }
      continue;
    }

    const tokenLine = line;
    const tokenColumn = column;

    if (char === "(") {
      advance();
      tokens.push({
        kind: "LParen",
        text: "(",
        line: tokenLine,
        column: tokenColumn,
      });
      continue;
    }
    if (char === ")") {
      advance();
      tokens.push({
        kind: "RParen",
        text: ")",
        line: tokenLine,
        column: tokenColumn,
      });
      continue;
    }
    if (char === "=") {
      advance();
      tokens.push({
        kind: "Equals",
        text: "=",
        line: tokenLine,
        column: tokenColumn,
      });
      continue;
    }
    if (char === ";") {
      advance();
      tokens.push({
        kind: "Semicolon",
        text: ";",
        line: tokenLine,
        column: tokenColumn,
      });
      continue;
    }
    if (char === "-" && source[index + 1] === ">") {
      advance();
      advance();
      tokens.push({
        kind: "Arrow",
        text: "->",
        line: tokenLine,
        column: tokenColumn,
      });
      continue;
    }

    let text = "";
    while (index < source.length) {
      const current = source[index]!;
      if (isWhitespace(current) || isNameDelimiter(current)) break;
      if (current === "-" && source[index + 1] === ">") break;
      text += advance();
    }

    if (text.length === 0) {
      throw mlParseError(tokenLine, tokenColumn, "ml-expected-program");
    }

    tokens.push({
      kind: "Name",
      text,
      line: tokenLine,
      column: tokenColumn,
    });
  }

  tokens.push({
    kind: "EOI",
    text: "EOF",
    line,
    column,
  });

  return tokens;
};
