import { localizeDoc, localize } from "lib/i18n/docs";
import { detectInputFormat } from "lib/transformers/detectFormat";

export type DocEmphasis = "required" | "optional";

export interface DocSpan {
  text: string;
  emphasis?: DocEmphasis;
  code?: boolean;
}

export const docText = (spans: DocSpan[]): string =>
  spans.map((span) => span.text).join("");

export type DocText = DocSpan[];

export interface DocSyntaxLine {
  spans: DocSpan[];
  note?: DocText;
}

export type InputDocOutputFormat = "visual" | "snbt";

export interface InputDocExample {
  kind: "concrete" | "structural";
  text: string;
  caption?: DocText;
  output?: InputDocOutputFormat;
}

export interface DocLegendEntry {
  emphasis: DocEmphasis | "plain";
  label: DocText;
  description: DocText;
  color?: string;
}

export interface DocLink {
  label: DocText;
  href: string;
}

export interface InputDocSection {
  heading: DocText;
  summary?: DocText;
  bullets?: DocText[];
  legend?: DocLegendEntry[];
  syntax?: DocSyntaxLine[];
  examples?: InputDocExample[];
  links?: DocLink[];
}

export type InputDocTabId =
  | "overview"
  | "expanded"
  | "codeline"
  | "condensed"
  | "ml"
  | "snbt"
  | "visual";

export interface InputDocTab {
  id: InputDocTabId;
  label: string;
  sections: InputDocSection[];
}

export const INPUT_DOC_FORMAT_TAB_IDS = [
  "expanded",
  "codeline",
  "condensed",
] as const;

export type InputDocFormatTabId = (typeof INPUT_DOC_FORMAT_TAB_IDS)[number];

export const inputDocExampleInput = (example: InputDocExample): string => {
  if (!example.caption) return example.text;
  const commentPrefix = detectInputFormat(example.text) === "ml" ? "#" : "--";
  return `${commentPrefix} ${docText(example.caption)}\n${example.text}`;
};

