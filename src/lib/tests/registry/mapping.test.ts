import {
  isSafeMemberPath,
  referencedMappingPaths,
  RegistryMappingError,
  validateMapping,
} from "lib/registry/mapping";

describe("validateMapping", () => {
  it("testAcceptsSchemaV2Objects", () => {
    const mapping = validateMapping({
      schemaVersion: 2,
      items: {
        "minecraft:apple": {
          icon: "icons/items/minecraft/apple.png",
          textures: ["textures/minecraft/item/apple.png"],
        },
        "minecraft:air": { textures: [] },
      },
      fluids: {
        "minecraft:water": {
          tint: "#3F76E4",
          textures: [
            "textures/minecraft/block/water_still.png",
            "textures/minecraft/block/water_still.png",
          ],
        },
      },
    });
    expect(mapping.items["minecraft:apple"]?.icon).toBe(
      "icons/items/minecraft/apple.png"
    );
    expect(mapping.items["minecraft:air"]?.icon).toBeUndefined();
    expect(mapping.fluids["minecraft:water"]?.tint).toBe("#3F76E4");
    expect(mapping.fluids["minecraft:water"]?.textures).toEqual([
      "textures/minecraft/block/water_still.png",
    ]);
  });

  it("testRejectsUnknownSchemaVersion", () => {
    expect(() =>
      validateMapping({ schemaVersion: 1, items: {}, fluids: {} })
    ).toThrow(RegistryMappingError);
    expect(() =>
      validateMapping({ schemaVersion: "2", items: {}, fluids: {} })
    ).toThrow(/schemaVersion must be 2/);
  });

  it("testRejectsV1ArrayEntries", () => {
    expect(() =>
      validateMapping({
        schemaVersion: 2,
        items: { "minecraft:apple": ["textures/apple.png"] },
        fluids: {},
      })
    ).toThrow(/must be an object/);
  });

  it("testRejectsInvalidTintAndUnsafePaths", () => {
    expect(() =>
      validateMapping({
        schemaVersion: 2,
        items: {},
        fluids: { "minecraft:water": { tint: "blue", textures: [] } },
      })
    ).toThrow(/#RRGGBB/);
    expect(() =>
      validateMapping({
        schemaVersion: 2,
        items: { "minecraft:apple": { textures: ["../escape.png"] } },
        fluids: {},
      })
    ).toThrow(/invalid path/);
  });

  it("testRejectsMalformedMappingStructure", () => {
    expect(() => validateMapping(null)).toThrow(/must be a JSON object/);
    expect(() => validateMapping([])).toThrow(/must be a JSON object/);
    expect(() =>
      validateMapping({ schemaVersion: 2, items: [], fluids: {} })
    ).toThrow(/items must be an object/);
    expect(() =>
      validateMapping({ schemaVersion: 2, items: {}, fluids: [] })
    ).toThrow(/fluids must be an object/);
    expect(() =>
      validateMapping({
        schemaVersion: 2,
        items: { "minecraft:apple": "bad" },
        fluids: {},
      })
    ).toThrow(/items\.minecraft:apple must be an object/);
    expect(() =>
      validateMapping({
        schemaVersion: 2,
        items: { "minecraft:apple": { icon: "/abs.png", textures: [] } },
        fluids: {},
      })
    ).toThrow(/icon is not a safe zip path/);
    expect(() =>
      validateMapping({
        schemaVersion: 2,
        items: { "minecraft:apple": { textures: "bad" } },
        fluids: {},
      })
    ).toThrow(/textures must be an array/);
    expect(() =>
      validateMapping({
        schemaVersion: 2,
        items: {},
        fluids: { "minecraft:water": "bad" },
      })
    ).toThrow(/fluids\.minecraft:water must be an object/);
  });
});

describe("referencedMappingPaths", () => {
  it("testListsUniqueSortedPaths", () => {
    expect(
      referencedMappingPaths(
        validateMapping({
          schemaVersion: 2,
          items: {
            "minecraft:apple": {
              icon: "icons/items/minecraft/apple.png",
              textures: ["textures/minecraft/item/apple.png"],
            },
          },
          fluids: {
            "minecraft:water": {
              tint: "#3F76E4",
              textures: ["textures/minecraft/block/water_still.png"],
            },
          },
        })
      )
    ).toEqual([
      "icons/items/minecraft/apple.png",
      "textures/minecraft/block/water_still.png",
      "textures/minecraft/item/apple.png",
    ]);
  });

  it("testRejectsUnsafeMemberPath", () => {
    expect(isSafeMemberPath("icons/items/minecraft/apple.png")).toBe(true);
    expect(isSafeMemberPath("/absolute.png")).toBe(false);
    expect(isSafeMemberPath("a/../b.png")).toBe(false);
    expect(isSafeMemberPath("a\\b.png")).toBe(false);
    expect(isSafeMemberPath("")).toBe(false);
    expect(isSafeMemberPath("C:drive.png")).toBe(false);
    expect(isSafeMemberPath("a//b.png")).toBe(false);
    expect(isSafeMemberPath("./a.png")).toBe(false);
    expect(isSafeMemberPath("a\0b.png")).toBe(false);
  });
});
