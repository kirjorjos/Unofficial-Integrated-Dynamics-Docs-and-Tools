import type { DocLink } from "../transformers/inputDocs";
import type { MarkupBlock, MarkupSpan } from "./types";

export class MarkupError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "MarkupError";
  }
}

const TAGS = new Set(["code", "b", "i", "required", "optional", "link"]);
const SAFE_SCHEMES = new Set(["https:", "http:", "mailto:"]);
const ENTITIES: Record<string, string> = {
  lt: "<",
  gt: ">",
  amp: "&",
  quot: '"',
  "#39": "'",
};

interface SpanStyle {
  code: boolean;
  bold: boolean;
  italic: boolean;
  emphasis?: "required" | "optional";
  href?: string;
}

interface OpenTag {
  tag: string;
  style: SpanStyle;
  link?: DocLink;
}

const matchesStyle = (span: MarkupSpan, style: SpanStyle): boolean =>
  Boolean(span.code) === style.code &&
  Boolean(span.bold) === style.bold &&
  Boolean(span.italic) === style.italic &&
  span.emphasis === style.emphasis &&
  span.href === style.href;

const appendSpan = (
  spans: MarkupSpan[],
  text: string,
  style: SpanStyle
): void => {
  if (text === "") {
    return;
  }

  const previous = spans[spans.length - 1];

  if (previous !== undefined && matchesStyle(previous, style)) {
    previous.text += text;
    return;
  }

  const span: MarkupSpan = { text };

  if (style.code) {
    span.code = true;
  }

  if (style.bold) {
    span.bold = true;
  }

  if (style.italic) {
    span.italic = true;
  }

  if (style.emphasis !== undefined) {
    span.emphasis = style.emphasis;
  }

  if (style.href !== undefined) {
    span.href = style.href;
  }

  spans.push(span);
};

const applyTag = (style: SpanStyle, tag: string): SpanStyle => {
  const next: SpanStyle = { ...style };

  if (tag === "code") {
    next.code = true;
  } else if (tag === "b") {
    next.bold = true;
  } else if (tag === "i") {
    next.italic = true;
  } else if (tag === "required") {
    next.emphasis = "required";
  } else if (tag === "optional") {
    next.emphasis = "optional";
  }

  return next;
};

const validateHref = (href: string): void => {
  if (href === "") {
    throw new MarkupError("link href must not be empty");
  }

  if (/[\u0000-\u001F\u007F-\u009F]/.test(href)) {
    throw new MarkupError(`link href contains control characters: ${href}`);
  }

  const scheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.exec(href)?.[0].toLowerCase();

  if (scheme !== undefined && !SAFE_SCHEMES.has(scheme)) {
    throw new MarkupError(`Unsafe link scheme "${scheme}" in ${href}`);
  }
};

export function parseMarkup(value: string): MarkupBlock {
  const spans: MarkupSpan[] = [];
  const links: DocLink[] = [];
  const stack: OpenTag[] = [];
  let index = 0;

  const currentStyle = (): SpanStyle =>
    stack.length === 0
      ? { code: false, bold: false, italic: false }
      : stack[stack.length - 1]!.style;

  const appendText = (text: string): void => {
    const style = currentStyle();
    appendSpan(spans, text, style);

    for (let depth = stack.length - 1; depth >= 0; depth -= 1) {
      const link = stack[depth]!.link;

      if (link !== undefined) {
        const labelStyle: SpanStyle = {
          code: style.code,
          bold: style.bold,
          italic: style.italic,
          ...(style.emphasis === undefined ? {} : { emphasis: style.emphasis }),
        };
        appendSpan(link.label as MarkupSpan[], text, labelStyle);
        break;
      }
    }
  };

  while (index < value.length) {
    const character = value.charAt(index);

    if (character === "<") {
      const end = value.indexOf(">", index + 1);

      if (end === -1) {
        throw new MarkupError(`Unclosed tag in "${value}"`);
      }

      const raw = value.slice(index + 1, end).trim();

      if (raw === "") {
        throw new MarkupError(`Empty tag in "${value}"`);
      }

      const closing = raw.startsWith("/");
      const body = closing ? raw.slice(1).trim() : raw;
      const name = /^([a-zA-Z]+)/.exec(body)?.[1]?.toLowerCase();

      if (name === undefined) {
        throw new MarkupError(`Invalid tag "<${raw}>" in "${value}"`);
      }

      if (!TAGS.has(name)) {
        throw new MarkupError(`Unknown tag "<${name}>" in "${value}"`);
      }

      if (closing) {
        if (body !== name) {
          throw new MarkupError(
            `Closing tag "</${body}>" cannot have attributes in "${value}"`
          );
        }

        const open = stack[stack.length - 1];

        if (open === undefined || open.tag !== name) {
          throw new MarkupError(
            `Unexpected closing tag "</${name}>" in "${value}"`
          );
        }

        stack.pop();
        index = end + 1;
        continue;
      }

      const attributes = body.slice(name.length).trim();

      if (name !== "link") {
        if (attributes !== "") {
          throw new MarkupError(
            `Tag "<${name}>" does not accept attributes in "${value}"`
          );
        }

        stack.push({ tag: name, style: applyTag(currentStyle(), name) });
        index = end + 1;
        continue;
      }

      const href = /^href\s*=\s*"([^"]*)"$/.exec(attributes)?.[1];

      if (href === undefined) {
        throw new MarkupError(
          `<link> requires a single href="..." attribute in "${value}"`
        );
      }

      if (stack.some((open) => open.link !== undefined)) {
        throw new MarkupError(`Nested <link> tags in "${value}"`);
      }

      validateHref(href);

      const link: DocLink = { label: [], href };
      links.push(link);
      stack.push({
        tag: "link",
        style: { ...currentStyle(), href },
        link,
      });
      index = end + 1;
      continue;
    }

    if (character === "&") {
      const entity = /^&([a-zA-Z#0-9]+);/.exec(value.slice(index));

      if (entity !== null) {
        const decoded = ENTITIES[entity[1]!];

        if (decoded === undefined) {
          throw new MarkupError(
            `Unknown entity "&${entity[1]};" in "${value}"`
          );
        }

        appendText(decoded);
        index += entity[0].length;
        continue;
      }

      appendText("&");
      index += 1;
      continue;
    }

    appendText(character);
    index += 1;
  }

  if (stack.length > 0) {
    throw new MarkupError(
      `Unclosed tag "<${stack[stack.length - 1]!.tag}>" in "${value}"`
    );
  }

  return { spans, links };
}
