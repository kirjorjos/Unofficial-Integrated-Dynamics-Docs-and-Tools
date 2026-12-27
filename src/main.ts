import { createApp } from "vue";
import App from "./App.vue";
import "./style.css";
import {
  blockRegistry,
  entityRegistry,
  fluidRegistry,
  itemRegistry,
  operatorRegistry,
} from "lib";
import {
  DEFAULT_LOCALE,
  getAvailableLocales,
  loadLocale,
  localePath,
  resolveLocaleFromPath,
  setActiveLocale,
  stripBasePath,
} from "lib/i18n";
import { configureRegistryBaseUrl } from "lib/registry/registryContent";

const registryDebugTarget = window as typeof window & {
  blockRegistry?: typeof blockRegistry;
  entityRegistry?: typeof entityRegistry;
  fluidRegistry?: typeof fluidRegistry;
  itemRegistry?: typeof itemRegistry;
  operatorRegistry?: typeof operatorRegistry;
};

registryDebugTarget.operatorRegistry = operatorRegistry;
registryDebugTarget.itemRegistry = itemRegistry;
registryDebugTarget.fluidRegistry = fluidRegistry;
registryDebugTarget.blockRegistry = blockRegistry;
registryDebugTarget.entityRegistry = entityRegistry;

const bootstrap = async (): Promise<void> => {
  configureRegistryBaseUrl(import.meta.env.BASE_URL);
  const locale = resolveLocaleFromPath(
    window.location.pathname,
    getAvailableLocales(),
    import.meta.env.BASE_URL
  );

  try {
    await loadLocale(locale);
    setActiveLocale(locale);
  } catch (error) {
    console.error(`[i18n] failed to load ${locale}`, error);

    const url = new URL(window.location.href);
    const base = import.meta.env.BASE_URL;
    const segments = stripBasePath(url.pathname, base)
      .split("/")
      .filter((segment) => segment !== "")
      .slice(1);
    url.pathname = `${localePath(DEFAULT_LOCALE, base)}${segments.join("/")}${
      segments.length === 0 ? "" : "/"
    }`;
    window.history.replaceState(null, "", url);
  }

  createApp(App).mount("#app");
};

void bootstrap();
