export type EntryHtmlAlternate = {
  hreflang: string;
  href: string;
};

export type EntryHtmlOptions = {
  lang: string;
  dir: "ltr" | "rtl";
  title: string;
  description: string;
  alternates: readonly EntryHtmlAlternate[];
  canonicalHref?: string;
  xDefaultHref?: string;
  /** Pre-rendered summary shown only when scripts are unavailable. */
  noscriptHtml?: string;
};

const escapeAttribute = (value: string): string =>
  value
    .replace(/&/g, "&amp;")
    .replace(/"/g, "&quot;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;");

const escapeText = (value: string): string =>
  value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

const headLinks = (options: EntryHtmlOptions): string[] => {
  const tags: string[] = [];

  if (options.canonicalHref !== undefined) {
    tags.push(
      `<link rel="canonical" href="${escapeAttribute(options.canonicalHref)}" />`
    );
  }

  if (options.description !== "") {
    tags.push(
      `<meta name="description" content="${escapeAttribute(options.description)}" />`
    );
  }

  for (const alternate of options.alternates) {
    tags.push(
      `<link rel="alternate" hreflang="${escapeAttribute(alternate.hreflang)}" href="${escapeAttribute(alternate.href)}" />`
    );
  }

  if (options.xDefaultHref !== undefined) {
    tags.push(
      `<link rel="alternate" hreflang="x-default" href="${escapeAttribute(options.xDefaultHref)}" />`
    );
  }

  return tags;
};

export const renderEntryHtml = (
  html: string,
  options: EntryHtmlOptions
): string => {
  if (!/<html\b[^>]*>/i.test(html)) {
    throw new Error("entry html: missing <html> element");
  }

  if (!/<title>[\s\S]*?<\/title>/i.test(html)) {
    throw new Error("entry html: missing <title> element");
  }

  if (!/<\/head>/i.test(html)) {
    throw new Error("entry html: missing </head>");
  }

  const tags = headLinks(options);
  const head = tags.length === 0 ? "" : `\n    ${tags.join("\n    ")}`;

  return html
    .replace(
      /<html\b[^>]*>/i,
      `<html lang="${escapeAttribute(options.lang)}" dir="${options.dir}">`
    )
    .replace(
      /<title>[\s\S]*?<\/title>/i,
      `<title>${escapeText(options.title)}</title>`
    )
    .replace(/<\/head>/i, `${head}\n  </head>`)
    .replace(
      /<\/body>/i,
      options.noscriptHtml === undefined
        ? "</body>"
        : `  <noscript>\n${options.noscriptHtml}\n  </noscript>\n</body>`
    );
};
