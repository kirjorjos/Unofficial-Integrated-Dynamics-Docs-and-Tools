import { test, expect } from "@playwright/test";
import { waitForFontsAndNetworkIdle } from "./visual-helpers";

const CASES = [
  { locale: "de_DE", marker: "Eingabe" },
  { locale: "ja_JP", marker: "上級者向け" },
] as const;

const overflowReport = async (
  page: import("@playwright/test").Page
): Promise<{ sidebar: number; document: number }> =>
  page.evaluate(() => {
    const sidebar = document.querySelector<HTMLElement>(".sidebar");
    const documentElement = document.documentElement;

    return {
      sidebar:
        sidebar === null ? -1 : sidebar.scrollWidth - sidebar.clientWidth,
      document: documentElement.scrollWidth - documentElement.clientWidth,
    };
  });

for (const testCase of CASES) {
  test(`test${testCase.locale}ChromeFitsWithoutHorizontalOverflow`, async ({
    page,
  }) => {
    await page.goto(`/${testCase.locale}/#transformers`);
    await expect(
      page.getByText(testCase.marker, { exact: true }).first()
    ).toBeVisible();
    await waitForFontsAndNetworkIdle(page);

    const overflow = await overflowReport(page);

    expect(overflow.sidebar).toBeLessThanOrEqual(0);
    expect(overflow.document).toBeLessThanOrEqual(0);
  });
}
