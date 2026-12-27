<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import type { Component } from "vue";
import { operatorRegistry } from "lib";
import AdvancedPage from "./pages/AdvancedPage.vue";
import IntegratedCraftingPage from "./pages/IntegratedCraftingPage.vue";
import IntegratedMekanismPage from "./pages/IntegratedMekanismPage.vue";
import IntegratedScriptingPage from "./pages/IntegratedScriptingPage.vue";
import IntegratedTerminalsPage from "./pages/IntegratedTerminalsPage.vue";
import IntegratedTunnelsPage from "./pages/IntegratedTunnelsPage.vue";
import NbtToolsPage from "./pages/NbtToolsPage.vue";
import TransformersPage from "./pages/TransformersPage.vue";
import DataTypesPage from "./pages/starting-out/DataTypesPage.vue";
import DelayerPage from "./pages/starting-out/DelayerPage.vue";
import LogicProgrammerAndLabellerPage from "./pages/starting-out/LogicProgrammerAndLabellerPage.vue";
import MaterializerPage from "./pages/starting-out/MaterializerPage.vue";
import ReadersAndWritersPage from "./pages/starting-out/ReadersAndWritersPage.vue";
import OperatorPage from "./pages/operators/OperatorPage.vue";
import ReaderAspectPage from "./pages/readers/ReaderAspectPage.vue";
import { readerRegistry } from "./lib/IntegratedDynamicsClasses/readers/readerRegistry";
import type { ReaderStatic } from "./lib/IntegratedDynamicsClasses/readers/ReaderBase";
import { humanizeIdentifier } from "./lib/HelperClasses/UtilityFunctions";
import {
  normalizeSearchText,
  searchVariants,
} from "./lib/HelperClasses/SearchText";
import {
  getActiveLocale,
  getAvailableLocales,
  normalizeLocaleCode,
  stripBasePath,
  LOCALE_META,
  localize,
} from "./lib/i18n";
import {
  DEFAULT_PAGE_ID,
  operatorPageId,
  operatorSegments,
  pagePath,
  readerPageId,
  readerSegments,
  routeKey,
  staticRouteSegments,
  type RouteSegments,
} from "./lib/siteRoutes";
import {
  refreshUploadedRegistryLocale,
  registryError,
  registrySource,
  resetRegistryContent,
  uploadRegistryZip,
} from "./lib/registry/registryContent";
import { getAspectStrings } from "./lib/i18n/aspects";
import {
  operatorFallbackLabel,
  tryGetOperatorStringsForClass,
} from "./lib/i18n/operators";

type FilePage = {
  kind: "page";
  id: string;
  path: RouteSegments;
  label: string;
  title?: string;
  component: Component;
  props?: Record<string, unknown>;
  tooltip?: string;
  categoryId?: string;
  searchIndex?: {
    nicknames: string[];
    internalName: string[];
    description?: string[];
  };
};

type FolderPage = {
  kind: "folder";
  id: string;
  label: string;
  children: NavItem[];
};

type NavItem = FilePage | FolderPage;
type MatchResult = {
  tier: number;
  matchLength: number;
};

const availableLocales = getAvailableLocales();
const localeOptions = availableLocales.map((code) => ({
  code,
  name: LOCALE_META[code]?.name ?? code,
}));
const activeLocale = computed(() => getActiveLocale());

const tokenizeNormalizedText = (value: string): string[] => {
  if (!value) return [];
  return value.split(" ").filter(Boolean);
};

const compactNormalizedText = (value: string): string => {
  return value.replace(/\s+/g, "");
};

const getNormalizedSearchLength = (value: string): number => {
  return compactNormalizedText(value).length;
};

const getReaderTitle = (shortName: string): string =>
  localize(`ui.readers.titles.${shortName}`);

