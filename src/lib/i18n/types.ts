import type { DocLink, DocSpan } from "../transformers/inputDocs";

export type LocaleCode = string;

export interface LocaleMeta {
  code: LocaleCode;
  name: string;
  direction: "ltr" | "rtl";
  fallback: LocaleCode;
  translators: string[];
}

export type TranslationMethod = "upstream" | "machine" | { author: string };

export interface TokenString {
  rawString: string;
  tokens: Record<string, string>;
}

export interface TranslatedTokenString extends TokenString {
  method: TranslationMethod;
}

export interface TranslatedString {
  translation: string;
  method: TranslationMethod;
}

export type TranslationScalar = string | null;

export type TranslationNode =
  | TranslationScalar
  | TranslationNode[]
  | { [key: string]: TranslationNode };

export type LocaleTree = { [key: string]: TranslationNode };

export interface NamedArray {
  order: string[];
  entries: Record<string, TranslationScalar>;
}

export type MarkupSpan = DocSpan & {
  bold?: boolean;
  italic?: boolean;
  href?: string;
};

export interface MarkupBlock {
  spans: MarkupSpan[];
  links: DocLink[];
}
