import {
  existsSync,
  mkdirSync,
  readdirSync,
  readFileSync,
  writeFileSync,
} from "node:fs";
import path from "node:path";
import { fileURLToPath, URL } from "node:url";
import { defineConfig } from "vite";
import vue from "@vitejs/plugin-vue";
import { renderEntryHtml } from "./src/lib/i18n/entryHtml";
import { createI18n, mergeLocaleModules } from "./src/lib/i18n/resolve";
import type { LocaleTree } from "./src/lib/i18n/types";
import {
  STATIC_ROUTES,
  pageUrl,
  staticRouteForSegments,
  type RouteSegments,
} from "./src/lib/siteRoutes";
import {
  loadOperatorPages,
  loadReaderPages,
  type OperatorPageData,
  type ReaderPageData,
} from "./vite.contentPages";

const rawBase = process.env.PAGES_BASE || "/";
const base = rawBase === "/" ? "/" : `/${rawBase.replace(/^\/+|\/+$/g, "")}/`;
const localeRoot = fileURLToPath(
  new URL("./src/lib/i18n/lang", import.meta.url)
);
const LOCALE_DIR_RE = /^[a-z]{2}_[A-Z]{2}$/;

type LocaleEntry = {
  code: string;
  name: string;
  direction: "ltr" | "rtl";
  fallback: string;
  tree: LocaleTree;
};

const readLocaleModules = (
  directory: string,
  prefix = ""
): Record<string, unknown> => {
  const modules: Record<string, unknown> = {};

  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relative = prefix === "" ? entry.name : `${prefix}/${entry.name}`;

    if (entry.isDirectory()) {
      Object.assign(
        modules,
        readLocaleModules(path.join(directory, entry.name), relative)
      );
      continue;
    }

    if (!entry.name.endsWith(".json") || entry.name === "meta.json") {
      continue;
    }

    modules[relative] = JSON.parse(
      readFileSync(path.join(directory, entry.name), "utf8")
    );
  }

  return modules;
};

const readLocaleEntries = (): LocaleEntry[] =>
  readdirSync(localeRoot, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && LOCALE_DIR_RE.test(entry.name))
    .map((entry) => entry.name)
    .sort()
    .map((code) => {
      const directory = path.join(localeRoot, code);
      const meta = JSON.parse(
        readFileSync(path.join(directory, "meta.json"), "utf8")
      ) as Pick<LocaleEntry, "name" | "direction" | "fallback">;

      return {
        code,
        name: meta.name,
        direction: meta.direction,
        fallback: meta.fallback,
        tree: mergeLocaleModules(readLocaleModules(directory)),
      };
    });