const getSingleWordDirectMatch = (
  candidates: string[],
  query: string,
  exactTier: number,
  prefixTier: number
): MatchResult | null => {
  let best: MatchResult | null = null;

  for (const candidate of candidates) {
    const tokens = tokenizeNormalizedText(candidate);
    if (tokens.some((token) => token === query)) {
      const result = {
        tier: exactTier,
        matchLength: candidate.length,
      };
      if (
        !best ||
        result.tier < best.tier ||
        (result.tier === best.tier && result.matchLength < best.matchLength)
      ) {
        best = result;
      }
      continue;
    }

    if (tokens.some((token) => token.startsWith(query))) {
      const result = {
        tier: prefixTier,
        matchLength: candidate.length,
      };
      if (
        !best ||
        result.tier < best.tier ||
        (result.tier === best.tier && result.matchLength < best.matchLength)
      ) {
        best = result;
      }
    }
  }

  return best;
};

const getPhraseMatch = (
  candidates: string[],
  query: string,
  phraseTier: number
): MatchResult | null => {
  let best: MatchResult | null = null;
  const compactQuery = compactNormalizedText(query);

  for (const candidate of candidates) {
    if (
      !candidate.includes(query) &&
      !compactNormalizedText(candidate).includes(compactQuery)
    ) {
      continue;
    }
    const result = {
      tier: phraseTier,
      matchLength: candidate.length,
    };
    if (!best || result.matchLength < best.matchLength) {
      best = result;
    }
  }

  return best;
};

const matchPageDirect = (
  index: NonNullable<FilePage["searchIndex"]>,
  normalizedQuery: string
): MatchResult | null => {
  const isMultiWord = normalizedQuery.includes(" ");

  if (isMultiWord) {
    return (
      getPhraseMatch(index.nicknames, normalizedQuery, 5) ??
      getPhraseMatch(index.internalName, normalizedQuery, 6)
    );
  }

  return (
    getSingleWordDirectMatch(index.nicknames, normalizedQuery, 1, 3) ??
    getSingleWordDirectMatch(index.internalName, normalizedQuery, 2, 4)
  );
};

const matchPageDescription = (
  index: NonNullable<FilePage["searchIndex"]>,
  normalizedQuery: string
): MatchResult | null => {
  if (!index.description) return null;
  const compactQuery = compactNormalizedText(normalizedQuery);
  const matches = index.description.filter((candidate) => {
    if (normalizedQuery.includes(" ")) {
      return (
        candidate.includes(normalizedQuery) ||
        compactNormalizedText(candidate).includes(compactQuery)
      );
    }

    return candidate.includes(normalizedQuery);
  });

  if (matches.length === 0) return null;

  return {
    tier: 7,
    matchLength: Math.min(...matches.map((candidate) => candidate.length)),
  };
};

const startingOutPages: FilePage[] = [
  {
    kind: "page",
    id: "starting-out-logic-programmer-and-labeller",
    path: staticRouteSegments("starting-out-logic-programmer-and-labeller"),
    label: localize("ui.app.startingOut.logicProgrammerAndLabeller"),
    component: LogicProgrammerAndLabellerPage,
  },
  {
    kind: "page",
    id: "starting-out-data-types",
    path: staticRouteSegments("starting-out-data-types"),
    label: localize("ui.app.startingOut.dataTypes"),
    component: DataTypesPage,
  },
  {
    kind: "page",
    id: "starting-out-readers-and-writers",
    path: staticRouteSegments("starting-out-readers-and-writers"),
    label: localize("ui.app.startingOut.readersAndWriters"),
    component: ReadersAndWritersPage,
  },
  {
    kind: "page",
    id: "starting-out-materializer",
    path: staticRouteSegments("starting-out-materializer"),
    label: localize("ui.app.startingOut.materializer"),
    component: MaterializerPage,
  },
  {
    kind: "page",
    id: "starting-out-delayer",
    path: staticRouteSegments("starting-out-delayer"),
    label: localize("ui.app.startingOut.delayer"),
    component: DelayerPage,
  },
];

