const LATIN_ALIASES: Readonly<Record<string, string>> = {
  ß: "ss",
  æ: "ae",
  œ: "oe",
  ø: "o",
  đ: "d",
  ð: "d",
  þ: "th",
  ł: "l",
  ı: "i",
  ħ: "h",
  ŧ: "t",
  ŋ: "n",
  ĸ: "k",
  ſ: "s",
};

const LATIN_ALIAS_RE = /[ßæœøđðþłıħŧŋĸſ]/gu;

const DIGRAPH_EXPANSIONS: Readonly<Record<string, string>> = {
  ä: "ae",
  ö: "oe",
  ü: "ue",
  ß: "ss",
  å: "aa",
  æ: "ae",
  œ: "oe",
  ø: "oe",
  ñ: "ny",
};

const ENE_EXPANSIONS: Readonly<Record<string, string>> = {
  ...DIGRAPH_EXPANSIONS,
  ñ: "nn",
};

const EXPANDABLE_RE = /[äöüßåæœøñ]/gu;
const HAS_EXPANDABLE_RE = /[äöüßåæœøñ]/;

const splitCamelCase = (value: string): string =>
  value.replace(/([a-z0-9])([A-Z])/g, "$1 $2");

const fold = (value: string): string =>
  value
    .normalize("NFKD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(LATIN_ALIAS_RE, (char) => LATIN_ALIASES[char] ?? char)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim();

const expand = (
  value: string,
  expansions: Readonly<Record<string, string>>
): string => value.replace(EXPANDABLE_RE, (char) => expansions[char] ?? char);

export const normalizeSearchText = (value: string): string =>
  fold(splitCamelCase(value));

export const searchVariants = (value: string): string[] => {
  const base = splitCamelCase(value).toLowerCase();
  const variants = [fold(base)];

  if (HAS_EXPANDABLE_RE.test(base)) {
    variants.push(fold(expand(base, DIGRAPH_EXPANSIONS)));

    if (base.includes("ñ")) {
      variants.push(fold(expand(base, ENE_EXPANSIONS)));
    }
  }

  return [...new Set(variants.filter(Boolean))];
};
