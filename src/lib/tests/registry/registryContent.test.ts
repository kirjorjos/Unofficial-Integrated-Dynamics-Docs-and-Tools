import { deflateRawSync } from "node:zlib";
import {
  getBuiltinRecipeHandlers,
  getRecipeHandlerForBlock,
} from "lib/registry/recipeHandlers";
import {
  acquireRegistryAsset,
  configureRegistryBaseUrl,
  getUploadedRecipeHandlers,
  getUploadedRegistryField,
  getUploadedRegistryTooltip,
  missingRegistryUrl,
  refreshUploadedRegistryLocale,
  registryAssetCache,
  registryError,
  registryPublicUrl,
  registrySource,
  resetRegistryContent,
  selectRegistryMemberName,
  uploadRegistryZip,
} from "lib/registry/registryContent";

interface Entry {
  name: string;
  data: string;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const buildZip = (entries: Entry[]): File => {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const raw = Buffer.from(entry.data, "utf8");
    const compressed = deflateRawSync(raw);
    const crc = crc32(raw);
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(8, 8);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    chunks.push(local, name, compressed);
    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(8, 10);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compressed.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, name);
    offset += local.length + name.length + compressed.length;
  }
  const cdBuffer = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  const merged = Buffer.concat([...chunks, cdBuffer, eocd]);
  const copy = new Uint8Array(merged.length);
  copy.set(merged);
  return new File([copy.buffer], "test.zip", { type: "application/zip" });
};

const recipeHandlerFixture = {
  "commoncapabilities:crafting_table": {
    blocks: ["minecraft:crafting_table"],
    recipes: [
      {
        id: 0,
        inputs: {
          items: [{ id: "minecraft:oak_planks", count: 1 }],
          fluids: [],
          energies: [],
        },
        outputs: {
          items: [{ id: "minecraft:oak_planks", count: 4 }],
          fluids: [],
          energies: [],
        },
        inputReuseable: { items: [], fluids: [], energies: [] },
      },
    ],
  },
};

const registryDocument = (name: string) =>
  JSON.stringify({
    metadata: { schemaVersion: "2" },
    items: {
      minecraft: {
        apple: { name, modName: "Minecraft", translated: true },
        hidden: {
          name: "Hidden",
          modName: "Minecraft",
          translated: false,
          tooltip: ["ignored"],
        },
        empty: { name: "", modName: "" },
        tooltip: { name: "Tooltip", tooltip: ["First", 2, "Second"] },
        noTooltip: { name: "NoTooltip", tooltip: [] },
      },
    },
    blocks: {},
    fluids: {},
    entities: {},
  });

const uploadFixture = async () => {
  const zip = buildZip([
    {
      name: "mapping.json",
      data: JSON.stringify({
        schemaVersion: 2,
        items: {
          "minecraft:apple": {
            icon: "icons/items/minecraft/apple.png",
            textures: [],
          },
          "demo:no_icon": { textures: [] },
        },
        fluids: {
          "minecraft:water": {
            tint: "#3F76E4",
            textures: ["textures/water_still.png"],
          },
          "demo:still": {
            textures: ["textures/flow.png", "textures/liquid_still_v2.png"],
          },
          "demo:contains_still": {
            textures: ["textures/still_milk.png"],
          },
          "demo:plain": { textures: ["textures/plain.png"] },
        },
      }),
    },
    { name: "registry.json", data: registryDocument("Apple") },
    { name: "registry-fr_FR.json", data: registryDocument("Pomme") },
    { name: "icons/items/minecraft/apple.png", data: "apple-icon" },
    { name: "textures/water_still.png", data: "water-still" },
    { name: "textures/flow.png", data: "flow" },
    { name: "textures/liquid_still_v2.png", data: "liquid-still" },
    { name: "textures/still_milk.png", data: "milk" },
    { name: "textures/plain.png", data: "plain" },
  ]);
  await uploadRegistryZip(zip, "fr_FR");
};

