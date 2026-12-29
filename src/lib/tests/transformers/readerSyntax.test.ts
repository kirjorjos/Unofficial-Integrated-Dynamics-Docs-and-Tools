import {
  coerceReaderBlockArg,
  parseReaderConstructorArgs,
  parseReaderFunctionalArgs,
  mergeReaderBlockAndSimulatedOutput,
} from "lib/transformers/readerSyntax";

describe("readerSyntax", () => {
  it("coerces block and string block ids", () => {
    expect(
      coerceReaderBlockArg({ type: "Block", value: { id: "a:b" } })
    ).toEqual({
      type: "Block",
      value: { id: "a:b" },
    });
    expect(coerceReaderBlockArg({ type: "String", value: "  a:b  " })).toEqual({
      type: "Block",
      value: { id: "a:b" },
    });
    expect(
      coerceReaderBlockArg({ type: "String", value: "not an id" })
    ).toBeUndefined();
    expect(coerceReaderBlockArg({ type: "Integer", value: 1 })).toBeUndefined();
  });

  it("throws on too many constructor args", () => {
    expect(() =>
      parseReaderConstructorArgs(
        [
          { type: "Integer", value: 1 },
          { type: "Integer", value: 2 },
          { type: "Integer", value: 3 },
        ],
        "condensed"
      )
    ).toThrow();
  });

  it("throws on duplicate blocks", () => {
    expect(() =>
      parseReaderConstructorArgs(
        [
          { type: "Block", value: { id: "a:b" } },
          { type: "Block", value: { id: "c:d" } },
        ],
        "condensed"
      )
    ).toThrow();
  });

  it("throws on duplicate part ids", () => {
    expect(() =>
      parseReaderConstructorArgs(
        [
          { type: "Integer", value: 1 },
          { type: "Integer", value: 2 },
        ],
        "condensed"
      )
    ).toThrow();
  });

  it("throws on non-numeric part id", () => {
    expect(() =>
      parseReaderConstructorArgs(
        [{ type: "String", value: "abc" }],
        "condensed"
      )
    ).toThrow();
  });

  it("throws on unsupported arg type", () => {
    expect(() =>
      parseReaderConstructorArgs(
        [{ type: "Boolean", value: true }],
        "condensed"
      )
    ).toThrow();
  });

  it("requires an aspect", () => {
    expect(() => parseReaderFunctionalArgs([], "condensed")).toThrow();
  });

  it("requires an aspect after a block", () => {
    expect(() =>
      parseReaderFunctionalArgs(
        [{ type: "Block", value: { id: "a:b" } }],
        "condensed"
      )
    ).toThrow();
  });

  it("merges block and simulated output exclusively", () => {
    expect(
      mergeReaderBlockAndSimulatedOutput(undefined, 5 as any, "condensed")
    ).toBe(5);
    expect(
      mergeReaderBlockAndSimulatedOutput(7 as any, undefined, "condensed")
    ).toBe(7);
    expect(() =>
      mergeReaderBlockAndSimulatedOutput(7 as any, 5 as any, "condensed")
    ).toThrow();
  });
});