const overviewSections: InputDocSection[] = [
  {
    heading: localizeDoc(
      "docs.transformers.overview.what-these-docs-cover.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.overview.what-these-docs-cover.summary"
    ),
  },
  {
    heading: localizeDoc(
      "docs.transformers.overview.shared-vs-unique-syntax.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.overview.shared-vs-unique-syntax.summary"
    ),
  },
  {
    heading: localizeDoc(
      "docs.transformers.overview.names-and-references.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.overview.names-and-references.summary"
    ),
    bullets: [
      localizeDoc("docs.transformers.overview.names-and-references.bullets.0"),
      localizeDoc("docs.transformers.overview.names-and-references.bullets.1"),
      localizeDoc("docs.transformers.overview.names-and-references.bullets.2"),
      localizeDoc("docs.transformers.overview.names-and-references.bullets.3"),
      localizeDoc("docs.transformers.overview.names-and-references.bullets.4"),
    ],
  },
  {
    heading: localizeDoc("docs.transformers.overview.delay.heading"),
    summary: localizeDoc("docs.transformers.overview.delay.summary"),
    bullets: [
      localizeDoc("docs.transformers.overview.delay.bullets.0"),
      localizeDoc("docs.transformers.overview.delay.bullets.1"),
    ],
    syntax: [
      {
        spans: localizeDoc("docs.transformers.overview.delay.syntax.0.spans"),
        note: localizeDoc("docs.transformers.overview.delay.syntax.0.note"),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.overview.rotate-names.heading"),
    summary: localizeDoc("docs.transformers.overview.rotate-names.summary"),
    bullets: [
      localizeDoc("docs.transformers.overview.rotate-names.bullets.0"),
      localizeDoc("docs.transformers.overview.rotate-names.bullets.1"),
      localizeDoc("docs.transformers.overview.rotate-names.bullets.2"),
      localizeDoc("docs.transformers.overview.rotate-names.bullets.3"),
      localizeDoc("docs.transformers.overview.rotate-names.bullets.4"),
    ],
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.overview.rotate-names.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.overview.rotate-names.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.overview.rotate-names.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.overview.rotate-names.syntax.1.note"
        ),
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.overview.the-settings-panel.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.overview.the-settings-panel.summary"
    ),
  },
  {
    heading: localizeDoc(
      "docs.transformers.overview.required-vs-optional.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.overview.required-vs-optional.summary"
    ),
    legend: [
      {
        emphasis: "required",
        label: localizeDoc(
          "docs.transformers.overview.required-vs-optional.legend.0.label"
        ),
        description: localizeDoc(
          "docs.transformers.overview.required-vs-optional.legend.0.description"
        ),
      },
      {
        emphasis: "optional",
        label: localizeDoc(
          "docs.transformers.overview.required-vs-optional.legend.1.label"
        ),
        description: localizeDoc(
          "docs.transformers.overview.required-vs-optional.legend.1.description"
        ),
      },
      {
        emphasis: "plain",
        label: localizeDoc(
          "docs.transformers.overview.required-vs-optional.legend.2.label"
        ),
        description: localizeDoc(
          "docs.transformers.overview.required-vs-optional.legend.2.description"
        ),
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.overview.reading-the-examples.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.overview.reading-the-examples.summary"
    ),
    legend: [
      {
        emphasis: "plain",
        label: localizeDoc(
          "docs.transformers.overview.reading-the-examples.legend.0.label"
        ),
        description: localizeDoc(
          "docs.transformers.overview.reading-the-examples.legend.0.description"
        ),
        color: "#15c40b",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.overview.comments.heading"),
    summary: localizeDoc("docs.transformers.overview.comments.summary"),
  },
];

const expandedSections: InputDocSection[] = [
  {
    heading: localizeDoc("docs.transformers.expanded.definitions.heading"),
    summary: localizeDoc("docs.transformers.expanded.definitions.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.expanded.definitions.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.definitions.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.definitions.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.definitions.syntax.1.note"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "x = 5",
      },
      {
        kind: "concrete",
        text: "a = 5\nb = add(a, 1)",
        caption: localizeDoc(
          "docs.transformers.expanded.definitions.examples.1.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.expanded.output-and-generated-names.heading"
    ),
    bullets: [
      localizeDoc(
        "docs.transformers.expanded.output-and-generated-names.bullets.0"
      ),
      localizeDoc(
        "docs.transformers.expanded.output-and-generated-names.bullets.1"
      ),
      localizeDoc(
        "docs.transformers.expanded.output-and-generated-names.bullets.2"
      ),
      localizeDoc(
        "docs.transformers.expanded.output-and-generated-names.bullets.3"
      ),
    ],
  },
  {
    heading: localizeDoc("docs.transformers.expanded.application.heading"),
    summary: localizeDoc("docs.transformers.expanded.application.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.expanded.application.syntax.0.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.application.syntax.1.spans"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "a = add(1, 2)",
        caption: localizeDoc(
          "docs.transformers.expanded.application.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "a = numberAdd 1 2",
        caption: localizeDoc(
          "docs.transformers.expanded.application.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "flippedAdd = rotate_2_1(numberAdd)",
        caption: localizeDoc(
          "docs.transformers.expanded.application.examples.2.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.expanded.application.links.0.label"
        ),
        href: "#operator-ARITHMETIC_ADDITION",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.expanded.type-signatures.heading"),
    summary: localizeDoc("docs.transformers.expanded.type-signatures.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.expanded.type-signatures.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.type-signatures.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.type-signatures.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.type-signatures.syntax.1.note"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "x :: Integer = 5",
        caption: localizeDoc(
          "docs.transformers.expanded.type-signatures.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "x = 5 :: Integer",
        caption: localizeDoc(
          "docs.transformers.expanded.type-signatures.examples.1.caption"
        ),
      },
      {
        kind: "structural",
        text: "name :: A -> B",
        caption: localizeDoc(
          "docs.transformers.expanded.type-signatures.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: "pipe :: Operator -> (Operator -> Operator)",
        caption: localizeDoc(
          "docs.transformers.expanded.type-signatures.examples.3.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.expanded.type-signatures.links.0.label"
        ),
        href: "#operator-OPERATOR_PIPE",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.expanded.values.heading"),
    summary: localizeDoc("docs.transformers.expanded.values.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.expanded.values.syntax.0.spans"),
        note: localizeDoc("docs.transformers.expanded.values.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.expanded.values.syntax.1.spans"),
        note: localizeDoc("docs.transformers.expanded.values.syntax.1.note"),
      },
      {
        spans: localizeDoc("docs.transformers.expanded.values.syntax.2.spans"),
        note: localizeDoc("docs.transformers.expanded.values.syntax.2.note"),
      },
      {
        spans: localizeDoc("docs.transformers.expanded.values.syntax.3.spans"),
        note: localizeDoc("docs.transformers.expanded.values.syntax.3.note"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "picked = 2l",
        caption: localizeDoc(
          "docs.transformers.expanded.values.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "ratio = 3.0",
        caption: localizeDoc(
          "docs.transformers.expanded.values.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'note = """say "hi" to the world"""',
        caption: localizeDoc(
          "docs.transformers.expanded.values.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'chosen = ["c:armor", "c:tools"]',
        caption: localizeDoc(
          "docs.transformers.expanded.values.examples.3.caption"
        ),
      },
      {
        kind: "concrete",
        text: "emptyTag = {}",
        caption: localizeDoc(
          "docs.transformers.expanded.values.examples.4.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'tag = {"display":{"Name":"Stone"},"Damage":0}',
        caption: localizeDoc(
          "docs.transformers.expanded.values.examples.5.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'tag = {"Colors":[1,2,3],"Items":["a"]}',
        caption: localizeDoc(
          "docs.transformers.expanded.values.examples.6.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.expanded.in-game-values.heading"),
    summary: localizeDoc("docs.transformers.expanded.in-game-values.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.expanded.in-game-values.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.in-game-values.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.in-game-values.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.in-game-values.syntax.1.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.in-game-values.syntax.2.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.in-game-values.syntax.2.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.in-game-values.syntax.3.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.in-game-values.syntax.3.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.in-game-values.syntax.4.spans"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: 'stone = Item("minecraft:stone", 1)',
        caption: localizeDoc(
          "docs.transformers.expanded.in-game-values.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'named = Item("minecraft:stone", {"display":{"Name":"Stone"}})',
        caption: localizeDoc(
          "docs.transformers.expanded.in-game-values.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'stack = Block("minecraft:stone", 64)',
        caption: localizeDoc(
          "docs.transformers.expanded.in-game-values.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'cow = Entity("minecraft:cow")',
      },
      {
        kind: "concrete",
        text: 'water = Fluid("minecraft:water", 1000)',
      },
      {
        kind: "concrete",
        text: 'orOperator = Operator("integrateddynamics:logical_or")',
        caption: localizeDoc(
          "docs.transformers.expanded.in-game-values.examples.5.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.expanded.in-game-values.links.0.label"
        ),
        href: "#operator-LOGICAL_OR",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.expanded.readers.heading"),
    summary: localizeDoc("docs.transformers.expanded.readers.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.expanded.readers.syntax.0.spans"),
        note: localizeDoc("docs.transformers.expanded.readers.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.expanded.readers.syntax.1.spans"),
        note: localizeDoc("docs.transformers.expanded.readers.syntax.1.note"),
      },
      {
        spans: localizeDoc("docs.transformers.expanded.readers.syntax.2.spans"),
      },
      {
        spans: localizeDoc("docs.transformers.expanded.readers.syntax.3.spans"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: 'slotOne = InventoryReader(0, Block("minecraft:chest")).slotItem({"slot":1})',
        caption: localizeDoc(
          "docs.transformers.expanded.readers.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'slotByDisplayName = inventoryReader(Block("minecraft:chest"), "Slot Item")',
        caption: localizeDoc(
          "docs.transformers.expanded.readers.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'slotGeneric = reader("inventory", Block("minecraft:chest"), "slot_item")',
        caption: localizeDoc(
          "docs.transformers.expanded.readers.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'slotShort = readers.inventory(Block("minecraft:chest")).slotItem',
        caption: localizeDoc(
          "docs.transformers.expanded.readers.examples.3.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc("docs.transformers.expanded.readers.links.0.label"),
        href: "#readers-inventory",
      },
      {
        label: localizeDoc("docs.transformers.expanded.readers.links.1.label"),
        href: "#reader-inventory-object-item-stack-slot",
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.expanded.quoted-names-and-references.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.expanded.quoted-names-and-references.summary"
    ),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.expanded.quoted-names-and-references.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.quoted-names-and-references.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.quoted-names-and-references.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.quoted-names-and-references.syntax.1.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.quoted-names-and-references.syntax.2.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.quoted-names-and-references.syntax.2.note"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: 'Variable("my cool variable") = 5\nfinal = numberAdd(Variable("my cool variable"), 1)',
        caption: localizeDoc(
          "docs.transformers.expanded.quoted-names-and-references.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "step0 = 319\nstep1 = 236\nfinal = apply(apply(map, NetworkReader.variableValueById), [@step0, @step1])",
        caption: localizeDoc(
          "docs.transformers.expanded.quoted-names-and-references.examples.1.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.expanded.lambdas.heading"),
    summary: localizeDoc("docs.transformers.expanded.lambdas.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.expanded.lambdas.syntax.0.spans"),
      },
      {
        spans: localizeDoc("docs.transformers.expanded.lambdas.syntax.1.spans"),
        note: localizeDoc("docs.transformers.expanded.lambdas.syntax.1.note"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "inc = x => numberAdd x 1",
        caption: localizeDoc(
          "docs.transformers.expanded.lambdas.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "inc x = numberAdd x 1",
        caption: localizeDoc(
          "docs.transformers.expanded.lambdas.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "sum = (x, y) => numberAdd(x, y)",
        caption: localizeDoc(
          "docs.transformers.expanded.lambdas.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: "getGenome path bee = nbtPathMatchAll path (itemNBT bee)",
        caption: localizeDoc(
          "docs.transformers.expanded.lambdas.examples.3.caption"
        ),
      },
      {
        kind: "concrete",
        text: "inc (x: integer) = numberAdd x 1",
        caption: localizeDoc(
          "docs.transformers.expanded.lambdas.examples.4.caption"
        ),
      },
      {
        kind: "concrete",
        text: "f = () => numberAdd 1 2",
        caption: localizeDoc(
          "docs.transformers.expanded.lambdas.examples.5.caption"
        ),
      },
      {
        kind: "concrete",
        text: "f = x => operatorMap(y => numberAdd(x, y), [1, 2])",
        caption: localizeDoc(
          "docs.transformers.expanded.lambdas.examples.6.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc("docs.transformers.expanded.lambdas.links.0.label"),
        href: "#operator-ARITHMETIC_ADDITION",
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.expanded.materializing-readers.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.expanded.materializing-readers.summary"
    ),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.expanded.materializing-readers.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.materializing-readers.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.materializing-readers.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.materializing-readers.syntax.1.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.materializing-readers.syntax.2.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.materializing-readers.syntax.2.note"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "slotCount = Materialize(Dynamic(InventoryReader(0).inventoryCount))",
        caption: localizeDoc(
          "docs.transformers.expanded.materializing-readers.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "total = Materialize(numberAdd(Dynamic(InventoryReader(0).inventoryCount), 2))",
        caption: localizeDoc(
          "docs.transformers.expanded.materializing-readers.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "fixed = Materialize(Static(Dynamic(InventoryReader(0).inventoryCount)))",
        caption: localizeDoc(
          "docs.transformers.expanded.materializing-readers.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: "extra = Materialize(numberAdd(Dynamic(1), InventoryReader(0).inventoryCount))",
        caption: localizeDoc(
          "docs.transformers.expanded.materializing-readers.examples.3.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.expanded.materializing-readers.links.0.label"
        ),
        href: "#readers-inventory",
      },
      {
        label: localizeDoc(
          "docs.transformers.expanded.materializing-readers.links.1.label"
        ),
        href: "#reader-inventory-integer-count",
      },
      {
        label: localizeDoc(
          "docs.transformers.expanded.materializing-readers.links.2.label"
        ),
        href: "#operator-ARITHMETIC_ADDITION",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.expanded.display-and-card.heading"),
    summary: localizeDoc("docs.transformers.expanded.display-and-card.summary"),
    bullets: [
      localizeDoc("docs.transformers.expanded.display-and-card.bullets.0"),
      localizeDoc("docs.transformers.expanded.display-and-card.bullets.1"),
      localizeDoc("docs.transformers.expanded.display-and-card.bullets.2"),
    ],
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.expanded.display-and-card.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.display-and-card.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.expanded.display-and-card.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.expanded.display-and-card.syntax.1.note"
        ),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.expanded.comments.heading"),
    summary: localizeDoc("docs.transformers.expanded.comments.summary"),
    examples: [
      {
        kind: "concrete",
        text: "-- note\nx = 5",
        caption: localizeDoc(
          "docs.transformers.expanded.comments.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "x = 5 -- note",
        caption: localizeDoc(
          "docs.transformers.expanded.comments.examples.1.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.expanded.putting-it-together.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.expanded.putting-it-together.summary"
    ),
    examples: [
      {
        kind: "concrete",
        text: 'stack = Item("minecraft:stone", 64)\nslot = InventoryReader(0).slotItem({"slot":1})\nmatches = eq(slot, stack)',
        caption: localizeDoc(
          "docs.transformers.expanded.putting-it-together.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "step0 = 319\nstep1 = 236\ntotal :: Number = numberAdd(step0, step1)\nresult = numberAdd(total, 1)",
        caption: localizeDoc(
          "docs.transformers.expanded.putting-it-together.examples.1.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.expanded.putting-it-together.links.0.label"
        ),
        href: "#operator-ARITHMETIC_ADDITION",
      },
    ],
  },
];

const codelineSections: InputDocSection[] = [
  {
    heading: localizeDoc("docs.transformers.codeline.application.heading"),
    summary: localizeDoc("docs.transformers.codeline.application.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.codeline.application.syntax.0.spans"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "add 2 3",
      },
      {
        kind: "concrete",
        text: "apply add 1 2",
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.codeline.application.links.0.label"
        ),
        href: "#operator-OPERATOR_APPLY",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.grouping.heading"),
    summary: localizeDoc("docs.transformers.codeline.grouping.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.codeline.grouping.syntax.0.spans"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "add 2 (multiply 3 4)",
      },
    ],
    links: [
      {
        label: localizeDoc("docs.transformers.codeline.grouping.links.0.label"),
        href: "#operator-ARITHMETIC_MULTIPLICATION",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.values.heading"),
    summary: localizeDoc("docs.transformers.codeline.values.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.codeline.values.syntax.0.spans"),
        note: localizeDoc("docs.transformers.codeline.values.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.codeline.values.syntax.1.spans"),
        note: localizeDoc("docs.transformers.codeline.values.syntax.1.note"),
      },
      {
        spans: localizeDoc("docs.transformers.codeline.values.syntax.2.spans"),
        note: localizeDoc("docs.transformers.codeline.values.syntax.2.note"),
      },
      {
        spans: localizeDoc("docs.transformers.codeline.values.syntax.3.spans"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "5l",
        caption: localizeDoc(
          "docs.transformers.codeline.values.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "3.0",
        caption: localizeDoc(
          "docs.transformers.codeline.values.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: '["c:armor", "c:tools"]',
        caption: localizeDoc(
          "docs.transformers.codeline.values.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'compoundIntersection {"a":1} {"b":2}',
        caption: localizeDoc(
          "docs.transformers.codeline.values.examples.3.caption"
        ),
        output: "snbt",
      },
      {
        kind: "concrete",
        text: "'it\\'s \"quoted\"'",
        caption: localizeDoc(
          "docs.transformers.codeline.values.examples.4.caption"
        ),
      },
      {
        kind: "concrete",
        text: '"""say "hi" to the world"""',
        caption: localizeDoc(
          "docs.transformers.codeline.values.examples.5.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.in-game-values.heading"),
    summary: localizeDoc("docs.transformers.codeline.in-game-values.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.codeline.in-game-values.syntax.0.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.codeline.in-game-values.syntax.1.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.codeline.in-game-values.syntax.2.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.codeline.in-game-values.syntax.3.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.codeline.in-game-values.syntax.4.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.codeline.in-game-values.syntax.5.spans"
        ),
        note: localizeDoc(
          "docs.transformers.codeline.in-game-values.syntax.5.note"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: 'itemNBT Item("minecraft:stone", 1)',
        caption: localizeDoc(
          "docs.transformers.codeline.in-game-values.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'itemNBT Item("minecraft:stone", 64, {"display":{"Name":"Stone"}})',
        caption: localizeDoc(
          "docs.transformers.codeline.in-game-values.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'itemNBT Fluid("minecraft:water", 1000)',
        caption: localizeDoc(
          "docs.transformers.codeline.in-game-values.examples.2.caption"
        ),
        output: "snbt",
      },
      {
        kind: "concrete",
        text: 'itemNBT Entity("minecraft:cow")',
        output: "snbt",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.operator-names.heading"),
    summary: localizeDoc("docs.transformers.codeline.operator-names.summary"),
    examples: [
      {
        kind: "concrete",
        text: "booleanOr true false",
      },
      {
        kind: "concrete",
        text: "flipListContainsPredicate",
        caption: localizeDoc(
          "docs.transformers.codeline.operator-names.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "rotate_21 numberAdd",
        caption: localizeDoc(
          "docs.transformers.codeline.operator-names.examples.2.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.codeline.operator-names.links.0.label"
        ),
        href: "#operator-LOGICAL_OR",
      },
      {
        label: localizeDoc(
          "docs.transformers.codeline.operator-names.links.1.label"
        ),
        href: "#operator-OPERATOR_APPLY",
      },
      {
        label: localizeDoc(
          "docs.transformers.codeline.operator-names.links.2.label"
        ),
        href: "#operator-OPERATOR_PIPE",
      },
      {
        label: localizeDoc(
          "docs.transformers.codeline.operator-names.links.3.label"
        ),
        href: "#operator-OPERATOR_FLIP",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.readers.heading"),
    summary: localizeDoc("docs.transformers.codeline.readers.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.codeline.readers.syntax.0.spans"),
        note: localizeDoc("docs.transformers.codeline.readers.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.codeline.readers.syntax.1.spans"),
        note: localizeDoc("docs.transformers.codeline.readers.syntax.1.note"),
      },
      {
        spans: localizeDoc("docs.transformers.codeline.readers.syntax.2.spans"),
      },
      {
        spans: localizeDoc("docs.transformers.codeline.readers.syntax.3.spans"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: 'itemNBT InventoryReader(0, Block("minecraft:chest")).slotItem',
        caption: localizeDoc(
          "docs.transformers.codeline.readers.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'itemNBT inventoryReader(Block("minecraft:chest"), "Slot Item")',
        caption: localizeDoc(
          "docs.transformers.codeline.readers.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'itemNBT reader("inventory", Block("minecraft:chest"), "slot_item")',
        caption: localizeDoc(
          "docs.transformers.codeline.readers.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'itemNBT readers.inventory(Block("minecraft:chest")).slotItem',
        caption: localizeDoc(
          "docs.transformers.codeline.readers.examples.3.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc("docs.transformers.codeline.readers.links.0.label"),
        href: "#readers-inventory",
      },
      {
        label: localizeDoc("docs.transformers.codeline.readers.links.1.label"),
        href: "#reader-inventory-object-item-stack-slot",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.lambdas.heading"),
    summary: localizeDoc("docs.transformers.codeline.lambdas.summary"),
    examples: [
      {
        kind: "concrete",
        text: "x => numberAdd x 1",
        caption: localizeDoc(
          "docs.transformers.codeline.lambdas.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "x -> numberAdd x 1",
        caption: localizeDoc(
          "docs.transformers.codeline.lambdas.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "(x: integer, y) => numberAdd x y",
        caption: localizeDoc(
          "docs.transformers.codeline.lambdas.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: "() => numberAdd 1 2",
        caption: localizeDoc(
          "docs.transformers.codeline.lambdas.examples.3.caption"
        ),
      },
      {
        kind: "concrete",
        text: "operatorMap (x => numberAdd x 1) [1, 2]",
        caption: localizeDoc(
          "docs.transformers.codeline.lambdas.examples.4.caption"
        ),
      },
      {
        kind: "concrete",
        text: "x => y => numberAdd x y",
        caption: localizeDoc(
          "docs.transformers.codeline.lambdas.examples.5.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.codeline.materializing-readers.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.codeline.materializing-readers.summary"
    ),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.codeline.materializing-readers.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.codeline.materializing-readers.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.codeline.materializing-readers.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.codeline.materializing-readers.syntax.1.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.codeline.materializing-readers.syntax.2.spans"
        ),
        note: localizeDoc(
          "docs.transformers.codeline.materializing-readers.syntax.2.note"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "apply Materialize(x -> numberAdd x 1) 3",
        caption: localizeDoc(
          "docs.transformers.codeline.materializing-readers.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "pipe Materialize(x -> numberAdd x 1) arithmeticIncrement",
        caption: localizeDoc(
          "docs.transformers.codeline.materializing-readers.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "Materialize(numberAdd InventoryReader(0).inventoryCount 2)",
        caption: localizeDoc(
          "docs.transformers.codeline.materializing-readers.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: "Materialize(Static(Dynamic(add InventoryReader(0).inventoryCount 2)))",
        caption: localizeDoc(
          "docs.transformers.codeline.materializing-readers.examples.3.caption"
        ),
      },
      {
        kind: "concrete",
        text: "Materialize(numberAdd Dynamic(1) InventoryReader(0).inventoryCount)",
        caption: localizeDoc(
          "docs.transformers.codeline.materializing-readers.examples.4.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.codeline.materializing-readers.links.0.label"
        ),
        href: "#readers-inventory",
      },
      {
        label: localizeDoc(
          "docs.transformers.codeline.materializing-readers.links.1.label"
        ),
        href: "#reader-inventory-integer-count",
      },
      {
        label: localizeDoc(
          "docs.transformers.codeline.materializing-readers.links.2.label"
        ),
        href: "#operator-ARITHMETIC_ADDITION",
      },
      {
        label: localizeDoc(
          "docs.transformers.codeline.materializing-readers.links.3.label"
        ),
        href: "#operator-OPERATOR_APPLY",
      },
      {
        label: localizeDoc(
          "docs.transformers.codeline.materializing-readers.links.4.label"
        ),
        href: "#operator-OPERATOR_PIPE",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.statements.heading"),
    summary: localizeDoc("docs.transformers.codeline.statements.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.codeline.statements.syntax.0.spans"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "5; add 5 1",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.references.heading"),
    summary: localizeDoc("docs.transformers.codeline.references.summary"),
    examples: [
      {
        kind: "concrete",
        text: "319; 236; map NetworkReader.variableValueById [@0, @1]",
        caption: localizeDoc(
          "docs.transformers.codeline.references.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "3; numberAdd #0 1",
        caption: localizeDoc(
          "docs.transformers.codeline.references.examples.1.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.display-and-card.heading"),
    summary: localizeDoc("docs.transformers.codeline.display-and-card.summary"),
    bullets: [
      localizeDoc("docs.transformers.codeline.display-and-card.bullets.0"),
      localizeDoc("docs.transformers.codeline.display-and-card.bullets.1"),
      localizeDoc("docs.transformers.codeline.display-and-card.bullets.2"),
    ],
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.codeline.display-and-card.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.codeline.display-and-card.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.codeline.display-and-card.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.codeline.display-and-card.syntax.1.note"
        ),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.codeline.comments.heading"),
    summary: localizeDoc("docs.transformers.codeline.comments.summary"),
    examples: [
      {
        kind: "concrete",
        text: "add 2 3 -- note",
        caption: localizeDoc(
          "docs.transformers.codeline.comments.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "add 2 -- note\n3",
        caption: localizeDoc(
          "docs.transformers.codeline.comments.examples.1.caption"
        ),
      },
    ],
  },
];

const condensedSections: InputDocSection[] = [
  {
    heading: localizeDoc("docs.transformers.condensed.calls.heading"),
    summary: localizeDoc("docs.transformers.condensed.calls.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.condensed.calls.syntax.0.spans"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "add(2, 3)",
      },
      {
        kind: "concrete",
        text: "apply(add, 1, 2)",
      },
      {
        kind: "concrete",
        text: 'stringConcat("a", "b")',
      },
    ],
    links: [
      {
        label: localizeDoc("docs.transformers.condensed.calls.links.0.label"),
        href: "#operator-OPERATOR_APPLY",
      },
      {
        label: localizeDoc("docs.transformers.condensed.calls.links.1.label"),
        href: "#operator-STRING_CONCAT",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.condensed.nesting.heading"),
    summary: localizeDoc("docs.transformers.condensed.nesting.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.condensed.nesting.syntax.0.spans"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "add(add(1, 2), 3)",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.condensed.values.heading"),
    summary: localizeDoc("docs.transformers.condensed.values.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.condensed.values.syntax.0.spans"),
        note: localizeDoc("docs.transformers.condensed.values.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.condensed.values.syntax.1.spans"),
        note: localizeDoc("docs.transformers.condensed.values.syntax.1.note"),
      },
      {
        spans: localizeDoc("docs.transformers.condensed.values.syntax.2.spans"),
        note: localizeDoc("docs.transformers.condensed.values.syntax.2.note"),
      },
      {
        spans: localizeDoc("docs.transformers.condensed.values.syntax.3.spans"),
        note: localizeDoc("docs.transformers.condensed.values.syntax.3.note"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "numberAdd(3.0, 1.5)",
        caption: localizeDoc(
          "docs.transformers.condensed.values.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "booleanOr(true, false)",
        caption: localizeDoc(
          "docs.transformers.condensed.values.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'eq(["c:armor"], ["c:tools"])',
        caption: localizeDoc(
          "docs.transformers.condensed.values.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'compoundIntersection({"a":1}, {"b":2})',
        caption: localizeDoc(
          "docs.transformers.condensed.values.examples.3.caption"
        ),
        output: "snbt",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.condensed.in-game-values.heading"),
    summary: localizeDoc("docs.transformers.condensed.in-game-values.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.condensed.in-game-values.syntax.0.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.in-game-values.syntax.1.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.in-game-values.syntax.2.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.in-game-values.syntax.3.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.in-game-values.syntax.4.spans"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: 'Block("minecraft:stone", 64)',
      },
      {
        kind: "concrete",
        text: 'Entity("minecraft:cow")',
      },
      {
        kind: "concrete",
        text: 'Fluid("minecraft:water", 1000)',
      },
      {
        kind: "concrete",
        text: 'Operator("integrateddynamics:logical_or")',
        caption: localizeDoc(
          "docs.transformers.condensed.in-game-values.examples.3.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'itemNBT(Item("minecraft:stone", 1))',
        caption: localizeDoc(
          "docs.transformers.condensed.in-game-values.examples.4.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.condensed.in-game-values.links.0.label"
        ),
        href: "#operator-LOGICAL_OR",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.condensed.operator-names.heading"),
    summary: localizeDoc("docs.transformers.condensed.operator-names.summary"),
    examples: [
      {
        kind: "concrete",
        text: "pipe(arithmeticIncrement, arithmeticIncrement)",
      },
      {
        kind: "concrete",
        text: "r21(numberAdd)",
        caption: localizeDoc(
          "docs.transformers.condensed.operator-names.examples.1.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.condensed.operator-names.links.0.label"
        ),
        href: "#operator-OPERATOR_APPLY",
      },
      {
        label: localizeDoc(
          "docs.transformers.condensed.operator-names.links.1.label"
        ),
        href: "#operator-OPERATOR_PIPE",
      },
      {
        label: localizeDoc(
          "docs.transformers.condensed.operator-names.links.2.label"
        ),
        href: "#operator-OPERATOR_FLIP",
      },
      {
        label: localizeDoc(
          "docs.transformers.condensed.operator-names.links.3.label"
        ),
        href: "#operator-LOGICAL_OR",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.condensed.readers.heading"),
    summary: localizeDoc("docs.transformers.condensed.readers.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.condensed.readers.syntax.0.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.readers.syntax.1.spans"
        ),
        note: localizeDoc("docs.transformers.condensed.readers.syntax.1.note"),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.readers.syntax.2.spans"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.readers.syntax.3.spans"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: 'InventoryReader(0, Block("minecraft:chest")).slotItem({"slot":1})',
        caption: localizeDoc(
          "docs.transformers.condensed.readers.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'inventoryReader(Block("minecraft:chest"), "Slot Item", {"slot":0})',
        caption: localizeDoc(
          "docs.transformers.condensed.readers.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'reader("inventory", Block("minecraft:chest"), "slot_item")',
        caption: localizeDoc(
          "docs.transformers.condensed.readers.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: 'itemNBT(readers.inventory(Block("minecraft:chest")).slotItem)',
        caption: localizeDoc(
          "docs.transformers.condensed.readers.examples.3.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc("docs.transformers.condensed.readers.links.0.label"),
        href: "#readers-inventory",
      },
      {
        label: localizeDoc("docs.transformers.condensed.readers.links.1.label"),
        href: "#reader-inventory-object-item-stack-slot",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.condensed.lambdas.heading"),
    summary: localizeDoc("docs.transformers.condensed.lambdas.summary"),
    bullets: [localizeDoc("docs.transformers.condensed.lambdas.bullets.0")],
    examples: [
      {
        kind: "concrete",
        text: "pipe(x => numberAdd(x, 1), arithmeticIncrement)",
        caption: localizeDoc(
          "docs.transformers.condensed.lambdas.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "pipe((x: integer) => numberIncrement(x), arithmeticIncrement)",
        caption: localizeDoc(
          "docs.transformers.condensed.lambdas.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "pipe(() => numberAdd(1, 2), arithmeticIncrement)",
        caption: localizeDoc(
          "docs.transformers.condensed.lambdas.examples.2.caption"
        ),
      },
      {
        kind: "concrete",
        text: "pipe(x => y => numberAdd(x, y), arithmeticIncrement)",
        caption: localizeDoc(
          "docs.transformers.condensed.lambdas.examples.3.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.condensed.materializing-readers.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.condensed.materializing-readers.summary"
    ),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.condensed.materializing-readers.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.condensed.materializing-readers.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.materializing-readers.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.condensed.materializing-readers.syntax.1.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.materializing-readers.syntax.2.spans"
        ),
        note: localizeDoc(
          "docs.transformers.condensed.materializing-readers.syntax.2.note"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "Materialize(numberAdd(Dynamic(InventoryReader(0).inventoryCount), 2))",
        caption: localizeDoc(
          "docs.transformers.condensed.materializing-readers.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "Materialize(Static(Dynamic(InventoryReader(0).inventoryCount)))",
        caption: localizeDoc(
          "docs.transformers.condensed.materializing-readers.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "Materialize(numberAdd(Dynamic(1), InventoryReader(0).inventoryCount))",
        caption: localizeDoc(
          "docs.transformers.condensed.materializing-readers.examples.2.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc(
          "docs.transformers.condensed.materializing-readers.links.0.label"
        ),
        href: "#readers-inventory",
      },
      {
        label: localizeDoc(
          "docs.transformers.condensed.materializing-readers.links.1.label"
        ),
        href: "#reader-inventory-integer-count",
      },
      {
        label: localizeDoc(
          "docs.transformers.condensed.materializing-readers.links.2.label"
        ),
        href: "#operator-ARITHMETIC_ADDITION",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.condensed.statements.heading"),
    summary: localizeDoc("docs.transformers.condensed.statements.summary"),
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.condensed.statements.syntax.0.spans"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "add(1, 2); multiply(3, 4)",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.condensed.references.heading"),
    summary: localizeDoc("docs.transformers.condensed.references.summary"),
    examples: [
      {
        kind: "concrete",
        text: "5; add(@0, 1)",
        caption: localizeDoc(
          "docs.transformers.condensed.references.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "3; numberAdd(#0, 1)",
        caption: localizeDoc(
          "docs.transformers.condensed.references.examples.1.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.condensed.display-and-card.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.condensed.display-and-card.summary"
    ),
    bullets: [
      localizeDoc("docs.transformers.condensed.display-and-card.bullets.0"),
      localizeDoc("docs.transformers.condensed.display-and-card.bullets.1"),
      localizeDoc("docs.transformers.condensed.display-and-card.bullets.2"),
    ],
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.condensed.display-and-card.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.condensed.display-and-card.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.condensed.display-and-card.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.condensed.display-and-card.syntax.1.note"
        ),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.condensed.comments.heading"),
    summary: localizeDoc("docs.transformers.condensed.comments.summary"),
    examples: [
      {
        kind: "concrete",
        text: 'add(1, 2) -- "note"',
      },
    ],
  },
];

const mlSections: InputDocSection[] = [
  {
    heading: localizeDoc("docs.transformers.ml.definitions.heading"),
    summary: localizeDoc("docs.transformers.ml.definitions.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.ml.definitions.syntax.0.spans"),
        note: localizeDoc("docs.transformers.ml.definitions.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.ml.definitions.syntax.1.spans"),
        note: localizeDoc("docs.transformers.ml.definitions.syntax.1.note"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "let x = 1;",
        caption: localizeDoc(
          "docs.transformers.ml.definitions.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "let addOne n = + n 1;",
        caption: localizeDoc(
          "docs.transformers.ml.definitions.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "let a = 1;\nlet b = + a 2;",
        caption: localizeDoc(
          "docs.transformers.ml.definitions.examples.2.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.ml.application.heading"),
    summary: localizeDoc("docs.transformers.ml.application.summary"),
    bullets: [localizeDoc("docs.transformers.ml.application.bullets.0")],
    syntax: [
      {
        spans: localizeDoc("docs.transformers.ml.application.syntax.0.spans"),
        note: localizeDoc("docs.transformers.ml.application.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.ml.application.syntax.1.spans"),
        note: localizeDoc("docs.transformers.ml.application.syntax.1.note"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "let x = + 1 2;",
        caption: localizeDoc(
          "docs.transformers.ml.application.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "let x = ? (eq 1 1) 2 3;",
        caption: localizeDoc(
          "docs.transformers.ml.application.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "let x = apply + 1 2;",
        caption: localizeDoc(
          "docs.transformers.ml.application.examples.2.caption"
        ),
      },
    ],
    links: [
      {
        label: localizeDoc("docs.transformers.ml.application.links.0.label"),
        href: "#operator-ARITHMETIC_ADDITION",
      },
      {
        label: localizeDoc("docs.transformers.ml.application.links.1.label"),
        href: "#operator-OPERATOR_APPLY",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.ml.lambdas.heading"),
    summary: localizeDoc("docs.transformers.ml.lambdas.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.ml.lambdas.syntax.0.spans"),
        note: localizeDoc("docs.transformers.ml.lambdas.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.ml.lambdas.syntax.1.spans"),
        note: localizeDoc("docs.transformers.ml.lambdas.syntax.1.note"),
      },
      {
        spans: localizeDoc("docs.transformers.ml.lambdas.syntax.2.spans"),
        note: localizeDoc("docs.transformers.ml.lambdas.syntax.2.note"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "let twice = fun x -> + x x;",
        caption: localizeDoc("docs.transformers.ml.lambdas.examples.0.caption"),
      },
      {
        kind: "concrete",
        text: "let x = let y = 1 in + y 2;",
        caption: localizeDoc("docs.transformers.ml.lambdas.examples.1.caption"),
      },
      {
        kind: "concrete",
        text: "let mapped = map (fun x -> + x 1) [1,2,3];",
        caption: localizeDoc("docs.transformers.ml.lambdas.examples.2.caption"),
      },
      {
        kind: "concrete",
        text: "let modifyList list num =\n    let mappedList = map (fun x -> + x num) list in\n    concat (append [] num) (append mappedList num)\n;",
        caption: localizeDoc("docs.transformers.ml.lambdas.examples.3.caption"),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.ml.values.heading"),
    summary: localizeDoc("docs.transformers.ml.values.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.ml.values.syntax.0.spans"),
        note: localizeDoc("docs.transformers.ml.values.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.ml.values.syntax.1.spans"),
        note: localizeDoc("docs.transformers.ml.values.syntax.1.note"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: "let x = 5;",
        caption: localizeDoc("docs.transformers.ml.values.examples.0.caption"),
      },
      {
        kind: "concrete",
        text: 'let x = "hello";',
        caption: localizeDoc("docs.transformers.ml.values.examples.1.caption"),
      },
      {
        kind: "concrete",
        text: "let x = [1,2,3];",
        caption: localizeDoc("docs.transformers.ml.values.examples.2.caption"),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.ml.reserved.heading"),
    summary: localizeDoc("docs.transformers.ml.reserved.summary"),
    examples: [
      {
        kind: "concrete",
        text: "let f K = + K 1;",
        caption: localizeDoc(
          "docs.transformers.ml.reserved.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "let twice = apply id 5;",
        caption: localizeDoc(
          "docs.transformers.ml.reserved.examples.1.caption"
        ),
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.ml.comments.heading"),
    summary: localizeDoc("docs.transformers.ml.comments.summary"),
    examples: [
      {
        kind: "concrete",
        text: "# note\nlet x = 1;",
        caption: localizeDoc(
          "docs.transformers.ml.comments.examples.0.caption"
        ),
      },
      {
        kind: "concrete",
        text: "let x = 1; # note",
        caption: localizeDoc(
          "docs.transformers.ml.comments.examples.1.caption"
        ),
      },
      {
        kind: "concrete",
        text: "// note\nlet x = 1;",
        caption: localizeDoc(
          "docs.transformers.ml.comments.examples.2.caption"
        ),
      },
    ],
  },
];

const snbtSections: InputDocSection[] = [
  {
    heading: localizeDoc("docs.transformers.snbt.what-you-paste.heading"),
    summary: localizeDoc("docs.transformers.snbt.what-you-paste.summary"),
    bullets: [
      localizeDoc("docs.transformers.snbt.what-you-paste.bullets.0"),
      localizeDoc("docs.transformers.snbt.what-you-paste.bullets.1"),
      localizeDoc("docs.transformers.snbt.what-you-paste.bullets.2"),
    ],
  },
  {
    heading: localizeDoc("docs.transformers.snbt.envelopes.heading"),
    summary: localizeDoc("docs.transformers.snbt.envelopes.summary"),
    syntax: [
      {
        spans: localizeDoc("docs.transformers.snbt.envelopes.syntax.0.spans"),
        note: localizeDoc("docs.transformers.snbt.envelopes.syntax.0.note"),
      },
      {
        spans: localizeDoc("docs.transformers.snbt.envelopes.syntax.1.spans"),
        note: localizeDoc("docs.transformers.snbt.envelopes.syntax.1.note"),
      },
      {
        spans: localizeDoc("docs.transformers.snbt.envelopes.syntax.2.spans"),
        note: localizeDoc("docs.transformers.snbt.envelopes.syntax.2.note"),
      },
      {
        spans: localizeDoc("docs.transformers.snbt.envelopes.syntax.3.spans"),
        note: localizeDoc("docs.transformers.snbt.envelopes.syntax.3.note"),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: '/give @p integrateddynamics:variable{_id:4,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:integer",value:5}',
        output: "snbt",
      },
      {
        kind: "concrete",
        text: '/setblock -7 -59 -1 integrateddynamics:cable{partContainer:{parts:[{__partType:"integrateddynamics:display_panel",__side:"east",id:1,inventory:[{Count:1b,Slot:0b,id:"integrateddynamics:variable",tag:{_id:7,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:arithmetic_addition",variableIds:[I;3,3]}}]}]}}',
        output: "snbt",
      },
      {
        kind: "concrete",
        text: 'Block at 0, 64, 0 has the following block data: {id:"minecraft:chest",Items:[{Count:1b,Slot:0b,id:"integrateddynamics:variable",tag:{_id:7,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:arithmetic_addition",variableIds:[I;3,3]}}]}',
        output: "snbt",
      },
      {
        kind: "concrete",
        text: '{Pos:[-8.62d,-60.0d,6.26d],UUID:[I;315053452,587874627,-1669597599,-1936039897],Item:{Count:1b,id:"integrateddynamics:variable",tag:{_id:7,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:arithmetic_addition",variableIds:[I;3,3]}}}',
        output: "snbt",
      },
    ],
  },
  {
    heading: localizeDoc("docs.transformers.snbt.the-give-output.heading"),
    summary: localizeDoc("docs.transformers.snbt.the-give-output.summary"),
    bullets: [
      localizeDoc("docs.transformers.snbt.the-give-output.bullets.0"),
      localizeDoc("docs.transformers.snbt.the-give-output.bullets.1"),
      localizeDoc("docs.transformers.snbt.the-give-output.bullets.2"),
      localizeDoc("docs.transformers.snbt.the-give-output.bullets.3"),
      localizeDoc("docs.transformers.snbt.the-give-output.bullets.4"),
      localizeDoc("docs.transformers.snbt.the-give-output.bullets.5"),
    ],
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.1.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.2.spans"
        ),
        note: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.2.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.3.spans"
        ),
        note: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.3.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.4.spans"
        ),
        note: localizeDoc(
          "docs.transformers.snbt.the-give-output.syntax.4.note"
        ),
      },
    ],
    examples: [
      {
        kind: "concrete",
        text: '/setblock -7 -60 -1 integrateddynamics:variablestore[facing=west]{connected:{map:[{key:0,value:0b},{key:1,value:1b},{key:2,value:0b},{key:3,value:1b},{key:4,value:0b},{key:5,value:0b}],valueType:"java.lang.Boolean"},inventory:[{Count:1b,Slot:0b,id:"integrateddynamics:variable",tag:{_id:4,_type:"integrateddynamics:valuetype",operatorName:"integrateddynamics:operator_apply",typeName:"integrateddynamics:list",value:{proxyName:"integrateddynamics:materialized",serialized:{valueType:"integrateddynamics:operator",values:["integrateddynamics:operator_apply"]}},variableIds:[I;5,5]}},{Count:1b,Slot:1b,id:"integrateddynamics:variable",tag:{_id:0,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:operator_apply_n"}},{Count:1b,Slot:2b,id:"integrateddynamics:variable",tag:{_id:5,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:operator_apply"}},{Count:1b,Slot:3b,id:"integrateddynamics:variable",tag:{_id:9,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:nbt",value:{v:2}}},{Count:1b,Slot:4b,id:"integrateddynamics:variable",tag:{_id:40,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:{serializer:"integrateddynamics:curry",value:{baseOperator:"integrateddynamics:operator_apply",values:[{value:"integrateddynamics:operator_apply",valueType:"integrateddynamics:operator"}]}}}},{Count:1b,Slot:6b,id:"integrateddynamics:variable",tag:{_id:7,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:{serializer:"integrateddynamics:curry",value:{baseOperator:"integrateddynamics:operator_apply",values:[{value:"integrateddynamics:operator_apply",valueType:"integrateddynamics:operator"}]}}}},{Count:1b,Slot:8b,id:"integrateddynamics:variable",tag:{_id:11,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator.integrateddynamics.parse.valuetype.integrateddynamics.double",variableIds:[I;10]}},{Count:1b,Slot:9b,id:"integrateddynamics:variable",tag:{_id:13,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:arithmetic_addition"}},{Count:1b,Slot:10b,id:"integrateddynamics:variable",tag:{_id:15,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_apply",variableIds:[I;13,14]}},{Count:1b,Slot:11b,id:"integrateddynamics:variable",tag:{_id:43,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_apply",variableIds:[I;36,14]}},{Count:1b,Slot:12b,id:"integrateddynamics:variable",tag:{_id:20,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:list_concat",variableIds:[I;16,17]}},{Count:1b,Slot:13b,id:"integrateddynamics:variable",tag:{_id:17,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:list",value:{proxyName:"integrateddynamics:materialized",serialized:{valueType:"integrateddynamics:integer",values:[0]}}}},{Count:1b,Slot:14b,id:"integrateddynamics:variable",tag:{_id:12,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator.integrateddynamics.parse.valuetype.integrateddynamics.boolean",variableIds:[I;10]}},{Count:1b,Slot:15b,id:"integrateddynamics:variable",tag:{_id:6,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_apply_n",variableIds:[I;5,4]}},{Count:1b,Slot:16b,id:"integrateddynamics:variable",tag:{_id:23,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:arithmetic_addition"}},{Count:1b,Slot:17b,id:"integrateddynamics:variable",tag:{_id:35,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:list_equals_multiset",variableIds:[I;22,22]}},{Count:1b,Slot:18b,id:"integrateddynamics:variable",tag:{_id:39,_type:"integrateddynamics:valuetype",operatorName:"integrateddynamics:relational_equals",typeName:"integrateddynamics:operator",value:{serializer:"integrateddynamics:curry",value:{baseOperator:"integrateddynamics:operator_apply",values:[{value:"integrateddynamics:operator_apply",valueType:"integrateddynamics:operator"}]}},variableIds:[I;22,22]}},{Count:1b,Slot:19b,id:"integrateddynamics:variable",tag:{_id:42,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_apply",variableIds:[I;30,14]}},{Count:1b,Slot:20b,id:"integrateddynamics:variable",tag:{_id:55,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_pipe",variableIds:[I;53,54]}},{Count:1b,Slot:21b,id:"integrateddynamics:variable",tag:{_id:30,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:arithmetic_addition"}},{Count:1b,Slot:22b,id:"integrateddynamics:variable",tag:{_id:36,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:arithmetic_addition"}},{Count:1b,Slot:23b,id:"integrateddynamics:variable",tag:{_id:44,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:operator_apply2"}},{Count:1b,Slot:24b,id:"integrateddynamics:variable",tag:{_id:46,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:operator_apply3"}},{Count:1b,Slot:25b,id:"integrateddynamics:variable",tag:{_id:45,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_flip",variableIds:[I;44]}},{Count:1b,Slot:26b,id:"integrateddynamics:variable",tag:{_id:19,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:list_concat",variableIds:[I;16,16]}},{Count:1b,Slot:27b,id:"integrateddynamics:variable",tag:{_id:41,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_flip",variableIds:[I;46]}},{Count:1b,Slot:28b,id:"integrateddynamics:variable",tag:{_id:18,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:list_concat",variableIds:[I;17,16]}},{Count:1b,Slot:29b,id:"integrateddynamics:variable",tag:{_id:52,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_apply0",variableIds:[I;51]}},{Count:1b,Slot:30b,id:"integrateddynamics:variable",tag:{_id:51,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:operator_apply0"}},{Count:1b,Slot:31b,id:"integrateddynamics:variable",tag:{_id:62,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:list",value:{proxyName:"integrateddynamics:materialized",serialized:{valueType:"integrateddynamics:integer",values:[0,1,2,3,4]}}}},{Count:1b,Slot:32b,id:"integrateddynamics:variable",tag:{_id:59,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_pipe",variableIds:[I;58,53]}},{Count:1b,Slot:33b,id:"integrateddynamics:variable",tag:{_id:61,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:operator_apply",variableIds:[I;60,48]}},{Count:1b,Slot:34b,id:"integrateddynamics:variable",tag:{_id:14,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:integer",value:1}},{Count:1b,Slot:36b,id:"integrateddynamics:variable",tag:{_id:33,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:{serializer:"integrateddynamics:combined.pipe",value:{operators:[{v:{serializer:"integrateddynamics:curry",value:{baseOperator:{serializer:"integrateddynamics:combined.flip",value:{operators:[{v:"integrateddynamics:arithmetic_modulus"}]}},values:[{value:2,valueType:"integrateddynamics:integer"}]}}},{v:{serializer:"integrateddynamics:curry",value:{baseOperator:"integrateddynamics:relational_equals",values:[{value:0,valueType:"integrateddynamics:integer"}]}}}]}}}},{Count:1b,Slot:37b,id:"integrateddynamics:variable",tag:{_id:50,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:list_lazybuilt",variableIds:[I;14,15]}},{Count:1b,Slot:38b,id:"integrateddynamics:variable",tag:{_id:37,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:itemstack",value:{Count:1,id:"integrateddynamics:variable",tag:{_id:36,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:operator",value:"integrateddynamics:general_identity"}}}},{Count:1b,Slot:40b,id:"integrateddynamics:variable",tag:{_id:38,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:list_lazybuilt",variableIds:[I;37,36]}},{Count:1b,Slot:41b,id:"integrateddynamics:variable",tag:{_id:22,_type:"integrateddynamics:operator",operatorName:"integrateddynamics:list_lazybuilt",variableIds:[I;14,15]}},{Count:1b,Slot:43b,id:"integrateddynamics:variable",tag:{_id:67,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:itemstack",value:{Count:1,id:"integrateddynamics:labeller"}}},{Count:1b,Slot:44b,id:"integrateddynamics:variable",tag:{_id:10,_type:"integrateddynamics:valuetype",typeName:"integrateddynamics:string",value:"test"}}]}',
        output: "snbt",
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.snbt.layout-and-materialize.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.snbt.layout-and-materialize.summary"
    ),
    bullets: [
      localizeDoc("docs.transformers.snbt.layout-and-materialize.bullets.0"),
      localizeDoc("docs.transformers.snbt.layout-and-materialize.bullets.1"),
      localizeDoc("docs.transformers.snbt.layout-and-materialize.bullets.2"),
    ],
  },
  {
    heading: localizeDoc("docs.transformers.snbt.lambdas.heading"),
    summary: localizeDoc("docs.transformers.snbt.lambdas.summary"),
    bullets: [localizeDoc("docs.transformers.snbt.lambdas.bullets.0")],
  },
  {
    heading: localizeDoc("docs.transformers.snbt.display-and-card.heading"),
    summary: localizeDoc("docs.transformers.snbt.display-and-card.summary"),
    bullets: [
      localizeDoc("docs.transformers.snbt.display-and-card.bullets.0"),
      localizeDoc("docs.transformers.snbt.display-and-card.bullets.1"),
      localizeDoc("docs.transformers.snbt.display-and-card.bullets.2"),
    ],
    syntax: [
      {
        spans: localizeDoc(
          "docs.transformers.snbt.display-and-card.syntax.0.spans"
        ),
        note: localizeDoc(
          "docs.transformers.snbt.display-and-card.syntax.0.note"
        ),
      },
      {
        spans: localizeDoc(
          "docs.transformers.snbt.display-and-card.syntax.1.spans"
        ),
        note: localizeDoc(
          "docs.transformers.snbt.display-and-card.syntax.1.note"
        ),
      },
    ],
  },
  {
    heading: localizeDoc(
      "docs.transformers.snbt.the-256-character-limit.heading"
    ),
    summary: localizeDoc(
      "docs.transformers.snbt.the-256-character-limit.summary"
    ),
  },
];

const visualSections: InputDocSection[] = [
  {
    heading: localizeDoc(
      "docs.transformers.visual.reading-the-visual-output.heading"
    ),
    bullets: [
      localizeDoc(
        "docs.transformers.visual.reading-the-visual-output.bullets.0"
      ),
      localizeDoc(
        "docs.transformers.visual.reading-the-visual-output.bullets.1"
      ),
      localizeDoc(
        "docs.transformers.visual.reading-the-visual-output.bullets.2"
      ),
      localizeDoc(
        "docs.transformers.visual.reading-the-visual-output.bullets.3"
      ),
      localizeDoc(
        "docs.transformers.visual.reading-the-visual-output.bullets.4"
      ),
      localizeDoc(
        "docs.transformers.visual.reading-the-visual-output.bullets.5"
      ),
      localizeDoc(
        "docs.transformers.visual.reading-the-visual-output.bullets.6"
      ),
      localizeDoc(
        "docs.transformers.visual.reading-the-visual-output.bullets.7"
      ),
    ],
  },
  {
    heading: localizeDoc("docs.transformers.visual.try-it.heading"),
    summary: localizeDoc("docs.transformers.visual.try-it.summary"),
    examples: [
      {
        kind: "concrete",
        text: "apply add 1 2",
        caption: localizeDoc(
          "docs.transformers.visual.try-it.examples.0.caption"
        ),
        output: "visual",
      },
    ],
  },
];

export const INPUT_DOC_TABS: InputDocTab[] = [
  {
    id: "overview",
    label: localize("docs.transformers.overview.label"),
    sections: overviewSections,
  },
  {
    id: "expanded",
    label: localize("docs.transformers.expanded.label"),
    sections: expandedSections,
  },
  {
    id: "codeline",
    label: localize("docs.transformers.codeline.label"),
    sections: codelineSections,
  },
  {
    id: "condensed",
    label: localize("docs.transformers.condensed.label"),
    sections: condensedSections,
  },
  {
    id: "ml",
    label: localize("docs.transformers.ml.label"),
    sections: mlSections,
  },
  {
    id: "snbt",
    label: localize("docs.transformers.snbt.label"),
    sections: snbtSections,
  },
  {
    id: "visual",
    label: localize("docs.transformers.visual.label"),
    sections: visualSections,
  },
];

export const inputDocTab = (id: InputDocTabId): InputDocTab =>
  INPUT_DOC_TABS.find((tab) => tab.id === id)!;

export const inputDocFormatExamples = (): {
  tabId: InputDocFormatTabId;
  examples: InputDocExample[];
}[] =>
  INPUT_DOC_FORMAT_TAB_IDS.map((tabId) => ({
    tabId,
    examples: inputDocTab(tabId).sections.flatMap(
      (section) =>
        section.examples?.filter((example) => example.kind === "concrete") ?? []
    ),
  }));
