import { detectInputFormat } from "lib/transformers/detectFormat";
import { ExpandedToAST } from "lib/transformers/Expanded";
import { CondensedToAST } from "lib/transformers/Condensed";
import { CodeLineToAST } from "lib/transformers/CodeLine";

describe("TestFormatDetection", () => {
  it.each([
    ["-- comment\nx = 5", "expanded"],
    ["var1 :: A -> B\nvar1 = 5", "expanded"],
    ["x = 5 -- comment", "expanded"],
    ["x :: Integer = 5", "expanded"],
    ["x::Integer=5", "expanded"],
    ['Variable("{}") = 5', "expanded"],
    ['Variable("a--b") = 5', "expanded"],
    ['Variable("x :: y") = 5', "expanded"],
    ['Variable("it\'s") = 5', "expanded"],
    ['Variable("==WithBeeGenome") = 5', "expanded"],
    ["apply add 1 2", "codeline"],
    ["5", "codeline"],
    ["5; 6", "codeline"],
    ["5; add(0, 1)", "condensed"],
    ["5; add(@0, 1)", "condensed"],
    ["add(1, 2); multiply(3, 4)", "condensed"],
    ["getGenome path bee = nbtPathMatchAll path (itemNBT bee)", "expanded"],
    ["inc x = numberAdd x 1", "expanded"],
    ["add a b = numberAdd a b :: Operator", "expanded"],
    ['{"a": 1}', "snbt"],
    ["/give @p integrateddynamics:variable{_id:4}", "snbt"],
    ["/setblock 0 0 0 minecraft:air{}", "snbt"],
    ['{_id:4,_type:"integrateddynamics:valuetype"}', "snbt"],
    ['Server has the following block data: {id:"minecraft:air"}', "snbt"],
    ["apply(add, 1, 2)", "condensed"],
    ['stringConcat("a", "b")', "condensed"],
    ["numberAdd(\n  numberAdd(1, 2),\n  3\n)", "condensed"],
    ["\n\n  numberAdd(\n  1,\n  2\n)\n", "condensed"],
    ["numberAdd\n  (numberAdd 1 2)\n  3", "codeline"],
    ["apply add 1 2\n", "codeline"],
    ["x = 5\ny = numberAdd(x, 1)", "expanded"],
    ["-- comment\n\nx = 5\n", "expanded"],
    ["-- don't forget\nx = 5", "expanded"],
    ['-- "unclosed note\nx = 5', "expanded"],
    ["-- don't (really)\nx = 5", "expanded"],
    ['x = 5 -- "unclosed note', "expanded"],
    ['add(1, 2) -- "note"', "condensed"],
    ["apply add 1 2 -- note", "codeline"],
    ['"a -- b"', "codeline"],
    ['add -- test"\nid', "codeline"],
    ["pipe :: Operator -> (operator -> Operator)", "expanded"],
    ["var1 :: A -> B\nvar1 = 5", "expanded"],
    ['stringConcat(\n  "a=b",\n  "c"\n)', "condensed"],
    ["add 2 Materialize(add 2 Dynamic(3))", "codeline"],
    ["Materialize(add 2 Dynamic(3))", "codeline"],
    ["Materialize(numberAdd InventoryReader(0).inventoryCount 2)", "codeline"],
    ["Materialize(Static(add 2 3))", "codeline"],
    [
      "Materialize(numberAdd Dynamic(1) InventoryReader(0).inventoryCount)",
      "codeline",
    ],
    ["Materialize(add 2 Dynamic(3))\n3", "codeline"],
    ["Materialize(numberAdd(1, 2))", "condensed"],
    ["Materialize(Static(InventoryReader(0).inventoryCount))", "condensed"],
    [
      "Materialize(numberAdd(Dynamic(1), InventoryReader(0).inventoryCount))",
      "condensed",
    ],
    ["Materialize(InventoryReader(0).inventoryCount)", "condensed"],
    ["Materialize(numberAdd(1, 2))\n3", "condensed"],
    ["let x = 1;", "ml"],
    ["let x = 1;\nlet y = 2;", "ml"],
    ["fun", "ml"],
    ["# comment only", "ml"],
    ["// note\nlet x = 1;", "ml"],
    ["/* note */ let x = 1;", "ml"],
    ["\ufefflet x = 1;", "ml"],
  ] as const)("detectInputFormat%jReturns%s", (input, expected) => {
    expect(detectInputFormat(input)).toBe(expected);
  });

  it("detectedLambdaDefinitionInputsParseWithExpandedToAST", () => {
    const inputs = [
      "getGenome path bee = nbtPathMatchAll path (itemNBT bee)",
      "inc x = numberAdd x 1",
      "add a b = numberAdd a b :: Operator",
    ];
    for (const input of inputs) {
      expect(detectInputFormat(input)).toBe("expanded");
      const ast = ExpandedToAST(input);
      expect(ast.type).toBe("NetworkCards");
    }
  });

  it("detectedExpandedInputsParseWithExpandedToAST", () => {
    const expandedInputs = [
      "-- comment\nx = 5\nfinal = x",
      "-- don't forget\nx = 5\nfinal = x",
      '-- "unclosed note\nx = 5\nfinal = x',
      "pipe :: Operator -> (operator -> Operator)",
      "var1 :: Any\nvar1 = 5\nfinal = var1",
      "x :: Integer = 5",
      'Variable("{}") = 5\nfinal = Variable("{}")',
      'Variable("a--b") = 5\nfinal = Variable("a--b")',
      'Variable("x :: y") = 5\nfinal = Variable("x :: y")',
    ];
    for (const input of expandedInputs) {
      expect(detectInputFormat(input)).toBe("expanded");
      const ast = ExpandedToAST(input);
      expect(ast.type).toBe("NetworkCards");
    }
  });

  it("detectedCodelineCondensedInputsStillParseInTheirOwnFormats", () => {
    expect(CondensedToAST("apply(add, 1, 2)")).toBeTruthy();
    expect(CodeLineToAST("apply add 1 2")).toBeTruthy();
  });

  it("detectedWrapperCallsParseInTheFormatTheyWereDetectedAs", () => {
    const parser = {
      expanded: ExpandedToAST,
      codeline: CodeLineToAST,
      condensed: CondensedToAST,
    };

    const inputs = [
      "add 2 Materialize(add 2 Dynamic(3))",
      "Materialize(add 2 Dynamic(3))",
      "Materialize(numberAdd InventoryReader(0).inventoryCount 2)",
      "Materialize(Static(add InventoryReader(0).inventoryCount 2))",
      "Materialize(numberAdd Dynamic(1) InventoryReader(0).inventoryCount)",
      "Materialize(Static(add 2 3))",
      "Materialize(add 2 Dynamic(3))\n3",
      "Materialize(numberAdd(1, 2))",
      "Materialize(Static(InventoryReader(0).inventoryCount))",
      "Materialize(numberAdd(Dynamic(1), InventoryReader(0).inventoryCount))",
      "Materialize(InventoryReader(0).inventoryCount)",
      "Materialize(5)",
    ];

    for (const input of inputs) {
      const format = detectInputFormat(input);
      if (
        format !== "expanded" &&
        format !== "codeline" &&
        format !== "condensed"
      ) {
        throw new Error(`${input} was detected as ${format}`);
      }
      expect(() => parser[format](input)).not.toThrow();
    }
  });

  it("detectedMultilineInputsParseLikeTheirSingleLineForm", () => {
    const condensed = "numberAdd(\n  numberAdd(1, 2),\n  3\n)";
    expect(detectInputFormat(condensed)).toBe("condensed");
    expect(CondensedToAST(condensed)).toEqual(
      CondensedToAST("numberAdd(numberAdd(1, 2), 3)")
    );

    const codeline = "numberAdd\n  (numberAdd 1 2)\n  3";
    expect(detectInputFormat(codeline)).toBe("codeline");
    expect(CodeLineToAST(codeline)).toEqual(
      CodeLineToAST("numberAdd (numberAdd 1 2) 3")
    );
  });

  it("detectedMultilineExpressionKeepsEqualsInsideStringsFromLookingExpanded", () => {
    const input = 'stringConcat(\n  "a=b",\n  "c"\n)';
    expect(detectInputFormat(input)).toBe("condensed");
    expect(CondensedToAST(input)).toEqual(
      CondensedToAST('stringConcat("a=b", "c")')
    );
  });
});
