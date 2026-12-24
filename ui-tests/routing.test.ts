import { test, expect } from "@playwright/test";

const LANGUAGE_SELECT = ".sidebar-language select";

test.describe("pagePaths", () => {
  test("testDeepLinksLoadThePageFromThePath", async ({ page }) => {
    await page.goto("/en_US/operators/arithmetic/arithmetic-increment/");

    await expect(page).toHaveURL(
      /\/en_US\/operators\/arithmetic\/arithmetic-increment\/$/
    );
    await expect(page).toHaveTitle(
      "Arithmetic Increment (++) - Unofficial Integrated Dynamics Docs and Tools"
    );
  });

  test("testSidebarNavigationUpdatesThePath", async ({ page }) => {
    await page.goto("/en_US/");
    await expect(page).toHaveURL(/\/en_US\/$/);

    await page.getByRole("link", { name: "NBT tools", exact: true }).click();

    await expect(page).toHaveURL(/\/en_US\/nbt-tools\/$/);
    await expect(page).toHaveTitle(
      "NBT tools - Unofficial Integrated Dynamics Docs and Tools"
    );
  });

  test("testBackAndForwardRestoreThePage", async ({ page }) => {
    await page.goto("/en_US/");
    await page.getByRole("link", { name: "NBT tools", exact: true }).click();
    await expect(page).toHaveURL(/\/en_US\/nbt-tools\/$/);

    await page.goBack();
    await expect(page).toHaveURL(/\/en_US\/$/);
    await expect(page).toHaveTitle(/Transformers/);

    await page.goForward();
    await expect(page).toHaveURL(/\/en_US\/nbt-tools\/$/);
  });

  test("testLegacyHashLinksRedirectToThePath", async ({ page }) => {
    await page.goto("/#nbt-tools");

    await expect(page).toHaveURL(/\/en_US\/nbt-tools\/$/);
    await expect(page).toHaveTitle(
      "NBT tools - Unofficial Integrated Dynamics Docs and Tools"
    );
  });

  test("testSwitchingLocaleKeepsTheCurrentPage", async ({ page }) => {
    await page.goto("/en_US/nbt-tools/");

    await page.locator(LANGUAGE_SELECT).selectOption("de_DE");

    await expect(page).toHaveURL(/\/de_DE\/nbt-tools\/$/);
    await expect(page.locator("html")).toHaveAttribute("lang", "de-DE");
  });
});

test.describe("browserLanguageNegotiation", () => {
  test.use({ locale: "de-DE" });

  test("testRootRedirectsToTheBrowserLanguage", async ({ page }) => {
    await page.goto("/");

    await expect(page).toHaveURL(/\/de_DE\/$/);
    await expect(page.locator(LANGUAGE_SELECT)).toHaveValue("de_DE");
  });
});

test.describe("storedLocalePreference", () => {
  test("testRememberedLocaleWinsOverTheBrowserLanguage", async ({ page }) => {
    await page.goto("/en_US/");
    await page.evaluate(() => {
      window.localStorage.setItem("idl.locale", "ja_JP");
    });

    await page.goto("/");

    await expect(page).toHaveURL(/\/ja_JP\/$/);
    await expect(page.locator(LANGUAGE_SELECT)).toHaveValue("ja_JP");
  });
});
