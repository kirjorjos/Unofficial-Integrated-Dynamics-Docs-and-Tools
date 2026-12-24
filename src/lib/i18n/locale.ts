import enUSMeta from "./lang/en_US/meta.json";

export const DEFAULT_LOCALE: string = enUSMeta.code;
export const LOCALE_CODE_RE = /^[a-z]{2}_[A-Z]{2}$/;

export const normalizeLocaleCode = (value: string): string =>
  value.replace(/-/g, "_");

const normalizeBasePath = (base: string): string => {
  const trimmed = base.replace(/^\/+|\/+$/g, "");
  return trimmed === "" ? "/" : `/${trimmed}/`;
};

export const stripBasePath = (pathname: string, base = "/"): string => {
  const normalizedBase = normalizeBasePath(base);

  if (normalizedBase === "/") {
    return pathname;
  }

  if (pathname === normalizedBase.slice(0, -1)) {
    return "/";
  }

  if (pathname.startsWith(normalizedBase)) {
    return `/${pathname.slice(normalizedBase.length)}`;
  }

  return pathname;
};

export const resolveLocaleFromPath = (
  pathname: string,
  supported: readonly string[] = [DEFAULT_LOCALE],
  base = "/"
): string => {
  const relativePath = stripBasePath(pathname, base);
  const [first] = relativePath.split("/").filter((segment) => segment !== "");

  if (first === undefined) return DEFAULT_LOCALE;

  const candidate = normalizeLocaleCode(first);
  return supported.includes(candidate) ? candidate : DEFAULT_LOCALE;
};

export const localePath = (code: string, base = "/"): string =>
  `${normalizeBasePath(base)}${normalizeLocaleCode(code)}/`;

export const localeHref = (
  code: string,
  hash: string,
  base = "/",
  search = ""
): string => {
  const suffix = hash.startsWith("#") ? hash : `#${hash}`;
  const query =
    search === "" ? "" : search.startsWith("?") ? search : `?${search}`;
  return `${localePath(code, base)}${query}${suffix}`;
};

export const hasLocalePrefix = (
  pathname: string,
  supported: readonly string[],
  base = "/"
): boolean => {
  const relativePath = stripBasePath(pathname, base);
  const [first] = relativePath.split("/").filter((segment) => segment !== "");
  return first !== undefined && supported.includes(normalizeLocaleCode(first));
};