const localeEntryPages = () => {
  let resolvedOutDir = "";
  let resolvedBase = base;

  return {
    name: "i18n-locale-entry-pages",
    configResolved(config: {
      root: string;
      base: string;
      build: { outDir: string };
    }) {
      resolvedOutDir = path.resolve(config.root, config.build.outDir);
      resolvedBase = config.base;
    },
    async closeBundle() {
      const index = path.join(resolvedOutDir, "index.html");

      if (!existsSync(index)) {
        return;
      }

      const source = readFileSync(index, "utf8");
      const entries = readLocaleEntries();

      if (entries.length === 0) {
        return;
      }

      const trees = Object.fromEntries(
        entries.map((entry) => [entry.code, entry.tree])
      );
      const fallbacks = Object.fromEntries(
        entries.map((entry) => [entry.code, entry.fallback])
      );
      const siteUrl = (process.env.PAGES_SITE_URL ?? "").replace(/\/+$/, "");
      const urlFor = (code: string, segments: RouteSegments): string =>
        pageUrl(siteUrl, resolvedBase, code, segments);
      const root =
        entries.find((entry) => entry.code === "en_US") ?? entries[0]!;

      const alternatesFor = (segments: RouteSegments) =>
        entries.map((entry) => ({
          hreflang: entry.code.replace("_", "-"),
          href: urlFor(entry.code, segments),
        }));
      const xDefaultFor = (segments: RouteSegments): string =>
        segments.length === 0
          ? `${siteUrl}${resolvedBase}`
          : urlFor("en_US", segments);

      const engineFor = (entry: LocaleEntry) =>
        createI18n(trees, entry.code, { fallbacks });

      const render = (entry: LocaleEntry, segments: RouteSegments): string => {
        const engine = engineFor(entry);
        const route = staticRouteForSegments(segments);
        const label =
          route === undefined
            ? entry.name
            : (engine.tOptional(route.labelKey) ?? route.id);

        return renderEntryHtml(source, {
          lang: entry.code.replace("_", "-"),
          dir: entry.direction,
          title: engine.tOptional("ui.app.title", label) ?? entry.name,
          description: engine.tOptional("ui.app.description") ?? "",
          alternates: alternatesFor(segments),
          canonicalHref: urlFor(entry.code, segments),
          xDefaultHref: xDefaultFor(segments),
        });
      };

      const escapeHtml = (value: string): string =>
        value
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");

      const renderOperatorPage = (
        entry: LocaleEntry,
        page: OperatorPageData
      ): string => {
        const engine = engineFor(entry);
        const heading = `${page.displayName}${
          page.symbol === "" ? "" : ` (${page.symbol})`
        }`;
        const signature = page.namedSignature || page.signature;
        const detailRows: string[] = [];

        if (page.internalName !== "") {
          detailRows.push(
            `      <dt>${escapeHtml(engine.tOptional("ui.operators.internalName") ?? "Internal name")}</dt>`,
            `      <dd><code>${escapeHtml(page.internalName)}</code></dd>`
          );
        }

        if (signature !== "") {
          detailRows.push(
            `      <dt>${escapeHtml(engine.tOptional("ui.common.signature") ?? "Signature")}</dt>`,
            `      <dd><code>${escapeHtml(signature)}</code></dd>`
          );
        }

        const summary: string[] = [`    <h1>${escapeHtml(heading)}</h1>`];

        if (page.description !== "") {
          summary.push(`    <p>${escapeHtml(page.description)}</p>`);
        }

        if (detailRows.length > 0) {
          summary.push("    <dl>", ...detailRows, "    </dl>");
        }

        return renderEntryHtml(source, {
          lang: entry.code.replace("_", "-"),
          dir: entry.direction,
          title: engine.tOptional("ui.app.title", heading) ?? heading,
          description:
            page.description || engine.tOptional("ui.app.description") || "",
          alternates: alternatesFor(page.segments),
          canonicalHref: urlFor(entry.code, page.segments),
          xDefaultHref: xDefaultFor(page.segments),
          noscriptHtml: summary.join("\n"),
        });
      };

      const renderReaderPage = (
        entry: LocaleEntry,
        page: ReaderPageData
      ): string => {
        const engine = engineFor(entry);
        const heading = page.displayName || page.aspectKey;
        const summary: string[] = [
          `    <h1>${escapeHtml(heading)}</h1>`,
          `    <p>${escapeHtml(page.readerName)}</p>`,
        ];

        if (page.description !== "") {
          summary.push(`    <p>${escapeHtml(page.description)}</p>`);
        }

        summary.push(
          `    <p><code>${escapeHtml(page.aspectKey)}</code>${
            page.outputType === ""
              ? ""
              : ` \u2192 <code>${escapeHtml(page.outputType)}</code>`
          }</p>`
        );

        return renderEntryHtml(source, {
          lang: entry.code.replace("_", "-"),
          dir: entry.direction,
          title: engine.tOptional("ui.app.title", heading) ?? heading,
          description:
            page.description || engine.tOptional("ui.app.description") || "",
          alternates: alternatesFor(page.segments),
          canonicalHref: urlFor(entry.code, page.segments),
          xDefaultHref: xDefaultFor(page.segments),
          noscriptHtml: summary.join("\n"),
        });
      };

      writeFileSync(
        index,
        renderEntryHtml(source, {
          lang: "en",
          dir: "ltr",
          title:
            engineFor(root).tOptional(
              "ui.app.title",
              engineFor(root).tOptional("ui.app.pages.transformers") ??
                root.name
            ) ?? root.name,
          description: engineFor(root).tOptional("ui.app.description") ?? "",
          alternates: alternatesFor([]),
          xDefaultHref: `${siteUrl}${resolvedBase}`,
        })
      );

      writeFileSync(
        path.join(resolvedOutDir, "404.html"),
        readFileSync(index, "utf8")
      );

      for (const entry of entries) {
        for (const route of STATIC_ROUTES) {
          const destination = path.join(
            resolvedOutDir,
            entry.code,
            ...route.segments
          );
          mkdirSync(destination, { recursive: true });
          writeFileSync(
            path.join(destination, "index.html"),
            render(entry, route.segments)
          );
        }
      }

      const operatorPages = await loadOperatorPages(
        trees,
        fallbacks,
        entries.map((entry) => entry.code)
      );

      for (const entry of entries) {
        for (const page of operatorPages.get(entry.code) ?? []) {
          const destination = path.join(
            resolvedOutDir,
            entry.code,
            ...page.segments
          );
          mkdirSync(destination, { recursive: true });
          writeFileSync(
            path.join(destination, "index.html"),
            renderOperatorPage(entry, page)
          );
        }
      }

      const readerPages = await loadReaderPages(
        trees,
        fallbacks,
        entries.map((entry) => entry.code)
      );

      for (const entry of entries) {
        for (const page of readerPages.get(entry.code) ?? []) {
          const destination = path.join(
            resolvedOutDir,
            entry.code,
            ...page.segments
          );
          mkdirSync(destination, { recursive: true });
          writeFileSync(
            path.join(destination, "index.html"),
            renderReaderPage(entry, page)
          );
        }
      }

      const escapeXml = (value: string): string =>
        value
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");

      if (siteUrl !== "") {
        const urls: string[] = [];

        const pushUrl = (code: string, segments: RouteSegments): void => {
          const alternates = alternatesFor(segments)
            .map(
              (alternate) =>
                `    <xhtml:link rel="alternate" hreflang="${escapeXml(alternate.hreflang)}" href="${escapeXml(alternate.href)}" />`
            )
            .join("\n");

          urls.push(
            `  <url>\n    <loc>${escapeXml(urlFor(code, segments))}</loc>\n${alternates}\n  </url>`
          );
        };

        for (const route of STATIC_ROUTES) {
          for (const entry of entries) pushUrl(entry.code, route.segments);
        }

        for (const entry of entries) {
          for (const page of operatorPages.get(entry.code) ?? []) {
            pushUrl(entry.code, page.segments);
          }
        }

        for (const entry of entries) {
          for (const page of readerPages.get(entry.code) ?? []) {
            pushUrl(entry.code, page.segments);
          }
        }

        writeFileSync(
          path.join(resolvedOutDir, "sitemap.xml"),
          `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join("\n")}\n</urlset>\n`
        );
      }

      writeFileSync(
        path.join(resolvedOutDir, "robots.txt"),
        siteUrl === ""
          ? "User-agent: *\nAllow: /\n"
          : `User-agent: *\nAllow: /\nSitemap: ${siteUrl}${resolvedBase}sitemap.xml\n`
      );
    },
  };
};

export default defineConfig({
  base,
  plugins: [vue(), localeEntryPages()],
  resolve: {
    alias: {
      lib: fileURLToPath(new URL("./src/lib", import.meta.url)),
      "pages-lib": fileURLToPath(new URL("./src/pages/lib", import.meta.url)),
      "re2-wasm": fileURLToPath(
        new URL("./src/shims/re2-browser.ts", import.meta.url)
      ),
    },
  },
  build: {
    outDir: "docs",
    emptyOutDir: true,
    rollupOptions: {
      output: {
        entryFileNames: "assets/index.js",
        chunkFileNames: "assets/[name].js",
        assetFileNames: (assetInfo) => {
          if (assetInfo.name?.endsWith(".css")) {
            return "assets/index.css";
          }

          return "assets/[name][extname]";
        },

        manualChunks(id: string) {
          const match = /[\\/]i18n[\\/]lang[\\/]([a-z]{2}_[A-Z]{2})[\\/]/.exec(
            id
          );

          if (match !== null && match[1] !== "en_US") {
            return `locale-${match[1]}`;
          }

          return undefined;
        },
      },
    },
  },
});
