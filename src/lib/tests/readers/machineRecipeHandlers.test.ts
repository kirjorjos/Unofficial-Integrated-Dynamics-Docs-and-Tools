import { MachineReader } from "lib/IntegratedDynamicsClasses/readers/MachineReader/MachineReader";
import type { MachineRecipeOperatorAspect } from "lib/IntegratedDynamicsClasses/readers/machineRecipeHandlers";
import {
  evaluateRecipeHandlerOperator,
  rawIngredientsToAst,
  rawIngredientsToDomain,
  recipeHandlerOperatorLabel,
  parseRecipeHandlerOperatorOpName,
} from "lib/IntegratedDynamicsClasses/readers/machineRecipeHandlers";
import {
  configureUploadedRecipeHandlersProvider,
  getRecipeHandlerForBlock,
  getRecipeSetForBlock,
  parseRecipeHandlers,
  type RecipeHandlersDocument,
} from "lib/registry/recipeHandlers";
import {
  assertReaderSimulatedOutputType,
  getReaderTargetTypes,
  isResolvedReaderSimulatedValueError,
  resolveReaderSimulatedValue,
} from "lib/IntegratedDynamicsClasses/readers/readerSimulatedValueResolver";
import { ASTtoOperator, OperatortoAST } from "lib/transformers/Operator";
import { RecipeHandlerOperator } from "lib/IntegratedDynamicsClasses/operators/RecipeHandlerOperator";
import { Recipe } from "lib/IntegratedDynamicsClasses/Recipe";
import { Ingredients } from "lib/IntegratedDynamicsClasses/Ingredients";
import { iArrayEager } from "lib/IntegratedDynamicsClasses/typeWrappers/iArrayEager";
import { iNull } from "lib/IntegratedDynamicsClasses/typeWrappers/iNull";
import { Integer } from "lib/JavaNumberClasses/Integer";
import {
  evaluateStaticAst,
  evaluateStaticValue,
} from "lib/transformers/helpers";
import { ASTToCondensed, CondensedToAST } from "lib/transformers/Condensed";
import { ASTToCodeLine, CodeLineToAST } from "lib/transformers/CodeLine";
import { ASTToCompressed, CompressedToAST } from "lib/transformers/Compressed";
import { getPanelVisualFromAst } from "lib/registry/valueVisual";

const rawRecipeHandlers = {
  "commoncapabilities:crafting_table": {
    blocks: ["minecraft:crafting_table"],
    recipes: [
      {
        id: 0,
        inputs: {
          items: [
            { id: "minecraft:oak_planks", count: 2 },
            { id: "minecraft:stick", count: 1 },
          ],
          fluids: [],
          energies: [],
        },
        outputs: {
          items: [{ id: "minecraft:wooden_sword", count: 1 }],
          fluids: [],
          energies: [],
        },
        inputReuseable: { items: [0], fluids: [], energies: [] },
      },
      {
        id: 1,
        inputs: {
          items: [{ id: "minecraft:cobblestone", count: 1 }],
          fluids: [],
          energies: [],
        },
        outputs: {
          items: [{ id: "minecraft:stone", count: 1 }],
          fluids: [],
          energies: [],
        },
        inputReuseable: { items: [], fluids: [], energies: [] },
      },
      {
        id: 2,
        inputs: {
          items: [{ id: "minecraft:stone", count: 1 }],
          fluids: [],
          energies: [],
        },
        outputs: {
          items: [{ id: "minecraft:stone_button", count: 1 }],
          fluids: [],
          energies: [],
        },
        inputReuseable: { items: [], fluids: [], energies: [] },
      },
      {
        id: 3,
        inputs: {
          items: [{ id: "minecraft:bucket", count: 1 }],
          fluids: [],
          energies: [],
        },
        outputs: {
          items: [
            {
              id: "minecraft:milk_bucket",
              count: 1,
              tag: { foo: "bar" },
            },
          ],
          fluids: [
            {
              id: "minecraft:milk",
              amount: 1000,
              tag: { temp: "warm" },
            },
          ],
          energies: [],
        },
        inputReuseable: { items: [], fluids: [], energies: [] },
      },
      {
        id: 4,
        inputs: {
          items: [{ id: "minecraft:dirt", count: 1 }],
          fluids: [],
          energies: [],
        },
        outputs: {
          items: [
            { id: "minecraft:stone", count: 1 },
            { id: "minecraft:gravel", count: 1 },
          ],
          fluids: [],
          energies: [],
        },
        inputReuseable: { items: [], fluids: [], energies: [] },
      },
    ],
  },
  "commoncapabilities:other": {
    blocks: ["example:other_machine"],
    recipes: [],
  },
};

