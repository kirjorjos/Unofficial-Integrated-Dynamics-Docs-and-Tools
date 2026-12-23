import { renderEntryHtml } from "lib/i18n/entryHtml";

const SOURCE = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <title>Plain title</title>
  </head>
  <body>
    <div id="app"></div>
  </body>
</html>
`;

const OPTIONS = {
  lang: "de-DE",
  dir: "ltr" as const,
  title: "Deutsch - Unofficial Integrated Dynamics Docs and Tools",
  description: "Beschreibung",
  alternates: [
    { hreflang: "de-DE", href: "https://example.test/docs/de_DE/" },
    { hreflang: "en-US", href: "https://example.test/docs/en_US/" },
  ],
  canonicalHref: "https://example.test/docs/de_DE/",
  xDefaultHref: "https://example.test/docs/",
};

describe("EntryHtml", () => {
  it("testRewritesLanguageDirectionAndTitle", () => {
    const html = renderEntryHtml(SOURCE, OPTIONS);

    expect(html).toContain('<html lang="de-DE" dir="ltr">');
    expect(html).toContain(`<title>${OPTIONS.title}</title>`);
    expect(html).not.toContain("Plain title");
    expect(html).toContain('<div id="app"></div>');
  });
  it("testAddsDescriptionAndAlternatesToTheHead", () => {
    const html = renderEntryHtml(SOURCE, OPTIONS);

    expect(html).toContain(
      '<link rel="canonical" href="https://example.test/docs/de_DE/" />'
    );
    expect(html).toContain(
      '<meta name="description" content="Beschreibung" />'
    );
    for (const alternate of OPTIONS.alternates) {
      expect(html).toContain(
        `<link rel="alternate" hreflang="${alternate.hreflang}" href="${alternate.href}" />`
      );
    }
    expect(html).toContain(
      '<link rel="alternate" hreflang="x-default" href="https://example.test/docs/" />'
    );
    expect(html.indexOf("description")).toBeLessThan(html.indexOf("</head>"));
  });

  it("testOmitsAnEmptyDescriptionAndAMissingCanonical", () => {
    const html = renderEntryHtml(SOURCE, {
      ...OPTIONS,
      description: "",
      canonicalHref: undefined,
    });

    expect(html).not.toContain('name="description"');
    expect(html).not.toContain('rel="canonical"');
    expect(html).toContain('hreflang="x-default"');
  });

  it("testEscapesAttributeAndTextValues", () => {
    const html = renderEntryHtml(SOURCE, {
      ...OPTIONS,
      title: 'A "quoted" <title> & more',
      description: 'A "quoted" description & more',
      alternates: [
        { hreflang: "de-DE", href: "https://example.test/a?b=1&c=2" },
      ],
    });

    expect(html).toContain(
      '<title>A "quoted" &lt;title&gt; &amp; more</title>'
    );
    expect(html).toContain(
      'content="A &quot;quoted&quot; description &amp; more"'
    );
    expect(html).toContain('href="https://example.test/a?b=1&amp;c=2"');
  });

  it("testRejectsHtmlWithoutATitle", () => {
    expect(() =>
      renderEntryHtml("<html><head></head></html>", OPTIONS)
    ).toThrow("entry html: missing <title> element");
    expect(() => renderEntryHtml("<head></head>", OPTIONS)).toThrow(
      "entry html: missing <html> element"
    );
  });
});
