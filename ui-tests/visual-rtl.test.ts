import { test, expect } from "@playwright/test";
import { waitForFontsAndNetworkIdle } from "./visual-helpers";

const LANGUAGE_SELECT = ".sidebar-language select";

test.describe("rtlShell", () => {
  test("testSidebarMirrorsForTheArabicLocale", async ({ page }) => {
    await page.goto("/#transformers");
    await page.locator(".sidebar").waitFor();

    await page.locator(LANGUAGE_SELECT).selectOption("ar_SA");
    await page.waitForURL(/\/ar_SA\/$/);
    await waitForFontsAndNetworkIdle(page);

    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar-SA");

    const geometry = await page.evaluate(() => {
      const sidebar = document.querySelector(".sidebar");
      const panel = document.querySelector(".content-panel");
      const bounds = sidebar?.getBoundingClientRect();
      const panelBounds = panel?.getBoundingClientRect();

      return {
        sidebarStart: bounds?.left ?? -1,
        panelStart: panelBounds?.left ?? -1,
      };
    });

    expect(geometry.sidebarStart).toBeGreaterThan(geometry.panelStart);

    await expect(page.locator(".sidebar")).toHaveScreenshot("rtl-sidebar.png");
  });

  test("testKeepsInGameReplicasLeftToRight", async ({ page }) => {
    await page.goto("/ar_SA/#operator-LOGICAL_AND");
    await page.locator(".logic-programmer-shot").first().waitFor();

    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(page.locator(".logic-programmer-shot").first()).toHaveCSS(
      "direction",
      "ltr"
    );
  });

  test("testMirrorsTheContentBackdropWithTheSidebar", async ({ page }) => {
    await page.goto("/ar_SA/#transformers");
    await page.locator(".content-panel").waitFor();

    const backdrop = await page.evaluate(() => {
      const panel = document.querySelector(".content-panel");
      const style = getComputedStyle(panel!, "::before");

      return { left: style.left, right: style.right };
    });

    expect(backdrop.left).toBe("0px");
    expect(backdrop.right).toBe("320px");
  });
});
