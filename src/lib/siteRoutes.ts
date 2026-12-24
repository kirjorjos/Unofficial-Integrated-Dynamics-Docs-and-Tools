export type RouteSegments = readonly string[];
export const DEFAULT_PAGE_ID = "transformers";

export interface StaticRoute {
  id: string;
  segments: RouteSegments;
  labelKey: string;
}

export const STATIC_ROUTES: readonly StaticRoute[] = [
  {
    id: DEFAULT_PAGE_ID,
    segments: [],
    labelKey: "ui.app.pages.transformers",
  },
  {
    id: "nbt-tools",
    segments: ["nbt-tools"],
    labelKey: "ui.app.pages.nbtTools",
  },
  {
    id: "starting-out-logic-programmer-and-labeller",
    segments: ["starting-out", "logic-programmer-and-labeller"],
    labelKey: "ui.app.startingOut.logicProgrammerAndLabeller",
  },
  {
    id: "starting-out-data-types",
    segments: ["starting-out", "data-types"],
    labelKey: "ui.app.startingOut.dataTypes",
  },
  {
    id: "starting-out-readers-and-writers",
    segments: ["starting-out", "readers-and-writers"],
    labelKey: "ui.app.startingOut.readersAndWriters",
  },
  {
    id: "starting-out-materializer",
    segments: ["starting-out", "materializer"],
    labelKey: "ui.app.startingOut.materializer",
  },
  {
    id: "starting-out-delayer",
    segments: ["starting-out", "delayer"],
    labelKey: "ui.app.startingOut.delayer",
  },
  {
    id: "advanced",
    segments: ["advanced"],
    labelKey: "ui.app.pages.advanced",
  },
  {
    id: "integrated-tunnels",
    segments: ["integrated-tunnels"],
    labelKey: "ui.app.pages.integratedTunnels",
  },
  {
    id: "integrated-terminals",
    segments: ["integrated-terminals"],
    labelKey: "ui.app.pages.integratedTerminals",
  },
  {
    id: "integrated-crafting",
    segments: ["integrated-crafting"],
    labelKey: "ui.app.pages.integratedCrafting",
  },
  {
    id: "integrated-scripting",
    segments: ["integrated-scripting"],
    labelKey: "ui.app.pages.integratedScripting",
  },
  {
    id: "integrated-mekanism",
    segments: ["integrated-mekanism"],
    labelKey: "ui.app.pages.integratedMekanism",
  },
];

const STATIC_BY_SEGMENTS: ReadonlyMap<string, StaticRoute> = new Map(
  STATIC_ROUTES.map((route) => [routeKey(route.segments), route])
);

const STATIC_BY_ID: ReadonlyMap<string, StaticRoute> = new Map(
  STATIC_ROUTES.map((route) => [route.id, route])
);

export const slugify = (value: string): string =>
  value
    .replace(/ß/g, "ss")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

export const operatorPageId = (key: string): string => `operator-${key}`;

export const readerPageId = (shortName: string, aspectKey: string): string =>
  `reader-${shortName}-${aspectKey.toLowerCase().replace(/_/g, "-")}`;

export const operatorSegments = (
  categoryId: string,
  key: string
): RouteSegments => ["operators", slugify(categoryId), slugify(key)];

export const readerSegments = (
  shortName: string,
  aspectKey: string
): RouteSegments => ["readers", slugify(shortName), slugify(aspectKey)];

export function routeKey(segments: RouteSegments): string {
  return segments.join("/");
}

export const staticRouteForSegments = (
  segments: RouteSegments
): StaticRoute | undefined => STATIC_BY_SEGMENTS.get(routeKey(segments));

export const staticRouteSegments = (id: string): RouteSegments => {
  const route = STATIC_BY_ID.get(id);

  if (route === undefined) {
    throw new Error(`site routes: unknown page id "${id}"`);
  }

  return route.segments;
};

const normalizeBasePath = (base: string): string => {
  const trimmed = base.replace(/^\/+|\/+$/g, "");
  return trimmed === "" ? "/" : `/${trimmed}/`;
};

const encodeSegments = (segments: RouteSegments): string =>
  segments.map((segment) => encodeURIComponent(segment)).join("/");

export const pagePath = (
  code: string,
  segments: RouteSegments,
  base = "/"
): string => {
  const encoded = encodeSegments(segments);
  return `${normalizeBasePath(base)}${code}/${encoded === "" ? "" : `${encoded}/`}`;
};

export const pageUrl = (
  siteUrl: string,
  base: string,
  code: string,
  segments: RouteSegments
): string => `${siteUrl.replace(/\/+$/, "")}${pagePath(code, segments, base)}`;
