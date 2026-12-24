import { localizeDoc, localize } from "lib/i18n/docs";
import type { MarkupSpan } from "lib/i18n/types";

export type NbtGuideOperator = "test" | "matchFirst" | "matchAll";

export interface NbtGuideExample {
  code: string;
  operator: NbtGuideOperator;
  note?: string;
}

export interface NbtGuideExampleLoad {
  code: string;
  operator: NbtGuideOperator;
  selectionName: string;
  nbt: string;
}

export interface NbtGuideSample {
  code: string;
  note?: string;
  examples: NbtGuideExample[];
}

export interface NbtGuideTable {
  headers: [string, string] | [string, string, string, string];
  rows: string[][];
}

export type NbtGuideBullet = MarkupSpan[];

export interface NbtGuideSection {
  id: string;
  heading: string;
  paragraphs?: string[];
  bullets?: NbtGuideBullet[];
  table?: NbtGuideTable;
  tokenTable?: boolean;
  samples?: NbtGuideSample[];
  examples?: NbtGuideExample[];
  nbt?: string;
}

export const NBT_GUIDE_TOKEN_ROWS: readonly {
  tokens: string[];
  meaning: string;
}[] = [
  {
    tokens: ["$name"],
    meaning: localize("docs.nbtTools.tokenRows.0.meaning"),
  },
  {
    tokens: ["> 5", ">= 5", "< 5", "<= 5"],
    meaning: localize("docs.nbtTools.tokenRows.1.meaning"),
  },
  {
    tokens: ['== "Steve"'],
    meaning: localize("docs.nbtTools.tokenRows.2.meaning"),
  },
  {
    tokens: [".length"],
    meaning: localize("docs.nbtTools.tokenRows.3.meaning"),
  },
  {
    tokens: ["[?(…)]"],
    meaning: localize("docs.nbtTools.tokenRows.4.meaning"),
  },
  {
    tokens: ["@"],
    meaning: localize("docs.nbtTools.tokenRows.5.meaning"),
  },
];