const operatorPages: FilePage[] = Object.keys(operatorRegistry)
  .filter((key) => key !== "find" && key !== "operatorByNickname")
  .map((key) => {
    const operatorClass = operatorRegistry[
      key as keyof typeof operatorRegistry
    ] as {
      symbol?: string;
      interactName?: string;
      operatorName?: string;
      stringsKey?: string;
      internalName?: string;
      kind?: string;
    };
    const strings = tryGetOperatorStringsForClass(operatorClass);

    return {
      kind: "page" as const,
      id: operatorPageId(key),
      path: operatorSegments(operatorClass.kind ?? "misc", key),
      label: operatorClass.symbol ?? key,
      title: `${strings?.fullDisplayName || operatorFallbackLabel(operatorClass)}${
        operatorClass.symbol ? ` (${operatorClass.symbol})` : ""
      }`,
      tooltip: strings?.fullDisplayName || operatorFallbackLabel(operatorClass),
      searchIndex: {
        nicknames: (strings?.nicknames ?? []).flatMap(searchVariants),
        internalName: searchVariants(operatorClass.internalName ?? ""),
        description: strings?.tooltipInfo
          ? searchVariants(strings.tooltipInfo)
          : undefined,
      },
      component: OperatorPage,
      props: {
        operatorKey: key,
      },
      categoryId: operatorClass.kind ?? "misc",
    };
  });

const operatorCategoryMap = new Map<string, FilePage[]>();

for (const page of operatorPages) {
  const categoryId = page.categoryId ?? "misc";
  const pages = operatorCategoryMap.get(categoryId) ?? [];
  pages.push(page);
  operatorCategoryMap.set(categoryId, pages);
}

const operatorFolderPages: FolderPage[] = Array.from(
  operatorCategoryMap.entries()
).map(([categoryId, pages]) => ({
  kind: "folder" as const,
  id: `operators-${categoryId}`,
  label: humanizeIdentifier(categoryId),
  children: pages,
}));

const readerFolderPages: FolderPage[] = Object.values(readerRegistry)
  .map((readerClass) => {
    const reader = readerClass as unknown as ReaderStatic;
    const title = getReaderTitle(reader.shortName);
    const readerNames = [reader.shortName, reader.typeName, title];
    const pages: FilePage[] = Object.entries(reader.aspects).map(
      ([aspectKey]) => {
        const strings = getAspectStrings(reader.shortName, aspectKey);

        return {
          kind: "page" as const,
          id: readerPageId(reader.shortName, aspectKey),
          path: readerSegments(reader.shortName, aspectKey),
          label: strings.fullDisplayName,
          tooltip: strings.displayName,
          searchIndex: {
            nicknames: [
              ...strings.nicknames,
              strings.fullDisplayName,
              strings.displayName,
              ...readerNames,
            ].flatMap(searchVariants),
            internalName: searchVariants(aspectKey),
            description: strings.tooltipInfo
              ? searchVariants(strings.tooltipInfo)
              : undefined,
          },
          component: ReaderAspectPage,
          props: {
            readerKey: reader.typeName,
            aspectKey,
          },
        };
      }
    );
    return {
      kind: "folder" as const,
      id: `readers-${reader.shortName}`,
      label: title,
      children: pages,
    };
  })
  .sort((left, right) => left.label.localeCompare(right.label));

