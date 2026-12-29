/**
 * Test the Condensed transformer.
 * @author kirjorjos
 */

import {
  ASTToCondensed,
  CondensedToAST,
  tokenize,
} from "lib/transformers/Condensed";
import { ExpandedToAST } from "lib/transformers/Expanded";
import { getNodeComment } from "lib/transformers/helpers";
import { lowerLambda } from "lib/transformers/lambdaLowering";

describe("TestCondensedTransformer", () => {
  it("testTokenizePrimitives", () => {
    const tokens = tokenize('1 2l 3.0 "string" true false null');
    expect(tokens).toEqual([
      { type: "integer", value: "1" },
      { type: "long", value: "2l" },
      { type: "double", value: "3.0" },
      { type: "string", value: '"string"' },
      { type: "boolean", value: "true" },
      { type: "boolean", value: "false" },
      { type: "null", value: "null" },
    ]);
  });

  it("testTokenizeEscapedString", () => {
    const tokens = tokenize('"string with \\"quote\\" and \\\\\\\\ backslash"');
    expect(tokens).toEqual([
      {
        type: "string",
        value: '"string with \\"quote\\" and \\\\\\\\ backslash"',
      },
    ]);
  });

  it("testTokenizeInvalidEscape", () => {
    expect(() => tokenize('"\\z"')).toThrow();
  });

  it("testTokenizeSingleQuoteString", () => {
    const tokens = tokenize("'has a \" quote inside'");
    expect(tokens).toEqual([
      { type: "string", value: "'has a \" quote inside'" },
    ]);
  });

  it("testTokenizeTripleQuoteString", () => {
    const tokens = tokenize('"""has a " double quote"""');
    expect(tokens).toEqual([
      { type: "string", value: '"""has a " double quote"""' },
    ]);
  });

  it("testSingleQuoteStringRoundTrip", () => {
    const input = `'it\\'s "quoted"'`;
    const ast = CondensedToAST(input);
    const expected = `it's "quoted"`;
    expect(ast).toEqual({ type: "String", value: expected });
    expect(ASTToCondensed(ast)).toBe(JSON.stringify(expected));
  });

  it("testTripleQuoteStringRoundTrip", () => {
    const input = `"""say "hi" to the world"""`;
    const ast = CondensedToAST(input);
    const expected = `say "hi" to the world`;
    expect(ast).toEqual({ type: "String", value: expected });
    expect(ASTToCondensed(ast)).toBe(JSON.stringify(expected));
  });

  it("testTripleQuotesTakeABareQuoteAndRejectTheEscapedOne", () => {
    expect(CondensedToAST('"""left " right"""')).toEqual({
      type: "String",
      value: 'left " right',
    });
    expect(CondensedToAST('""""a"""')).toEqual({
      type: "String",
      value: '"a',
    });
    expect(CondensedToAST('"""a""""')).toEqual({
      type: "String",
      value: 'a"',
    });
    expect(CondensedToAST('"""left \\""" right"""')).toEqual({
      type: "String",
      value: 'left """ right',
    });
    expect(() => CondensedToAST('"""left \\" right"""')).toThrow(
      "takes a bare quote"
    );
    expect(CondensedToAST('"left \\"\\"\\" right"')).toEqual({
      type: "String",
      value: 'left """ right',
    });
  });

  it("testOperatorPseudoConstructor", () => {
    expect(CondensedToAST('Operator("integrateddynamics:logical_or")')).toEqual(
      { type: "Operator", opName: "LOGICAL_OR" }
    );
    expect(CondensedToAST(`Operator('logical_or')`)).toEqual({
      type: "Operator",
      opName: "LOGICAL_OR",
    });
    expect(CondensedToAST('Operator("""Logical Or""")')).toEqual({
      type: "Operator",
      opName: "LOGICAL_OR",
    });
  });

  it("testOperatorPseudoConstructorStringDisplayName", () => {
    expect(CondensedToAST('Operator("Parse Boolean")')).toEqual({
      type: "Operator",
      opName: "PARSE_BOOLEAN",
    });
    expect(CondensedToAST('Operator("Parse Integer")')).toEqual({
      type: "Operator",
      opName: "PARSE_INTEGER",
    });
    expect(() => CondensedToAST('Operator("Block Block Properties")')).toThrow(
      /Unknown operator/
    );
    expect(() => CondensedToAST('Operator("Block Properties")')).toThrow(
      /Unknown operator/
    );
    expect(
      CondensedToAST('Operator("Block Block Possible Properties")')
    ).toEqual({
      type: "Operator",
      opName: "OBJECT_BLOCK_POSSIBLE_PROPERTIES",
    });
    expect(CondensedToAST('Operator("Block Block With Properties")')).toEqual({
      type: "Operator",
      opName: "OBJECT_BLOCK_WITH_PROPERTIES",
    });
  });

  it("testOperatorPseudoConstructorStrippedDisplayName", () => {
    expect(CondensedToAST('Operator("Addition")')).toEqual({
      type: "Operator",
      opName: "ARITHMETIC_ADDITION",
    });
    expect(CondensedToAST('Operator("Index Of Regex")')).toEqual({
      type: "Operator",
      opName: "STRING_INDEX_OF_REGEX",
    });
    expect(CondensedToAST('Operator("Arithmetic Addition")')).toEqual({
      type: "Operator",
      opName: "ARITHMETIC_ADDITION",
    });
    expect(CondensedToAST('Operator("Number Cast Long to Double")')).toEqual({
      type: "Operator",
      opName: "CAST_DOUBLE",
    });
    expect(CondensedToAST('Operator("Block Plant")')).toEqual({
      type: "Operator",
      opName: "OBJECT_BLOCK_PLANT",
    });
    expect(CondensedToAST('Operator("Item Frame Contents")')).toEqual({
      type: "Operator",
      opName: "OBJECT_ITEMFRAME_CONTENTS",
    });
    expect(CondensedToAST('Operator("Cast Number to Double")')).toEqual({
      type: "Operator",
      opName: "CAST_DOUBLE",
    });
  });

  it("testOperatorPseudoConstructorUnknownThrows", () => {
    expect(() => CondensedToAST('Operator("not_a_real_operator")')).toThrow(
      "Unknown operator: not_a_real_operator"
    );
  });

  it("testOperatorPseudoConstructorRoundTrip", () => {
    const ast = CondensedToAST('Operator("Logical Or")');
    expect(ast).toEqual({ type: "Operator", opName: "LOGICAL_OR" });
    expect(ASTToCondensed(ast)).toBe("booleanOr");
  });

  it("testVariablePseudoConstructor", () => {
    expect(CondensedToAST('Variable("my var")', undefined, 0, true)).toEqual({
      type: "Variable",
      label: "my var",
    });
    expect(CondensedToAST('Variable("x")', undefined, 0, true)).toEqual({
      type: "Variable",
      label: "x",
    });
    expect(CondensedToAST('Variable("0")', undefined, 0, true)).toEqual({
      type: "Variable",
      id: "0",
    });
  });

  it("testVariablePseudoConstructorRequiresString", () => {
    expect(() => CondensedToAST("Variable(1)", undefined, 0, true)).toThrow(
      "Variable(...) expects exactly one string argument"
    );
    expect(() => CondensedToAST("Variable()", undefined, 0, true)).toThrow(
      "Variable(...) expects exactly one string argument"
    );
    expect(() =>
      CondensedToAST('Variable("a", "b")', undefined, 0, true)
    ).toThrow("Variable(...) expects exactly one string argument");
  });

  it("testVariablePseudoConstructorNetworkRef", () => {
    const ast = CondensedToAST('5; Variable("0")');
    expect(ast).toEqual({
      type: "NetworkCards",
      definitions: [
        { name: "", node: { type: "Integer", value: "5" } },
        { name: "", node: { type: "Integer", value: "0" } },
      ],
    });
    expect(ASTToCondensed(ast)).toBe("5; 0");
  });

  it("testVariablePseudoConstructorStandaloneRejected", () => {
    expect(() => CondensedToAST('Variable("my var")')).toThrow(
      /@-references are only valid inside a multi-statement/
    );
  });

  it("testAtVariablePseudoConstructorParsesToRef", () => {
    expect(CondensedToAST('@Variable("my var")', undefined, 0, true)).toEqual({
      type: "Variable",
      label: "my var",
    });
    expect(CondensedToAST('@variable("x")', undefined, 0, true)).toEqual({
      type: "Variable",
      label: "x",
    });
    expect(() => CondensedToAST("@Variable(1)", undefined, 0, true)).toThrow(
      "Variable(...) expects exactly one string argument"
    );
  });

  it("testAtVariablePseudoConstructorResolvesToCardId", () => {
    const ast = CondensedToAST('5; @Variable("0")');
    expect(ast).toEqual({
      type: "NetworkCards",
      definitions: [
        { name: "", node: { type: "Integer", value: "5" } },
        { name: "", node: { type: "Integer", value: "0" } },
      ],
    });
    expect(ASTToCondensed(ast)).toBe("5; 0");
  });

  it("testVariablePseudoConstructorRoundTrip", () => {
    expect(ASTToCondensed({ type: "Variable", label: "my var" })).toBe(
      'Variable("my var")'
    );
    expect(ASTToCondensed({ type: "Variable", label: "x" })).toBe("@x");
    const ast = CondensedToAST('Variable("my var")', undefined, 0, true);
    const out = ASTToCondensed(ast as TypeAST.AST);
    expect(
      ASTToCondensed(CondensedToAST(out, undefined, 0, true) as TypeAST.AST)
    ).toBe(out);
  });

  it("testVariablePseudoConstructorAtInStringStaysString", () => {
    const afterSpace = CondensedToAST(
      'Variable("my @var")',
      undefined,
      0,
      true
    );
    expect(afterSpace).toEqual({ type: "Variable", label: "my @var" });
    expect(ASTToCondensed(afterSpace as TypeAST.AST)).toBe(
      'Variable("my @var")'
    );

    const atStart = CondensedToAST('Variable("@my var")', undefined, 0, true);
    expect(atStart).toEqual({ type: "Variable", label: "@my var" });
    expect(ASTToCondensed(atStart as TypeAST.AST)).toBe('Variable("@my var")');
  });

  it("testFlattening", () => {
    const nested = "apply(apply(numberAdd, 1), 2)";
    const ast = CondensedToAST(nested);
    expect(ast.type).toBe("Curry");
    const curry = ast as TypeAST.Curried;
    expect((curry.base as TypeAST.BaseOperator).opName).toBe(
      "ARITHMETIC_ADDITION"
    );
    expect(curry.args.length).toBe(2);
    expect(ASTToCondensed(ast)).toBe("numberAdd(1, 2)");
  });

  it("testDirectBaseOperatorSerialization", () => {
    const ast: TypeAST.Curried = {
      type: "Curry",
      base: {
        type: "Curry",
        base: { type: "Operator", opName: "STRING_CONCAT" },
        args: [{ type: "String", value: "te" }],
      },
      args: [{ type: "String", value: "st" }],
    };

    expect(ASTToCondensed(ast)).toBe('stringConcat("te", "st")');
  });

  it("testNamedBoundaryStopsDirectBaseSerialization", () => {
    const ast: TypeAST.Curried = {
      type: "Curry",
      base: {
        type: "Curry",
        varName: "concatTe",
        base: { type: "Operator", opName: "STRING_CONCAT" },
        args: [{ type: "String", value: "te" }],
      },
      args: [{ type: "String", value: "st" }],
    };

    expect(ASTToCondensed(ast)).toBe('apply(concatTe, "st")');
  });

  it("testIncorrectArityCondensed", () => {
    // Over-expecting: numberIncrement takes 1 arg, given 2
    const over = "numberIncrement(1, 2)";
    expect(() => CondensedToAST(over)).toThrow();

    // Operator as value argument where not expected (incorrect arity of arguments)
    const midOp = "numberAdd(numberIncrement, 1)";
    expect(() => CondensedToAST(midOp)).toThrow();
  });

  it("testCallArgumentsRequireCommas", () => {
    expect(() => CondensedToAST("x => nbtKeys (itemNBT x)")).toThrow(
      "Expected ',' between arguments"
    );
    expect(
      lowerLambda(CondensedToAST("x => nbtKeys(itemNBT(x))") as TypeAST.Lambda)
    ).toEqual({
      type: "Pipe",
      op1: { type: "Operator", opName: "OBJECT_ITEMSTACK_NBT" },
      op2: { type: "Operator", opName: "NBT_COMPOUND_KEYS" },
    });
  });

  it("testDirectVariableCallCondensed", () => {
    const code = "x => x(1)";
    expect(() => CondensedToAST(code)).toThrow();
  });

  it("testTokenizeStructural", () => {
    const tokens = tokenize("apply(eq, 8)");
    expect(tokens).toEqual([
      { type: "identifier", value: "apply" },
      { type: "structural", value: "(" },
      { type: "identifier", value: "eq" },
      { type: "structural", value: "," },
      { type: "integer", value: "8" },
      { type: "structural", value: ")" },
    ]);
  });

  it("testLiterals", () => {
    expect(CondensedToAST("1")).toEqual({ type: "Integer", value: "1" });
    expect(CondensedToAST("2l")).toEqual({ type: "Long", value: "2" });
    expect(CondensedToAST("3.0")).toEqual({ type: "Double", value: "3.0" });
    expect(CondensedToAST('"hi"')).toEqual({ type: "String", value: "hi" });
    expect(CondensedToAST("true")).toEqual({ type: "Boolean", value: true });
    expect(CondensedToAST("null")).toEqual({ type: "Null" });
  });

  it("testAcceptsLeadingTrailingDotAndExponentDoubles", () => {
    expect(CondensedToAST(".5")).toEqual({ type: "Double", value: "0.5" });
    expect(CondensedToAST("3.")).toEqual({ type: "Double", value: "3.0" });
    expect(CondensedToAST("1e3")).toEqual({ type: "Double", value: "1000.0" });
    expect(CondensedToAST("1.5e2")).toEqual({
      type: "Double",
      value: "150.0",
    });
    expect(CondensedToAST(".5d")).toEqual({ type: "Double", value: "0.5" });
    expect(() => CondensedToAST("1abc")).toThrow("Unknown identifier");
  });

  it("testListLiteral", () => {
    const ast = CondensedToAST('["c:armor", "c:tools"]');
    expect(ast).toEqual({
      type: "List",
      value: [
        { type: "String", value: "c:armor" },
        { type: "String", value: "c:tools" },
      ],
    });
    expect(ASTToCondensed(ast)).toBe('["c:armor", "c:tools"]');
  });

  it("testImplicitFlipOperatorReference", () => {
    const ast = CondensedToAST("flipListContainsPredicate");
    expect(ast).toEqual({
      type: "Flip",
      arg: { type: "Operator", opName: "LIST_CONTAINS_PREDICATE" },
    });
  });

  it("testComplexNesting", () => {
    const ast = CondensedToAST("apply(relationalEquals, 8)");
    expect(ast).toEqual({
      type: "Curry",
      base: { type: "Operator", opName: "RELATIONAL_EQUALS" },
      args: [{ type: "Integer", value: "8" }],
    });
  });

  it("testPipe", () => {
    const ast = CondensedToAST(
      "pipe(arithmeticIncrement, arithmeticIncrement)"
    );
    expect(ast).toEqual({
      type: "Pipe",
      op1: { type: "Operator", opName: "ARITHMETIC_INCREMENT" },
      op2: { type: "Operator", opName: "ARITHMETIC_INCREMENT" },
    });
  });

  it("testLambdaIdentity", () => {
    const ast = CondensedToAST("x => x");
    expect(ast).toEqual({
      type: "Lambda",
      params: [{ name: "x" }],
      body: { type: "Param", index: 0, name: "x" },
    });
  });

  it("testLambdaRule1", () => {
    // x => constantInX  =>  K constantInX
    const ast = CondensedToAST("x => 5");
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "apply(anyConstant, 5)"
    );
  });

  it("testLambdaRule2", () => {
    // x => f x  =>  f
    const ast = CondensedToAST("x => numberIncrement(x)");
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "numberIncrement"
    );
  });

  it("testLambdaRule3", () => {
    // x => f x y  =>  flip f y
    const ast = CondensedToAST("x => numberAdd(x, 1)");
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "apply(numberAdd, 1)"
    );
  });

  it("testLambdaRule4", () => {
    // x => f gOfX  =>  pipe (x => gOfX) f
    const ast = CondensedToAST("x => numberIncrement(numberIncrement(x))");
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorPipe(numberIncrement, numberIncrement)"
    );
  });

  it("testLambdaRule5", () => {
    // x => f gOfX hOfX  =>  pipe2 (x => gOfX) (x => hOfX) f
    const ast = CondensedToAST(
      "x => numberAdd(numberIncrement(x), numberDecrement(x))"
    );
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorPipe2(numberIncrement, numberDecrement, numberAdd)"
    );
  });

  it("testLambdaRule6", () => {
    // x => fOfX gOfX  =>  pipe2 (x => fOfX) (x => gOfX) apply
    const ast = CondensedToAST(
      "x => operatorApply(x, operatorApply(operatorNegation(x), true))"
    );
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorPipe2(anyIdentity, operatorPipe(operatorNegation, apply(operatorFlip(operatorApply), true)), operatorApply)"
    );
  });

  it("testLambdaNegation", () => {
    const code = "x => not(itemstackIsStackable(x))";
    const ast = CondensedToAST(code);
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorNegation(itemstackIsStackable)"
    );
  });

  it("testLambdaConjunction", () => {
    const code =
      "x => logicalAnd(itemstackIsStackable(x), itemstackIsDamageable(x))";
    const ast = CondensedToAST(code);
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorConjunction(itemstackIsStackable, itemstackIsDamageable)"
    );
  });

  it("testLambdaDisjunction", () => {
    const code =
      "x => logicalOr(itemstackIsStackable(x), itemstackIsDamageable(x))";
    const ast = CondensedToAST(code);
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorDisjunction(itemstackIsStackable, itemstackIsDamageable)"
    );
  });

  it("testLambdaFlip", () => {
    const ast = CondensedToAST("(a, b) => stringConcat(b, a)");
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorFlip(stringConcat)"
    );
  });

  it("testLambdaActualFlip", () => {
    const ast = CondensedToAST('(a, b) => stringConcat(b, "hi")');
    expect(ASTToCondensed(ast)).toBeDefined();
  });

  it("testLambdaClash", () => {
    expect(() => CondensedToAST("anyEquals => anyEquals")).toThrow();
  });

  it("testRoundTrip", () => {
    const cases = [
      "1",
      "2l",
      "3.0",
      '"hello"',
      "true",
      "null",
      "apply(numberAdd, 1)",
      'stringConcat("te", "st")',
      "pipe(numberAdd, multiply)",
    ];
    for (const c of cases) {
      const ast = CondensedToAST(c);
      const back = ASTToCondensed(ast);
      expect(ASTToCondensed(CondensedToAST(back))).toBe(back);
    }
  });

  it("testLambdaFork", () => {
    const ast = CondensedToAST("x => arithmeticAddition(x, x)");
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorPipe2(anyIdentity, anyIdentity, numberAdd)"
    );
  });

  it("testLambdaShort", () => {
    const ast = CondensedToAST("\\x.numberAdd(x, 1)");
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "apply(numberAdd, 1)"
    );
  });

  it("testLambdaArrow", () => {
    const ast = CondensedToAST("x -> numberAdd(x, 1)");
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "apply(numberAdd, 1)"
    );
  });

  it("testLambdaVarWithDot", () => {
    const ast = CondensedToAST("\\var.with.dot.numberAdd(var.with.dot, 1)");
    expect(ASTToCondensed(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "apply(numberAdd, 1)"
    );
  });
  it("testReaderDottedForm", () => {
    const code =
      'InventoryReader(0).slotItem({"slot":1}, Item("minecraft:stone", 1))';
    const ast = CondensedToAST(code) as TypeAST.Reader;
    expect(ast.type).toBe("Reader");
    expect(ast.value.reader).toBe("InventoryReader");
    expect(ast.value.partId).toBe("0");
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ast.value.settings).toEqual({ slot: 1 });
    expect(ast.value.simulatedOutput).toEqual({
      type: "Item",
      value: { id: "minecraft:stone", size: "1" },
    });
    expect(ASTToCondensed(ast)).toBe(code);
  });

  it("testReaderBlockParamForms", () => {
    const cases: Array<
      [input: string, partId: string | undefined, canonical: string]
    > = [
      [
        'InventoryReader(0, Block("minecraft:chest")).slotItem({"slot":1})',
        "0",
        'InventoryReader(0, Block("minecraft:chest")).slotItem({"slot":1})',
      ],
      [
        'InventoryReader(Block("minecraft:chest"), 0).slotItem({"slot":1})',
        "0",
        'InventoryReader(0, Block("minecraft:chest")).slotItem({"slot":1})',
      ],
      [
        'InventoryReader(Block("minecraft:chest")).slotItem',
        undefined,
        'InventoryReader(Block("minecraft:chest")).slotItem',
      ],
      [
        'inventoryReader(Block("minecraft:chest"), "Slot Item", {"slot":0})',
        undefined,
        'InventoryReader(Block("minecraft:chest")).slotItem({"slot":0})',
      ],
      [
        'reader("inventory", Block("minecraft:chest"), "slot_item")',
        undefined,
        'InventoryReader(Block("minecraft:chest")).slotItem',
      ],
      [
        'readers.inventory(Block("minecraft:chest")).slotItem',
        undefined,
        'InventoryReader(Block("minecraft:chest")).slotItem',
      ],
      [
        'InventoryReader(0, "minecraft:chest").slotItem({"slot":1})',
        "0",
        'InventoryReader(0, Block("minecraft:chest")).slotItem({"slot":1})',
      ],
      [
        'inventoryReader("minecraft:chest", "Slot Item", {"slot":0})',
        undefined,
        'InventoryReader(Block("minecraft:chest")).slotItem({"slot":0})',
      ],
      [
        'reader("inventory", "minecraft:chest", "slot_item")',
        undefined,
        'InventoryReader(Block("minecraft:chest")).slotItem',
      ],
      [
        'readers.inventory("minecraft:chest").slotItem',
        undefined,
        'InventoryReader(Block("minecraft:chest")).slotItem',
      ],
    ];
    for (const [input, partId, canonical] of cases) {
      const ast = CondensedToAST(input) as TypeAST.Reader;
      expect(ast.value.reader).toBe("InventoryReader");
      expect(ast.value.partId).toBe(partId);
      expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
      expect(ast.value.simulatedOutput).toEqual({
        type: "Block",
        value: { id: "minecraft:chest" },
      });
      expect(ASTToCondensed(ast)).toBe(canonical);
      expect(ASTToCondensed(CondensedToAST(canonical))).toBe(canonical);
    }
  });

  it("testReaderStringBlockParamForRecipeOperator", () => {
    const ast = CondensedToAST(
      'MachineReader("minecraft:crafting_table").recipeOutputByInput'
    ) as TypeAST.Reader;
    expect(ast.value.reader).toBe("MachineReader");
    expect(ast.value.aspect).toBe("OPERATOR_GETRECIPEOUTPUT");
    expect(ast.value.simulatedOutput).toEqual({
      type: "Block",
      value: { id: "minecraft:crafting_table" },
    });
    expect(ASTToCondensed(ast)).toBe(
      'MachineReader(Block("minecraft:crafting_table")).recipeOutputByInput'
    );
  });

  it("testReaderPartIdMustBeANonNegativeInteger", () => {
    for (const input of [
      "InventoryReader(1.5).slotItem",
      "InventoryReader(-1).slotItem",
      'InventoryReader("stone").slotItem',
    ]) {
      expect(() => CondensedToAST(input)).toThrow(
        "Reader part id must be a non-negative integer"
      );
    }
    expect(
      (CondensedToAST('InventoryReader("2").slotItem') as TypeAST.Reader).value
        .partId
    ).toBe("2");
  });

  it("testReaderSimulatedOutputTypeMismatchThrows", () => {
    expect(() => CondensedToAST('InventoryReader(0).slotItem("test")')).toThrow(
      "Expected output type Item, got simulatedOutput type String"
    );
  });

  it("testReaderVarByIdRejectsSimulatedOutput", () => {
    expect(() =>
      CondensedToAST("readers.network.variableValueById(5)")
    ).toThrow(
      "Variable Value By ID does not support an overridden simulatedValue."
    );
  });

  it("testReaderEnumKeyStillParses", () => {
    const ast = CondensedToAST(
      'InventoryReader(0).OBJECT_ITEM_STACK_SLOT({"slot":1})'
    ) as TypeAST.Reader;
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ASTToCondensed(ast)).toBe('InventoryReader(0).slotItem({"slot":1})');
  });

  it("testReaderNicknameParses", () => {
    const ast = CondensedToAST(
      "readers.inventory.itemStackSlot"
    ) as TypeAST.Reader;
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ASTToCondensed(ast)).toBe("InventoryReader.slotItem");
  });

  it("testReaderReadersDotForm", () => {
    const ast = CondensedToAST("readers.inventory.slotItem") as TypeAST.Reader;
    expect(ast.value.reader).toBe("InventoryReader");
    expect(ast.value.partId).toBeUndefined();
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ASTToCondensed(ast)).toBe("InventoryReader.slotItem");
  });

  it("testReaderEmptyPartIdParens", () => {
    const ast = CondensedToAST("InventoryReader().slotItem") as TypeAST.Reader;
    expect(ast.value.partId).toBeUndefined();
    expect(ASTToCondensed(ast)).toBe("InventoryReader.slotItem");
  });

  it("testReaderSplitDotTokens", () => {
    const ast = CondensedToAST(
      "InventoryReader(0) . slotItem"
    ) as TypeAST.Reader;
    expect(ast.value.partId).toBe("0");
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
  });

  it("testReaderFunctionalForm", () => {
    const ast = CondensedToAST(
      'inventoryReader("Slot Item", {"slot":0})'
    ) as TypeAST.Reader;
    expect(ast.value.reader).toBe("InventoryReader");
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ast.value.settings).toEqual({ slot: 0 });
    expect(ASTToCondensed(ast)).toBe('InventoryReader.slotItem({"slot":0})');
  });

  it("testReaderGenericForm", () => {
    const ast = CondensedToAST(
      'reader("inventory", "slot_item")'
    ) as TypeAST.Reader;
    expect(ast.value.reader).toBe("InventoryReader");
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ASTToCondensed(ast)).toBe("InventoryReader.slotItem");
  });

  it("testReaderSimulatedOutputOnly", () => {
    const code = 'InventoryReader().slotItem(Item("minecraft:stone", 1))';
    const ast = CondensedToAST(code) as TypeAST.Reader;
    expect(ast.value.simulatedOutput).toEqual({
      type: "Item",
      value: { id: "minecraft:stone", size: "1" },
    });
    expect(ASTToCondensed(ast)).toBe(
      'InventoryReader.slotItem(Item("minecraft:stone", 1))'
    );
  });

  it("testReaderArgsEitherOrder", () => {
    const code =
      'InventoryReader().slotItem(Item("minecraft:stone", 1), {"slot":1})';
    const ast = CondensedToAST(code) as TypeAST.Reader;
    expect(ast.value.settings).toEqual({ slot: 1 });
    expect(ast.value.simulatedOutput).toEqual({
      type: "Item",
      value: { id: "minecraft:stone", size: "1" },
    });
    expect(ASTToCondensed(ast)).toBe(
      'InventoryReader.slotItem({"slot":1}, Item("minecraft:stone", 1))'
    );
  });

  it("testReaderCaseInsensitiveConstructor", () => {
    const ast = CondensedToAST("inventoryreader.slotItem") as TypeAST.Reader;
    expect(ast.value.reader).toBe("InventoryReader");
  });

  it("testReaderUnknownAspect", () => {
    expect(() => CondensedToAST("InventoryReader.slotItemNope")).toThrow();
  });

  it("testReaderUnknownReader", () => {
    expect(() => CondensedToAST('reader("notareader", "X")')).toThrow();
  });

  it("testReaderRoundTrip", () => {
    const cases = [
      "InventoryReader.slotItem",
      'InventoryReader(0).slotItem({"slot":1})',
      'InventoryReader().slotItem(Item("minecraft:stone", 1))',
      'readers.redstone.redstoneLow({"interval":10}, true)',
    ];
    for (const c of cases) {
      const ast = CondensedToAST(c);
      const back = ASTToCondensed(ast);
      expect(ASTToCondensed(CondensedToAST(back))).toBe(back);
    }
  });

  it("testSemicolonSplitsIntoNetworkCards", () => {
    const ast = CondensedToAST(
      "319; 236; apply(apply(map, NetworkReader.variableValueById), [@0, @1])"
    );
    expect(ast.type).toBe("NetworkCards");
    const nc = ast as TypeAST.NetworkCards;
    expect(nc.definitions.length).toBe(3);
    const mapNode = JSON.stringify(nc.definitions[2]!.node);
    expect(mapNode).toContain('"value":"0"');
    expect(mapNode).toContain('"value":"1"');
    expect(mapNode).not.toContain("@");
  });

  it("testAtRefsResolveToLastCardOfCalculation", () => {
    const ast = CondensedToAST(
      "numberAdd(5, 1); numberAdd(2, 3); apply(apply(map, NetworkReader.variableValueById), [@0, @1])"
    );
    expect(ast.type).toBe("NetworkCards");
    const mapNode = JSON.stringify(
      (ast as TypeAST.NetworkCards).definitions[2]!.node
    );
    expect(mapNode).toContain('"value":"2"');
    expect(mapNode).toContain('"value":"5"');
    expect(mapNode).not.toContain("@");
    const out = ASTToCondensed(ast);
    expect(out).toBe(
      "numberAdd(5, 1); numberAdd(2, 3); operatorMap(NetworkReader.variableValueById, [2, 5])"
    );
    expect(ASTToCondensed(CondensedToAST(out))).toBe(out);
  });

  it("testRefsStylePrefixesRefsParsedFromCondensed", () => {
    const ast = CondensedToAST(
      "numberAdd(5, 1); numberAdd(2, 3); numberAdd(@0, @1)"
    );
    expect(ASTToCondensed(ast)).toBe(
      "numberAdd(5, 1); numberAdd(2, 3); numberAdd(2, 5)"
    );
    const refs = ASTToCondensed(ast, true, 0, false, { refStyle: "refs" });
    expect(refs).toBe("numberAdd(5, 1); numberAdd(2, 3); numberAdd(@0, @1)");
    expect(
      ASTToCondensed(CondensedToAST(refs), true, 0, false, { refStyle: "refs" })
    ).toBe(refs);
  });

  it("testRefsStylePrefixesRefsFromExpandedInput", () => {
    const ast = ExpandedToAST("one = 1\ntwo = add(one, 1)");
    expect(ASTToCondensed(ast)).toBe("1; numberAdd(0, 1)");
    expect(ASTToCondensed(ast, true, 0, false, { refStyle: "refs" })).toBe(
      "1; numberAdd(@0, 1)"
    );
  });

  it("testSingleSegmentReturnsPlainAst", () => {
    expect(CondensedToAST("apply(numberAdd, 1)").type).toBe("Curry");
  });

  it("testSemicolonInsideStringIsNotASeparator", () => {
    const ast = CondensedToAST('"a;b"') as TypeAST.String;
    expect(ast.value).toBe("a;b");
  });

  it("testSemicolonInsideNbtIsNotASeparator", () => {
    const ast = CondensedToAST('{"a;b": 1}') as TypeAST.Nbt;
    expect(ast.value).toEqual({ "a;b": 1 });
  });

  it("testAtRefRejectedForFutureDefinition", () => {
    expect(() =>
      CondensedToAST(
        "apply(apply(map, NetworkReader.variableValueById), [@1]); 236"
      )
    ).toThrow(/not created yet/);
  });

  it("testStartVariableIdOffsetsAtResolution", () => {
    const ast = CondensedToAST(
      "319; apply(apply(map, NetworkReader.variableValueById), [@0])",
      undefined,
      10
    ) as TypeAST.NetworkCards;
    const mapNode = JSON.stringify(ast.definitions[1]!.node);
    expect(mapNode).toContain('"value":"10"');
  });

  it("testNetworkCardsEmitsSemicolonSeparated", () => {
    const ast = CondensedToAST(
      "319; 236; apply(apply(map, NetworkReader.variableValueById), [@0, @1])"
    );
    const out = ASTToCondensed(ast);
    expect(out).toBe(
      "319; 236; operatorMap(NetworkReader.variableValueById, [0, 1])"
    );
    expect(ASTToCondensed(CondensedToAST(out))).toBe(out);
  });

  it("testMixedListSingleDerivedNormalizes", () => {
    const ast = CondensedToAST("[1, 2, numberAdd(5, 1), 5, 6]");
    expect(ASTToCondensed(ast)).toBe(
      "listConcat(listConcat([1, 2], listAppend([], numberAdd(5, 1))), [5, 6])"
    );
    const out = ASTToCondensed(ast);
    expect(ASTToCondensed(CondensedToAST(out))).toBe(out);
  });

  it("testMixedListReaderElementNormalizes", () => {
    const ast = CondensedToAST(
      '[1, InventoryReader(0).slotItem({"slot":1}), 2]'
    );
    expect(ASTToCondensed(ast)).toBe(
      'listConcat(listConcat([1], listAppend([], InventoryReader(0).slotItem({"slot":1}))), [2])'
    );
  });

  it("testMixedListMultiDerivedHoists", () => {
    const ast = CondensedToAST(
      "[1, numberAdd(5, 1), numberAdd(2, 3)]"
    ) as TypeAST.NetworkCards;
    expect(ast.type).toBe("NetworkCards");
    expect(ast.definitions.map((d) => d.name)).toEqual(["var0", "var1", ""]);
    expect(ASTToCondensed(ast)).toBe(
      "numberAdd(5, 1); numberAdd(2, 3); listConcat([1], operatorMap(NetworkReader.variableValueById, [2, 5]))"
    );
    const out = ASTToCondensed(ast);
    expect(ASTToCondensed(CondensedToAST(out))).toBe(out);
  });

  it("testMixedListNestedNormalizes", () => {
    const ast = CondensedToAST("[1, [2, numberAdd(3, 1)], 4]");
    expect(ASTToCondensed(ast)).toBe(
      "listConcat(listConcat([1], listAppend([], listConcat([2], listAppend([], numberAdd(3, 1))))), [4])"
    );
  });

  it("testMixedListMixedTypesStaysList", () => {
    const ast = CondensedToAST('[1, "a"]');
    expect(ast.type).toBe("List");
    expect(ASTToCondensed(ast)).toBe('[1, "a"]');
  });

  it("testLineCommentIsIgnored", () => {
    expect(CondensedToAST("numberAdd(1, 2) -- note")).toEqual(
      CondensedToAST("numberAdd(1, 2)")
    );
  });

  it("testUnterminatedStringInCommentIsIgnored", () => {
    expect(CondensedToAST('numberAdd(1, 2) -- "open string')).toEqual(
      CondensedToAST("numberAdd(1, 2)")
    );
    expect(CondensedToAST("numberAdd(1, 2) -- 'open string")).toEqual(
      CondensedToAST("numberAdd(1, 2)")
    );
  });

  it("testCommentRunsToEndOfLineOnly", () => {
    expect(CondensedToAST("numberAdd(1, -- note\n2)")).toEqual(
      CondensedToAST("numberAdd(1, 2)")
    );
    expect(CondensedToAST("numberAdd(\n-- whole line comment\n1, 2)")).toEqual(
      CondensedToAST("numberAdd(1, 2)")
    );
  });

  it("testDoubleDashInsideStringIsNotAComment", () => {
    expect(tokenize('stringConcat("a--b", "c")')).toEqual([
      { type: "identifier", value: "stringConcat" },
      { type: "structural", value: "(" },
      { type: "string", value: '"a--b"' },
      { type: "structural", value: "," },
      { type: "string", value: '"c"' },
      { type: "structural", value: ")" },
    ]);
  });

  it("testTrailingCommentAttachesToTheWholeCall", () => {
    const ast = CondensedToAST("numberAdd(1, 2) -- note") as TypeAST.Curried;
    expect(getNodeComment(ast)).toEqual(["-- note"]);
    expect(getNodeComment(ast.args[0]!)).toBeUndefined();
  });

  it("testCommentInsideACallAttachesToThePrecedingArgument", () => {
    const ast = CondensedToAST("numberAdd(1, -- note\n2)") as TypeAST.Curried;
    expect(getNodeComment(ast.args[0]!)).toEqual(["-- note"]);
    expect(getNodeComment(ast.args[1]!)).toBeUndefined();
    expect(getNodeComment(ast)).toBeUndefined();
  });

  it("testLeadingCommentHasNothingToAttachTo", () => {
    const ast = CondensedToAST(
      "-- leading\nnumberAdd(1, 2)"
    ) as TypeAST.Curried;
    expect(getNodeComment(ast)).toBeUndefined();
    expect(getNodeComment(ast.args[0]!)).toBeUndefined();
    expect(getNodeComment(ast.args[1]!)).toBeUndefined();
  });

  it("testUnknownCallNameIsReportedBeforeItsArguments", () => {
    expect(() => CondensedToAST("Materalize(x => add Dynamic(x) 2)")).toThrow(
      "Unknown identifier: Materalize"
    );
    expect(() => CondensedToAST("Materalize(numberAdd(1, 2))")).toThrow(
      "Unknown identifier: Materalize"
    );
    expect(CondensedToAST("Materialize(numberAdd(1, 2))")).toBeTruthy();
  });

  it("testLiteralConstructorsAcceptTheDocumentedShapes", () => {
    expect(CondensedToAST('Item("minecraft:stone", 1)')).toBeTruthy();
    expect(
      CondensedToAST(
        'Item("minecraft:stone", 64, {"display":{"Name":"Stone"}})'
      )
    ).toBeTruthy();
    expect(
      CondensedToAST('Item("minecraft:stone", {"display":{"Name":"Stone"}})')
    ).toBeTruthy();
    expect(
      CondensedToAST('Block("minecraft:stone", 64, {"axis":"x"})')
    ).toBeTruthy();
    expect(CondensedToAST('Fluid("minecraft:water", 1000)')).toBeTruthy();
    expect(
      CondensedToAST('Entity("minecraft:cow", {"CustomName":"cow"})')
    ).toBeTruthy();
  });

  it("testLiteralConstructorsRejectMalformedArguments", () => {
    expect(() => CondensedToAST("Item(1)")).toThrow("quoted id");
    expect(() => CondensedToAST('Item("minecraft:stone", "size")')).toThrow(
      "integer size"
    );
    expect(() => CondensedToAST('Item("minecraft:stone", 1.5)')).toThrow(
      "integer size"
    );
    expect(() => CondensedToAST('Item("minecraft:stone", 1, "tag")')).toThrow(
      "NBT object"
    );
    expect(() => CondensedToAST('Item("minecraft:stone", 1, {}, 99)')).toThrow(
      "at most 3 arguments"
    );
    expect(() => CondensedToAST('Block(["a"])')).toThrow("quoted id");
    expect(() => CondensedToAST('Entity("minecraft:cow", 5)')).toThrow(
      "optional NBT tag"
    );
    expect(() => CondensedToAST('Entity("minecraft:cow", {}, {})')).toThrow(
      "at most 2 arguments"
    );
  });

  it("testBlockSizeRoundTrips", () => {
    const plain = CondensedToAST('Block("minecraft:stone", 64)');
    expect(ASTToCondensed(plain)).toBe('Block("minecraft:stone", 64)');

    const withProperties = CondensedToAST(
      'Block("minecraft:oak_log", 3, {"axis":"x"})'
    );
    expect(ASTToCondensed(withProperties)).toBe(
      'Block("minecraft:oak_log", 3, {"axis":"x"})'
    );

    const propertiesOnly = CondensedToAST(
      'Block("minecraft:oak_log", {"axis":"x"})'
    );
    expect(ASTToCondensed(propertiesOnly)).toBe(
      'Block("minecraft:oak_log", {"axis":"x"})'
    );
  });
});