describe("selectRegistryMemberName", () => {
  it("testPrefersLocaleMemberThenFallsBackToRegistryJson", () => {
    expect(
      selectRegistryMemberName(
        ["mapping.json", "registry.json", "registry-fr_FR.json"],
        "fr_FR"
      )
    ).toBe("registry-fr_FR.json");
    expect(
      selectRegistryMemberName(
        ["mapping.json", "registry.json", "registry-fr_FR.json"],
        "de_DE"
      )
    ).toBe("registry.json");
    expect(selectRegistryMemberName(["mapping.json"], "fr_FR")).toBeNull();
  });
});

describe("registry URLs", () => {
  afterEach(() => {
    configureRegistryBaseUrl("/");
  });

  it("testBuildsPublicAndMissingUrlsFromConfiguredBase", () => {
    configureRegistryBaseUrl("/docs/");
    expect(registryPublicUrl("icons/a.png")).toBe("/docs/registry/icons/a.png");
    expect(missingRegistryUrl()).toBe("/docs/registry/missing.png");
    configureRegistryBaseUrl("/docs");
    expect(registryPublicUrl("icons/a.png")).toBe("/docs/registry/icons/a.png");
    configureRegistryBaseUrl("");
    expect(missingRegistryUrl()).toBe("/registry/missing.png");
  });
});