export const NBT_GUIDE_SECTIONS: readonly NbtGuideSection[] = [
  {
    id: "what-this-tool-does",
    heading: localize("docs.nbtTools.what-this-tool-does.heading"),
    paragraphs: [localize("docs.nbtTools.what-this-tool-does.paragraphs.0")],
    bullets: [
      localizeDoc("docs.nbtTools.what-this-tool-does.bullets.0"),
      localizeDoc("docs.nbtTools.what-this-tool-does.bullets.1"),
      localizeDoc("docs.nbtTools.what-this-tool-does.bullets.2"),
    ],
  },
  {
    id: "snbt-input",
    heading: localize("docs.nbtTools.snbt-input.heading"),
    paragraphs: [localize("docs.nbtTools.snbt-input.paragraphs.0")],
    bullets: [
      localizeDoc("docs.nbtTools.snbt-input.bullets.0"),
      localizeDoc("docs.nbtTools.snbt-input.bullets.1"),
      localizeDoc("docs.nbtTools.snbt-input.bullets.2"),
      localizeDoc("docs.nbtTools.snbt-input.bullets.3"),
    ],
    samples: [
      {
        code: '{stats:{health:20,name:"Steve"}}',
        note: localize("docs.nbtTools.snbt-input.samples.0.note"),
        examples: [
          {
            code: ".stats.name",
            operator: "test",
            note: localize(
              "docs.nbtTools.snbt-input.samples.0.examples.0.note"
            ),
          },
        ],
      },
      {
        code: "/give @p minecraft:stone{display:{Name:'\"Stone\"'}}",
        note: localize("docs.nbtTools.snbt-input.samples.1.note"),
        examples: [
          {
            code: ".display.Name",
            operator: "test",
            note: localize(
              "docs.nbtTools.snbt-input.samples.1.examples.0.note"
            ),
          },
        ],
      },
    ],
  },
  {
    id: "tree-and-selection",
    heading: localize("docs.nbtTools.tree-and-selection.heading"),
    paragraphs: [
      localize("docs.nbtTools.tree-and-selection.paragraphs.0"),
      localize("docs.nbtTools.tree-and-selection.paragraphs.1"),
    ],
    nbt: '{stats:{health:20,name:"Steve"},Inventory:[{Count:3,id:"minecraft:stone"},{Count:64,id:"minecraft:dirt"}],"my key":"value"}',
    bullets: [
      localizeDoc("docs.nbtTools.tree-and-selection.bullets.0"),
      localizeDoc("docs.nbtTools.tree-and-selection.bullets.1"),
      localizeDoc("docs.nbtTools.tree-and-selection.bullets.2"),
    ],
    examples: [
      {
        code: ".stats.health",
        operator: "test",
        note: localize("docs.nbtTools.tree-and-selection.examples.0.note"),
      },
      {
        code: ".Inventory[0].Count",
        operator: "test",
        note: localize("docs.nbtTools.tree-and-selection.examples.1.note"),
      },
      {
        code: '["my key"]',
        operator: "test",
        note: localize("docs.nbtTools.tree-and-selection.examples.2.note"),
      },
    ],
  },
  {
    id: "path-syntax",
    heading: localize("docs.nbtTools.path-syntax.heading"),
    paragraphs: [localize("docs.nbtTools.path-syntax.paragraphs.0")],
    nbt: '{stats:{health:20,name:"Steve"},Inventory:[{Count:3,id:"minecraft:stone"},{Count:64,id:"minecraft:dirt"}],"my key":"value"}',
    bullets: [
      localizeDoc("docs.nbtTools.path-syntax.bullets.0"),
      localizeDoc("docs.nbtTools.path-syntax.bullets.1"),
      localizeDoc("docs.nbtTools.path-syntax.bullets.2"),
    ],
    table: {
      headers: [
        localize("docs.nbtTools.path-syntax.table.headers.0"),
        localize("docs.nbtTools.path-syntax.table.headers.1"),
      ] as NbtGuideTable["headers"],
      rows: [
        [
          localize("docs.nbtTools.path-syntax.table.rows.0.0"),
          localize("docs.nbtTools.path-syntax.table.rows.0.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.1.0"),
          localize("docs.nbtTools.path-syntax.table.rows.1.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.2.0"),
          localize("docs.nbtTools.path-syntax.table.rows.2.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.3.0"),
          localize("docs.nbtTools.path-syntax.table.rows.3.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.4.0"),
          localize("docs.nbtTools.path-syntax.table.rows.4.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.5.0"),
          localize("docs.nbtTools.path-syntax.table.rows.5.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.6.0"),
          localize("docs.nbtTools.path-syntax.table.rows.6.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.7.0"),
          localize("docs.nbtTools.path-syntax.table.rows.7.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.8.0"),
          localize("docs.nbtTools.path-syntax.table.rows.8.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.9.0"),
          localize("docs.nbtTools.path-syntax.table.rows.9.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.10.0"),
          localize("docs.nbtTools.path-syntax.table.rows.10.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.11.0"),
          localize("docs.nbtTools.path-syntax.table.rows.11.1"),
        ],
        [
          localize("docs.nbtTools.path-syntax.table.rows.12.0"),
          localize("docs.nbtTools.path-syntax.table.rows.12.1"),
        ],
      ],
    },
    examples: [
      {
        code: ".stats.health",
        operator: "test",
      },
      {
        code: ".Inventory[0:2]",
        operator: "test",
      },
      {
        code: ".stats[health,name]",
        operator: "test",
      },
      {
        code: ".Inventory[?(@.Count > 10)]",
        operator: "test",
      },
      {
        code: ".stats.health > 5",
        operator: "test",
      },
    ],
  },
  {
    id: "operators",
    heading: localize("docs.nbtTools.operators.heading"),
    paragraphs: [
      localize("docs.nbtTools.operators.paragraphs.0"),
      localize("docs.nbtTools.operators.paragraphs.1"),
    ],
    nbt: '{stats:{health:20,name:"Steve"},Inventory:[{Count:3,id:"minecraft:stone"},{Count:64,id:"minecraft:dirt"}],"my key":"value"}',
    table: {
      headers: [
        localize("docs.nbtTools.operators.table.headers.0"),
        localize("docs.nbtTools.operators.table.headers.1"),
        localize("docs.nbtTools.operators.table.headers.2"),
        localize("docs.nbtTools.operators.table.headers.3"),
      ] as NbtGuideTable["headers"],
      rows: [
        [
          localize("docs.nbtTools.operators.table.rows.0.0"),
          localize("docs.nbtTools.operators.table.rows.0.1"),
          localize("docs.nbtTools.operators.table.rows.0.2"),
          localize("docs.nbtTools.operators.table.rows.0.3"),
        ],
        [
          localize("docs.nbtTools.operators.table.rows.1.0"),
          localize("docs.nbtTools.operators.table.rows.1.1"),
          localize("docs.nbtTools.operators.table.rows.1.2"),
          localize("docs.nbtTools.operators.table.rows.1.3"),
        ],
        [
          localize("docs.nbtTools.operators.table.rows.2.0"),
          localize("docs.nbtTools.operators.table.rows.2.1"),
          localize("docs.nbtTools.operators.table.rows.2.2"),
          localize("docs.nbtTools.operators.table.rows.2.3"),
        ],
      ],
    },
    examples: [
      {
        code: ".stats.health > 5",
        operator: "test",
        note: localize("docs.nbtTools.operators.examples.0.note"),
      },
      {
        code: ".stats.health",
        operator: "matchFirst",
        note: localize("docs.nbtTools.operators.examples.1.note"),
      },
      {
        code: ".stats[health,name]",
        operator: "matchAll",
        note: localize("docs.nbtTools.operators.examples.2.note"),
      },
    ],
  },
  {
    id: "logic-templates",
    heading: localize("docs.nbtTools.logic-templates.heading"),
    paragraphs: [localize("docs.nbtTools.logic-templates.paragraphs.0")],
    nbt: '{stats:{health:20,name:"Steve"},Inventory:[{Count:3,id:"minecraft:stone"},{Count:64,id:"minecraft:dirt"}],"my key":"value"}',
    bullets: [
      localizeDoc("docs.nbtTools.logic-templates.bullets.0"),
      localizeDoc("docs.nbtTools.logic-templates.bullets.1"),
    ],
    tokenTable: true,
    examples: [
      {
        code: ".stats.health > 5",
        operator: "test",
      },
      {
        code: '.stats.health == "full"',
        operator: "test",
      },
      {
        code: ".stats.health.length",
        operator: "test",
      },
    ],
  },
  {
    id: "outputs-and-sharing",
    heading: localize("docs.nbtTools.outputs-and-sharing.heading"),
    bullets: [
      localizeDoc("docs.nbtTools.outputs-and-sharing.bullets.0"),
      localizeDoc("docs.nbtTools.outputs-and-sharing.bullets.1"),
      localizeDoc("docs.nbtTools.outputs-and-sharing.bullets.2"),
    ],
  },
];
