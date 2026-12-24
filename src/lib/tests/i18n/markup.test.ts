import { MarkupError, parseMarkup } from "lib/i18n/markup";

describe("TestI18nMarkup", () => {
  it("testParsesCodeAndEmphasis", () => {
    expect(parseMarkup("<code>a.b</code>").spans).toEqual([
      { text: "a.b", code: true },
    ]);
    expect(parseMarkup("<required>x</required>").spans).toEqual([
      { text: "x", emphasis: "required" },
    ]);
    expect(parseMarkup("<optional>y</optional>").spans).toEqual([
      { text: "y", emphasis: "optional" },
    ]);
  });

  it("testParsesNestedBoldAndItalic", () => {
    expect(parseMarkup("<b>bold <i>both</i></b>").spans).toEqual([
      { text: "bold ", bold: true },
      { text: "both", bold: true, italic: true },
    ]);
  });

  it("testDecodesEntities", () => {
    expect(parseMarkup("a &lt; b &amp; c &#39;d&#39;").spans).toEqual([
      { text: "a < b & c 'd'" },
    ]);
  });

  it("testParsesLinksWithoutLeakingTheHrefIntoTheLabel", () => {
    const parsed = parseMarkup(
      'See <link href="https://example.com">docs</link>.'
    );

    expect(parsed.spans).toEqual([
      { text: "See " },
      { text: "docs", href: "https://example.com" },
      { text: "." },
    ]);
    expect(parsed.links).toEqual([
      { href: "https://example.com", label: [{ text: "docs" }] },
    ]);
  });

  it("testAllowsRelativeAndMailtoLinks", () => {
    expect(
      parseMarkup('<link href="#operator-ARITHMETIC_ADDITION">add</link>').links
    ).toEqual([
      { href: "#operator-ARITHMETIC_ADDITION", label: [{ text: "add" }] },
    ]);
    expect(
      parseMarkup('<link href="mailto:a@example.com">mail</link>').links
    ).toEqual([{ href: "mailto:a@example.com", label: [{ text: "mail" }] }]);
  });

  it("testRejectsUnsafeLinkSchemes", () => {
    for (const href of [
      "javascript:alert(1)",
      "data:text/html,x",
      "vbscript:msgbox",
      "file:///etc/passwd",
    ]) {
      expect(() => parseMarkup(`<link href="${href}">x</link>`)).toThrow(
        MarkupError
      );
    }
  });

  it("testRejectsUnknownTagsAndAttributes", () => {
    expect(() => parseMarkup("<span>x</span>")).toThrow(/Unknown tag/);
    expect(() => parseMarkup('<code class="x">y</code>')).toThrow(
      /does not accept attributes/
    );
    expect(() =>
      parseMarkup('<link href="https://a" rel="nofollow">x</link>')
    ).toThrow(/requires a single href/);
  });

  it("testRejectsUnbalancedMarkup", () => {
    expect(() => parseMarkup("<code>x")).toThrow(/Unclosed tag/);
    expect(() => parseMarkup("<b>x</code>")).toThrow(/Unexpected closing tag/);
    expect(() => parseMarkup("x <")).toThrow(/Unclosed tag/);
    expect(() => parseMarkup("x <>y")).toThrow(/Empty tag/);
  });

  it("testRejectsNestedLinksAndUnknownEntities", () => {
    expect(() =>
      parseMarkup(
        '<link href="https://a"><link href="https://b">x</link></link>'
      )
    ).toThrow(/Nested <link>/);
    expect(() => parseMarkup("&nbsp;")).toThrow(/Unknown entity/);
  });
});