describe("uploadRegistryZip", () => {
  afterEach(() => {
    resetRegistryContent();
    configureRegistryBaseUrl("/");
    jest.restoreAllMocks();
  });

  it("testUploadsZipAndReadsLocaleMemberWithFallback", async () => {
    const zip = buildZip([
      {
        name: "mapping.json",
        data: JSON.stringify({ schemaVersion: 2, items: {}, fluids: {} }),
      },
      { name: "registry.json", data: registryDocument("Apple") },
      { name: "registry-fr_FR.json", data: registryDocument("Pomme") },
    ]);
    await uploadRegistryZip(zip, "fr_FR");
    expect(registrySource.value.kind).toBe("uploaded");
    expect(registrySource.value.fileName).toBe("test.zip");
    expect(getUploadedRegistryField("item", "minecraft:apple", "name")).toBe(
      "Pomme"
    );

    await refreshUploadedRegistryLocale("de_DE");
    expect(getUploadedRegistryField("item", "minecraft:apple", "name")).toBe(
      "Apple"
    );
  });

  it("testRejectsNonZipAndMalformedMappingWithoutChangingSource", async () => {
    await expect(
      uploadRegistryZip(new File([], "registry.json"), "en_US")
    ).rejects.toThrow(/Only RegistryExtractor \.zip/);
    expect(registrySource.value.kind).toBe("builtin");

    const badZip = buildZip([
      {
        name: "mapping.json",
        data: JSON.stringify({ schemaVersion: 1, items: {}, fluids: {} }),
      },
      { name: "registry.json", data: registryDocument("Apple") },
    ]);
    await expect(uploadRegistryZip(badZip, "en_US")).rejects.toThrow(
      /schemaVersion must be 2/
    );
    expect(registrySource.value.kind).toBe("builtin");
  });

  it("testRejectsZipWithoutMapping", async () => {
    await expect(
      uploadRegistryZip(buildZip([{ name: "registry.json", data: "{}" }]))
    ).rejects.toThrow(/no mapping\.json/);
  });

  it("testRejectsInvalidMappingJsonAndAbsentEntries", async () => {
    await expect(
      uploadRegistryZip(
        buildZip([
          { name: "mapping.json", data: "not json" },
          { name: "registry.json", data: registryDocument("Apple") },
        ])
      )
    ).rejects.toThrow(/invalid mapping\.json/);

    await expect(
      uploadRegistryZip(
        buildZip([
          {
            name: "mapping.json",
            data: JSON.stringify({
              schemaVersion: 2,
              items: {
                "minecraft:apple": { icon: "icons/missing.png", textures: [] },
              },
              fluids: {},
            }),
          },
          { name: "registry.json", data: registryDocument("Apple") },
        ])
      )
    ).rejects.toThrow(/absent zip entries/);
  });

  it("testRejectsZipWithoutRegistryDocument", async () => {
    await expect(
      uploadRegistryZip(
        buildZip([
          {
            name: "mapping.json",
            data: JSON.stringify({ schemaVersion: 2, items: {}, fluids: {} }),
          },
        ])
      )
    ).rejects.toThrow(/no registry\.json/);
  });

  it("testRejectsMalformedRegistryDocuments", async () => {
    const mapping = {
      name: "mapping.json",
      data: JSON.stringify({ schemaVersion: 2, items: {}, fluids: {} }),
    };
    await expect(
      uploadRegistryZip(
        buildZip([mapping, { name: "registry.json", data: "{" }])
      )
    ).rejects.toThrow(/registry\.json is not valid JSON/);
    await expect(
      uploadRegistryZip(
        buildZip([mapping, { name: "registry.json", data: "[]" }])
      )
    ).rejects.toThrow(/registry\.json must be a JSON object/);
    await expect(
      uploadRegistryZip(
        buildZip([mapping, { name: "registry.json", data: "{}" }])
      )
    ).rejects.toThrow(/missing the metadata root/);
  });

  it("testRefreshLocaleSkipsWithoutUploadOrMatchingMember", async () => {
    await expect(
      refreshUploadedRegistryLocale("fr_FR")
    ).resolves.toBeUndefined();
    await uploadFixture();
    expect(getUploadedRegistryField("item", "minecraft:apple", "name")).toBe(
      "Pomme"
    );
    await refreshUploadedRegistryLocale("de_DE");
    expect(getUploadedRegistryField("item", "minecraft:apple", "name")).toBe(
      "Apple"
    );
  });

  it("testRefreshLocaleRecordsParseErrors", async () => {
    const zip = buildZip([
      {
        name: "mapping.json",
        data: JSON.stringify({ schemaVersion: 2, items: {}, fluids: {} }),
      },
      { name: "registry.json", data: registryDocument("Apple") },
      {
        name: "registry-fr_FR.json",
        data: JSON.stringify({ metadata: {}, items: {} }),
      },
    ]);
    await uploadRegistryZip(zip, "en_US");
    await refreshUploadedRegistryLocale("fr_FR");
    expect(registryError.value).toMatch(/missing the blocks root/);
  });

  it("testReadsUploadedFieldsAndTooltips", async () => {
    await uploadFixture();
    expect(getUploadedRegistryField("item", "minecraft:apple", "modName")).toBe(
      "Minecraft"
    );
    expect(getUploadedRegistryField("item", "apple", "name")).toBe("Pomme");
    expect(
      getUploadedRegistryField("item", "minecraft:hidden", "name")
    ).toBeUndefined();
    expect(
      getUploadedRegistryField("item", "minecraft:empty", "name")
    ).toBeUndefined();
    expect(
      getUploadedRegistryField("item", "minecraft:missing", "name")
    ).toBeUndefined();
    expect(getUploadedRegistryField("item", "minecraft:apple", "name")).toBe(
      "Pomme"
    );
    expect(getUploadedRegistryTooltip("item", "minecraft:tooltip")).toEqual([
      "First",
      "Second",
    ]);
    expect(
      getUploadedRegistryTooltip("item", "minecraft:noTooltip")
    ).toBeUndefined();
    expect(
      getUploadedRegistryTooltip("item", "minecraft:hidden")
    ).toBeUndefined();
    expect(
      getUploadedRegistryTooltip("item", "minecraft:missing")
    ).toBeUndefined();
    expect(
      getUploadedRegistryTooltip("fluid", "minecraft:water")
    ).toBeUndefined();
    const missingNamespaceDoc = buildZip([
      {
        name: "mapping.json",
        data: JSON.stringify({ schemaVersion: 2, items: {}, fluids: {} }),
      },
      {
        name: "registry.json",
        data: JSON.stringify({
          metadata: {},
          items: { minecraft: "not-an-object" },
          blocks: {},
          fluids: {},
          entities: {},
        }),
      },
    ]);
    await uploadRegistryZip(missingNamespaceDoc, "en_US");
    expect(
      getUploadedRegistryField("item", "minecraft:apple", "name")
    ).toBeUndefined();
  });

  it("testResetReturnsToBuiltinAndClearsOverrides", async () => {
    const zip = buildZip([
      {
        name: "mapping.json",
        data: JSON.stringify({ schemaVersion: 2, items: {}, fluids: {} }),
      },
      { name: "registry.json", data: registryDocument("Apple") },
      { name: "registry-fr_FR.json", data: registryDocument("Pomme") },
    ]);
    await uploadRegistryZip(zip, "fr_FR");
    resetRegistryContent();
    expect(registrySource.value.kind).toBe("builtin");
    expect(
      getUploadedRegistryField("item", "minecraft:apple", "name")
    ).toBeUndefined();
  });

  it("testUploadsV3RecipeHandlersAndResetsThem", async () => {
    const zip = buildZip([
      {
        name: "mapping.json",
        data: JSON.stringify({ schemaVersion: 2, items: {}, fluids: {} }),
      },
      {
        name: "registry.json",
        data: JSON.stringify({
          metadata: { schemaVersion: "3" },
          items: {},
          blocks: {},
          fluids: {},
          entities: {},
          recipeHandlers: recipeHandlerFixture,
        }),
      },
    ]);
    await uploadRegistryZip(zip, "en_US");
    expect(getUploadedRecipeHandlers()).toEqual(recipeHandlerFixture);
    expect(getRecipeHandlerForBlock("minecraft:crafting_table")).toEqual(
      recipeHandlerFixture["commoncapabilities:crafting_table"]
    );
    resetRegistryContent();
    expect(getUploadedRecipeHandlers()).toBeNull();
    expect(getRecipeHandlerForBlock("minecraft:crafting_table")).toEqual(
      getBuiltinRecipeHandlers()["minecraft:crafting"]
    );
  });

  it("testRejectsMalformedOrMissingV3RecipeHandlers", async () => {
    const mapping = {
      name: "mapping.json",
      data: JSON.stringify({ schemaVersion: 2, items: {}, fluids: {} }),
    };
    await expect(
      uploadRegistryZip(
        buildZip([
          mapping,
          {
            name: "registry.json",
            data: JSON.stringify({
              metadata: { schemaVersion: "3" },
              items: {},
              blocks: {},
              fluids: {},
              entities: {},
            }),
          },
        ])
      )
    ).rejects.toThrow(/missing the recipeHandlers root/);
    await expect(
      uploadRegistryZip(
        buildZip([
          mapping,
          {
            name: "registry.json",
            data: JSON.stringify({
              metadata: { schemaVersion: "3" },
              items: {},
              blocks: {},
              fluids: {},
              entities: {},
              recipeHandlers: { "bad id": { blocks: [], recipes: [] } },
            }),
          },
        ])
      )
    ).rejects.toThrow(/invalid recipeHandlers/);
  });
});

