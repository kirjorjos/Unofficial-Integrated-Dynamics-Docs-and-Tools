import { CodeLineToAST } from "lib/transformers/CodeLine";
import {
  getDisplayPanelVisual,
  getPanelVisualFromAst,
} from "lib/registry/valueVisual";

describe("getPanelVisualFromAst", () => {
  it("testReadsItemIdAndCount", () => {
    const ast = CodeLineToAST('Item("minecraft:diamond", 3)');
    expect(getPanelVisualFromAst(ast)).toEqual({
      kind: "item",
      id: "minecraft:diamond",
      count: 3,
      isBlock: false,
    });
  });

  it("testDefaultsItemCountToOne", () => {
    const ast = CodeLineToAST('Item("minecraft:apple")');
    expect(getPanelVisualFromAst(ast)).toEqual({
      kind: "item",
      id: "minecraft:apple",
      count: 1,
      isBlock: false,
    });
  });

  it("testReadsBlockWithoutCount", () => {
    const ast = CodeLineToAST('Block("minecraft:oak_stairs")');
    expect(getPanelVisualFromAst(ast)).toEqual({
      kind: "item",
      id: "minecraft:oak_stairs",
      count: 0,
      isBlock: true,
    });
  });

  it("testReadsFluidIdAndAmount", () => {
    const ast = CodeLineToAST('Fluid("minecraft:water", 1000)');
    expect(getPanelVisualFromAst(ast)).toEqual({
      kind: "fluid",
      id: "minecraft:water",
      amount: 1000,
    });
  });

  it("testBuildsIngredientsCellsForItemsFluidsAndEnergy", () => {
    const ast = CodeLineToAST(
      'Ingredients([Item("minecraft:diamond", 2), Item("minecraft:stick")], [Fluid("minecraft:lava", 500)], [100l])'
    );
    expect(getPanelVisualFromAst(ast)).toEqual({
      kind: "ingredients",
      cells: [
        { kind: "item", id: "minecraft:diamond", count: 2, isBlock: false },
        { kind: "item", id: "minecraft:stick", count: 1, isBlock: false },
        { kind: "fluid", id: "minecraft:lava", amount: 500 },
        { kind: "energy", amount: "100" },
      ],
    });
  });

  it("testBuildsRecipeInputAndOutput", () => {
    const ast = CodeLineToAST(
      'Recipe(Ingredients([Item("minecraft:oak_planks"), Item("minecraft:stick")], [Fluid("minecraft:water", 1000)]), Ingredients([Item("minecraft:stick")]))'
    );
    const visual = getPanelVisualFromAst(ast);
    expect(visual).toEqual({
      kind: "recipe",
      input: [
        {
          kind: "item",
          id: "minecraft:oak_planks",
          count: 1,
          isBlock: false,
        },
        { kind: "item", id: "minecraft:stick", count: 1, isBlock: false },
        { kind: "fluid", id: "minecraft:water", amount: 1000 },
      ],
      output: [
        { kind: "item", id: "minecraft:stick", count: 1, isBlock: false },
      ],
    });
  });

  it("testUnwrapsWrappersAndReaderSimulatedOutput", () => {
    const ast = CodeLineToAST('Materialize(Item("minecraft:diamond", 2))');
    expect(getPanelVisualFromAst(ast)?.kind).toBe("item");
    const reader: TypeAST.Reader = {
      type: "Reader",
      value: {
        reader: "InventoryReader",
        aspect: "OBJECT_ITEM_STACK_SLOT",
        simulatedOutput: CodeLineToAST('Item("minecraft:stone", 4)'),
      },
    };
    expect(getPanelVisualFromAst(reader)).toEqual({
      kind: "item",
      id: "minecraft:stone",
      count: 4,
      isBlock: false,
    });
  });

  it("testReturnsNullVisualForRecipeHandlerOperatorReaderTarget", () => {
    const reader: TypeAST.Reader = {
      type: "Reader",
      value: {
        reader: "MachineReader",
        aspect: "OPERATOR_GETRECIPEOUTPUT",
        simulatedOutput: CodeLineToAST('Block("minecraft:crafting_table")'),
      },
    };
    expect(getPanelVisualFromAst(reader)).toBeNull();
    expect(
      getDisplayPanelVisual({
        output: "machineRecipeOutputByInput",
        sourceType: "Reader",
        node: reader,
      })
    ).toBeNull();
  });

  it("testReturnsNullForNonVisualValues", () => {
    expect(getPanelVisualFromAst(CodeLineToAST("42"))).toBeNull();
    expect(
      getDisplayPanelVisual({
        output: "label",
        kind: "labeller",
        node: CodeLineToAST('Item("minecraft:diamond")'),
      })
    ).toBeNull();
  });
});
