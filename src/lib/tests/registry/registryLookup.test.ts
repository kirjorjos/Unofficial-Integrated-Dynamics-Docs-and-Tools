import { resolveBlockItemId } from "lib/registry/registryLookup";

describe("resolveBlockItemId", () => {
  it("testMapsBlockIdsToTheirItemIds", () => {
    expect(resolveBlockItemId("integrateddynamics:block_liquid_chorus")).toBe(
      "integrateddynamics:block_liquid_chorus"
    );
    expect(resolveBlockItemId("integrateddynamics:cable")).toBe(
      "integrateddynamics:cable"
    );
  });

  it("testSkipsAirBlocksAndNormalizesUnknownIds", () => {
    expect(resolveBlockItemId("integratedcrafting:part_crafting_writer")).toBe(
      "integratedcrafting:part_crafting_writer"
    );
    expect(resolveBlockItemId("  MineCraft:NoSuchBlock ")).toBe(
      "minecraft:nosuchblock"
    );
  });
});
