import {
  createI18n,
  flattenScalars,
  isTokenString,
  isTranslationMethod,
  isTranslatedString,
  lookup,
  mergeLocaleModules,
} from "lib/i18n/resolve";
import {
  validateLocaleMeta,
  validateLocaleTree,
  validateLocaleTrees,
} from "lib/i18n/validate";
import { MarkupError, parseMarkup } from "lib/i18n/markup";
import { localizeList, unescapeId } from "lib/i18n/namedArray";
import {
  clearAspectStringCache,
  getAspectStrings,
  getAspectStringsForClass,
  tryGetAspectStrings,
  tryGetAspectStringsForClass,
} from "lib/i18n/aspects";
import {
  clearOperatorStringCache,
  getOperatorStrings,
  tryGetOperatorStrings,
  tryGetOperatorStringsForClass,
} from "lib/i18n/operators";
import { DEFAULT_LOCALE, stripBasePath } from "lib/i18n/locale";
import {
  configureRuntime,
  getRuntimeLocale,
  localizeRuntimeCount,
  runtimeNode,
  setRuntimeLocale,
} from "lib/i18n/runtime";
import {
  localizeRegistryName,
  localizeRegistryTooltip,
  registryStringKey,
} from "lib/i18n/registry";
import { localizeDoc } from "lib/i18n/docs";
import { messageTemplate } from "lib/i18n/messages";
import { renderEntryHtml } from "lib/i18n/entryHtml";

const build = (modules: Record<string, unknown>) => mergeLocaleModules(modules);
const messages = (tree: ReturnType<typeof build>) =>
  validateLocaleTree(tree).map((issue) => `${issue.path}: ${issue.message}`);

