import { getAspectStrings } from "lib/i18n/aspects";
import { localize as localizeDoc } from "lib/i18n/docs";
import { localize } from "lib/i18n/messages";
import { getOperatorStrings } from "lib/i18n/operators";
import {
  localizeRegistryName,
  localizeRegistryTooltip,
} from "lib/i18n/registry";
import { configureRuntime, setRuntimeLocale } from "lib/i18n/runtime";
import { Block } from "lib/IntegratedDynamicsClasses/Block";
import { Entity } from "lib/IntegratedDynamicsClasses/Entity";
import { Fluid } from "lib/IntegratedDynamicsClasses/Fluid";
import { Properties } from "lib/IntegratedDynamicsClasses/Properties";
import { iArrayEager } from "lib/IntegratedDynamicsClasses/typeWrappers/iArrayEager";
import { iString } from "lib/IntegratedDynamicsClasses/typeWrappers/iString";

const englishTree = {
  message: { demo: { greeting: "Hello %s" } },
  docs: {
    nbtTools: { "what-this-tool-does": { heading: "Hello <b>doc</b>" } },
  },
  operator: {
    integrateddynamics: {
      arithmetic: {
        addition: {
          displayName: "Addition",
          tooltipInfo: null,
          nicknames: { order: ["add"], entries: { add: "add" } },
          stringDisplayNames: {
            order: ["addition"],
            entries: { addition: "addition" },
          },
          signatureNames: { order: ["Augend"], entries: { Augend: "Augend" } },
        },
      },
      categories: {
        arithmetic: { name: "Arithmetic", basename: "Arithmetic %s" },
      },
    },
  },
  aspect: {
    inventory: {
      COUNT: {
        displayName: "Count",
        fullDisplayName: "Count",
        tooltipInfo: null,
        nicknames: { order: ["count"], entries: { count: "count" } },
        settings: { range: { displayName: "Range" } },
      },
    },
  },
  registry: {
    item: {
      minecraft: {
        stone: {
          name: "Stone",
          tooltip: { order: ["0"], entries: { "0": "Stone" } },
        },
      },
    },
    block: {
      minecraft: {
        stone: {
          tooltip: { order: ["0"], entries: { "0": "Block" } },
        },
      },
    },
    fluid: {
      minecraft: {
        water: {
          tooltip: { order: ["0"], entries: { "0": "Fluid" } },
        },
      },
    },
    entity: {
      minecraft: {
        pig: {
          tooltip: { order: ["0"], entries: { "0": "Entity" } },
        },
      },
    },
  },
};

const germanTree = {
  message: { demo: { greeting: "Hallo %s" } },
  docs: {
    nbtTools: { "what-this-tool-does": { heading: "Hallo <b>Doku</b>" } },
  },
  operator: {
    integrateddynamics: {
      arithmetic: {
        addition: {
          displayName: "Addition",
          tooltipInfo: null,
          nicknames: { order: ["add"], entries: { add: "add" } },
          stringDisplayNames: {
            order: ["addition"],
            entries: { addition: "addition" },
          },
          signatureNames: { order: ["Augend"], entries: { Augend: "Augend" } },
        },
      },
      categories: {
        arithmetic: { name: "Arithmetik", basename: "Arithmetik %s" },
      },
    },
  },
  aspect: {
    inventory: {
      COUNT: {
        displayName: "Anzahl",
        fullDisplayName: "Anzahl",
        tooltipInfo: null,
        nicknames: { order: ["count"], entries: { count: "count" } },
        settings: { range: { displayName: "Bereich" } },
      },
    },
  },
  registry: {
    item: {
      minecraft: { stone: { name: "Stein" } },
    },
    block: {
      minecraft: {
        stone: {
          tooltip: { order: ["0"], entries: { "0": "Blockzeile" } },
        },
      },
    },
    fluid: {
      minecraft: {
        water: {
          tooltip: { order: ["0"], entries: { "0": "Fluidzeile" } },
        },
      },
    },
    entity: {
      minecraft: {
        pig: {
          tooltip: { order: ["0"], entries: { "0": "Entityzeile" } },
        },
      },
    },
  },
};

describe("LocaleRuntime", () => {
  it("testSwitchesMessagesDocsOperatorsAspectsAndRegistryTogether", () => {
    configureRuntime({ en_US: englishTree, de_DE: germanTree }, "en_US", {
      de_DE: "en_US",
    });

    expect(localize("message.demo.greeting", "world")).toBe("Hello world");
    setRuntimeLocale("de_DE");
    expect(localize("message.demo.greeting", "world")).toBe("Hallo world");
    expect(localizeDoc("docs.nbtTools.what-this-tool-does.heading")).toBe(
      "Hallo Doku"
    );

    const operator = getOperatorStrings("arithmetic", "addition");
    expect(operator.displayName).toBe("Addition");
    expect(operator.fullDisplayName).toBe("Arithmetik Addition");

    const aspect = getAspectStrings("inventory", "COUNT");
    expect(aspect.displayName).toBe("Anzahl");
    expect(aspect.settings["range"]?.displayName).toBe("Bereich");

    expect(localizeRegistryName("item", "minecraft:stone", "Stone")).toBe(
      "Stein"
    );
  });

  it("testUsesTheConfiguredFallbackForMissingKeys", () => {
    configureRuntime({ en_US: englishTree, de_DE: germanTree }, "en_US", {
      de_DE: "en_US",
    });
    setRuntimeLocale("de_DE");

    expect(
      localizeRegistryTooltip("item", "minecraft:stone", ["Stone"])
    ).toEqual(["Stone"]);
  });

  it("testLocalizesTooltipsForBlocksFluidsAndEntities", () => {
    configureRuntime({ en_US: englishTree, de_DE: germanTree }, "en_US", {
      de_DE: "en_US",
    });
    setRuntimeLocale("de_DE");

    const props = (id: string, lines: string[]) =>
      new Properties({
        id: new iString(id),
        tooltip: new iArrayEager(lines.map((line) => new iString(line))),
      });
    const lines = (value: ReturnType<Block["getTooltip"]>) =>
      value.valueOf().map((line) => line.valueOf());

    expect(
      lines(new Block(props("minecraft:stone", ["Block"])).getTooltip())
    ).toEqual(["Blockzeile"]);
    expect(
      lines(new Fluid(props("minecraft:water", ["Fluid"])).getTooltip())
    ).toEqual(["Fluidzeile"]);
    expect(
      lines(new Entity(props("minecraft:pig", ["Entity"])).getTooltip())
    ).toEqual(["Entityzeile"]);

    const untranslated = new Block(
      new Properties({ id: new iString("minecraft:dirt") })
    );

    expect(lines(untranslated.getTooltip())).toEqual([]);
  });
});
