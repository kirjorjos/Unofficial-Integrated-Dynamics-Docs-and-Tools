import {
  ASTToCompressed,
  BitReader,
  CompressedToAST,
  compressWithInputState,
  decodeInputStateFromCompressed,
} from "lib/transformers/Compressed";
import {
  DEFAULT_STRING_CODEC,
  EN_US_STRING_CODEC,
  LATIN_STRING_CODEC,
  getStringCodecForLocale,
  type StringCodec,
} from "lib/transformers/stringCodec";
import type { InputStateSection } from "lib/transformers/Compressed";
import type { ExpandedOverlay } from "lib/transformers/inputState";

describe("CompressedStringCodec", () => {
  it("testRoundTripsGermanAndSpanishCharactersWithTheLatinCodec", () => {
    const ast: TypeAST.AST = { type: "String", value: "grüße mañana" };

    expect(
      CompressedToAST(
        ASTToCompressed(ast, LATIN_STRING_CODEC),
        LATIN_STRING_CODEC
      )
    ).toEqual(ast);
  });

  it("testSelectsTheLatinCodecForGermanAndSpanishLocales", () => {
    expect(getStringCodecForLocale("de_DE")).toBe(LATIN_STRING_CODEC);
    expect(getStringCodecForLocale("es_ES")).toBe(LATIN_STRING_CODEC);
    expect(getStringCodecForLocale("de-AT")).toBe(LATIN_STRING_CODEC);
    expect(getStringCodecForLocale("en_US")).toBe(DEFAULT_STRING_CODEC);
  });

  it("testUsesTheDefaultCodecWhenNoCodecIsGiven", () => {
    const ast: TypeAST.AST = { type: "String", value: "hello" };

    expect(ASTToCompressed(ast)).toBe(ASTToCompressed(ast, EN_US_STRING_CODEC));
    expect(CompressedToAST(ASTToCompressed(ast))).toEqual(ast);
  });

  it("testDefaultEnUsEncodingUsesLegacyV1Payload", () => {
    const ast: TypeAST.AST = { type: "String", value: "hello" };
    const code = ASTToCompressed(ast);
    const reader = new BitReader(code);

    expect(reader.readNumber(16)).toBe(0x1d2a);
    expect(reader.readNumber(4)).toBe(1);
    expect(CompressedToAST(code, LATIN_STRING_CODEC)).toEqual(ast);
  });

  it("testNonDefaultCodecUsesFramedV3Payload", () => {
    const ast: TypeAST.AST = { type: "String", value: "hello" };
    const reader = new BitReader(ASTToCompressed(ast, LATIN_STRING_CODEC));

    expect(reader.readNumber(16)).toBe(0x1d2a);
    expect(reader.readNumber(4)).toBe(3);
  });

  it("testRoundTripsLatinInputStateText", () => {
    const ast: TypeAST.AST = { type: "String", value: "x" };
    const section: InputStateSection = {
      format: "condensed",
      mode: "raw",
      rawText: "grüße mañana",
    };

    const code = compressWithInputState(
      ast,
      "condensed",
      section,
      LATIN_STRING_CODEC
    );

    expect(
      decodeInputStateFromCompressed(code, "condensed", LATIN_STRING_CODEC)
    ).toEqual(section);
  });

  it("testRoundTripsLatinExpandedOverlayModeNames", () => {
    const ast: TypeAST.AST = { type: "String", value: "x" };
    const overlay: ExpandedOverlay = {
      items: [{ kind: 5, name: "grüße" }],
      modes: [
        {
          name: "grüße",
          opts: {
            depth: null,
            labels: false,
            arrow: "→",
            hideOperatorWrappers: false,
            forceUnwrapOperators: false,
            noReturnParens: false,
            resolveAnys: false,
            parenFromFns: false,
          },
        },
      ],
    };

    const code = compressWithInputState(
      ast,
      "expanded",
      { format: "expanded", mode: "overlay", overlay },
      LATIN_STRING_CODEC
    );

    expect(
      decodeInputStateFromCompressed(code, "expanded", LATIN_STRING_CODEC)
    ).toEqual({
      format: "expanded",
      mode: "overlay",
      overlay,
    });
  });

  it("testEscapesCharactersOutsideTheLatinAlphabet", () => {
    const ast: TypeAST.AST = { type: "String", value: "日本語" };

    expect(
      CompressedToAST(
        ASTToCompressed(ast, LATIN_STRING_CODEC),
        LATIN_STRING_CODEC
      )
    ).toEqual(ast);
  });

  it("testWrongCodecCanOnlyCorruptFramedStrings", () => {
    const ast: TypeAST.Curried = {
      type: "Curry",
      base: { type: "Operator", opName: "ARITHMETIC_ADDITION" },
      args: [
        { type: "String", value: "original" },
        { type: "Integer", value: "7" },
      ],
    };
    const constantCodec: StringCodec = {
      encode: () => [1, 0, 0, 0, 0, 0, 0, 0, 0],
      decode: () => "different",
    };

    const decoded = CompressedToAST(
      ASTToCompressed(ast, constantCodec),
      EN_US_STRING_CODEC
    ) as TypeAST.Curried;

    expect(decoded.type).toBe("Curry");
    expect(decoded.args[1]).toEqual({ type: "Integer", value: "7" });
    expect(decoded.args[0]).toEqual({ type: "String", value: "" });
  });
});