const sections: NavItem[] = [
  {
    kind: "page",
    id: DEFAULT_PAGE_ID,
    path: staticRouteSegments(DEFAULT_PAGE_ID),
    label: localize("ui.app.pages.transformers"),
    component: TransformersPage,
  },
  {
    kind: "page",
    id: "nbt-tools",
    path: staticRouteSegments("nbt-tools"),
    label: localize("ui.app.pages.nbtTools"),
    component: NbtToolsPage,
  },
  {
    kind: "folder",
    id: "starting-out",
    label: localize("ui.app.pages.startingOut"),
    children: startingOutPages,
  },
  {
    kind: "page",
    id: "advanced",
    path: staticRouteSegments("advanced"),
    label: localize("ui.app.pages.advanced"),
    component: AdvancedPage,
  },
  {
    kind: "folder",
    id: "operators",
    label: localize("ui.app.pages.operators"),
    children: operatorFolderPages,
  },
  {
    kind: "folder",
    id: "readers",
    label: localize("ui.app.pages.readers"),
    children: readerFolderPages,
  },
  {
    kind: "page",
    id: "integrated-tunnels",
    path: staticRouteSegments("integrated-tunnels"),
    label: localize("ui.app.pages.integratedTunnels"),
    component: IntegratedTunnelsPage,
  },
  {
    kind: "page",
    id: "integrated-terminals",
    path: staticRouteSegments("integrated-terminals"),
    label: localize("ui.app.pages.integratedTerminals"),
    component: IntegratedTerminalsPage,
  },
  {
    kind: "page",
    id: "integrated-crafting",
    path: staticRouteSegments("integrated-crafting"),
    label: localize("ui.app.pages.integratedCrafting"),
    component: IntegratedCraftingPage,
  },
  {
    kind: "page",
    id: "integrated-scripting",
    path: staticRouteSegments("integrated-scripting"),
    label: localize("ui.app.pages.integratedScripting"),
    component: IntegratedScriptingPage,
  },
  {
    kind: "page",
    id: "integrated-mekanism",
    path: staticRouteSegments("integrated-mekanism"),
    label: localize("ui.app.pages.integratedMekanism"),
    component: IntegratedMekanismPage,
  },
];

const collapsedFolders = ref<Record<string, boolean>>({
  "starting-out": false,
  operators: false,
  readers: false,
  ...Object.fromEntries(
    operatorFolderPages.map((folder) => [folder.id, false])
  ),
  ...Object.fromEntries(readerFolderPages.map((folder) => [folder.id, false])),
});
const navSearch = ref("");

const flattenItems = (items: NavItem[]): FilePage[] => {
  return items.flatMap((item) =>
    item.kind === "page" ? [item] : flattenItems(item.children)
  );
};

const selectedPageId = ref(DEFAULT_PAGE_ID);
const BASE_URL = import.meta.env.BASE_URL;
const LOCALE_STORAGE_KEY = "idl.locale";

const pageByRouteKey = computed(() => {
  const pages = new Map<string, FilePage>();
  for (const page of allPages.value) {
    pages.set(routeKey(page.path), page);
  }
  return pages;
});

const defaultPage = (): FilePage | undefined =>
  allPages.value.find((page) => page.id === DEFAULT_PAGE_ID);

const allPages = computed(() => flattenItems(sections));

const pageFolderMap = computed(() => {
  const entries: Record<string, string[]> = {};

  const visit = (items: NavItem[], parents: string[]) => {
    for (const item of items) {
      if (item.kind === "page") {
        entries[item.id] = parents;
        continue;
      }

      visit(item.children, [...parents, item.id]);
    }
  };

  visit(sections, []);

  return entries;
});

const selectedPage = computed(() => {
  return allPages.value.find((page) => page.id === selectedPageId.value);
});

watch(
  [selectedPage, activeLocale],
  () => {
    const label =
      selectedPage.value?.title ??
      selectedPage.value?.label ??
      selectedPageId.value;
    document.title = localize("ui.app.title", label);
  },
  { immediate: true }
);

const normalizedNavSearch = computed(() =>
  normalizeSearchText(navSearch.value)
);

