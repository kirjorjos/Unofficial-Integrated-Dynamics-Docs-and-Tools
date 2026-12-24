import {
  normalizeSearchText,
  searchVariants,
} from "lib/HelperClasses/SearchText";

describe("SearchTextNormalization", () => {
  it("testFoldsDiacriticsToTheirBaseLetters", () => {
    expect(normalizeSearchText("Réseau")).toBe("reseau");
    expect(normalizeSearchText("Vérifier")).toBe("verifier");
    expect(normalizeSearchText("mañana")).toBe("manana");
    expect(normalizeSearchText("Größe")).toBe("grosse");
    expect(normalizeSearchText("Číslo")).toBe("cislo");
  });

  it("testMapsSharpSToDoubleS", () => {
    expect(normalizeSearchText("Straße")).toBe("strasse");
    expect(normalizeSearchText("STRASSE")).toBe("strasse");
    expect(normalizeSearchText("ẞ")).toBe("ss");
  });

  it("testMapsNonDecomposableLatinLetters", () => {
    expect(normalizeSearchText("Æther")).toBe("aether");
    expect(normalizeSearchText("Œuvre")).toBe("oeuvre");
    expect(normalizeSearchText("Sørmland")).toBe("sormland");
    expect(normalizeSearchText("Þingvellir")).toBe("thingvellir");
    expect(normalizeSearchText("Łódź")).toBe("lodz");
    expect(normalizeSearchText("ırmak")).toBe("irmak");
  });

  it("testKeepsNonLatinScriptsSearchable", () => {
    expect(normalizeSearchText("液体")).toBe("液体");
    expect(normalizeSearchText("оператор")).toBe("оператор");
    expect(normalizeSearchText("Унарный")).toBe("унарныи");
    expect(normalizeSearchText("読む")).toBe("読む");
  });

  it("testSplitsCamelCaseAndCollapsesPunctuation", () => {
    expect(normalizeSearchText("stringConcat")).toBe("string concat");
    expect(normalizeSearchText("§eCategory: §r%s")).toBe("e category r s");
    expect(normalizeSearchText("  list   操作  ")).toBe("list 操作");
  });

  it("testIsIdempotent", () => {
    for (const input of [
      "Straße",
      "Réseau",
      "stringConcat",
      "液体",
      "§eType",
    ]) {
      const once = normalizeSearchText(input);
      expect(normalizeSearchText(once)).toBe(once);
    }
  });
});

describe("SearchVariantMatching", () => {
  it("testIndexesBothFoldedAndDigraphSpellings", () => {
    expect(searchVariants("Grüße")).toEqual(["grusse", "gruesse"]);
    expect(searchVariants("Sørmland")).toEqual(["sormland", "soermland"]);
    expect(searchVariants("Straße")).toEqual(["strasse"]);
  });

  it("testAcceptsBothEneTransliterations", () => {
    expect(searchVariants("mañana")).toEqual(["manana", "manyana", "mannana"]);
  });

  it("testReturnsASingleVariantWhenNothingExpands", () => {
    expect(searchVariants("stringConcat")).toEqual(["string concat"]);
    expect(searchVariants("液体")).toEqual(["液体"]);
    expect(searchVariants("")).toEqual([]);
  });

  it("testEveryVariantIsAlreadyNormalized", () => {
    for (const text of ["Grüße", "mañana", "Œuvre", "Číslo"]) {
      for (const variant of searchVariants(text)) {
        expect(normalizeSearchText(variant)).toBe(variant);
      }
    }
  });

  it("testDoesNotRepeatVariants", () => {
    const variants = searchVariants("ẞoße");
    expect(new Set(variants).size).toBe(variants.length);
  });
});
