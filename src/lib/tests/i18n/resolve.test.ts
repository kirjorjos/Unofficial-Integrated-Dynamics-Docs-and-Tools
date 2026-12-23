import {
  createI18n,
  flattenScalars,
  lookup,
  mergeLocaleModules,
} from "lib/i18n/resolve";

const build = (modules: Record<string, unknown>) => mergeLocaleModules(modules);

describe("TestI18nResolve", () => {
  it("testResolvesTokenizedLeaves", () => {
    const tree = build({
      "en.json": {
        ui: {
          app: {
            title: {
              rawString: "Hello {user#1} and {user#2}",
              tokens: { "user#1": "Steve", "user#2": "Alex" },
            },
          },
        },
      },
    });

    expect(lookup(tree, "ui.app.title")).toBe("Hello Steve and Alex");
    expect(() =>
      build({
        "bad.json": {
          ui: {
            app: {
              title: { rawString: "Hello", tokens: { name: "Steve" } },
            },
          },
        },
      })
    ).toThrow(/token "name" is not used/);
  });

  it("testMergesFilesDeterministically", () => {
    const app = { ui: { app: { title: "App", close: "Close" } } };
    const common = { ui: { common: { yes: "Yes" } } };
    const first = build({ "ui/app.json": app, "ui/common.json": common });
    const second = build({ "ui/common.json": common, "ui/app.json": app });

    expect(JSON.stringify(first)).toBe(JSON.stringify(second));
  });

  it("testRejectsDuplicateKeys", () => {
    expect(() =>
      build({
        "a.json": { ui: { app: { title: "One" } } },
        "b.json": { ui: { app: { title: "Two" } } },
      })
    ).toThrow(/defined more than once/);
  });

  it("testRejectsForbiddenKeys", () => {
    expect(() =>
      build({ "a.json": { ui: JSON.parse('{"__proto__": {}}') } })
    ).toThrow(/forbidden key/);
  });

  it("testRejectsNonObjectModules", () => {
    expect(() => build({ "a.json": [] })).toThrow(/expected a JSON object/);
  });

  it("testRejectsUnsupportedJsonValues", () => {
    expect(() => build({ "a.json": { ui: { app: { count: 3 } } } })).toThrow(
      /unsupported JSON value/
    );
  });

  it("testFlattensScalarsAndSkipsNamedArrays", () => {
    const tree = build({
      "ops.json": {
        operator: {
          integrateddynamics: {
            string: {
              split_on: {
                displayName: "Split On",
                nicknames: {
                  order: ["splitOn"],
                  entries: { splitOn: "splitOn" },
                },
              },
            },
          },
        },
      },
    });

    expect([...flattenScalars(tree).keys()]).toEqual([
      "operator.integrateddynamics.string.split_on.displayName",
    ]);
  });

  it("testLooksUpNestedValues", () => {
    const tree = build({ "a.json": { ui: { app: { title: "App" } } } });

    expect(lookup(tree, "ui.app.title")).toBe("App");
    expect(lookup(tree, "ui.app.missing")).toBeUndefined();
    expect(lookup(tree, "ui.app")).toBeUndefined();
  });

  it("testFallsBackToEnglishAndKeepsEmptyStrings", () => {
    const locales = {
      en_US: build({
        "en.json": {
          ui: {
            app: { title: "Hello %s", empty: "", nothing: null },
          },
        },
      }),
      de_DE: build({
        "de.json": {
          ui: { app: { title: null, empty: "", nothing: null } },
        },
      }),
    };
    const i18n = createI18n(locales, "en_US");

    i18n.setActiveLocale("de_DE");

    expect(i18n.localize("ui.app.title", "world")).toBe("Hello world");
    expect(i18n.localize("ui.app.nothing")).toBe("ui.app.nothing");
    expect(i18n.tOptional("ui.app.nothing")).toBeUndefined();
    expect(i18n.localize("ui.app.empty")).toBe("");
    expect(i18n.tOptional("ui.app.empty")).toBeUndefined();
    expect(i18n.getActiveLocale()).toBe("de_DE");
  });

  it("testHumanizesMissingDisplayNames", () => {
    const i18n = createI18n({ en_US: build({ "en.json": {} }) }, "en_US");

    expect(
      i18n.localize("operator.integrateddynamics.string.split_on.displayName")
    ).toBe("Split On");
  });

  it("testSelectsPluralSiblings", () => {
    const i18n = createI18n(
      {
        en_US: build({
          "en.json": {
            ui: {
              app: { entries: { one: "%s entry", other: "%s entries" } },
            },
          },
        }),
      },
      "en_US"
    );

    expect(i18n.tn("ui.app.entries", 1, 1)).toBe("1 entry");
    expect(i18n.tn("ui.app.entries", 2, 2)).toBe("2 entries");
  });

  it("testRejectsUnknownLocale", () => {
    const i18n = createI18n({ en_US: build({ "en.json": {} }) }, "en_US");

    expect(() => i18n.setActiveLocale("xx_XX")).toThrow(/Unknown locale/);
  });

  it("testFormatsMinecraftStylePlaceholders", () => {
    const i18n = createI18n({ en_US: build({ "en.json": {} }) }, "en_US", {
      dev: true,
    });

    expect(i18n.format("%s + %s = %1$s%%", "a", "b")).toBe("a + b = a%");
    expect(i18n.format("%s", 1, 2, 3)).toBe("1");
    expect(i18n.format("%d", 3)).toBe("%d");
    expect(i18n.format("100%")).toBe("100%");
  });

  it("testThrowsOnMissingArgumentInDev", () => {
    const i18n = createI18n({ en_US: build({ "en.json": {} }) }, "en_US", {
      dev: true,
    });

    expect(() => i18n.format("%s %s", "a")).toThrow(/Missing format argument/);
  });

  it("testWarnsOncePerMessageInProduction", () => {
    const warnings: string[] = [];
    const i18n = createI18n({ en_US: build({ "en.json": {} }) }, "en_US", {
      dev: false,
      onWarning: (message) => warnings.push(message),
    });

    expect(i18n.format("%s")).toBe("%s");
    expect(i18n.format("%s")).toBe("%s");
    expect(warnings).toHaveLength(1);
  });
});