const getSectionSearchMatches = (
  pages: FilePage[],
  query: string
): FilePage[] => {
  const directMatches = pages
    .map((page, index) => ({
      page,
      index,
      match: page.searchIndex ? matchPageDirect(page.searchIndex, query) : null,
    }))
    .filter(
      (entry): entry is { page: FilePage; index: number; match: MatchResult } =>
        entry.match !== null
    )
    .sort(
      (left, right) =>
        left.match.tier - right.match.tier ||
        left.match.matchLength - right.match.matchLength ||
        left.index - right.index
    );

  if (directMatches.length > 0) {
    return directMatches.map((entry) => entry.page);
  }

  if (getNormalizedSearchLength(query) < 3) {
    return [];
  }

  const descriptionMatches = pages
    .map((page, index) => ({
      page,
      index,
      match: page.searchIndex
        ? matchPageDescription(page.searchIndex, query)
        : null,
    }))
    .filter(
      (entry): entry is { page: FilePage; index: number; match: MatchResult } =>
        entry.match !== null
    )
    .sort(
      (left, right) =>
        left.match.tier - right.match.tier ||
        left.match.matchLength - right.match.matchLength ||
        left.index - right.index
    );

  return descriptionMatches.map((entry) => entry.page);
};

const visibleSections = computed<NavItem[]>(() => {
  const query = normalizedNavSearch.value;
  if (!query) return sections;

  return sections.map((section) => {
    if (section.kind === "page") return section;
    if (section.id !== "operators" && section.id !== "readers") {
      return section;
    }

    const matched = getSectionSearchMatches(
      flattenItems(section.children),
      query
    );

    if (section.id === "operators") {
      return {
        ...section,
        children: matched,
      };
    }

    // readers: keep the reader-folder grouping, drop folders without matches
    if (matched.length === 0) {
      return {
        ...section,
        children: [],
      };
    }
    const matchedIds = new Set(matched.map((page) => page.id));
    return {
      ...section,
      children: section.children
        .filter(
          (item): item is FolderPage =>
            item.kind === "folder" &&
            item.children.some((page) => matchedIds.has(page.id))
        )
        .map((folder) => ({
          ...folder,
          children: folder.children.filter((page) => matchedIds.has(page.id)),
        })),
    };
  });
});

const pathSegments = (pathname: string): string[] =>
  stripBasePath(pathname, BASE_URL)
    .split("/")
    .filter((segment) => segment !== "")
    .map((segment) => {
      try {
        return decodeURIComponent(segment);
      } catch {
        return segment;
      }
    });

const pageForSegments = (segments: RouteSegments): FilePage | undefined =>
  pageByRouteKey.value.get(routeKey(segments));

const localeFromSegments = (
  segments: readonly string[]
): string | undefined => {
  const [first] = segments;
  if (first === undefined) return undefined;
  const candidate = normalizeLocaleCode(first);
  return getAvailableLocales().includes(candidate) ? candidate : undefined;
};

const storedLocale = (): string | undefined => {
  try {
    return window.localStorage.getItem(LOCALE_STORAGE_KEY) ?? undefined;
  } catch {
    return undefined;
  }
};

const storeLocale = (code: string): void => {
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, code);
  } catch {}
};

const matchBrowserLocale = (tag: string): string | undefined => {
  const supported = getAvailableLocales();
  const normalized = normalizeLocaleCode(tag);
  if (supported.includes(normalized)) return normalized;
  const language = normalized.split("_")[0]?.toLowerCase();
  if (language === undefined || language === "") return undefined;
  return supported.find(
    (code) => code.split("_")[0]?.toLowerCase() === language
  );
};

const preferredLocale = (): string => {
  const stored = storedLocale();
  if (stored !== undefined && getAvailableLocales().includes(stored)) {
    return stored;
  }

  const tags =
    typeof navigator === "undefined"
      ? []
      : (navigator.languages ?? [navigator.language]);

  for (const tag of tags) {
    const match = matchBrowserLocale(tag);
    if (match !== undefined) return match;
  }

  return getActiveLocale();
};