describe("I18n edge cases", () => {
  it("testResolveHelpers", () => {
    expect(isTranslationMethod("upstream")).toBe(true);
    expect(isTranslationMethod("machine")).toBe(true);
    expect(isTranslationMethod([])).toBe(false);
    expect(isTranslationMethod({ author: "A" })).toBe(true);
    expect(isTranslationMethod({ author: "A", extra: true })).toBe(false);
    expect(isTokenString([])).toBe(false);
    expect(
      isTranslatedString({
        translation: "Hallo",
        method: "upstream",
      })
    ).toBe(true);
    expect(
      build({
        "a.json": {
          ui: {
            translated: { translation: "Hallo", method: "upstream" },
          },
        },
      })
    ).toHaveProperty("ui");
    expect(() =>
      build({
        "a.json": {
          ui: { bad: { translation: 5, method: "upstream" } },
        },
      })
    ).toThrow(/expected/);
    expect(() => build({ "a.json": { ui: { arr: ["ok", 4] } } })).toThrow(
      /arrays may only contain strings/
    );
    expect(
      lookup(build({ "a.json": { ui: { title: "x" } } }), "ui.title.sub")
    ).toBe(undefined);
    expect(
      lookup(build({ "a.json": { ui: { title: "x" } } }), "ui.title")
    ).toBe("x");
    const flat = flattenScalars(build({ "a.json": { ui: { list: ["x"] } } }));
    expect(flat.size).toBe(0);
  });

  it("testResolvePlaceholderAndRawEdgeCases", () => {
    const i18n = createI18n(
      {
        en_US: build({ "en.json": { ui: { app: { title: "Hello %s" } } } }),
      },
      "en_US",
      { dev: false, onWarning: () => undefined }
    );

    expect(i18n.format("%1$s %2$s", "a")).toBe("a %2$s");
    expect(i18n.raw("ui.app.title")).toBe("Hello %s");
    expect(i18n.raw("ui.app.missing")).toBeNull();
    const noDefault = createI18n({}, "en_US");
    expect(noDefault.raw("ui.app.title")).toBeNull();
    expect(i18n.localize("ui.app.title", "world")).toBe("Hello world");
  });

  it("testValidationEdgeCases", () => {
    expect(
      validateLocaleTree(
        build({ "a.json": { ui: { app: { title: "long" } } } }),
        {
          maxStringLength: 2,
        }
      )
    ).toContainEqual({
      path: "ui.app.title",
      message: "string exceeds 2 characters",
    });

    expect(
      messages(
        build({ "a.json": { ui: { arr: { order: "a", entries: {} } } } })
      )
    ).toContain("ui.arr.order: order must be an array of strings");
    expect(
      messages(
        build({ "a.json": { ui: { arr: { order: ["a"], entries: [] } } } })
      )
    ).toContain("ui.arr.entries: entries must be an object");
    expect(
      messages(
        build({
          "a.json": { ui: { arr: { order: [""], entries: { "": "" } } } },
        })
      )
    ).toContain("ui.arr.order: order entries must not be empty");

    const unsupported = {
      ui: { bad: 3 },
    } as unknown as ReturnType<typeof build>;
    expect(messages(unsupported)).toContain(
      'ui.bad: unsupported value type "number"'
    );

    const forbidden = JSON.parse('{"ui":{"__proto__":"x"}}') as ReturnType<
      typeof build
    >;
    expect(messages(forbidden)).toContain("ui.__proto__: forbidden key");

    const reference = build({
      "en.json": { ui: { app: { title: "%2$s %1$s" } } },
    });
    const candidate = build({
      "de.json": { ui: { app: { title: "%1$s %2$s" } } },
    });
    expect(validateLocaleTrees(reference, candidate)).toEqual([]);

    expect(validateLocaleMeta("nope", "en_US")).toEqual([
      { path: "meta.json", message: "must be a JSON object" },
    ]);
    const baseMeta = {
      code: "en_US",
      name: "English",
      direction: "ltr",
      fallback: "en_US",
      translators: [],
    };
    expect(
      validateLocaleMeta({ ...baseMeta, name: "" }, "en_US")
    ).toContainEqual({
      path: "meta.name",
      message: "expected a non-empty string",
    });
    expect(
      validateLocaleMeta({ ...baseMeta, code: "bad" }, "en_US")
    ).toContainEqual({
      path: "meta.code",
      message: 'expected a code like "en_US"',
    });
    expect(
      validateLocaleMeta({ ...baseMeta, translators: [1] }, "en_US")
    ).toContainEqual({
      path: "meta.translators",
      message: "expected an array of names",
    });
  });

  it("testMarkupEdgeCases", () => {
    expect(parseMarkup("").spans).toEqual([]);
    expect(parseMarkup("a & b").spans).toEqual([{ text: "a & b" }]);
    expect(() => parseMarkup('<link href="">x</link>')).toThrow(
      /must not be empty/
    );
    expect(() => parseMarkup('<link href="a\u0001b">x</link>')).toThrow(
      /control characters/
    );
    expect(() => parseMarkup("<123>")).toThrow(MarkupError);
    expect(() => parseMarkup("<b>x</b foo>")).toThrow(/cannot have attributes/);
  });

  it("testNamedArrayHelpers", () => {
    expect(unescapeId("a~1b~0c")).toBe("a.b~c");
    expect(localizeList(null)).toEqual([]);
    expect(localizeList({ order: "bad" })).toEqual([]);
    expect(
      localizeList({
        order: ["a", "b", "c"],
        entries: {
          a: { rawString: "Hi {name}", tokens: { name: "Steve" } },
          b: { translation: "Hallo", method: "upstream" },
        },
      })
    ).toEqual(["Hi Steve", "Hallo", "c"]);
  });

  it("testAspectAndOperatorFallbacks", () => {
    clearAspectStringCache();
    clearOperatorStringCache();
    expect(tryGetAspectStrings("", "x")).toBeUndefined();
    expect(tryGetAspectStringsForClass({}, "x")).toBeUndefined();
    expect(getAspectStringsForClass({}, "x").displayName).toBe("x");
    expect(tryGetOperatorStrings("", "x")).toBeUndefined();
    expect(
      tryGetOperatorStringsForClass({ kind: "string", stringsKey: "missing" })
    ).toBeUndefined();
    expect(getOperatorStrings("string", "missing").fullDisplayName).toBe("");

    configureRuntime(
      {
        en_US: build({
          "a.json": {
            aspect: { x: { Y: { displayName: "Why", settings: "bad" } } },
            operator: {
              integrateddynamics: {
                x: {
                  y: { displayName: "Why" },
                  categories: { x: { name: "X", basename: "" } },
                },
              },
            },
          },
        }),
      },
      DEFAULT_LOCALE
    );
    setRuntimeLocale(DEFAULT_LOCALE);
    expect(getAspectStrings("x", "Y").settings).toEqual({});
    expect(getOperatorStrings("x", "y").fullDisplayName).toBe("X Why");
    expect(getOperatorStrings("x", "missing").fullDisplayName).toBe("");
    expect(localizeRuntimeCount("message.demo.greeting", 2, "x")).toBe(
      "message.demo.greeting.other"
    );
    expect(getRuntimeLocale()).toBe(DEFAULT_LOCALE);
    expect(runtimeNode("aspect.x.Y.displayName")).toBe("Why");
  });

  it("testLocaleRegistryDocsAndMessages", () => {
    expect(stripBasePath("/de_DE/", "/")).toBe("/de_DE/");
    expect(stripBasePath("/", "/app/")).toBe("/");
    expect(stripBasePath("/app", "/app/")).toBe("/");
    expect(registryStringKey("item", "", "name")).toBeUndefined();
    expect(registryStringKey("item", "ns:", "name")).toBeUndefined();
    expect(localizeRegistryName("item", "", "Fallback")).toBe("Fallback");
    const fallback = ["Line"];
    const localized = localizeRegistryTooltip("item", "", fallback);
    expect(localized).toEqual(fallback);
    expect(localized).not.toBe(fallback);

    configureRuntime({ en_US: build({ "a.json": {} }) }, "en_US");
    expect(() => localizeDoc("not.a.docs.key")).toThrow(/Not a docs key/);
    expect(() => localizeDoc("docs." + "missing")).toThrow(/Missing docs key/);
    expect(() => messageTemplate("not.a.message.key")).toThrow(
      /Not a message key/
    );
    expect(() => messageTemplate("message.missing")).toThrow(
      /Missing message key/
    );
  });

  it("testEntryHtmlMissingHead", () => {
    expect(() =>
      renderEntryHtml(
        "<html><head><title>t</title></head><body></body></html>",
        {
          lang: "en",
          dir: "ltr",
          title: "t",
          description: "",
          alternates: [],
        }
      )
    ).not.toThrow();
    expect(() =>
      renderEntryHtml("<html><title>t</title><body></body></html>", {
        lang: "en",
        dir: "ltr",
        title: "t",
        description: "",
        alternates: [],
      })
    ).toThrow(/missing <\/head>/);
  });
});
