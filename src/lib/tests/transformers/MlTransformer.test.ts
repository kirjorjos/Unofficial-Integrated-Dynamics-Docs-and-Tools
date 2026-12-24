import { ASTToCodeLine } from "lib/transformers/CodeLine";
import { ASTToCondensed } from "lib/transformers/Condensed";
import { ASTToExpanded } from "lib/transformers/Expanded";
import { MLToAST } from "lib/transformers/mlLowering";
import { parseMl, parseMlLegacy } from "lib/transformers/mlParser";
import { astContentKey } from "lib/transformers/NetworkCards";
import { StructuralParseError } from "lib/transformers/parseErrors";

const expectMlError = (source: string, detail: string) => {
  expect(() => MLToAST(source)).toThrow(StructuralParseError);
  expect(() => MLToAST(source)).toThrow(`expected ${detail}`);
};

const bundledExample = `let modifyList list num =
    let mappedList = map (fun x -> + x num) list in
    concat (append [] num) (append mappedList num)
;

let exampleList = modifyList [1,2,3] 5;

let U f = f f;
let fac = U (fun fac n ->
    ? (eq n 0) (
        fun fac -> 1
    ) (
        fun fac -> mul n (U fac (decr n))
    ) fac
);
let test = fac 5;
`;

describe("TestMlTransformer", () => {
  it("acceptsEmptyWhitespaceOnlyAndCommentOnlyPrograms", () => {
    for (const source of ["", "   \n\t ", "# hi"]) {
      const ast = MLToAST(source);
      expect(ast).toEqual({ type: "NetworkCards", definitions: [] });
    }
  });

  it("parsesBasicAndMultipleDefinitions", () => {
    const single = MLToAST("let x = 1;");
    expect(astContentKey(single)).toContain("x");
    expect(ASTToExpanded(single)).toContain("x = 1");

    const multiple = MLToAST("let a = 1; let b = 2;");
    expect(astContentKey(multiple)).toContain("a");
    expect(astContentKey(multiple)).toContain("b");
  });

  it("supportsCrlfAndCommentsBetweenTokens", () => {
    const ast = MLToAST("let a = + 1 # comment\r\n 2;\r\nlet b = 3;");
    const text = ASTToCondensed(ast);
    expect(text).toContain("apply");
    expect(text).toContain("+");
    expect(astContentKey(MLToAST("let a = 1;\r\nlet b = 2;"))).toBe(
      astContentKey(MLToAST("let a = 1;\nlet b = 2;"))
    );
  });

  it("keepsOpaqueAtomsIncludingLiteralsListsAndQuotesAsWritten", () => {
    for (const atom of [
      "0xFF",
      "1.5",
      "-3",
      "+3",
      "1e3",
      '"hi"',
      "[1,2,3]",
      '"a//b"',
    ]) {
      const text = ASTToExpanded(MLToAST(`let x = ${atom};`));
      expect(text).toContain(`x = ${atom}`);
    }
  });

  it("splitsQuotedTextAndSpacedListsOnWhitespace", () => {
    const quoted = ASTToExpanded(MLToAST('let x = "hello world";'));
    expect(quoted).toContain("apply");
    expect(quoted).toContain('"hello');
    expect(quoted).toContain('world"');

    const spaced = ASTToExpanded(MLToAST("let x = [ 1 , 2 ];"));
    expect(spaced).toContain("apply");
    expect(spaced).toContain('Variable("[")');
    expect(spaced).toContain(",");

    expectMlError('let x = "a#b";', "name, let, or fun");
  });

  it("treatsContextualKeywordsAsNamesWhereLegacyDoes", () => {
    expect(ASTToExpanded(MLToAST("let let = 1;"))).toContain("let = 1");
    expect(ASTToExpanded(MLToAST("let f fun = fun;"))).toContain(
      "f = anyIdentity"
    );
    expect(ASTToExpanded(MLToAST("let x = let;"))).toContain("x = let");
  });

  it("supportsLocalLetAndUnparenthesizedLetArguments", () => {
    expect(ASTToExpanded(MLToAST("let x = let y = 1 in y;"))).toContain(
      "x = anyIdentity(1)"
    );
    expect(ASTToExpanded(MLToAST("let x = let id = 1 in id;"))).toContain(
      "x = anyIdentity(1)"
    );
    const letArg = ASTToExpanded(MLToAST("let x = f let y = 1 in y;"));
    expect(letArg).toContain("apply");
    expect(letArg).toContain("f");
  });

  it("reportsLocalizedStructuralErrorsWithLineAndColumn", () => {
    expectMlError("let x = 1", "name, let, or fun");
    expectMlError("1", "program");
    expectMlError("let x = 1;;", "EOI or let");
    expectMlError("let x = 1; garbage", "EOI or let");
    expectMlError("let x = ();", "term");
    expectMlError("let x = in;", "term");
    expectMlError("let f (x) = x;", "name");
    expectMlError("let f (x : Int) = x;", "name");
    expectMlError("let f = fun -> 1;", "name, let, or fun");
    expectMlError("let y = let z = 2; z;", "name, let, fun, or in");
    expectMlError("-- nope\nlet a = 1;", "program");
    expectMlError("\u00a0let x = 1;", "program");
    expectMlError("\ufefflet x = 1;", "program");

    expect(() => MLToAST("1")).toThrow("line 1, column 1");
    expect(() => MLToAST("let x = 1;\n  garbage")).toThrow("line 2, column 3");
  });

  it("rejectsTopLevelDefinitionsOfReservedCombinators", () => {
    for (const name of [
      "id",
      "K",
      "apply",
      "apply_2",
      "apply_3",
      "pipe",
      "pipe_2",
      "flip",
    ]) {
      expect(() => MLToAST(`let ${name} = 5;`)).toThrow(StructuralParseError);
      expect(() => MLToAST(`let ${name} = 5;`)).toThrow(
        `Do not redefine ${name}`
      );
    }
  });

  it("allowsParametersAndLocalBindingsToShadowReservedNames", () => {
    expect(() => MLToAST("let f K = + K 1;")).not.toThrow();
    expect(() => MLToAST("let x = let id = 1 in id;")).not.toThrow();
  });

  it("handlesLambdaLoweringCombinatorsAndShadowing", () => {
    expect(ASTToExpanded(MLToAST("let f x = x;"))).toContain("f = anyIdentity");
    expect(ASTToExpanded(MLToAST("let f x y = x;"))).toContain(
      "f = anyConstant"
    );
    expect(ASTToExpanded(MLToAST("let f x y = y;"))).toContain(
      "f = apply(anyConstant, anyIdentity)"
    );
    expect(ASTToExpanded(MLToAST("let f = fun x -> g x;"))).toContain("f = g");
    expect(ASTToExpanded(MLToAST("let f = fun x -> f (g x);"))).toContain(
      "operatorPipe(g, f)"
    );
    expect(ASTToExpanded(MLToAST("let U f = f f;"))).toContain(
      "operatorPipe2(anyIdentity, anyIdentity, operatorApply)"
    );
    expect(ASTToCondensed(MLToAST("let x = ? a b c;"))).toBe(
      "apply3(?, a, b, c)"
    );

    const shadow = ASTToExpanded(MLToAST("let x = 1; let f x = + x x;"));
    expect(shadow).toContain("x = 1");
    expect(shadow).toContain("operatorPipe2");
    expect(shadow).toContain("+");
  });

  it("handlesHoistingInliningForwardRefsAndDuplicates", () => {
    const fourAst = MLToAST("let x = f a b c d;");
    const fourArgs = ASTToExpanded(fourAst);
    expect(fourArgs.match(/= apply\(/g)?.length ?? 0).toBeGreaterThanOrEqual(3);
    for (const atom of ["f", "a", "b", "c", "d"]) {
      expect(fourArgs).toContain(atom);
    }

    const nested = ASTToCondensed(MLToAST("let x = f (g a) b;"));
    expect(nested).toContain("apply2(f, apply(g, a), b)");

    expect(astContentKey(MLToAST("let b = 2; let a = b;"))).toBe(
      astContentKey(MLToAST("let b = 2; let a = 2;"))
    );

    const forward = ASTToExpanded(MLToAST("let a = b; let b = 2;"));
    expect(forward).toContain("a = b");
    expect(forward).toContain("b = 2");

    const duplicate = MLToAST("let x = 1; let x = 2;");
    expect(ASTToExpanded(duplicate)).toContain("x = 2");
    expect(astContentKey(duplicate)).not.toContain("Integer:1");

    const oldRefs = ASTToExpanded(MLToAST("let x = 1; let y = x; let x = 2;"));
    expect(oldRefs).toContain("x = 2");
    expect(oldRefs).toContain("y = 1");
  });

  it("usesExtensionCommentsOnlyAsALegacyFallback", () => {
    expect(() => parseMlLegacy("// note\nlet x = 1;")).toThrow(
      StructuralParseError
    );
    expect(() => parseMlLegacy("/* note */ let x = 1;")).toThrow(
      StructuralParseError
    );
    expect(parseMl("// note\nlet x = 1;").definitions).toHaveLength(1);
    expect(parseMl("/* note */ let x = 1;").definitions).toHaveLength(1);
    expect(ASTToExpanded(MLToAST("// note\nlet x = 1;"))).toContain("x = 1");
    expect(ASTToExpanded(MLToAST("/* note */ let x = 1;"))).toContain("x = 1");
    expect(() => MLToAST("/* unclosed")).toThrow(StructuralParseError);
    expect(ASTToExpanded(MLToAST('let x = "a//b";'))).toContain('"a//b"');
  });

  it("compilesTheBundledExampleDeterministicallyThroughAllRenderers", () => {
    const first = MLToAST(bundledExample);
    const second = MLToAST(bundledExample);
    expect(astContentKey(first)).toBe(astContentKey(second));
    for (const name of ["modifyList", "exampleList", "U", "fac", "test"]) {
      expect(astContentKey(first)).toContain(`${name}:`);
    }
    const condensed = ASTToCondensed(first);
    const expandedText = ASTToExpanded(first);
    const codeline = ASTToCodeLine(first);
    expect(condensed).toBe(ASTToCondensed(second));
    expect(expandedText).toBe(ASTToExpanded(second));
    expect(codeline).toBe(ASTToCodeLine(second));
    expect(condensed.length).toBeGreaterThan(0);
    expect(expandedText.length).toBeGreaterThan(0);
    expect(codeline.length).toBeGreaterThan(0);
  });
});