const pageIdFromHash = (): string | undefined => {
  const raw = window.location.hash.replace(/^#/, "").trim();
  if (raw === "") return undefined;

  let pageId = raw;
  try {
    pageId = decodeURIComponent(raw);
  } catch {}

  return allPages.value.some((page) => page.id === pageId) ? pageId : undefined;
};

const setPageUrl = (
  segments: RouteSegments,
  locale: string,
  mode: "push" | "replace"
): void => {
  const url = new URL(window.location.href);
  url.pathname = pagePath(locale, segments, BASE_URL);
  if (pageIdFromHash() !== undefined) url.hash = "";
  if (mode === "push") {
    window.history.pushState({}, "", url);
  } else {
    window.history.replaceState({}, "", url);
  }
};

const applyPage = (page: FilePage): void => {
  selectedPageId.value = page.id;
  expandFolderForPage(page.id);
};

const expandFolderForPage = (pageId: string): void => {
  const folderIds = pageFolderMap.value[pageId] ?? [];
  for (const folderId of folderIds) {
    collapsedFolders.value[folderId] = false;
  }
};

const syncFromLocation = (): void => {
  const segments = pathSegments(window.location.pathname);
  const locale = localeFromSegments(segments);

  if (locale === undefined) {
    const legacyId = pageIdFromHash();
    const legacyPage =
      legacyId === undefined
        ? undefined
        : allPages.value.find((page) => page.id === legacyId);
    const page = legacyPage ?? pageForSegments(segments) ?? defaultPage();

    const url = new URL(window.location.href);
    url.pathname = pagePath(preferredLocale(), page?.path ?? [], BASE_URL);
    window.location.replace(url.toString());
    return;
  }

  if (locale !== getActiveLocale()) {
    window.location.reload();
    return;
  }

  const legacyId = pageIdFromHash();
  if (legacyId !== undefined) {
    const legacyPage = allPages.value.find((page) => page.id === legacyId);
    if (legacyPage !== undefined) {
      applyPage(legacyPage);
      setPageUrl(legacyPage.path, locale, "replace");
      return;
    }
  }

  const page = pageForSegments(segments.slice(1));
  if (page !== undefined) {
    applyPage(page);
    return;
  }

  const fallback = defaultPage();
  if (fallback !== undefined) {
    applyPage(fallback);
    setPageUrl(fallback.path, locale, "replace");
  }
};

const navigateTo = (pageId: string): void => {
  const page = allPages.value.find((item) => item.id === pageId);
  if (page === undefined) return;
  setPageUrl(page.path, getActiveLocale(), "push");
  applyPage(page);
};

const openPage = (pageId: string): void => {
  navigateTo(pageId);
};

const pageHref = (page: FilePage): string =>
  pagePath(activeLocale.value, page.path, BASE_URL);

const onPageLinkClick = (event: MouseEvent, pageId: string): void => {
  if (event.defaultPrevented || event.button !== 0) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  event.preventDefault();
  openPage(pageId);
};

const toggleFolder = (folderId: string): void => {
  collapsedFolders.value[folderId] = !collapsedFolders.value[folderId];
};

watch(selectedPageId, (pageId) => {
  expandFolderForPage(pageId);
});

watch(normalizedNavSearch, (query) => {
  if (query) {
    collapsedFolders.value["operators"] = false;
    collapsedFolders.value["readers"] = false;
    for (const folder of readerFolderPages) {
      collapsedFolders.value[folder.id] = false;
    }
  }
});

const switchLocale = (event: Event): void => {
  const code = normalizeLocaleCode((event.target as HTMLSelectElement).value);

  if (code === activeLocale.value) {
    return;
  }

  storeLocale(code);

  const page = allPages.value.find((item) => item.id === selectedPageId.value);
  const url = new URL(window.location.href);
  url.pathname = pagePath(code, page?.path ?? [], BASE_URL);
  window.location.assign(url.toString());
};

const registryFileInput = ref<HTMLInputElement | null>(null);
const registrySourceInfo = computed(() => registrySource.value);
const registryErrorMessage = computed(() => registryError.value);
const isDraggingRegistry = ref(false);
let registryDragDepth = 0;

const openRegistryUpload = (): void => {
  registryFileInput.value?.click();
};

const applyRegistryFile = async (file: File): Promise<void> => {
  try {
    await uploadRegistryZip(file, getActiveLocale());
  } catch (error) {
    registryError.value =
      error instanceof Error ? error.message : String(error);
  }
};

const onRegistryFileChange = (event: Event): void => {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  if (file) void applyRegistryFile(file);
};

const hasDraggedFiles = (event: DragEvent): boolean =>
  Array.from(event.dataTransfer?.types ?? []).includes("Files");

const onRegistryDragEnter = (event: DragEvent): void => {
  if (!hasDraggedFiles(event)) return;
  event.preventDefault();
  registryDragDepth++;
  isDraggingRegistry.value = true;
};

const onRegistryDragOver = (event: DragEvent): void => {
  if (!hasDraggedFiles(event)) return;
  event.preventDefault();
  if (event.dataTransfer) event.dataTransfer.dropEffect = "copy";
};

const onRegistryDragLeave = (event: DragEvent): void => {
  if (!hasDraggedFiles(event)) return;
  registryDragDepth = Math.max(0, registryDragDepth - 1);
  if (registryDragDepth === 0) isDraggingRegistry.value = false;
};

const onRegistryDrop = (event: DragEvent): void => {
  if (!hasDraggedFiles(event)) return;
  event.preventDefault();
  registryDragDepth = 0;
  isDraggingRegistry.value = false;
  const file = event.dataTransfer?.files?.[0];
  if (file) void applyRegistryFile(file);
};

watch(activeLocale, (code) => {
  void refreshUploadedRegistryLocale(code);
});

onMounted(() => {
  syncFromLocation();

  window.addEventListener("hashchange", syncFromLocation);
  window.addEventListener("popstate", syncFromLocation);
  window.addEventListener("dragenter", onRegistryDragEnter);
  window.addEventListener("dragover", onRegistryDragOver);
  window.addEventListener("dragleave", onRegistryDragLeave);
  window.addEventListener("drop", onRegistryDrop);
});

onBeforeUnmount(() => {
  window.removeEventListener("hashchange", syncFromLocation);
  window.removeEventListener("popstate", syncFromLocation);
  window.removeEventListener("dragenter", onRegistryDragEnter);
  window.removeEventListener("dragover", onRegistryDragOver);
  window.removeEventListener("dragleave", onRegistryDragLeave);
  window.removeEventListener("drop", onRegistryDrop);
});
</script>

<template>
  <div class="app-shell">
    <aside class="sidebar" :aria-label="localize('ui.app.nav')">
      <div class="sidebar-header">
        <h1>{{ localize("ui.app.brand") }}</h1>
        <p>{{ localize("ui.app.tagline") }}</p>
      </div>

      <div class="sidebar-registry">
        <button
          type="button"
          class="registry-upload-button"
          :aria-label="localize('ui.registry.uploadAria')"
          @click="openRegistryUpload"
        >
          {{ localize("ui.registry.upload") }}
        </button>
        <input
          ref="registryFileInput"
          class="registry-file-input"
          type="file"
          accept=".zip,application/zip,application/x-zip-compressed"
          @change="onRegistryFileChange"
        />
        <div
          v-if="registrySourceInfo.kind === 'uploaded'"
          class="registry-source"
        >
          <span
            class="registry-source-name"
            :title="registrySourceInfo.fileName"
          >
            {{ registrySourceInfo.fileName }}
          </span>
          <button
            type="button"
            class="registry-reset-button"
            @click="resetRegistryContent"
          >
            {{ localize("ui.registry.reset") }}
          </button>
        </div>
        <p v-else class="registry-source registry-source-builtin">
          {{ localize("ui.registry.builtin") }}
        </p>
        <p v-if="registryErrorMessage" class="registry-error">
          {{ registryErrorMessage }}
        </p>
      </div>

      <label v-if="localeOptions.length > 1" class="sidebar-language">
        <span class="sidebar-search-label">
          {{ localize("ui.app.language") }}
        </span>
        <select
          :value="activeLocale"
          :aria-label="localize('ui.app.language')"
          @change="switchLocale"
        >
          <option
            v-for="locale in localeOptions"
            :key="locale.code"
            :value="locale.code"
          >
            {{ locale.name }}
          </option>
        </select>
      </label>

      <label class="sidebar-search">
        <span class="sidebar-search-label">{{
          localize("ui.app.searchTabs")
        }}</span>
        <input
          v-model="navSearch"
          class="sidebar-search-input"
          type="text"
          :placeholder="localize('ui.common.search')"
          :aria-label="localize('ui.app.searchTabs')"
        />
      </label>

      <nav class="sidebar-nav">
        <section
          v-for="section in visibleSections"
          :key="section.id"
          class="sidebar-section"
        >
          <a
            v-if="section.kind === 'page'"
            class="file-row top-level-file"
            :class="{ active: section.id === selectedPageId }"
            :href="pageHref(section)"
            @click="onPageLinkClick($event, section.id)"
          >
            <span class="file-icon" aria-hidden="true">•</span>
            <span class="file-label">{{ section.label }}</span>
          </a>

          <template v-else>
            <button
              type="button"
              class="folder-row folder-button"
              @click="toggleFolder(section.id)"
            >
              <span class="folder-icon" aria-hidden="true">{{
                collapsedFolders[section.id] ? "▸" : "▾"
              }}</span>
              <span class="folder-label">{{ section.label }}</span>
            </button>

            <div v-if="!collapsedFolders[section.id]" class="file-list">
              <template v-for="item in section.children" :key="item.id">
                <a
                  v-if="item.kind === 'page'"
                  class="file-row"
                  :class="{ active: item.id === selectedPageId }"
                  :title="item.tooltip"
                  :href="pageHref(item)"
                  @click="onPageLinkClick($event, item.id)"
                >
                  <span class="file-icon" aria-hidden="true">•</span>
                  <span class="file-label">{{ item.label }}</span>
                </a>

                <template v-else>
                  <button
                    type="button"
                    class="folder-row folder-button nested-folder-row"
                    @click="toggleFolder(item.id)"
                  >
                    <span class="folder-icon" aria-hidden="true">{{
                      collapsedFolders[item.id] ? "▸" : "▾"
                    }}</span>
                    <span class="folder-label">{{ item.label }}</span>
                  </button>

                  <div
                    v-if="!collapsedFolders[item.id]"
                    class="file-list nested-file-list"
                  >
                    <template v-for="page in item.children" :key="page.id">
                      <a
                        v-if="page.kind === 'page'"
                        class="file-row"
                        :class="{ active: page.id === selectedPageId }"
                        :title="page.tooltip"
                        :href="pageHref(page)"
                        @click="onPageLinkClick($event, page.id)"
                      >
                        <span class="file-icon" aria-hidden="true">•</span>
                        <span class="file-label">{{ page.label }}</span>
                      </a>
                    </template>
                  </div>
                </template>
              </template>
            </div>
          </template>
        </section>
      </nav>
    </aside>

    <main class="content-panel">
      <component
        :is="selectedPage?.component"
        v-if="selectedPage"
        v-bind="selectedPage.props"
      />
      <section v-else class="doc-page">
        <h2>{{ localize("ui.common.selectPage") }}</h2>
      </section>
    </main>

    <div v-if="isDraggingRegistry" class="registry-drop-overlay">
      <div class="registry-drop-message">
        {{ localize("ui.registry.dropHint") }}
      </div>
    </div>
  </div>
</template>