describe("acquireRegistryAsset", () => {
  const originalFetch = globalThis.fetch;
  let createSpy: jest.SpyInstance;
  let revokeSpy: jest.SpyInstance;
  let nextUrl = 0;

  beforeEach(() => {
    nextUrl = 0;
    createSpy = jest
      .spyOn(URL, "createObjectURL")
      .mockImplementation(() => `blob:test-${++nextUrl}`);
    revokeSpy = jest.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
  });

  afterEach(() => {
    resetRegistryContent();
    configureRegistryBaseUrl("/");
    createSpy.mockRestore();
    revokeSpy.mockRestore();
    globalThis.fetch = originalFetch;
    jest.restoreAllMocks();
  });

  it("testBuiltinItemsReturnStaticUrlsAndMissingFallbacks", async () => {
    configureRegistryBaseUrl("/base/");
    const item = await acquireRegistryAsset("item", " Minecraft:Apple ");
    expect(item.url).toBe("/base/registry/icons/items/minecraft/apple.png");
    expect(item.tint).toBeNull();
    item.release();

    const block = await acquireRegistryAsset("block", "minecraft:stone");
    expect(block.url).toBe("/base/registry/icons/items/minecraft/stone.png");

    const missing = await acquireRegistryAsset("item", "demo:missing");
    expect(missing.url).toBe("/base/registry/missing.png");

    const noIcon = await acquireRegistryAsset("item", "minecraft:air");
    expect(noIcon.url).toBe("/base/registry/missing.png");
  });

  it("testBuiltinFluidWithoutTintIsStaticAndTintedFetches", async () => {
    const noTintBefore = await acquireRegistryAsset("fluid", "missing");
    expect(noTintBefore.url).toBe("/registry/missing.png");

    await uploadFixture();
    const plain = await acquireRegistryAsset("fluid", "demo:plain");
    expect(plain.url).toBe("blob:test-1");
    plain.release();

    resetRegistryContent();
    const fetchMock = jest.fn(async () => ({
      ok: true,
      blob: async () => new Blob(["water"]),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    const water = await acquireRegistryAsset("fluid", "minecraft:water");
    expect(fetchMock).toHaveBeenCalledWith(
      "/registry/textures/minecraft/block/water_still.png"
    );
    expect(water.url).toBe("blob:test-2");
    expect(water.tint).toBe("#3F76E4");
    water.release();
  });

  it("testBuiltinFluidFetchFailureFallsBackToMissing", async () => {
    globalThis.fetch = jest.fn(async () => ({
      ok: false,
      blob: async () => new Blob([]),
    })) as unknown as typeof fetch;
    const water = await acquireRegistryAsset("fluid", "minecraft:water");
    expect(water.url).toBe("/registry/missing.png");
  });

  it("testUploadedAssetsUseZipEntriesAndStillTextureSelection", async () => {
    await uploadFixture();
    const apple = await acquireRegistryAsset("item", "minecraft:apple");
    expect(apple.url).toBe("blob:test-1");
    apple.release();

    const block = await acquireRegistryAsset("block", "minecraft:apple");
    expect(block.url).toBe("blob:test-1");
    block.release();

    const noIcon = await acquireRegistryAsset("item", "demo:no_icon");
    expect(noIcon.url).toBe("/registry/missing.png");

    const tinted = await acquireRegistryAsset("fluid", "minecraft:water");
    expect(tinted.url).toBe("blob:test-2");
    expect(tinted.tint).toBe("#3F76E4");
    tinted.release();

    const stillSuffix = await acquireRegistryAsset("fluid", "demo:still");
    expect(stillSuffix.url).toBe("blob:test-3");
    stillSuffix.release();

    const containsStill = await acquireRegistryAsset(
      "fluid",
      "demo:contains_still"
    );
    expect(containsStill.url).toBe("blob:test-4");
    containsStill.release();

    await uploadRegistryZip(
      buildZip([
        {
          name: "mapping.json",
          data: JSON.stringify({
            schemaVersion: 2,
            items: {},
            fluids: { "demo:missing_texture": { textures: [] } },
          }),
        },
        { name: "registry.json", data: registryDocument("Apple") },
      ]),
      "en_US"
    );
    const noTexture = await acquireRegistryAsset(
      "fluid",
      "demo:missing_texture"
    );
    expect(noTexture.url).toBe("/registry/missing.png");
    const missingFluid = await acquireRegistryAsset("fluid", "demo:unknown");
    expect(missingFluid.url).toBe("/registry/missing.png");
  });

  it("testUploadedFluidWithoutTintLoadsBlobDirectly", async () => {
    await uploadRegistryZip(
      buildZip([
        {
          name: "mapping.json",
          data: JSON.stringify({
            schemaVersion: 2,
            items: {},
            fluids: {
              "demo:plain": { textures: ["textures/plain.png"] },
            },
          }),
        },
        { name: "registry.json", data: registryDocument("Apple") },
        { name: "textures/plain.png", data: "plain" },
      ]),
      "en_US"
    );
    const plain = await acquireRegistryAsset("fluid", "demo:plain");
    expect(plain.url).toBe("blob:test-1");
    expect(plain.tint).toBeNull();
    plain.release();
  });

  it("testBuiltinFluidStillTextureVariants", async () => {
    const strings = [
      "minecraft:lava",
      "minecraft:water",
      "integrateddynamics:liquid_chorus",
      "integrateddynamics:menril_resin",
    ];
    const fetchMock = jest.fn(async () => ({
      ok: true,
      blob: async () => new Blob(["fluid"]),
    }));
    globalThis.fetch = fetchMock as unknown as typeof fetch;
    for (const id of strings) {
      const lease = await acquireRegistryAsset("fluid", id);
      expect(lease.url).toMatch(/^blob:/);
      expect(lease.tint).not.toBeNull();
      lease.release();
    }
    expect(fetchMock).toHaveBeenCalled();
    registryAssetCache.reset();
  });
});
