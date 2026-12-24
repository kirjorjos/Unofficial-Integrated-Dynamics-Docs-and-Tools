import {
  DEFAULT_LOCALE,
  hasLocalePrefix,
  localeHref,
  localePath,
  normalizeLocaleCode,
  resolveLocaleFromPath,
  stripBasePath,
} from "lib/i18n/locale";

describe("LocalePathSegment", () => {
  const supported = ["en_US", "de_DE"];

  it("testResolvesLocalesUnderADeployedBasePath", () => {
    expect(
      resolveLocaleFromPath(
        "/app/1.19.2/main/de_DE/#readers",
        supported,
        "/app/1.19.2/main/"
      )
    ).toBe("de_DE");
    expect(
      resolveLocaleFromPath(
        "/app/1.19.2/main/#readers",
        supported,
        "/app/1.19.2/main/"
      )
    ).toBe(DEFAULT_LOCALE);
    expect(
      hasLocalePrefix("/app/1.19.2/main/de_DE/", supported, "/app/1.19.2/main/")
    ).toBe(true);
    expect(stripBasePath("/app/1.19.2/main/de_DE/", "/app/1.19.2/main/")).toBe(
      "/de_DE/"
    );
  });

  it("testBuildsBaseAwareLocaleLinksWithQueryAndHash", () => {
    expect(localePath("de_DE", "/app/1.19.2/main/")).toBe(
      "/app/1.19.2/main/de_DE/"
    );
    expect(localeHref("de_DE", "#readers", "/app/1.19.2/main/", "?tab=1")).toBe(
      "/app/1.19.2/main/de_DE/?tab=1#readers"
    );
  });

  it("testDefaultsWhenThePathHasNoLocale", () => {
    expect(resolveLocaleFromPath("/", supported)).toBe(DEFAULT_LOCALE);
    expect(resolveLocaleFromPath("", supported)).toBe(DEFAULT_LOCALE);
    expect(resolveLocaleFromPath("/#transformers", supported)).toBe(
      DEFAULT_LOCALE
    );
  });

  it("testReadsAKnownLocaleFromTheFirstSegment", () => {
    expect(resolveLocaleFromPath("/en_US/", supported)).toBe("en_US");
    expect(resolveLocaleFromPath("/de_DE/#transformers", supported)).toBe(
      "de_DE"
    );
  });

  it("testAcceptsTheHreflangDashFormAndNormalizesIt", () => {
    expect(normalizeLocaleCode("de-DE")).toBe("de_DE");
    expect(resolveLocaleFromPath("/de-DE/#readers", supported)).toBe("de_DE");
  });

  it("testFallsBackForUnknownOrMalformedSegments", () => {
    expect(resolveLocaleFromPath("/xx_XX/#readers", supported)).toBe(
      DEFAULT_LOCALE
    );
    expect(resolveLocaleFromPath("/transformers", supported)).toBe(
      DEFAULT_LOCALE
    );
    expect(resolveLocaleFromPath("/EN_us/", supported)).toBe(DEFAULT_LOCALE);
  });

  it("testBuildsLocalePrefixedHrefs", () => {
    expect(localeHref("en_US", "#transformers")).toBe("/en_US/#transformers");
    expect(localeHref("de_DE", "readers")).toBe("/de_DE/#readers");
    expect(localeHref("de-DE", "#operators")).toBe("/de_DE/#operators");
  });

  it("testRecognizesAnExistingPrefix", () => {
    expect(hasLocalePrefix("/en_US/#transformers", supported)).toBe(true);
    expect(hasLocalePrefix("/de-DE/", supported)).toBe(true);
    expect(hasLocalePrefix("/#transformers", supported)).toBe(false);
    expect(hasLocalePrefix("/xx_XX/", supported)).toBe(false);
  });
});
