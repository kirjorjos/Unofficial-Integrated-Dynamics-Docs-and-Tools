import { operatorRegistry } from "lib";
import { readerRegistry } from "../IntegratedDynamicsClasses/readers/readerRegistry";
import type { ReaderStatic } from "../IntegratedDynamicsClasses/readers/ReaderBase";
import {
  STATIC_ROUTES,
  operatorPageId,
  operatorSegments,
  pagePath,
  readerPageId,
  readerSegments,
  routeKey,
  slugify,
  staticRouteSegments,
} from "lib/siteRoutes";

describe("siteRoutes", () => {
  test("slugify produces lowercase ASCII segments", () => {
    expect(slugify("STRING_CONCAT")).toBe("string-concat");
    expect(slugify("arithmetic")).toBe("arithmetic");
    expect(slugify("Über Straße")).toBe("uber-strasse");
    expect(slugify("--a  b--")).toBe("a-b");
    expect(slugify("")).toBe("");
  });

  test("pagePath ends every page in a slash below the locale", () => {
    expect(pagePath("de_DE", [], "/1.19.2/main/")).toBe("/1.19.2/main/de_DE/");
    expect(pagePath("de_DE", ["nbt-tools"], "/1.19.2/main/")).toBe(
      "/1.19.2/main/de_DE/nbt-tools/"
    );
    expect(
      pagePath("en_US", ["operators", "arithmetic", "string-concat"], "/")
    ).toBe("/en_US/operators/arithmetic/string-concat/");
  });

  test("the static table is unique by id, segments and default page", () => {
    const ids = STATIC_ROUTES.map((route) => route.id);
    const paths = STATIC_ROUTES.map((route) => routeKey(route.segments));

    expect(new Set(ids).size).toBe(ids.length);
    expect(new Set(paths).size).toBe(paths.length);
    expect(
      STATIC_ROUTES.filter((route) => route.id === "transformers")
    ).toHaveLength(1);
    expect(staticRouteSegments("transformers")).toEqual([]);
    expect(() => staticRouteSegments("not-a-page")).toThrow(/unknown page id/);
  });

  test("every operator and reader page has a unique path", () => {
    const seen = new Map<string, string>();

    const check = (id: string, segments: readonly string[]): void => {
      const key = routeKey(segments);
      expect(key === "").toBe(id === "transformers");
      expect(segments.every((segment) => segment !== "")).toBe(true);
      const existing = seen.get(key);
      if (existing !== undefined) {
        throw new Error(`${id} collides with ${existing} at ${key}`);
      }
      seen.set(key, id);
    };

    for (const route of STATIC_ROUTES) {
      check(route.id, route.segments);
    }

    for (const key of Object.keys(operatorRegistry)) {
      if (key === "find" || key === "operatorByNickname") continue;
      const operator = operatorRegistry[
        key as keyof typeof operatorRegistry
      ] as { kind?: string };
      check(
        operatorPageId(key),
        operatorSegments(operator.kind ?? "misc", key)
      );
    }

    for (const reader of Object.values(readerRegistry) as ReaderStatic[]) {
      for (const aspectKey of Object.keys(reader.aspects)) {
        check(
          readerPageId(reader.shortName, aspectKey),
          readerSegments(reader.shortName, aspectKey)
        );
      }
    }
  });
});
