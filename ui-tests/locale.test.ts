import { test, expect } from "@playwright/test";

const LANGUAGE_SELECT = ".sidebar-language select";
const HTML = "html";
const INPUT_LABEL = '[data-tile-id="input"] label > span';

test.describe("localeSwitching", () => {
  test("testSwitchesToGermanAndSurvivesReload", async ({ page }) => {
    await page.goto("/en_US/");

    const language = page.locator(LANGUAGE_SELECT);
    await expect(language).toHaveValue("en_US");
    await expect(page.locator(HTML)).toHaveAttribute("lang", "en-US");
    await expect(page.locator(INPUT_LABEL).first()).toHaveText("Input");

    await language.selectOption("de_DE");
    await page.waitForURL(/\/de_DE\/$/);

    await expect(language).toHaveValue("de_DE");
    await expect(page.locator(HTML)).toHaveAttribute("lang", "de-DE");
    await expect(page.locator(INPUT_LABEL).first()).toHaveText("Eingabe");

    await page.reload();

    await expect(language).toHaveValue("de_DE");
    await expect(page.locator(HTML)).toHaveAttribute("lang", "de-DE");
    await expect(page.locator(INPUT_LABEL).first()).toHaveText("Eingabe");

    await language.selectOption("en_US");
    await page.waitForURL(/\/en_US\/$/);

    await expect(page.locator(HTML)).toHaveAttribute("lang", "en-US");
    await expect(page.locator(INPUT_LABEL).first()).toHaveText("Input");
  });

  test("testRendersAnOnDemandLocaleFromAColdStart", async ({ page }) => {
    const requestedLocales = new Set<string>();

    page.on("request", (request) => {
      const match = /\/i18n\/lang\/([^/]+)\/(.+)$/.exec(
        new URL(request.url()).pathname
      );

      if (match !== null && match[2] !== "meta.json") {
        requestedLocales.add(match[1]!);
      }
    });

    await page.goto("/fr_FR/");

    await expect(page.locator(LANGUAGE_SELECT)).toHaveValue("fr_FR");
    await expect(page.locator(HTML)).toHaveAttribute("lang", "fr-FR");
    await expect(page.locator(INPUT_LABEL).first()).toHaveText("Entrée");

    expect(requestedLocales.has("fr_FR")).toBe(true);
    expect(
      [...requestedLocales].filter(
        (locale) => locale !== "en_US" && locale !== "fr_FR"
      )
    ).toEqual([]);
  });

  test("testUpdatesTheDocumentTitleWithThePage", async ({ page }) => {
    await page.goto("/en_US/");
    await expect(page).toHaveTitle(
      "Transformers - Unofficial Integrated Dynamics Docs and Tools"
    );

    await page.goto("/en_US/nbt-tools/");
    await expect(page).toHaveTitle(
      "NBT tools - Unofficial Integrated Dynamics Docs and Tools"
    );
  });

  test("testFallsBackToTheDefaultLocaleForAnUnsupportedPrefix", async ({
    page,
  }) => {
    await page.goto("/xx_XX/transformers/");

    await expect(page.locator(LANGUAGE_SELECT)).toHaveValue("en_US");
    await expect(page.locator(HTML)).toHaveAttribute("lang", "en-US");
    await expect(page.locator(INPUT_LABEL).first()).toHaveText("Input");
  });
});
