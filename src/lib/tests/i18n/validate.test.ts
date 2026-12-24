import { mergeLocaleModules } from "lib/i18n/resolve";
import type { LocaleTree } from "lib/i18n/types";
import {
  validateLocaleMeta,
  validateLocaleTree,
  validateLocaleTrees,
} from "lib/i18n/validate";

const build = (modules: Record<string, unknown>) => mergeLocaleModules(modules);

const messages = (tree: LocaleTree) =>
  validateLocaleTree(tree).map((issue) => `${issue.path}: ${issue.message}`);

const arrayTree = (order: string[], entries: Record<string, string | null>) =>
  build({
    "a.json": {
      operator: { string: { split_on: { nicknames: { order, entries } } } },
    },
  });

describe("TestI18nValidate", () => {
  it("testAcceptsAValidTree", () => {
    const tree = build({
      "ops.json": {
        operator: {
          integrateddynamics: {
            string: {
              split_on: {
                displayName: "Split On",
                tooltipInfo: null,
                nicknames: {
                  order: ["splitOn"],
                  entries: { splitOn: "splitOn" },
                },
              },
            },
          },
        },
        ui: { app: { title: "Hello %s" } },
        docs: { overview: { summary: "Use <code>x</code>." } },
      },
    });

    expect(validateLocaleTree(tree)).toEqual([]);
  });

  it("testReportsUnknownDomainsAndBareArrays", () => {
    expect(
      messages(build({ "a.json": { theme: { color: "red" } } }))
    ).toContain('theme: unknown top-level domain "theme"');
    expect(messages(build({ "a.json": { ui: { list: ["a"] } } }))).toContain(
      "ui.list: bare arrays are only allowed as a named array's order"
    );
  });

  it("testValidatesNamedArrayAgreement", () => {
    expect(messages(arrayTree(["a", "a"], { a: "a" }))).toContain(
      'operator.string.split_on.nicknames.order: duplicate id "a"'
    );
    expect(messages(arrayTree(["a", "b"], { a: "a" }))).toContain(
      'operator.string.split_on.nicknames.entries: missing entry "b"'
    );
    expect(messages(arrayTree(["a"], { a: "a", b: "b" }))).toContain(
      'operator.string.split_on.nicknames.entries: entry "b" is not listed in order'
    );
    const nonScalarEntry = {
      operator: {
        string: {
          split_on: { nicknames: { order: ["a"], entries: { a: 3 } } },
        },
      },
    } as unknown as LocaleTree;
    expect(messages(nonScalarEntry)).toContain(
      "operator.string.split_on.nicknames.entries.a: entry values must be strings or null"
    );
    expect(
      messages(build({ "a.json": { ui: { arr: { order: ["a"] } } } }))
    ).toContain("ui.arr: named arrays need both order and entries");
  });

  it("testCapsNicknamesAndRejectsDottedIds", () => {
    const order = Array.from({ length: 33 }, (_, index) => `alias${index}`);
    const entries = Object.fromEntries(order.map((id) => [id, id]));

    expect(messages(arrayTree(order, entries))).toContain(
      "operator.string.split_on.nicknames.order: more than 32 nicknames"
    );
    expect(messages(arrayTree(["a.b"], { "a.b": "a.b" }))).toContain(
      'operator.string.split_on.nicknames.order: canonical id "a.b" must escape "." as "~1"'
    );
  });

  it("testRejectsControlsBidiAndUnsupportedPlaceholders", () => {
    expect(
      messages(build({ "a.json": { ui: { app: { bad: "a\u0000b" } } } }))
    ).toContain("ui.app.bad: control characters are not allowed");
    expect(
      messages(build({ "a.json": { ui: { app: { bad: "a\u202Eb" } } } }))
    ).toContain("ui.app.bad: bidi override characters are not allowed");
    expect(
      messages(build({ "a.json": { ui: { app: { bad: "%d items" } } } }))
    ).toContain('ui.app.bad: unsupported placeholder "%d"');
  });

  it("testValidatesDocsMarkupOnlyUnderDocs", () => {
    expect(
      messages(
        build({ "a.json": { docs: { overview: { bad: "<span>x</span>" } } } })
      )
    ).toContain('docs.overview.bad: Unknown tag "<span>" in "<span>x</span>"');
    expect(
      messages(build({ "a.json": { ui: { app: { literal: "a < b" } } } }))
    ).toEqual([]);
  });

  it("testValidatesLocaleMeta", () => {
    const valid = {
      code: "en_US",
      name: "English",
      direction: "ltr",
      fallback: "en_US",
      translators: [],
    };

    expect(validateLocaleMeta(valid, "en_US")).toEqual([]);
    expect(validateLocaleMeta({ ...valid, code: "de_DE" }, "en_US")).toEqual([
      {
        path: "meta.code",
        message: '"de_DE" does not match the folder "en_US"',
      },
    ]);
    expect(
      validateLocaleMeta({ ...valid, direction: "up" }, "en_US")[0]?.path
    ).toBe("meta.direction");
    expect(validateLocaleMeta("nope", "en_US")).toEqual([
      { path: "meta.json", message: "must be a JSON object" },
    ]);
  });

  it("testRejectsFallbacksThatAreNotInstalledLocales", () => {
    const meta = {
      code: "de_DE",
      name: "Deutsch",
      direction: "ltr",
      fallback: "en_UK",
      translators: [],
    };
    const known = ["en_US", "de_DE"];

    expect(validateLocaleMeta(meta, "de_DE", known)).toEqual([
      { path: "meta.fallback", message: '"en_UK" is not a known locale' },
    ]);
    expect(
      validateLocaleMeta({ ...meta, fallback: "en_US" }, "de_DE", known)
    ).toEqual([]);
  });

  it("testComparesPresentKeysAndAllowsPartialLocales", () => {
    const reference = build({
      "en.json": {
        ui: { app: { title: "Hello %s", close: "Close" } },
      },
    });
    const candidate = build({
      "de.json": { ui: { app: { title: "Hallo %1$s" } } },
    });
    const paths = validateLocaleTrees(reference, candidate).map(
      (issue) => `${issue.path}: ${issue.message}`
    );

    expect(paths).toEqual([
      "ui.app.title: placeholder count mismatch: expected 1, found 0",
      "ui.app.title: positional placeholders do not match the reference locale",
    ]);
    expect(validateLocaleTrees(reference, reference)).toEqual([]);
  });

  it("testReportsExtraKeys", () => {
    const reference = build({ "en.json": { ui: { app: { title: "App" } } } });
    const candidate = build({
      "de.json": { ui: { app: { title: "App", extra: "Extra" } } },
    });

    expect(
      validateLocaleTrees(reference, candidate).map((issue) => issue.path)
    ).toContain("ui.app.extra");
  });

  it("testAllowsNullFallbackMarkersForStructuredNodes", () => {
    const reference = build({
      "en.json": {
        aspect: {
          inventory: {
            COUNT: {
              displayName: "Count",
              nicknames: { order: ["count"], entries: { count: "count" } },
              settings: { range: { displayName: "Range" } },
            },
          },
        },
      },
    });
    const candidate = build({
      "de.json": {
        aspect: {
          inventory: {
            COUNT: {
              displayName: null,
              nicknames: null,
              settings: null,
            },
          },
        },
      },
    });

    expect(validateLocaleTrees(reference, candidate)).toEqual([]);

    const unknown = build({
      "de.json": {
        aspect: {
          inventory: { COUNT: { unknown: null } },
        },
      },
    });

    expect(
      validateLocaleTrees(reference, unknown).map((issue) => issue.path)
    ).toContain("aspect.inventory.COUNT.unknown");
  });
});
