import { ASTToCodeLine, CodeLineToAST } from "lib/transformers/CodeLine";
import { ExpandedToAST } from "lib/transformers/Expanded";
import { getNodeComment } from "lib/transformers/helpers";
import { lowerLambda } from "lib/transformers/lambdaLowering";
import { visitAst } from "lib/transformers/astTraversal";

describe("TestCodeLineTransformer", () => {
  it("testBlock", () => {
    const code = 'Block("minecraft:stone", 64)';
    const ast = CodeLineToAST(code);
    expect(ast.type).toBe("Block");
    expect((ast as TypeAST.Block).value["id"]).toBe("minecraft:stone");
    expect((ast as TypeAST.Block).value["size"]).toBe("64");
    expect(ASTToCodeLine(ast)).toBe(code);
  });

  it("testRejectsExtraArguments", () => {
    expect(() => CodeLineToAST("add 1 2 3")).toThrow("Incorrect arity");
    expect(() => CodeLineToAST("binaryAnd 1 2 3")).toThrow("Incorrect arity");
    expect(() => CodeLineToAST("add 1 2 (multiply 3 4)")).toThrow(
      "Incorrect arity"
    );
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
      const ast = CodeLineToAST(input) as TypeAST.Reader;
      expect(ast.value.reader).toBe("InventoryReader");
      expect(ast.value.partId).toBe(partId);
      expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
      expect(ast.value.simulatedOutput).toEqual({
        type: "Block",
        value: { id: "minecraft:chest" },
      });
      expect(ASTToCodeLine(ast)).toBe(canonical);
      expect(ASTToCodeLine(CodeLineToAST(canonical))).toBe(canonical);
    }
  });

  it("testReaderStringBlockParamForRecipeOperator", () => {
    const ast = CodeLineToAST(
      'MachineReader("minecraft:crafting_table").recipeOutputByInput'
    ) as TypeAST.Reader;
    expect(ast.value.reader).toBe("MachineReader");
    expect(ast.value.aspect).toBe("OPERATOR_GETRECIPEOUTPUT");
    expect(ast.value.simulatedOutput).toEqual({
      type: "Block",
      value: { id: "minecraft:crafting_table" },
    });
    expect(ASTToCodeLine(ast)).toBe(
      'MachineReader(Block("minecraft:crafting_table")).recipeOutputByInput'
    );
  });

  it("testReaderPartIdMustBeANonNegativeInteger", () => {
    for (const input of [
      "InventoryReader(1.5).slotItem",
      "InventoryReader(-1).slotItem",
    ]) {
      expect(() => CodeLineToAST(input)).toThrow(
        "Reader part id must be a non-negative integer"
      );
    }
  });

  it("testRejectsACardInsideAList", () => {
    const card =
      '/give @p integrateddynamics:variable{_id:7,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:arithmetic_addition",variableIds:[I;3,3]}';
    expect(() => CodeLineToAST(`[Card(${card})]`)).toThrow(
      "Card(...) cannot be used inside a list"
    );
  });

  it("testAcceptsLeadingTrailingDotAndExponentDoubles", () => {
    expect(CodeLineToAST(".5")).toEqual({ type: "Double", value: "0.5" });
    expect(CodeLineToAST("3.")).toEqual({ type: "Double", value: "3.0" });
    expect(CodeLineToAST("1e3")).toEqual({ type: "Double", value: "1000.0" });
  });

  it("testSingleAndTripleQuoteStrings", () => {
    const single = "'it\\'s \"quoted\"'";
    expect(CodeLineToAST(single)).toEqual({
      type: "String",
      value: 'it\'s "quoted"',
    });
    const triple = '"""say "hi" to the world"""';
    expect(CodeLineToAST(triple)).toEqual({
      type: "String",
      value: 'say "hi" to the world',
    });
    expect(CodeLineToAST('""""a"""')).toEqual({
      type: "String",
      value: '"a',
    });
    expect(CodeLineToAST('"""a""""')).toEqual({
      type: "String",
      value: 'a"',
    });
    expect(() => CodeLineToAST('"""a\\"b"""')).toThrow("takes a bare quote");
  });

  it("testOperatorPseudoConstructor", () => {
    expect(CodeLineToAST('Operator("integrateddynamics:logical_or")')).toEqual({
      type: "Operator",
      opName: "LOGICAL_OR",
    });
    expect(CodeLineToAST(`Operator('logical_or')`)).toEqual({
      type: "Operator",
      opName: "LOGICAL_OR",
    });
    expect(CodeLineToAST('Operator("""Logical Or""")')).toEqual({
      type: "Operator",
      opName: "LOGICAL_OR",
    });
  });

  it("testVariablePseudoConstructor", () => {
    expect(CodeLineToAST('Variable("my var")', undefined, 0, true)).toEqual({
      type: "Variable",
      label: "my var",
    });
    expect(CodeLineToAST('Variable("x")', undefined, 0, true)).toEqual({
      type: "Variable",
      label: "x",
    });
    expect(() => CodeLineToAST("Variable(1)", undefined, 0, true)).toThrow(
      "Variable(...) expects exactly one string argument"
    );
  });

  it("testAtVariablePseudoConstructorParsesToRef", () => {
    expect(CodeLineToAST('@Variable("my var")', undefined, 0, true)).toEqual({
      type: "Variable",
      label: "my var",
    });
    expect(() => CodeLineToAST("@Variable(1)", undefined, 0, true)).toThrow(
      "Variable(...) expects exactly one string argument"
    );
  });

  it("testVariablePseudoConstructorRoundTrip", () => {
    expect(ASTToCodeLine({ type: "Variable", label: "my var" })).toBe(
      'Variable("my var")'
    );
    expect(ASTToCodeLine({ type: "Variable", label: "x" })).toBe("@x");
    const ast = CodeLineToAST('Variable("my var")', undefined, 0, true);
    const out = ASTToCodeLine(ast as TypeAST.AST);
    expect(
      ASTToCodeLine(CodeLineToAST(out, undefined, 0, true) as TypeAST.AST)
    ).toBe(out);
  });

  it("testOperatorPseudoConstructorStringDisplayName", () => {
    expect(CodeLineToAST('Operator("Parse Boolean")')).toEqual({
      type: "Operator",
      opName: "PARSE_BOOLEAN",
    });
    expect(CodeLineToAST('Operator("Parse Integer")')).toEqual({
      type: "Operator",
      opName: "PARSE_INTEGER",
    });
    expect(() => CodeLineToAST('Operator("Block Block Properties")')).toThrow(
      /Unknown operator/
    );
    expect(() => CodeLineToAST('Operator("Block Properties")')).toThrow(
      /Unknown operator/
    );
    expect(
      CodeLineToAST('Operator("Block Block Possible Properties")')
    ).toEqual({
      type: "Operator",
      opName: "OBJECT_BLOCK_POSSIBLE_PROPERTIES",
    });
    expect(CodeLineToAST('Operator("Block Block With Properties")')).toEqual({
      type: "Operator",
      opName: "OBJECT_BLOCK_WITH_PROPERTIES",
    });
  });

  it("testOperatorPseudoConstructorStrippedDisplayName", () => {
    expect(CodeLineToAST('Operator("Addition")')).toEqual({
      type: "Operator",
      opName: "ARITHMETIC_ADDITION",
    });
    expect(CodeLineToAST('Operator("Index Of Regex")')).toEqual({
      type: "Operator",
      opName: "STRING_INDEX_OF_REGEX",
    });
    expect(CodeLineToAST('Operator("Arithmetic Addition")')).toEqual({
      type: "Operator",
      opName: "ARITHMETIC_ADDITION",
    });
    expect(CodeLineToAST('Operator("Number Cast Long to Double")')).toEqual({
      type: "Operator",
      opName: "CAST_DOUBLE",
    });
    expect(CodeLineToAST('Operator("Block Plant")')).toEqual({
      type: "Operator",
      opName: "OBJECT_BLOCK_PLANT",
    });
    expect(CodeLineToAST('Operator("Item Frame Contents")')).toEqual({
      type: "Operator",
      opName: "OBJECT_ITEMFRAME_CONTENTS",
    });
    expect(CodeLineToAST('Operator("Cast Number to Double")')).toEqual({
      type: "Operator",
      opName: "CAST_DOUBLE",
    });
  });

  it("testOperatorPseudoConstructorUnknownThrows", () => {
    expect(() => CodeLineToAST('Operator("not_a_real_operator")')).toThrow(
      "Unknown operator: not_a_real_operator"
    );
  });

  it("testListLiteral", () => {
    const code = '["c:armor", "c:tools"]';
    const ast = CodeLineToAST(code);
    expect(ast).toEqual({
      type: "List",
      value: [
        { type: "String", value: "c:armor" },
        { type: "String", value: "c:tools" },
      ],
    });
    expect(ASTToCodeLine(ast)).toBe(code);
  });

  it("testImplicitFlipOperatorReference", () => {
    const ast = CodeLineToAST("flipListContainsPredicate");
    expect(ast).toEqual({
      type: "Flip",
      arg: { type: "Operator", opName: "LIST_CONTAINS_PREDICATE" },
    });
  });

  it("testLambda", () => {
    const code = "x => (numberAdd x 1)";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "numberAdd 1"
    );
  });

  it("testLambdaShort", () => {
    const code = "\\x.numberAdd x 1";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "numberAdd 1"
    );
  });

  it("testLambdaArrow", () => {
    const code = "x -> numberAdd x 1";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "numberAdd 1"
    );
  });

  it("testLambdaNestedCallArgument", () => {
    const spaced = CodeLineToAST("x => nbtKeys (itemNBT x)");
    expect(spaced).toEqual(CodeLineToAST("x => nbtKeys(itemNBT(x))"));
  });

  it("testCommaCallSyntaxPassesSeparateArguments", () => {
    expect(CodeLineToAST("add(1, 2)")).toEqual(CodeLineToAST("add 1 2"));
    expect(CodeLineToAST("add(add(1, 2), 3)")).toEqual(
      CodeLineToAST("add (add 1 2) 3")
    );
    expect(
      CodeLineToAST("operatorMap(x => numberIncrement x, [1, 2])")
    ).toEqual(CodeLineToAST("operatorMap (x => numberIncrement x) [1, 2]"));
  });

  it("testLambdaRule1", () => {
    // x => constantInX  =>  K constantInX
    const code = "x => 5";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "anyConstant 5"
    );
  });

  it("testLambdaRule2", () => {
    // x => f x  =>  f
    const code = "x => (numberIncrement x)";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "numberIncrement"
    );
  });

  it("testLambdaRule3", () => {
    // x => f x y  =>  flip f y
    const code = "x => (numberAdd x 1)";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "numberAdd 1"
    );
  });

  it("testLambdaRule4", () => {
    // x => f gOfX  =>  pipe (x => gOfX) f
    const code = "x => (numberIncrement (numberIncrement x))";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorPipe numberIncrement numberIncrement"
    );
  });

  it("testLambdaRule5", () => {
    // x => f gOfX hOfX  =>  pipe2 (x => gOfX) (x => hOfX) f
    const code = "x => (numberAdd (numberIncrement x) (numberDecrement x))";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorPipe2 numberIncrement numberDecrement numberAdd"
    );
  });

  it("testLambdaRule6", () => {
    // x => fOfX gOfX  =>  pipe2 (x => fOfX) (x => gOfX) apply
    const code = "x => x (operatorNegation x true)";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorPipe2 anyIdentity ((operatorFlip operatorNegation) true) operatorApply"
    );
  });

  it("testLambdaNegation", () => {
    const code = "x => not (itemstackIsStackable x)";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorNegation itemstackIsStackable"
    );
  });

  it("testLambdaConjunction", () => {
    const code =
      "x => (logicalAnd (itemstackIsStackable x) (itemstackIsDamageable x))";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorConjunction itemstackIsStackable itemstackIsDamageable"
    );
  });

  it("testLambdaPreservesReferencedNamedVarVarName", () => {
    const a = CodeLineToAST(
      "operatorPipe numberIncrement numberIncrement"
    ) as TypeAST.Pipe;
    a.varName = "a";
    const scope = new Map<string, TypeAST.AST>([["a", a]]);
    const ast = CodeLineToAST("(f) => (i) => == (a f) (a i)", scope, 0, true);

    const varNames: string[] = [];
    visitAst(ast, (n) => {
      if (n.varName) varNames.push(n.varName);
    });
    expect(varNames).toContain("a");
  });

  it("testLambdaDisjunction", () => {
    const code =
      "x => (logicalOr (itemstackIsStackable x) (itemstackIsDamageable x))";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "operatorDisjunction itemstackIsStackable itemstackIsDamageable"
    );
  });

  it("testLambdaVarWithDot", () => {
    const code = "\\var.with.dot.numberAdd var.with.dot 1";
    const ast = CodeLineToAST(code);
    expect(ASTToCodeLine(lowerLambda(ast as TypeAST.Lambda))).toBe(
      "numberAdd 1"
    );
  });

  it("testComplicated2", () => {
    const code =
      "pipe (pipe (pipe lt (pipe listLength)) map) (flip pipe (reduce1 logicalAnd)) min";
    const ast = CodeLineToAST(code);
    const back = ASTToCodeLine(ast);
    expect(CodeLineToAST(back)).toEqual(ast);
  });

  it("testFlattening", () => {
    const nested = "apply(apply(numberAdd, 1), 2)";
    const ast = CodeLineToAST(nested);
    expect(ast.type).toBe("Curry");
    const curry = ast as TypeAST.Curried;
    expect((curry.base as TypeAST.BaseOperator).opName).toBe(
      "ARITHMETIC_ADDITION"
    );
    expect(curry.args.length).toBe(2);
    expect(ASTToCodeLine(ast)).toBe("numberAdd 1 2");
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

    expect(ASTToCodeLine(ast)).toBe('stringConcat "te" "st"');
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

    expect(ASTToCodeLine(ast)).toBe('concatTe "st"');
  });

  it("testLeftAssociativeApply", () => {
    const code = "numberAdd numberIncrement 5 1 2";
    const ast = CodeLineToAST(code);
    expect(ast.type).toBe("Curry");
    expect(ASTToCodeLine(ast)).toBe(code);

    const code2 = "numberAdd 1 numberIncrement 5 2";
    const ast2 = CodeLineToAST(code2);
    expect(ast2.type).toBe("Curry");
    expect(ASTToCodeLine(ast2)).toBe(code2);
  });

  it("testSimpleCurry", () => {
    const code = "eq 0";
    const ast = CodeLineToAST(code);
    expect(ast.type).toBe("Curry");
    expect(((ast as TypeAST.Curried).args[0] as TypeAST.Integer).value).toBe(
      "0"
    );
  });

  it("testRoundTrip", () => {
    const cases = [
      "1",
      "2l",
      "3.0",
      '"hi"',
      "true",
      "null",
      "(numberAdd 1)",
      'stringConcat "te" "st"',
      "operatorPipe (operatorPipe numberAdd 1) multiply",
    ];
    for (const c of cases) {
      const ast = CodeLineToAST(c);
      const back = ASTToCodeLine(ast);
      expect(ASTToCodeLine(CodeLineToAST(back))).toBe(back);
    }
  });

  it("testReaderDottedForm", () => {
    const code =
      'InventoryReader(0).slotItem({"slot":1}, Item("minecraft:stone", 1))';
    const ast = CodeLineToAST(code) as TypeAST.Reader;
    expect(ast.type).toBe("Reader");
    expect(ast.value.reader).toBe("InventoryReader");
    expect(ast.value.partId).toBe("0");
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ast.value.settings).toEqual({ slot: 1 });
    expect(ast.value.simulatedOutput).toEqual({
      type: "Item",
      value: { id: "minecraft:stone", size: "1" },
    });
    // Emits the canonical display name
    expect(ASTToCodeLine(ast)).toBe(code);
  });

  it("testReaderSimulatedOutputTypeMismatchThrows", () => {
    expect(() => CodeLineToAST('InventoryReader(0).slotItem("test")')).toThrow(
      "Expected output type Item, got simulatedOutput type String"
    );
  });

  it("testReaderVarByIdRejectsSimulatedOutput", () => {
    expect(() => CodeLineToAST("readers.network.variableValueById(5)")).toThrow(
      "Variable Value By ID does not support an overridden simulatedValue."
    );
  });

  it("testReaderEnumKeyStillParses", () => {
    const ast = CodeLineToAST(
      'InventoryReader(0).OBJECT_ITEM_STACK_SLOT({"slot":1})'
    ) as TypeAST.Reader;
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ASTToCodeLine(ast)).toBe('InventoryReader(0).slotItem({"slot":1})');
  });

  it("testReaderReadersDotForm", () => {
    const ast = CodeLineToAST("readers.inventory.slotItem") as TypeAST.Reader;
    expect(ast.value.reader).toBe("InventoryReader");
    expect(ast.value.partId).toBeUndefined();
    expect(ASTToCodeLine(ast)).toBe("InventoryReader.slotItem");
  });

  it("testReaderSplitDotTokens", () => {
    const ast = CodeLineToAST(
      "InventoryReader(0) . slotItem"
    ) as TypeAST.Reader;
    expect(ast.value.partId).toBe("0");
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
  });

  it("testReaderFunctionalForm", () => {
    const ast = CodeLineToAST(
      'inventoryReader("Slot Item", {"slot":0})'
    ) as TypeAST.Reader;
    expect(ast.value.reader).toBe("InventoryReader");
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ast.value.settings).toEqual({ slot: 0 });
    expect(ASTToCodeLine(ast)).toBe('InventoryReader.slotItem({"slot":0})');
  });

  it("testReaderGenericForm", () => {
    const ast = CodeLineToAST(
      'reader("inventory", "slot_item")'
    ) as TypeAST.Reader;
    expect(ast.value.reader).toBe("InventoryReader");
    expect(ast.value.aspect).toBe("OBJECT_ITEM_STACK_SLOT");
    expect(ASTToCodeLine(ast)).toBe("InventoryReader.slotItem");
  });

  it("testReaderSimulatedOutputOnly", () => {
    const code = 'InventoryReader().slotItem(Item("minecraft:stone", 1))';
    const ast = CodeLineToAST(code) as TypeAST.Reader;
    expect(ast.value.simulatedOutput).toEqual({
      type: "Item",
      value: { id: "minecraft:stone", size: "1" },
    });
    expect(ASTToCodeLine(ast)).toBe(
      'InventoryReader.slotItem(Item("minecraft:stone", 1))'
    );
  });

  it("testReaderArgsEitherOrder", () => {
    const code =
      'InventoryReader().slotItem(Item("minecraft:stone", 1), {"slot":1})';
    const ast = CodeLineToAST(code) as TypeAST.Reader;
    expect(ast.value.settings).toEqual({ slot: 1 });
    expect(ast.value.simulatedOutput).toEqual({
      type: "Item",
      value: { id: "minecraft:stone", size: "1" },
    });
    expect(ASTToCodeLine(ast)).toBe(
      'InventoryReader.slotItem({"slot":1}, Item("minecraft:stone", 1))'
    );
  });

  it("testReaderCaseInsensitiveConstructor", () => {
    const ast = CodeLineToAST("inventoryreader.slotItem") as TypeAST.Reader;
    expect(ast.value.reader).toBe("InventoryReader");
  });

  it("testReaderUnknownAspect", () => {
    expect(() => CodeLineToAST("InventoryReader.slotItemNope")).toThrow();
  });

  it("testReaderUnknownReader", () => {
    expect(() => CodeLineToAST('reader("notareader", "X")')).toThrow();
  });

  it("testReaderRoundTrip", () => {
    const cases = [
      "InventoryReader.slotItem",
      'InventoryReader(0).slotItem({"slot":1})',
      'InventoryReader().slotItem(Item("minecraft:stone", 1))',
      'readers.redstone.redstoneLow({"interval":10}, true)',
    ];
    for (const c of cases) {
      const ast = CodeLineToAST(c);
      const back = ASTToCodeLine(ast);
      expect(ASTToCodeLine(CodeLineToAST(back))).toBe(back);
    }
  });

  it("testSemicolonSplitsIntoNetworkCards", () => {
    const ast = CodeLineToAST(
      "319; 236; map NetworkReader.variableValueById [@0, @1]"
    );
    expect(ast.type).toBe("NetworkCards");
    const nc = ast as TypeAST.NetworkCards;
    expect(nc.definitions.length).toBe(3);
    expect(nc.definitions[0]!.node).toEqual({ type: "Integer", value: "319" });
    expect(nc.definitions[1]!.node).toEqual({ type: "Integer", value: "236" });
    const mapNode = JSON.stringify(nc.definitions[2]!.node);
    expect(mapNode).toContain('"value":"0"');
    expect(mapNode).toContain('"value":"1"');
    expect(mapNode).not.toContain("@");
  });

  it("testAtRefsResolveToLastCardOfCalculation", () => {
    const ast = CodeLineToAST(
      "numberAdd 5 1; numberAdd 2 3; operatorMap NetworkReader.variableValueById [@0, @1]"
    );
    expect(ast.type).toBe("NetworkCards");
    const mapNode = JSON.stringify(
      (ast as TypeAST.NetworkCards).definitions[2]!.node
    );
    expect(mapNode).toContain('"value":"2"');
    expect(mapNode).toContain('"value":"5"');
    expect(mapNode).not.toContain("@");
    const out = ASTToCodeLine(ast);
    expect(out).toBe(
      "numberAdd 5 1; numberAdd 2 3; operatorMap (NetworkReader.variableValueById) [2, 5]"
    );
    expect(ASTToCodeLine(CodeLineToAST(out))).toBe(out);
  });

  it("testRefsStylePrefixesRefsParsedFromCodeLine", () => {
    const ast = CodeLineToAST("numberAdd 5 1; numberAdd 2 3; numberAdd @0 @1");
    expect(ASTToCodeLine(ast)).toBe(
      "numberAdd 5 1; numberAdd 2 3; numberAdd 2 5"
    );
    const refs = ASTToCodeLine(ast, true, 0, { refStyle: "refs" });
    expect(refs).toBe("numberAdd 5 1; numberAdd 2 3; numberAdd @0 @1");
    expect(
      ASTToCodeLine(CodeLineToAST(refs), true, 0, { refStyle: "refs" })
    ).toBe(refs);
  });

  it("testRefsStylePrefixesRefsFromExpandedInput", () => {
    const ast = ExpandedToAST("one = 1\ntwo = add(one, 1)");
    expect(ASTToCodeLine(ast)).toBe("1; numberAdd 0 1");
    expect(ASTToCodeLine(ast, true, 0, { refStyle: "refs" })).toBe(
      "1; numberAdd @0 1"
    );
  });

  it("testSingleSegmentReturnsPlainAst", () => {
    expect(CodeLineToAST("add 5 1").type).toBe("Curry");
  });

  it("testSemicolonInsideStringIsNotASeparator", () => {
    const ast = CodeLineToAST('"a;b"') as TypeAST.String;
    expect(ast.value).toBe("a;b");
  });

  it("testSemicolonInsideNbtIsNotASeparator", () => {
    const ast = CodeLineToAST('{"a;b": 1}') as TypeAST.Nbt;
    expect(ast.value).toEqual({ "a;b": 1 });
  });

  it("testAtRefRejectedForCurrentDefinition", () => {
    expect(() =>
      CodeLineToAST("map NetworkReader.variableValueById [@0]")
    ).toThrow(/only valid inside a multi-statement/i);
  });

  it("testAtRefRejectedForFutureDefinition", () => {
    expect(() =>
      CodeLineToAST("map NetworkReader.variableValueById [@1]; 236")
    ).toThrow(/not created yet/);
  });

  it("testLiteralFutureIdsNotValidated", () => {
    const ast = CodeLineToAST(
      "5; map NetworkReader.variableValueById [7]"
    ) as TypeAST.NetworkCards;
    expect(ast.type).toBe("NetworkCards");
  });

  it("testStartVariableIdOffsetsAtResolution", () => {
    const ast = CodeLineToAST(
      "319; map NetworkReader.variableValueById [@0]",
      undefined,
      10
    ) as TypeAST.NetworkCards;
    const mapNode = JSON.stringify(ast.definitions[1]!.node);
    expect(mapNode).toContain('"value":"10"');
  });

  it("testNetworkCardsEmitsSemicolonSeparated", () => {
    const ast = CodeLineToAST(
      "319; 236; map NetworkReader.variableValueById [@0, @1]"
    );
    const out = ASTToCodeLine(ast);
    expect(out).toBe(
      "319; 236; operatorMap (NetworkReader.variableValueById) [0, 1]"
    );
    expect(ASTToCodeLine(CodeLineToAST(out))).toBe(out);
  });

  it("testNetworkCardsEmitsRawVarIdsForSharedDefinitions", () => {
    const ast = ExpandedToAST("a = 5\nb = add a 1\nfinal = [a, b]");
    expect(ASTToCodeLine(ast)).toBe(
      "5; numberAdd 0 1; listConcat [0] (listAppend [] 2)"
    );
    const back = CodeLineToAST("5; add @0 1; [@0, @1]") as TypeAST.NetworkCards;
    expect(back.type).toBe("NetworkCards");
  });

  it("testMixedListSingleDerivedNormalizes", () => {
    const ast = CodeLineToAST("[1, 2, (add 5 1), 5, 6]");
    expect(ASTToCodeLine(ast)).toBe(
      "listConcat (listConcat [1, 2] (listAppend [] (numberAdd 5 1))) [5, 6]"
    );
    expect(ASTToCodeLine(CodeLineToAST(ASTToCodeLine(ast)))).toBe(
      ASTToCodeLine(ast)
    );
  });

  it("testMixedListMultiDerivedHoists", () => {
    const ast = CodeLineToAST(
      "[1, (add 5 1), (add 2 3)]"
    ) as TypeAST.NetworkCards;
    expect(ast.type).toBe("NetworkCards");
    expect(ast.definitions.map((d) => d.name)).toEqual(["var0", "var1", ""]);
    expect(ASTToCodeLine(ast)).toBe(
      "numberAdd 5 1; numberAdd 2 3; listConcat [1] (operatorMap (NetworkReader.variableValueById) [2, 5])"
    );
    const out = ASTToCodeLine(ast);
    expect(ASTToCodeLine(CodeLineToAST(out))).toBe(out);
  });

  it("testMixedListOfOnlyVarIdRefsUnchanged", () => {
    const ast = CodeLineToAST(
      "5; 6; map NetworkReader.variableValueById [@0, @1]"
    );
    expect(ASTToCodeLine(ast)).toBe(
      "5; 6; operatorMap (NetworkReader.variableValueById) [0, 1]"
    );
  });

  it("testLineCommentIsIgnored", () => {
    expect(CodeLineToAST("add 1 2 -- note")).toEqual(CodeLineToAST("add 1 2"));
  });

  it("testUnterminatedStringInCommentIsIgnored", () => {
    expect(CodeLineToAST('add 1 2 -- "open string')).toEqual(
      CodeLineToAST("add 1 2")
    );
    expect(CodeLineToAST("add 1 2 -- 'open string")).toEqual(
      CodeLineToAST("add 1 2")
    );
    expect(CodeLineToAST('add 1 2 -- """open string')).toEqual(
      CodeLineToAST("add 1 2")
    );
  });

  it("testCommentRunsToEndOfLineOnly", () => {
    expect(CodeLineToAST("add 1 -- note\n2")).toEqual(CodeLineToAST("add 1 2"));
    expect(CodeLineToAST("add\n-- whole line comment\n1 2")).toEqual(
      CodeLineToAST("add 1 2")
    );
  });

  it("testDoubleDashInsideStringIsNotAComment", () => {
    expect(CodeLineToAST('stringConcat "a--b" "c"')).toEqual({
      type: "Curry",
      base: { type: "Operator", opName: "STRING_CONCAT" },
      args: [
        { type: "String", value: "a--b" },
        { type: "String", value: "c" },
      ],
    });
  });

  it("testCommentAttachesToTheExpressionItFollows", () => {
    const afterThree = CodeLineToAST("add 2 3 -- note") as TypeAST.Curried;
    expect(getNodeComment(afterThree.args[1]!)).toEqual(["-- note"]);
    expect(getNodeComment(afterThree.args[0]!)).toBeUndefined();

    const afterTwo = CodeLineToAST("add 2 -- note\n3") as TypeAST.Curried;
    expect(getNodeComment(afterTwo.args[0]!)).toEqual(["-- note"]);
    expect(getNodeComment(afterTwo.args[1]!)).toBeUndefined();
  });

  it("testCommentAfterAnOperatorTokenAttachesToTheOperator", () => {
    const ast = CodeLineToAST('add -- test"\nid') as TypeAST.Curried;
    expect(getNodeComment(ast.base)).toEqual(['-- test"']);
  });

  it("testGroupedCommentAttachesToTheGroup", () => {
    const ast = CodeLineToAST("(add 2 3) -- note") as TypeAST.Curried;
    expect(getNodeComment(ast)).toEqual(["-- note"]);
    expect(getNodeComment(ast.args[1]!)).toBeUndefined();
  });

  it("testLeadingCommentHasNothingToAttachTo", () => {
    const ast = CodeLineToAST("-- leading\nadd 2 3") as TypeAST.Curried;
    expect(getNodeComment(ast)).toBeUndefined();
    expect(getNodeComment(ast.args[0]!)).toBeUndefined();
    expect(getNodeComment(ast.args[1]!)).toBeUndefined();
  });
});
