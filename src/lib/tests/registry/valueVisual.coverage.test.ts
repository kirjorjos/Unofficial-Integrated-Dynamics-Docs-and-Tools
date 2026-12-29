import { getPanelVisualFromAst } from "lib/registry/valueVisual";

describe("valueVisual coverage", () => {
  it("handles null and wrappers", () => {
    expect(getPanelVisualFromAst(null)).toBeNull();
    expect(
      getPanelVisualFromAst({ type: "Proxy", value: null } as any)
    ).toBeNull();
  });

  it("handles item/block/fluid/ingredients/recipe", () => {
    expect(
      getPanelVisualFromAst({
        type: "Item",
        value: { id: "minecraft:stone", size: "2" },
      } as any)
    ).toEqual({
      kind: "item",
      id: "minecraft:stone",
      count: 2,
      isBlock: false,
    });
    expect(
      getPanelVisualFromAst({
        type: "Block",
        value: { id: "minecraft:stone" },
      } as any)
    ).toEqual({
      kind: "item",
      id: "minecraft:stone",
      count: 0,
      isBlock: true,
    });
    expect(
      getPanelVisualFromAst({
        type: "Fluid",
        value: { id: "minecraft:water", amount: "5" },
      } as any)
    ).toEqual({
      kind: "fluid",
      id: "minecraft:water",
      amount: 5,
    });
    expect(
      getPanelVisualFromAst({
        type: "Ingredients",
        value: {
          items: [
            { type: "Item", value: { id: "minecraft:stone", size: "1" } },
          ],
          fluids: [],
          energy: [],
        },
      } as any)
    ).toEqual({
      kind: "ingredients",
      cells: [
        { kind: "item", id: "minecraft:stone", count: 1, isBlock: false },
      ],
    });
    expect(
      getPanelVisualFromAst({
        type: "Recipe",
        value: {
          input: {
            type: "Ingredients",
            value: {
              items: [
                { type: "Item", value: { id: "minecraft:stone", size: "1" } },
              ],
              fluids: [],
              energy: [],
            },
          },
          output: {
            type: "Ingredients",
            value: {
              items: [
                {
                  type: "Item",
                  value: { id: "minecraft:cobblestone", size: "1" },
                },
              ],
              fluids: [],
              energy: [],
            },
          },
        },
      } as any)
    ).toEqual({
      kind: "recipe",
      input: [
        { kind: "item", id: "minecraft:stone", count: 1, isBlock: false },
      ],
      output: [
        { kind: "item", id: "minecraft:cobblestone", count: 1, isBlock: false },
      ],
    });
  });

  it("handles data-wrapped records", () => {
    expect(
      getPanelVisualFromAst({
        type: "Item",
        value: { data: { id: "minecraft:stone", size: "1" } },
      } as any)
    ).toEqual({
      kind: "item",
      id: "minecraft:stone",
      count: 1,
      isBlock: false,
    });
  });
});