const recipeHandlers: RecipeHandlersDocument =
  parseRecipeHandlers(rawRecipeHandlers);

const blockAst = (id: string): TypeAST.Block => ({
  type: "Block",
  value: { id },
});

const resolveOperator = (aspect: MachineRecipeOperatorAspect) => {
  const result = resolveReaderSimulatedValue(
    MachineReader,
    aspect,
    blockAst("minecraft:crafting_table")
  );
  if (isResolvedReaderSimulatedValueError(result)) {
    throw new Error(result.error);
  }
  const operator = ASTtoOperator(result.value);
  expect(operator).toBeInstanceOf(RecipeHandlerOperator);
  return operator as RecipeHandlerOperator;
};

const ingredients = (text: string): Ingredients =>
  ASTtoOperator(CondensedToAST(text)) as Ingredients;

describe("recipeHandlers decoding and lookup", () => {
  it("accepts a valid document and the empty document", () => {
    expect(parseRecipeHandlers({})).toEqual({});
    expect(Object.keys(recipeHandlers)).toEqual([
      "commoncapabilities:crafting_table",
      "commoncapabilities:other",
    ]);
  });

  it("rejects malformed recipe handler data", () => {
    expect(() => parseRecipeHandlers([])).toThrow(/must be an object/);
    expect(() =>
      parseRecipeHandlers({ invalid: { blocks: [], recipes: [] } })
    ).toThrow(/namespace/);
    expect(() =>
      parseRecipeHandlers({
        "demo:handler": { blocks: "minecraft:stone", recipes: [] },
      })
    ).toThrow(/blocks.*must be an array/);
    expect(() =>
      parseRecipeHandlers({
        "demo:handler": {
          blocks: [],
          recipes: [
            {
              id: 1,
              inputs: { items: [], fluids: [], energies: [] },
              outputs: { items: [], fluids: [], energies: [] },
              inputReuseable: { items: [], fluids: [], energies: [] },
            },
          ],
        },
      })
    ).toThrow(/id.*0-based/);
    expect(() =>
      parseRecipeHandlers({
        "demo:handler": {
          blocks: [],
          recipes: [
            {
              id: 0,
              inputs: {
                items: [{ id: "minecraft:stone", count: "1" }],
                fluids: [],
                energies: [],
              },
              outputs: { items: [], fluids: [], energies: [] },
              inputReuseable: { items: [], fluids: [], energies: [] },
            },
          ],
        },
      })
    ).toThrow(/count.*finite number/);
  });

  it("resolves blocks regardless of case and whitespace", () => {
    expect(
      getRecipeHandlerForBlock("  Minecraft:Crafting_Table  ", recipeHandlers)
    ).toBe(recipeHandlers["commoncapabilities:crafting_table"]);
    expect(
      getRecipeSetForBlock("minecraft:crafting_table", recipeHandlers)
    ).toHaveLength(5);
    expect(
      getRecipeHandlerForBlock("minecraft:stone", recipeHandlers)
    ).toBeUndefined();
  });
});

