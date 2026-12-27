import {
  tokenizeMl,
  mlParseError,
  type MlToken,
} from "lib/transformers/mlLexer";

export type MlExpr =
  | { kind: "name"; name: string; line: number; column: number }
  | {
      kind: "app";
      fn: MlExpr;
      arg: MlExpr;
      line: number;
      column: number;
    }
  | {
      kind: "lambda";
      params: string[];
      body: MlExpr;
      line: number;
      column: number;
    }
  | {
      kind: "let";
      name: string;
      params: string[];
      value: MlExpr;
      body: MlExpr;
      line: number;
      column: number;
    };

export interface MlTopDefinition {
  name: string;
  params: string[];
  value: MlExpr;
  line: number;
  column: number;
}

export interface MlProgram {
  definitions: MlTopDefinition[];
}

class MlParser {
  private pos = 0;

  constructor(private readonly tokens: MlToken[]) {}

  private peek(): MlToken {
    return this.tokens[this.pos]!;
  }

  private next(): MlToken {
    return this.tokens[this.pos++]!;
  }

  private isName(token: MlToken, value?: string): boolean {
    return (
      token.kind === "Name" && (value === undefined || token.text === value)
    );
  }

  private expectName(expectedKey = "ml-expected-name"): MlToken {
    const token = this.peek();
    if (token.kind !== "Name") {
      throw mlParseError(token.line, token.column, expectedKey);
    }
    return this.next();
  }

  parseProgram(): MlProgram {
    const definitions: MlTopDefinition[] = [];
    while (this.peek().kind !== "EOI") {
      const token = this.peek();
      if (!this.isName(token, "let")) {
        throw mlParseError(
          token.line,
          token.column,
          definitions.length === 0
            ? "ml-expected-program"
            : "ml-expected-eoi-or-let"
        );
      }
      definitions.push(this.parseTopLevelLet());
    }
    return { definitions };
  }

  private parseTopLevelLet(): MlTopDefinition {
    const letToken = this.next();
    const nameToken = this.expectName();
    const params = this.parseParamNames();
    const arrowToken = this.peek();
    if (arrowToken.kind !== "Equals") {
      throw mlParseError(
        arrowToken.line,
        arrowToken.column,
        "ml-expected-name"
      );
    }
    this.next();
    const value = this.parseExpr();
    const semicolon = this.peek();
    if (semicolon.kind !== "Semicolon") {
      throw mlParseError(
        semicolon.line,
        semicolon.column,
        "ml-expected-name-let-fun"
      );
    }
    this.next();
    return {
      name: nameToken.text,
      params,
      value,
      line: letToken.line,
      column: letToken.column,
    };
  }

  private parseParamNames(): string[] {
    const params: string[] = [];
    while (this.peek().kind === "Name") {
      params.push(this.next().text);
    }
    return params;
  }

  private parseExpr(): MlExpr {
    const start = this.peek();

    if (this.isName(start, "let")) {
      const local = this.tryParseLocalLet();
      if (local !== null) return local;
    }
    if (this.isName(start, "fun")) {
      const lambda = this.tryParseLambda();
      if (lambda !== null) return lambda;
    }

    let expr = this.parseTerm();
    while (this.canStartTerm()) {
      const arg = this.parseTerm();
      expr = {
        kind: "app",
        fn: expr,
        arg,
        line: expr.line,
        column: expr.column,
      };
    }
    return expr;
  }

  private tryParseLocalLet(): MlExpr | null {
    const saved = this.pos;
    const letToken = this.next();
    if (this.peek().kind !== "Name") {
      this.pos = saved;
      return null;
    }
    const nameToken = this.next();
    const params = this.parseParamNames();
    if (this.peek().kind !== "Equals") {
      this.pos = saved;
      return null;
    }
    this.next();
    const value = this.parseExpr();
    if (!this.isName(this.peek(), "in")) {
      const token = this.peek();
      throw mlParseError(
        token.line,
        token.column,
        "ml-expected-name-let-fun-in"
      );
    }
    this.next();
    const body = this.parseExpr();
    return {
      kind: "let",
      name: nameToken.text,
      params,
      value,
      body,
      line: letToken.line,
      column: letToken.column,
    };
  }

  private tryParseLambda(): MlExpr | null {
    const saved = this.pos;
    try {
      const funToken = this.next();
      if (this.peek().kind !== "Name") {
        this.pos = saved;
        return null;
      }
      const params: string[] = [];
      while (this.peek().kind === "Name") {
        params.push(this.next().text);
      }
      if (this.peek().kind !== "Arrow") {
        this.pos = saved;
        return null;
      }
      this.next();
      const body = this.parseExpr();
      return {
        kind: "lambda",
        params,
        body,
        line: funToken.line,
        column: funToken.column,
      };
    } catch {
      this.pos = saved;
      return null;
    }
  }

  private canStartTerm(): boolean {
    const token = this.peek();
    if (token.kind === "LParen") return true;
    if (token.kind !== "Name") return false;
    return token.text !== "in";
  }

  private parseTerm(): MlExpr {
    const token = this.peek();

    if (token.kind === "LParen") {
      this.next();
      const expr = this.parseExpr();
      const close = this.peek();
      if (close.kind !== "RParen") {
        throw mlParseError(close.line, close.column, "ml-expected-term");
      }
      this.next();
      return expr;
    }

    if (token.kind === "Name") {
      if (token.text === "in") {
        throw mlParseError(token.line, token.column, "ml-expected-term");
      }
      if (token.text === "let") {
        const local = this.tryParseLocalLet();
        if (local !== null) return local;
      }
      if (token.text === "fun") {
        const lambda = this.tryParseLambda();
        if (lambda !== null) return lambda;
      }
      this.next();
      return {
        kind: "name",
        name: token.text,
        line: token.line,
        column: token.column,
      };
    }

    throw mlParseError(token.line, token.column, "ml-expected-term");
  }
}

export const parseMlLegacy = (source: string): MlProgram =>
  new MlParser(tokenizeMl(source)).parseProgram();

const stripExtensionComments = (source: string): string | null => {
  let out = "";
  let index = 0;
  let changed = false;
  const length = source.length;

  while (index < length) {
    const char = source[index]!;

    if (char === "#") {
      const start = index;
      while (
        index < length &&
        source[index] !== "\n" &&
        source[index] !== "\r"
      ) {
        index++;
      }
      out += source.slice(start, index);
      continue;
    }

    if (char === "/" && source[index + 1] === "/") {
      changed = true;
      out += "  ";
      index += 2;
      while (
        index < length &&
        source[index] !== "\n" &&
        source[index] !== "\r"
      ) {
        out += " ";
        index++;
      }
      continue;
    }

    if (char === "/" && source[index + 1] === "*") {
      changed = true;
      out += "  ";
      index += 2;
      let closed = false;
      while (index < length) {
        if (source[index] === "*" && source[index + 1] === "/") {
          out += "  ";
          index += 2;
          closed = true;
          break;
        }
        const current = source[index]!;
        out += current === "\n" || current === "\r" ? current : " ";
        index++;
      }
      if (!closed) return null;
      continue;
    }

    out += char;
    index++;
  }

  return changed ? out : null;
};

export const parseMl = (source: string): MlProgram => {
  let legacyError: unknown;
  try {
    return parseMlLegacy(source);
  } catch (error) {
    legacyError = error;
  }

  const stripped = stripExtensionComments(source);
  if (stripped !== null) {
    try {
      return parseMlLegacy(stripped);
    } catch {}
  }

  throw legacyError;
};