describe("MachineReader recipe aspects", () => {
  beforeEach(() => {
    configureUploadedRecipeHandlersProvider(() => recipeHandlers);
  });

  afterEach(() => {
    configureUploadedRecipeHandlersProvider(() => null);
  });

  it("registers Block as the MachineReader target type", () => {
    expect(getReaderTargetTypes(MachineReader)).toEqual(["Block"]);
  });

  it("resolves isRecipeHandler and recipes for handler and non-handler blocks", () => {
    const hasHandler = resolveReaderSimulatedValue(
      MachineReader,
      "BOOLEAN_ISRECIPEHANDLER",
      blockAst("minecraft:crafting_table")
    );
    expect(hasHandler).toEqual({
      ok: true,
      value: { type: "Boolean", value: true },
    });

    const noHandler = resolveReaderSimulatedValue(
      MachineReader,
      "BOOLEAN_ISRECIPEHANDLER",
      blockAst("minecraft:stone")
    );
    expect(noHandler).toEqual({
      ok: true,
      value: { type: "Boolean", value: false },
    });

    const recipes = resolveReaderSimulatedValue(
      MachineReader,
      "LIST_GETRECIPES",
      blockAst("minecraft:crafting_table")
    );
    expect(recipes.ok).toBe(true);
    if (!recipes.ok) return;
    expect(recipes.value.type).toBe("List");
    const list = (recipes.value as TypeAST.List).value as TypeAST.Recipe[];
    expect(list).toHaveLength(5);
    expect(
      list.map(
        (r) => (r.value.input.value.items[0] as TypeAST.Item).value["id"]
      )
    ).toEqual([
      "minecraft:oak_planks",
      "minecraft:cobblestone",
      "minecraft:stone",
      "minecraft:bucket",
      "minecraft:dirt",
    ]);
    const tagged = list[3]!.value.output;
    expect(tagged.value.items[0]!.value).toMatchObject({
      id: "minecraft:milk_bucket",
      size: "1",
      NBT: { foo: "bar" },
    });
    expect(tagged.value.fluids[0]!.value).toMatchObject({
      id: "minecraft:milk",
      amount: "1000",
      tag: { temp: "warm" },
    });

    const noRecipes = resolveReaderSimulatedValue(
      MachineReader,
      "LIST_GETRECIPES",
      blockAst("minecraft:stone")
    );
    expect(noRecipes).toEqual({
      ok: true,
      value: { type: "List", value: [] },
    });
  });

  it("publishes signatures for all six operator aspects", () => {
    const expected: Record<MachineRecipeOperatorAspect, string[]> = {
      OPERATOR_GETRECIPEOUTPUT: ["Ingredients", "Ingredients"],
      OPERATOR_GETRECIPEINPUTS: ["Ingredients", "List"],
      OPERATOR_GETRECIPESBYINPUT: ["Ingredients", "List"],
      OPERATOR_GETRECIPESBYOUTPUT: ["Ingredients", "List"],
      OPERATOR_GETRECIPEBYINPUT: ["Ingredients", "Recipe"],
      OPERATOR_GETRECIPEBYOUTPUT: ["Ingredients", "Recipe"],
    };
    for (const [aspect, signature] of Object.entries(expected)) {
      expect(MachineReader.aspects[aspect]?.signature).toEqual(signature);
      expect(MachineReader.aspects[aspect]?.inGameDisplayName).toMatch(
        /^Virtual operator\.integrateddynamics\.virtual\./
      );
      expect(() =>
        assertReaderSimulatedOutputType(
          MachineReader,
          aspect,
          blockAst("minecraft:crafting_table")
        )
      ).not.toThrow();
    }
  });

  it("derives evaluable operators with Java matching semantics", () => {
    const recipeInput = ingredients(
      'Ingredients([Item("minecraft:oak_planks", 2), Item("minecraft:stick")])'
    );
    const wrongCountInput = ingredients(
      'Ingredients([Item("minecraft:oak_planks", 1), Item("minecraft:stick")])'
    );
    const stoneOutput = ingredients('Ingredients([Item("minecraft:stone")])');

    const outputByInput = resolveOperator("OPERATOR_GETRECIPEOUTPUT").apply(
      recipeInput
    ) as Ingredients;
    expect(
      outputByInput
        .equals(ingredients('Ingredients([Item("minecraft:wooden_sword")])'))
        .valueOf()
    ).toBe(true);
    expect(
      (
        resolveOperator("OPERATOR_GETRECIPEOUTPUT").apply(
          wrongCountInput
        ) as Ingredients
      )
        .getItems()
        .size()
        .toJSNumber()
    ).toBe(0);

    const inputsByOutput = resolveOperator("OPERATOR_GETRECIPEINPUTS").apply(
      stoneOutput
    ) as iArrayEager<Ingredients>;
    expect(inputsByOutput.valueOf()).toHaveLength(2);
    expect(
      inputsByOutput
        .valueOf()[0]!
        .equals(ingredients('Ingredients([Item("minecraft:cobblestone")])'))
        .valueOf()
    ).toBe(true);
    expect(
      inputsByOutput
        .valueOf()[1]!
        .equals(ingredients('Ingredients([Item("minecraft:dirt")])'))
        .valueOf()
    ).toBe(true);

    const recipesByInput = resolveOperator("OPERATOR_GETRECIPESBYINPUT").apply(
      recipeInput
    ) as iArrayEager<Recipe>;
    expect(recipesByInput.valueOf()).toHaveLength(1);
    expect(
      recipesByInput
        .valueOf()[0]!
        .getOutput()
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:wooden_sword");
    expect(
      (
        resolveOperator("OPERATOR_GETRECIPESBYINPUT").apply(
          wrongCountInput
        ) as iArrayEager<Recipe>
      ).valueOf()
    ).toHaveLength(0);

    const recipesByOutput = resolveOperator(
      "OPERATOR_GETRECIPESBYOUTPUT"
    ).apply(stoneOutput) as iArrayEager<Recipe>;
    expect(recipesByOutput.valueOf()).toHaveLength(2);
    expect(
      recipesByOutput
        .valueOf()[0]!
        .getOutput()
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:stone");

    const recipeByInput = resolveOperator("OPERATOR_GETRECIPEBYINPUT").apply(
      recipeInput
    ) as Recipe;
    expect(recipeByInput).toBeInstanceOf(Recipe);
    expect(
      recipeByInput
        .getOutput()
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:wooden_sword");
    expect(
      resolveOperator("OPERATOR_GETRECIPEBYINPUT").apply(wrongCountInput)
    ).toBeInstanceOf(iNull);

    const recipeByOutput = resolveOperator("OPERATOR_GETRECIPEBYOUTPUT").apply(
      stoneOutput
    ) as Recipe;
    expect(recipeByOutput).toBeInstanceOf(Recipe);
    expect(
      recipeByOutput
        .getOutput()
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:stone");
    expect(
      resolveOperator("OPERATOR_GETRECIPEBYOUTPUT").apply(
        ingredients('Ingredients([Item("minecraft:not_here")])')
      )
    ).toBeInstanceOf(iNull);

    const taggedRecipe = resolveOperator("OPERATOR_GETRECIPEBYOUTPUT").apply(
      ingredients(
        'Ingredients([Item("minecraft:milk_bucket", 1, {"foo":"bar"})])'
      )
    ) as Recipe;
    expect(taggedRecipe).toBeInstanceOf(Recipe);
    expect(
      taggedRecipe
        .getOutput()
        .getFluids()
        .get(new Integer(0))
        .getAmount()
        .toJSNumber()
    ).toBe(1000);
    expect(
      taggedRecipe.getOutput().getFluids().get(new Integer(0)).getNBT().toJSON()
    ).toEqual({
      temp: "warm",
    });
    expect(
      taggedRecipe.getOutput().getItems().get(new Integer(0)).getNBT().toJSON()
    ).toEqual({
      foo: "bar",
    });
  });

  it("uses miss behavior for blocks without a handler", () => {
    const result = resolveReaderSimulatedValue(
      MachineReader,
      "OPERATOR_GETRECIPEBYINPUT",
      blockAst("minecraft:stone")
    );
    expect(result.ok).toBe(true);
    if (!result.ok) return;
    const operator = ASTtoOperator(result.value) as RecipeHandlerOperator;
    const input = ingredients('Ingredients([Item("minecraft:stone")])');
    expect(operator.apply(input)).toBeInstanceOf(iNull);

    const outputResult = resolveReaderSimulatedValue(
      MachineReader,
      "OPERATOR_GETRECIPEOUTPUT",
      blockAst("minecraft:stone")
    );
    expect(outputResult.ok).toBe(true);
    if (!outputResult.ok) return;
    const output = (
      ASTtoOperator(outputResult.value) as RecipeHandlerOperator
    ).apply(input) as Ingredients;
    expect(output.getItems().size().toJSNumber()).toBe(0);
  });

  it("accepts the target block on the reader constructor", () => {
    const reader = CondensedToAST(
      'MachineReader(0, Block("minecraft:crafting_table")).recipeByInput'
    ) as TypeAST.Reader;
    expect(reader.type).toBe("Reader");
    expect(reader.value.partId).toBe("0");
    expect(reader.value.simulatedOutput).toEqual(
      blockAst("minecraft:crafting_table")
    );
    expect(ASTtoOperator(reader)).toBeInstanceOf(RecipeHandlerOperator);

    const value = evaluateStaticValue(
      CondensedToAST(
        'apply(MachineReader(Block("minecraft:crafting_table")).recipeByInput, Ingredients([Item("minecraft:oak_planks", 2), Item("minecraft:stick")]))'
      )
    );
    expect(value).toBeInstanceOf(Recipe);
    expect(
      (value as Recipe)
        .getOutput()
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:wooden_sword");

    const stringBlockReader = CondensedToAST(
      'MachineReader("minecraft:crafting_table").recipeOutputByInput'
    ) as TypeAST.Reader;
    expect(stringBlockReader.value.simulatedOutput).toEqual(
      blockAst("minecraft:crafting_table")
    );
    const stringBlockValue = evaluateStaticValue(
      CondensedToAST(
        'apply(MachineReader("minecraft:crafting_table").recipeOutputByInput, Ingredients([Item("minecraft:oak_planks", 2), Item("minecraft:stick")]))'
      )
    );
    expect(stringBlockValue).toBeInstanceOf(Ingredients);
    expect(
      (stringBlockValue as Ingredients)
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:wooden_sword");
  });

  it("renders evaluated reader results in the display panel visual", () => {
    const ast = CondensedToAST(
      'apply(MachineReader("minecraft:crafting_table").recipeOutputByInput, Ingredients([Item("minecraft:cobblestone")]))'
    );
    expect(getPanelVisualFromAst(ast)).toEqual({
      kind: "ingredients",
      cells: [
        { kind: "item", id: "minecraft:stone", count: 1, isBlock: false },
      ],
    });
  });

  it("treats targetless recipe operator aspects as no-handler operators", () => {
    const operator = ASTtoOperator(
      CondensedToAST("MachineReader.RecipeOutputByInput()")
    );
    expect(operator).toBeInstanceOf(RecipeHandlerOperator);
    expect(operator).not.toBeInstanceOf(iNull);
    expect(OperatortoAST(operator)).toEqual({
      type: "Reader",
      value: {
        reader: "MachineReader",
        aspect: "OPERATOR_GETRECIPEOUTPUT",
      },
    });

    const applied = evaluateStaticValue(
      CondensedToAST(
        'apply(MachineReader.RecipeOutputByInput(), Ingredients([Item("minecraft:oak_planks", 2), Item("minecraft:stick")]))'
      )
    );
    expect(applied).toBeInstanceOf(Ingredients);
    expect((applied as Ingredients).getItems().size().toJSNumber()).toBe(0);

    const appliedWithTarget = evaluateStaticValue(
      CondensedToAST(
        'apply(MachineReader.RecipeOutputByInput(Block("minecraft:crafting_table")), Ingredients([Item("minecraft:oak_planks", 2), Item("minecraft:stick")]))'
      )
    );
    expect(appliedWithTarget).toBeInstanceOf(Ingredients);
    expect(
      (appliedWithTarget as Ingredients)
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:wooden_sword");
  });

  it("evaluates through Reader AST application and formats round-trip", () => {
    const reader = CondensedToAST(
      'MachineReader().recipeByInput(block("minecraft:crafting_table"))'
    ) as TypeAST.Reader;
    expect(reader.type).toBe("Reader");
    expect(reader.value.simulatedOutput).toEqual(
      blockAst("minecraft:crafting_table")
    );

    const appliedAst: TypeAST.AST = {
      type: "Curry",
      base: { type: "Operator", opName: "OPERATOR_APPLY" as TypeOperatorKey },
      args: [
        reader,
        CondensedToAST(
          'Ingredients([Item("minecraft:oak_planks", 2), Item("minecraft:stick")])'
        ),
      ],
    };
    const value = evaluateStaticValue(appliedAst);
    expect(value).toBeInstanceOf(Recipe);
    expect(
      (value as Recipe)
        .getOutput()
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:wooden_sword");
    const evaluatedAst = evaluateStaticAst(appliedAst);
    expect(evaluatedAst?.type).toBe("Recipe");

    const condensed = ASTToCondensed(reader);
    expect(condensed).toBe(
      'MachineReader(Block("minecraft:crafting_table")).recipeByInput'
    );
    expect(CondensedToAST(condensed)).toEqual(reader);

    const codeLine = ASTToCodeLine(reader);
    expect(CodeLineToAST(codeLine)).toEqual(reader);

    expect(CompressedToAST(ASTToCompressed(reader))).toEqual(reader);
    expect(OperatortoAST(ASTtoOperator(reader))).toEqual(reader);

    const directCurried = {
      type: "Curry",
      base: reader,
      args: [
        CondensedToAST(
          'Ingredients([Item("minecraft:oak_planks", 2), Item("minecraft:stick")])'
        ),
      ],
    } as unknown as TypeAST.AST;
    const directValue = evaluateStaticValue(directCurried);
    expect(directValue).toBeInstanceOf(Recipe);
    expect(
      (directValue as Recipe)
        .getOutput()
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:wooden_sword");
  });
});

describe("built-in recipe handlers", () => {
  it("evaluates the redstone block recipe without an uploaded zip", () => {
    configureUploadedRecipeHandlersProvider(() => null);
    const ast = CodeLineToAST(
      'apply(MachineReader("minecraft:crafting_table").recipeOutputByInput, Ingredients([Item("minecraft:redstone"), Item("minecraft:redstone"), Item("minecraft:redstone"), Item("minecraft:redstone"), Item("minecraft:redstone"), Item("minecraft:redstone"), Item("minecraft:redstone"), Item("minecraft:redstone"), Item("minecraft:redstone")]))'
    );
    const value = evaluateStaticValue(ast);
    expect(value).toBeInstanceOf(Ingredients);
    expect(
      (value as Ingredients)
        .getItems()
        .get(new Integer(0))
        .getUniqueName()
        .valueOf()
    ).toBe("minecraft:redstone_block");
    expect(getPanelVisualFromAst(ast)).toEqual({
      kind: "ingredients",
      cells: [
        {
          kind: "item",
          id: "minecraft:redstone_block",
          count: 1,
          isBlock: false,
        },
      ],
    });
  });
});

describe("machineRecipeHandlers coverage extras", () => {
  beforeEach(() => {
    configureUploadedRecipeHandlersProvider(
      () =>
        ({
          "demo:handler": {
            blocks: ["minecraft:stone"],
            recipes: [
              {
                id: 0,
                inputs: {
                  items: [
                    {
                      id: "minecraft:stone",
                      count: 1,
                      tag: { arr: [1, 2] },
                      alternatives: [{ id: "minecraft:cobblestone", count: 1 }],
                      condition: "x",
                      keys: ["k"],
                      quantity: 2,
                    },
                  ],
                  fluids: [
                    {
                      id: "minecraft:water",
                      amount: 5,
                      tag: { arr: [1, 2] },
                      alternatives: [{ id: "minecraft:lava", amount: 1 }],
                      condition: "y",
                      keys: ["f"],
                      quantity: 3,
                    },
                  ],
                  energies: [{ value: 7 }],
                },
                outputs: {
                  items: [{ id: "minecraft:stone_button", count: 1 }],
                  fluids: [],
                  energies: [],
                },
                inputReuseable: { items: [], fluids: [], energies: [] },
              },
            ],
          },
        }) as any
    );
  });

  afterEach(() => {
    configureUploadedRecipeHandlersProvider(() => null);
  });

  it("covers ast and domain conversion extras", () => {
    const ast = rawIngredientsToAst({
      items: [
        {
          id: "minecraft:stone",
          count: 2,
          nbt: { arr: [1, 2] },
          alternatives: [{ id: "minecraft:cobblestone", count: 1 }],
          condition: "c",
          keys: ["k"],
          quantity: 4,
        },
      ],
      fluids: [
        {
          id: "minecraft:water",
          amount: 3,
          nbt: { arr: [1, 2] },
          alternatives: [{ id: "minecraft:lava", amount: 1 }],
          condition: "d",
          keys: ["f"],
          quantity: 5,
        },
      ],
      energies: [{ value: 9 }],
    } as any);
    expect(ast.type).toBe("Ingredients");

    const domain = rawIngredientsToDomain({
      items: [
        {
          id: "minecraft:stone",
          count: 2,
          tag: { arr: [1, 2] },
          alternatives: [{ id: "minecraft:cobblestone", count: 1 }],
          condition: "c",
          keys: ["k"],
          quantity: 4,
        },
      ],
      fluids: [
        {
          id: "minecraft:water",
          amount: 3,
          tag: { arr: [1, 2] },
          alternatives: [{ id: "minecraft:lava", amount: 1 }],
          condition: "d",
          keys: ["f"],
          quantity: 5,
        },
      ],
      energies: [{ value: 9 }],
    } as any);
    expect(domain.getItems().size().toJSNumber()).toBe(1);

    const label = recipeHandlerOperatorLabel(
      "OPERATOR_GETRECIPEOUTPUT",
      "minecraft:stone"
    );
    expect(label).toContain("minecraft:stone");

    expect(parseRecipeHandlerOperatorOpName(label)).toBeUndefined();
  });

  it("covers evaluate branches including no-handler and array tags", () => {
    const given = ingredients(
      'Ingredients([Item("minecraft:stone", 1, {"arr":[1,2]})])'
    );
    const result = evaluateRecipeHandlerOperator(
      "OPERATOR_GETRECIPEOUTPUT",
      "minecraft:stone",
      given
    );
    expect(result).toBeInstanceOf(Ingredients);

    const byInput = evaluateRecipeHandlerOperator(
      "OPERATOR_GETRECIPESBYINPUT",
      "minecraft:stone",
      given
    );
    expect(byInput).toBeDefined();

    const byOutput = evaluateRecipeHandlerOperator(
      "OPERATOR_GETRECIPESBYOUTPUT",
      "minecraft:stone",
      ingredients('Ingredients([Item("minecraft:stone_button")])')
    );
    expect(byOutput).toBeDefined();

    const inputs = evaluateRecipeHandlerOperator(
      "OPERATOR_GETRECIPEINPUTS",
      "minecraft:stone",
      ingredients('Ingredients([Item("minecraft:stone_button")])')
    );
    expect(inputs).toBeDefined();

    for (const aspect of [
      "OPERATOR_GETRECIPEINPUTS",
      "OPERATOR_GETRECIPESBYINPUT",
      "OPERATOR_GETRECIPESBYOUTPUT",
      "OPERATOR_GETRECIPEBYINPUT",
      "OPERATOR_GETRECIPEBYOUTPUT",
    ] as any) {
      const miss = evaluateRecipeHandlerOperator(
        aspect,
        "minecraft:nope",
        given
      );
      expect(miss).toBeDefined();
    }
  });

  it("covers recipeHandlerOperatorLabel and parse", () => {
    expect(recipeHandlerOperatorLabel("OPERATOR_GETRECIPEBYINPUT", "X")).toBe(
      "recipeByInput (X)"
    );
  });
});

describe("recipeHandlers malformed extras", () => {
  it("covers remaining validation branches", () => {
    const expectThrow = (doc: unknown) =>
      expect(() => parseRecipeHandlers(doc)).toThrow();

    expectThrow({
      "demo:handler": {
        blocks: [1],
        recipes: [],
      },
    });
    expectThrow({
      "demo:handler": {
        blocks: [],
        recipes: "bad",
      },
    });
    expectThrow({
      "demo:handler": {
        blocks: [],
        recipes: [
          {
            id: 0,
            inputs: { items: "bad", fluids: [], energies: [] },
            outputs: { items: [], fluids: [], energies: [] },
            inputReuseable: { items: [], fluids: [], energies: [] },
          },
        ],
      },
    });
    expectThrow({
      "demo:handler": {
        blocks: [],
        recipes: [
          {
            id: 0,
            inputs: { items: [], fluids: [], energies: [{ value: Infinity }] },
            outputs: { items: [], fluids: [], energies: [] },
            inputReuseable: { items: [], fluids: [], energies: [] },
          },
        ],
      },
    });
    expectThrow({
      "demo:handler": {
        blocks: [],
        recipes: [
          {
            id: 0,
            inputs: {
              items: [
                { id: 1, count: "x", quantity: Infinity, alternatives: "bad" },
              ],
              fluids: [],
              energies: [],
            },
            outputs: { items: [], fluids: [], energies: [] },
            inputReuseable: { items: [], fluids: [], energies: [] },
          },
        ],
      },
    });
    expectThrow({
      "demo:handler": {
        blocks: [],
        recipes: [
          {
            id: 0,
            inputs: { items: [], fluids: [], energies: [] },
            outputs: { items: [], fluids: [], energies: [] },
            inputReuseable: "bad",
          },
        ],
      },
    });
    expectThrow({
      "demo:handler": {
        blocks: [],
        recipes: [
          {
            id: 0,
            inputs: { items: [], fluids: [], energies: [] },
            outputs: { items: [], fluids: [], energies: [] },
            inputReuseable: { items: [-1], fluids: [], energies: [] },
          },
        ],
      },
    });
    expectThrow("bad");
    expectThrow({ "bad handler": { blocks: [], recipes: [] } });
  });
});
