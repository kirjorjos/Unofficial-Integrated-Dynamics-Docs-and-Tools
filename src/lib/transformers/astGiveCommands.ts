import { localize } from "lib/i18n/messages";
import { ByteTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/ByteTag";
import { CompoundTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/CompoundTag";
import { DoubleTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/DoubleTag";
import { IntArrayTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/IntArrayTag";
import { IntTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/IntTag";
import { ListTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/ListTag";
import { NumericTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/NumericTag";
import { StringTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/StringTag";
import { Tag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/Tag";
import {
  getReaderClassByName,
  type ReaderClass,
} from "lib/IntegratedDynamicsClasses/readers/readerRegistry";
import { iString } from "lib/IntegratedDynamicsClasses/typeWrappers/iString";
import { iArrayEager } from "lib/IntegratedDynamicsClasses/typeWrappers/iArrayEager";
import { ValueHelpers } from "lib/IntegratedDynamicsClasses/ValueHelpers";
import { Double } from "lib/JavaNumberClasses/Double";
import { Integer } from "lib/JavaNumberClasses/Integer";
import { getAspectName, getReaderPartType } from "lib/transformers/aspectNames";
import {
  CHAT_LIMIT,
  VARIABLE_ITEM_ID,
  VARIABLESTORE_ITEM_ID,
  VARSTORE_CAPACITY,
  overlongMarker,
} from "lib/transformers/giveCommands";
import {
  evaluateStaticAst,
  flattenAnonymousBaseOperatorApplication,
} from "lib/transformers/helpers";
import {
  applyOperatorKeyForArgs,
  astContentKey,
  getCurryChunks,
} from "lib/transformers/NetworkCards";
import { ASTtoOperator } from "lib/transformers/Operator";
import { lowerLambdasInAst } from "lib/transformers/lambdaLowering";
import { KEPT_PART_FIELDS } from "lib/transformers/partFields";
import { getPartItemId } from "lib/transformers/partItemIds";
import { StructuralParseError } from "lib/transformers/parseErrors";
import {
  intsToUuid,
  isUuidString,
  seededUuid,
  uuidToInts,
} from "lib/transformers/entityUuid";
import { TagToSNBT, type SNBTSerializeOptions } from "lib/transformers/SNBT";
import { getSourceCards, isSourceNode } from "lib/transformers/sourceNodes";
import { simulateDelay } from "lib/transformers/delaySimulation";

export interface AstGiveOptions {
  materialize?: boolean;
  outputShape?: "cards" | "varstore";
  layout?: "minimize" | "readable";
  indentation?: number;
  cardIds?: "preserve" | "remap";
  startVariableId?: number;
  target?: string;
  markOverlong?: boolean;
  entityUuidSeed?: number;
  targetTick?: number;
}

export interface AstGiveOutput {
  lines: string[];
  text: string;
  warnings: string[];
  overlong: { line: number; length: number }[];
}

const DISPLAY_PANEL_PART_TYPE = "integrateddynamics:display_panel";
const DELAY_ITEM_ID = "integrateddynamics:delay";
const OPERATOR_PIPE = "OPERATOR_PIPE";
const OPERATOR_PIPE2 = "OPERATOR_PIPE2";
const OPERATOR_FLIP = "OPERATOR_FLIP";
const DEFAULT_PART_UPDATE_INTERVAL = 1;

interface EmittedPart {
  id: number;
  partType: string;
  itemId: string;
  aspects: {
    aspectName: string;
    settings: Record<string, number | boolean | string> | undefined;
  }[];
  settings?: TypeAST.PartSettings;
}

const intTag = (value: number): IntTag => new IntTag(new Integer(value));
const byteTag = (value: number): ByteTag => new ByteTag(new Integer(value));
const intArrayTag = (values: number[]): IntArrayTag =>
  new IntArrayTag(new iArrayEager(values.map((v) => new Integer(v))));

const findUuid = (value: unknown): string | undefined => {
  if (value === null || typeof value !== "object") return undefined;
  const record = value as Record<string, unknown>;
  const candidate = record["uuid"] ?? record["UUID"];
  if (isUuidString(candidate)) return candidate;
  if (
    Array.isArray(candidate) &&
    candidate.length === 4 &&
    candidate.every((entry) => Number.isInteger(entry))
  ) {
    return intsToUuid(candidate as number[]);
  }
  return undefined;
};
const listTag = (entries: Tag<IntegratedValue>[]): ListTag =>
  new ListTag(new iArrayEager(entries));

class PartIds {
  private next: number;
  private readonly used = new Set<number>();

  constructor(
    start: number,
    private readonly reserved: Set<number> = new Set()
  ) {
    this.next = start;
  }

  take(): number {
    let candidate = this.next;
    while (this.reserved.has(candidate) || this.used.has(candidate))
      candidate++;
    this.next = candidate + 1;
    this.used.add(candidate);
    return candidate;
  }

  keep(id: number): boolean {
    if (this.used.has(id)) return false;
    this.used.add(id);
    return true;
  }
}

const authoredPartId = (id: string | undefined): number | undefined => {
  if (id === undefined) return undefined;
  const parsed = Number(id);
  return Number.isInteger(parsed) ? parsed : undefined;
};

const givenPartId = (
  id: string | undefined,
  warnings: string[]
): number | undefined => {
  if (id === undefined) return undefined;
  const parsed = authoredPartId(id);
  if (parsed === undefined) {
    warnings.push(
      localize(
        "message.warning.parser.the-part-id-s-is-not-a-number-so-a-new-part-id-was-c",
        id
      )
    );
  }
  return parsed;
};

export const operatorNameValue = (
  operator: TypeAST.Operator
): Tag<IntegratedValue> => {
  const serialized = ValueHelpers.serializeRaw(ASTtoOperator(operator));
  if (serialized instanceof CompoundTag) {
    const name = serialized.get(new iString("operatorName"));
    if (
      name instanceof StringTag &&
      Object.keys(serialized.data).length === 1
    ) {
      return name;
    }
  }
  return serialized;
};

const valueCardTag = (id: number, node: TypeAST.AST): CompoundTag => {
  const value = ASTtoOperator(node);
  return new CompoundTag({
    _id: intTag(id),
    _type: "integrateddynamics:valuetype",
    typeName: new StringTag(new iString(ValueHelpers.getTypeName(value))),
    value:
      node.type === "Operator"
        ? operatorNameValue(node)
        : ValueHelpers.serializeRaw(value),
  });
};

const operatorCardTag = (
  id: number,
  operator: TypeAST.Operator,
  variableIds: number[]
): CompoundTag =>
  new CompoundTag({
    _id: intTag(id),
    _type: "integrateddynamics:operator",
    operatorName: operatorNameValue(operator),
    variableIds: intArrayTag(variableIds),
  });

const aspectCardTag = (
  id: number,
  aspectName: string,
  partId: number
): CompoundTag =>
  new CompoundTag({
    _id: intTag(id),
    _type: "integrateddynamics:aspect",
    aspectName: new StringTag(new iString(aspectName)),
    partId: intTag(partId),
  });

const PROPERTY_LABEL_PREFIX = "aspect.aspecttypes.integrateddynamics.";

const propertyTag = (
  key: string,
  value: number | boolean | string,
  warnings: string[]
): Tag<IntegratedValue> | undefined => {
  if (typeof value === "boolean") {
    return new CompoundTag({
      key: new StringTag(new iString("integrateddynamics:boolean")),
      label: new StringTag(
        new iString(`${PROPERTY_LABEL_PREFIX}boolean.${key}`)
      ),
      value: byteTag(value ? 1 : 0),
    });
  }
  if (typeof value === "number") {
    return new CompoundTag({
      key: new StringTag(new iString("integrateddynamics:integer")),
      label: new StringTag(
        new iString(`${PROPERTY_LABEL_PREFIX}integer.${key}`)
      ),
      value: intTag(value),
    });
  }
  warnings.push(
    localize(
      "message.warning.parser.the-reader-setting-s-is-not-a-number-or-a-boolean-so",
      key
    )
  );
  return undefined;
};

const aspectPropertiesTag = (
  aspects: EmittedPart["aspects"],
  warnings: string[]
): CompoundTag => {
  const entries: Tag<IntegratedValue>[] = [];
  for (const { aspectName, settings } of aspects) {
    const properties: Tag<IntegratedValue>[] = [];
    for (const [key, value] of Object.entries(settings ?? {})) {
      const property = propertyTag(key, value, warnings);
      if (property !== undefined) properties.push(property);
    }
    if (properties.length === 0) continue;
    entries.push(
      new CompoundTag({
        key: new StringTag(new iString(aspectName)),
        value: new CompoundTag({ map: listTag(properties) }),
      })
    );
  }
  return new CompoundTag({ map: listTag(entries) });
};

const jsonValueTag = (
  value: jsonData,
  field: string,
  warnings: string[]
): Tag<IntegratedValue> | undefined => {
  if (value === null) {
    warnings.push(
      localize(
        "message.warning.parser.the-part-setting-s-is-null-which-has-no-nbt-spelling",
        field
      )
    );
    return undefined;
  }
  if (typeof value === "boolean") return byteTag(value ? 1 : 0);
  if (typeof value === "number") {
    return Number.isInteger(value) &&
      value >= -2147483648 &&
      value <= 2147483647
      ? intTag(value)
      : new DoubleTag(new Double(value.toString()));
  }
  if (typeof value === "string") return new StringTag(new iString(value));
  if (Array.isArray(value)) {
    const entries: Tag<IntegratedValue>[] = [];
    for (const entry of value) {
      const tag = jsonValueTag(entry, field, warnings);
      if (tag !== undefined) entries.push(tag);
    }
    return listTag(entries);
  }
  const fields: Record<string, Tag<IntegratedValue>> = {};
  for (const [key, entry] of Object.entries(value)) {
    const tag = jsonValueTag(entry, field, warnings);
    if (tag !== undefined) fields[key] = tag;
  }
  return new CompoundTag(fields);
};

const partTag = (part: EmittedPart, warnings: string[]): CompoundTag => {
  const settings = part.settings ?? {};
  const fields: Record<string, Tag<IntegratedValue>> = {
    id: intTag(part.id),
  };
  for (const field of KEPT_PART_FIELDS) {
    if (field === "aspectProperties") {
      fields[field] = aspectPropertiesTag(part.aspects, warnings);
      continue;
    }
    const value = settings[field];
    if (value !== undefined) {
      const tag = jsonValueTag(value, field, warnings);
      if (tag !== undefined) fields[field] = tag;
      continue;
    }
    if (field === "enabled") fields[field] = byteTag(1);
    if (field === "updateInterval") {
      fields[field] = intTag(DEFAULT_PART_UPDATE_INTERVAL);
    }
  }
  return new CompoundTag(fields);
};

const isTransparent = (node: TypeAST.AST): boolean =>
  node.type === "Materialize" ||
  node.type === "Dynamic" ||
  node.type === "Static" ||
  node.type === "Display" ||
  node.type === "Card";

const applicationChildren = (node: TypeAST.AST): TypeAST.AST[] => {
  switch (node.type) {
    case "Curry": {
      const flattened = flattenAnonymousBaseOperatorApplication(node);
      if (flattened?.fullyApplied) return flattened.args;
      return [node.base, ...node.args];
    }
    case "Pipe":
      return [node.op1, node.op2];
    case "Pipe2":
      return [node.op1, node.op2, node.op3];
    case "Flip":
      return [node.arg];
    case "List":
      return node.value;
    case "Reader":
      return node.value.simulatedOutput === undefined
        ? []
        : [node.value.simulatedOutput];
    default:
      return [];
  }
};

interface EntitySpawn {
  id: string;
  uuid: string;
  tag: jsonObject | undefined;
}

class CardWriter {
  readonly cards: { id: number; tag: CompoundTag }[] = [];
  private readonly byKey = new Map<string, number>();
  readonly refs = new Map<string, number>();
  readonly parts = new Map<number, EmittedPart>();
  private readonly partRefs = new Map<string, number>();
  readonly entitySpawns: EntitySpawn[] = [];
  private readonly entityUuidById = new Map<string, string>();

  constructor(
    private nextId: number,
    private readonly partIds: PartIds,
    private readonly materialize: boolean,
    private readonly preservePartIds: boolean,
    private readonly warnings: string[],
    private readonly entityUuidSeed: number
  ) {}

  partIdFor(authored?: number): number {
    if (authored === undefined || !this.preservePartIds) {
      return this.partIds.take();
    }
    if (!this.partIds.keep(authored)) {
      this.warnings.push(
        localize(
          "message.warning.parser.the-part-id-s-is-used-by-two-parts-and-parts-share-o",
          authored
        )
      );
    }
    return authored;
  }

  partForCard(index: number): EmittedPart | undefined {
    const partId = this.cards[index]!.tag.get(new iString("partId"));
    if (!(partId instanceof NumericTag)) return undefined;
    return this.parts.get(partId.getAsDouble());
  }

  get materializing(): boolean {
    return this.materialize;
  }

  cardIndicesIn(node: TypeAST.AST): number[] {
    const indices: number[] = [];
    const visit = (current: TypeAST.AST): void => {
      if (isTransparent(current)) {
        return visit((current as { value: TypeAST.AST }).value);
      }
      const index = this.indexOfNode(current);
      if (index >= 0 && !indices.includes(index)) indices.push(index);
      for (const child of applicationChildren(current)) visit(child);
    };
    visit(node);
    return indices.sort((a, b) => a - b);
  }

  private indexOfNode(node: TypeAST.AST): number {
    const id = this.byKey.get(astContentKey(node));
    return id === undefined
      ? -1
      : this.cards.findIndex((card) => card.id === id);
  }

  write(node: TypeAST.AST): number {
    if (isTransparent(node)) {
      return this.write((node as { value: TypeAST.AST }).value);
    }

    if (node.type === "Variable") {
      const original = node.label ?? node.id;
      if (original === undefined) {
        throw new StructuralParseError(
          localize(
            "message.error.parser.a-variable-node-requires-an-id-or-a-label"
          )
        );
      }
      const id = this.refs.get(original);
      if (id !== undefined) return id;
      if (node.label === undefined && /^\d+$/.test(original)) {
        return Number(original);
      }
      throw new StructuralParseError(
        localize(
          "message.error.parser.the-card-refers-to-s-which-is-not-part-of-this-input",
          original
        )
      );
    }

    const key = astContentKey(node);
    const existing = this.byKey.get(key);
    if (existing !== undefined) return existing;

    switch (node.type) {
      case "Reader":
        return this.writeReader(node);
      case "Curry":
        return this.writeCurry(node);
      case "Pipe": {
        const ids = [this.write(node.op1), this.write(node.op2)];
        return this.add(key, (id) =>
          operatorCardTag(id, { type: "Operator", opName: OPERATOR_PIPE }, ids)
        );
      }
      case "Pipe2": {
        const ids = [
          this.write(node.op1),
          this.write(node.op2),
          this.write(node.op3),
        ];
        return this.add(key, (id) =>
          operatorCardTag(id, { type: "Operator", opName: OPERATOR_PIPE2 }, ids)
        );
      }
      case "Flip": {
        const arg = this.write(node.arg);
        return this.add(key, (id) =>
          operatorCardTag(id, { type: "Operator", opName: OPERATOR_FLIP }, [
            arg,
          ])
        );
      }
      case "List": {
        for (const entry of node.value) this.write(entry);
        return this.add(key, (id) => valueCardTag(id, node));
      }
      case "Entity":
        return this.add(key, (id) => this.entityCardTag(id, node));
      case "Proxy": {
        const proxyId = this.partIdFor(
          node.proxyId === undefined
            ? undefined
            : givenPartId(String(node.proxyId), this.warnings)
        );
        if (node.value !== undefined) this.write(node.value);
        return this.add(
          key,
          (id) =>
            new CompoundTag({
              _id: intTag(id),
              _type: "integrateddynamics:proxy",
              partId: intTag(proxyId),
            })
        );
      }
      default:
        return this.add(key, (id) => valueCardTag(id, node));
    }
  }

  private entityCardTag(id: number, node: TypeAST.Entity): CompoundTag {
    const { uuid } = this.entityValue(node);
    return new CompoundTag({
      _id: intTag(id),
      _type: "integrateddynamics:valuetype",
      typeName: new StringTag(new iString("integrateddynamics:entity")),
      value: new StringTag(new iString(uuid)),
    });
  }

  private entityValue(node: TypeAST.Entity): { uuid: string } {
    const raw = node.value as unknown;
    if (typeof raw === "string") {
      return { uuid: raw };
    }
    if (raw === null || typeof raw !== "object") {
      throw new StructuralParseError(
        localize(
          "message.error.parser.entity-needs-a-quoted-entity-id-or-a-uuid"
        )
      );
    }
    const value = raw as Record<string, unknown>;
    const entityId =
      typeof value["id"] === "string" ? (value["id"] as string) : undefined;
    const tag =
      value["tag"] !== undefined
        ? (value["tag"] as jsonObject)
        : value["nbt"] !== undefined
          ? (value["nbt"] as jsonObject)
          : undefined;

    const existing = findUuid(value) ?? findUuid(tag);
    if (existing !== undefined) return { uuid: existing };

    if (entityId === undefined) {
      throw new StructuralParseError(
        localize(
          "message.error.parser.entity-needs-a-quoted-entity-id-or-a-uuid"
        )
      );
    }

    const known = this.entityUuidById.get(entityId);
    if (known !== undefined) {
      const spawn = this.entitySpawns.find((entry) => entry.id === entityId);
      if (spawn !== undefined && spawn.tag === undefined && tag !== undefined) {
        spawn.tag = tag;
      }
      return { uuid: known };
    }

    const uuid = seededUuid(this.entityUuidSeed, entityId);
    this.entityUuidById.set(entityId, uuid);
    this.entitySpawns.push({ id: entityId, uuid, tag });
    return { uuid };
  }

  private writeReader(node: TypeAST.Reader): number {
    const { reader, aspect, simulatedOutput } = node.value;
    const key = astContentKey(node);

    if (this.materialize) {
      if (simulatedOutput === undefined) {
        this.warnings.push(
          localize(
            "message.warning.parser.s-s-has-no-value-to-materialize-so-it-was-written-as",
            reader,
            aspect
          )
        );
      } else {
        return this.write(simulatedOutput);
      }
    }

    const readerClass = getReaderClassByName(reader);
    const aspectName =
      readerClass === undefined
        ? undefined
        : getAspectName(readerClass, aspect);
    if (readerClass === undefined || aspectName === undefined) {
      throw new StructuralParseError(
        localize(
          "message.error.parser.the-aspect-s-of-s-is-not-one-this-tool-knows",
          aspect,
          reader
        )
      );
    }
    const partId = this.readerPartId(node, readerClass, aspectName);
    return this.add(key, (id) => aspectCardTag(id, aspectName, partId));
  }

  private readerPartId(
    node: TypeAST.Reader,
    readerClass: ReaderClass,
    aspectName: string
  ): number {
    const authored = givenPartId(node.value.partId, this.warnings);
    const partType = getReaderPartType(readerClass);
    const key =
      authored === undefined
        ? `type:${partType ?? readerClass.typeName}`
        : `id:${authored}`;

    const existing = this.partRefs.get(key);
    if (existing !== undefined) {
      const known = this.parts.get(existing);
      if (known === undefined) return existing;
      if (partType !== undefined && known.partType !== partType) {
        this.warnings.push(
          localize(
            "message.warning.parser.part-s-is-claimed-by-both-a-s-and-a-s-the-first-one-",
            existing,
            known.partType,
            partType
          )
        );
        return existing;
      }
      this.addAspect(known, aspectName, node.value.settings);
      return existing;
    }

    const id = this.partIdFor(authored);
    this.partRefs.set(key, id);

    const itemId = partType === undefined ? undefined : getPartItemId(partType);
    if (partType === undefined || itemId === undefined) {
      this.warnings.push(
        localize(
          "message.warning.parser.s-is-a-reader-whose-part-this-tool-cannot-emit-so-no",
          readerClass.typeName,
          aspectName,
          id
        )
      );
      return id;
    }

    this.parts.set(id, {
      id,
      partType,
      itemId,
      aspects: [{ aspectName, settings: node.value.settings }],
    });
    return id;
  }

  private addAspect(
    part: EmittedPart,
    aspectName: string,
    settings: Record<string, number | boolean | string> | undefined
  ): void {
    const known = part.aspects.find((entry) => entry.aspectName === aspectName);
    if (known === undefined) {
      part.aspects.push({ aspectName, settings });
      return;
    }
    if (known.settings === undefined) {
      known.settings = settings;
      return;
    }
    if (
      settings !== undefined &&
      JSON.stringify(settings) !== JSON.stringify(known.settings)
    ) {
      this.warnings.push(
        localize(
          "message.warning.parser.the-settings-of-the-aspect-s-of-part-s-were-given-tw",
          aspectName,
          part.id
        )
      );
    }
  }

  private writeCurry(node: TypeAST.Curried): number {
    const key = astContentKey(node);
    const flattened = flattenAnonymousBaseOperatorApplication(node);

    if (flattened?.fullyApplied && flattened.operator.type === "Operator") {
      const ids = flattened.args.map((arg) => this.write(arg));
      return this.add(key, (id) =>
        operatorCardTag(id, flattened.operator, ids)
      );
    }

    let current = this.write(node.base);
    getCurryChunks(node).forEach((chunk, step) => {
      const ids = [current, ...chunk.args.map((arg) => this.write(arg))];
      current = this.add(`${key}#${step}`, (id) =>
        operatorCardTag(
          id,
          {
            type: "Operator",
            opName: applyOperatorKeyForArgs(chunk.args.length),
          },
          ids
        )
      );
    });
    this.byKey.set(key, current);
    return current;
  }

  addRawCard(tag: (id: number) => CompoundTag): number {
    return this.add(`raw:${this.nextId}`, tag);
  }

  private add(key: string, tag: (id: number) => CompoundTag): number {
    const id = this.nextId++;
    this.cards.push({ id, tag: tag(id) });
    this.byKey.set(key, id);
    return id;
  }
}

type Emission =
  | { kind: "card"; index: number }
  | { kind: "part"; part: EmittedPart }
  | { kind: "item"; itemId: string; tag: CompoundTag; holds: number[] };

const emitCard = (
  writer: CardWriter,
  emissions: Emission[],
  index: number
): void => {
  const part = writer.partForCard(index);
  if (part !== undefined) emissions.push({ kind: "part", part });
  emissions.push({ kind: "card", index });
};

const inventoryOf = (writer: CardWriter, indices: number[]): ListTag =>
  listTag(
    indices.map(
      (index, slot) =>
        new CompoundTag({
          Count: byteTag(1),
          Slot: byteTag(slot),
          id: VARIABLE_ITEM_ID,
          tag: writer.cards[index]!.tag,
        })
    )
  );

const emitHeldParts = (
  writer: CardWriter,
  emissions: Emission[],
  indices: number[]
): void => {
  for (const index of indices) {
    const part = writer.partForCard(index);
    if (part !== undefined) emissions.push({ kind: "part", part });
  }
};

const writeHeldCards = (writer: CardWriter, cards: TypeAST.AST[]): number[] => {
  for (const card of cards) writer.write(card);
  const indices: number[] = [];
  for (const card of cards) {
    for (const index of writer.cardIndicesIn(card)) {
      if (!indices.includes(index)) indices.push(index);
    }
  }
  return indices.sort((a, b) => a - b);
};

const expandSource = (
  node: TypeAST.Source,
  writer: CardWriter,
  emissions: Emission[],
  warnings: string[]
): void => {
  if (node.type === "VarStore") {
    const indices = writeHeldCards(writer, node.value.cards);
    emitHeldParts(writer, emissions, indices);
    emissions.push({
      kind: "item",
      itemId: VARIABLESTORE_ITEM_ID,
      tag: new CompoundTag({ inventory: inventoryOf(writer, indices) }),
      holds: indices,
    });
    return;
  }

  const partType =
    node.type === "DisplayPanel"
      ? DISPLAY_PANEL_PART_TYPE
      : node.value.partType;
  const itemId = getPartItemId(partType);
  if (itemId === undefined) {
    warnings.push(
      localize(
        "message.warning.parser.s-is-not-a-part-this-tool-can-emit-as-an-item-so-its",
        partType
      )
    );
    return;
  }

  const indices = writeHeldCards(writer, node.value.inventory);
  emissions.push({
    kind: "item",
    itemId,
    tag: partTag(
      {
        id: writer.partIdFor(givenPartId(node.value.id, warnings)),
        partType,
        itemId,
        aspects: [],
        settings: node.value.settings,
      },
      warnings
    ),
    holds: [],
  });
  for (const index of indices) emitCard(writer, emissions, index);
};

const expandUnit = (
  node: TypeAST.AST,
  writer: CardWriter,
  emissions: Emission[],
  options: AstGiveOptions,
  warnings: string[]
): void => {
  if (isSourceNode(node)) {
    expandSource(node, writer, emissions, warnings);
    return;
  }

  if (node.type === "Delay") {
    const simulation = simulateDelay(node, options.targetTick ?? 0);
    const inputId = writer.write(node.value);
    const inputIndex = writer.cards.findIndex((card) => card.id === inputId);
    for (const index of writer.cardIndicesIn(node.value)) {
      if (index !== inputIndex) emitCard(writer, emissions, index);
    }

    const proxyId = writer.partIdFor(givenPartId(node.proxyId, warnings));
    const proxyCardId = writer.addRawCard(
      (id) =>
        new CompoundTag({
          _id: intTag(id),
          _type: DELAY_ITEM_ID,
          partId: intTag(proxyId),
        })
    );
    const proxyIndex = writer.cards.findIndex(
      (card) => card.id === proxyCardId
    );

    const historyNode: TypeAST.List = {
      type: "List",
      value: simulation.history,
    };
    const historyId = writer.write(historyNode);
    const historyIndex = writer.cards.findIndex(
      (card) => card.id === historyId
    );

    if (simulation.error !== undefined) warnings.push(simulation.error);

    const values = listTag(
      simulation.history.map((entry) => {
        const value = ASTtoOperator(entry);
        return new CompoundTag({
          value: ValueHelpers.serializeRaw(value),
          valueType: new StringTag(
            new iString(ValueHelpers.getTypeName(value))
          ),
        });
      })
    );

    const variableSlot = (slot: number, tag: CompoundTag): CompoundTag =>
      new CompoundTag({
        Count: byteTag(1),
        Slot: byteTag(slot),
        id: VARIABLE_ITEM_ID,
        tag,
      });

    const blockTag = new CompoundTag({
      proxyId: intTag(proxyId),
      capacity: intTag(node.capacity ?? 5),
      updateInterval: intTag(node.interval ?? 1),
      inventory: listTag([
        variableSlot(0, writer.cards[inputIndex]!.tag),
        variableSlot(2, writer.cards[proxyIndex]!.tag),
      ]),
      values,
    });

    emissions.push({
      kind: "item",
      itemId: DELAY_ITEM_ID,
      tag: new CompoundTag({
        proxyId: intTag(proxyId),
        BlockEntityTag: blockTag,
      }),
      holds: [inputIndex, proxyIndex],
    });
    emissions.push({ kind: "card", index: historyIndex });
    return;
  }

  if (node.type === "Display") {
    const operand = node.value;
    if (operand.type === "Card") {
      throw new StructuralParseError(
        localize(
          "message.error.parser.card-cannot-be-used-inside-a-call-give-it-a-name-of-"
        )
      );
    }
    const partType = DISPLAY_PANEL_PART_TYPE;
    const itemId = getPartItemId(partType);
    if (itemId === undefined) {
      throw new StructuralParseError(
        localize(
          "message.error.parser.s-is-not-an-item-this-tool-knows",
          partType
        )
      );
    }
    const before = writer.cards.length;
    const materializedOperand = writer.materializing
      ? (evaluateStaticAst(operand) ?? operand)
      : operand;
    writer.write(materializedOperand);
    const fresh: number[] = [];
    for (let index = before; index < writer.cards.length; index++) {
      fresh.push(index);
    }
    const held = writer.cardIndicesIn(materializedOperand);
    const cards = held.length > 0 ? held : fresh;
    emissions.push({
      kind: "item",
      itemId,
      tag: partTag(
        {
          id: writer.partIdFor(),
          partType,
          itemId,
          aspects: [],
        },
        warnings
      ),
      holds: [],
    });
    for (const index of cards) emitCard(writer, emissions, index);
    return;
  }

  if (node.type === "Card") {
    const inner = node.value;
    if (inner.type !== "NetworkCards") {
      throw new StructuralParseError(
        localize("message.error.parser.card-holds-no-cards")
      );
    }
    const preserve = (options.cardIds ?? "remap") === "preserve";
    if (preserve) {
      for (const definition of inner.definitions) {
        const parsed = Number(definition.name);
        if (Number.isFinite(parsed)) {
          writer.refs.set(definition.name, parsed);
        }
      }
    }
    for (const definition of inner.definitions) {
      const before = writer.cards.length;
      const id = writer.write(definition.node);
      const index = writer.cards.findIndex((card) => card.id === id);
      const parsed = Number(definition.name);
      if (
        preserve &&
        Number.isFinite(parsed) &&
        writer.cards.length === before + 1
      ) {
        writer.cards[before]!.tag = writer.cards[before]!.tag.set(
          "_id",
          intTag(parsed)
        );
      }
      emitCard(writer, emissions, index);
    }
    return;
  }

  const before = writer.cards.length;
  const foldable = writer.materializing || node.type === "Materialize";
  const folded = foldable ? evaluateStaticAst(node) : undefined;
  writer.write(folded ?? node);
  for (let index = before; index < writer.cards.length; index++) {
    emitCard(writer, emissions, index);
  }
};

const authoredPartIds = (node: TypeAST.AST): Set<number> => {
  const ids = new Set<number>();
  const visit = (current: TypeAST.AST): void => {
    if (current.type === "Reader") {
      const id = authoredPartId(current.value.partId);
      if (id !== undefined) ids.add(id);
    }
    if (isSourceNode(current)) {
      const id = authoredPartId(current.value.id);
      if (id !== undefined) ids.add(id);
      for (const card of getSourceCards(current)) visit(card);
      return;
    }
    if (isTransparent(current)) {
      visit((current as { value: TypeAST.AST }).value);
      return;
    }
    if (current.type === "NetworkCards") {
      for (const definition of current.definitions) visit(definition.node);
      return;
    }
    for (const child of applicationChildren(current)) visit(child);
  };
  visit(node);
  return ids;
};

export const astToGiveCommands = (
  inputAst: TypeAST.AST,
  options: AstGiveOptions = {}
): AstGiveOutput => {
  const ast = lowerLambdasInAst(inputAst);
  const layout = options.layout ?? "minimize";
  const shape = options.outputShape ?? "cards";
  const target = options.target ?? "@p";
  const markOverlong = options.markOverlong ?? true;
  const serializeOpts: SNBTSerializeOptions = {
    layout,
    indentation: options.indentation ?? 2,
  };
  const warnings: string[] = [];

  let root = ast;
  let wrapped = options.materialize ?? false;
  if (root.type === "Materialize") {
    root = root.value;
    wrapped = true;
  }
  if (root.type === "Display" && root.value.type === "Materialize") {
    root = { type: "Display", value: root.value.value };
    wrapped = true;
  }

  const preserveIds = (options.cardIds ?? "remap") === "preserve";
  const start = options.startVariableId ?? 0;
  const writer = new CardWriter(
    start,
    new PartIds(start, preserveIds ? authoredPartIds(root) : new Set<number>()),
    wrapped,
    preserveIds,
    warnings,
    options.entityUuidSeed ?? 0
  );
  const emissions: Emission[] = [];

  const units =
    root.type === "NetworkCards"
      ? root.definitions.map((definition) => definition.node)
      : [root];

  for (const unit of units) {
    expandUnit(unit, writer, emissions, options, warnings);
  }

  const command = (itemId: string, tag: CompoundTag): string =>
    `/give ${target} ${itemId}${TagToSNBT(tag, serializeOpts)}`;

  const lines: string[] = [];
  const placedParts = new Set<number>();
  const partCommand = (part: EmittedPart): void => {
    if (placedParts.has(part.id)) return;
    placedParts.add(part.id);
    lines.push(command(part.itemId, partTag(part, warnings)));
  };

  const givenCards = new Set<number>();
  const firstTime = (index: number): boolean => {
    if (givenCards.has(index)) return false;
    givenCards.add(index);
    return true;
  };

  const holders = new Map<number, string>();
  for (const emission of emissions) {
    if (emission.kind !== "item") continue;
    for (const index of emission.holds) holders.set(index, emission.itemId);
  }
  for (const emission of emissions) {
    if (emission.kind !== "card") continue;
    const holder = holders.get(emission.index);
    if (holder === undefined) continue;
    warnings.push(
      localize(
        "message.warning.parser.card-id-s-is-held-by-s-so-it-was-not-given-as-an-ite",
        writer.cards[emission.index]!.id,
        holder
      )
    );
  }

  if (shape === "cards") {
    for (const emission of emissions) {
      if (emission.kind === "part") {
        partCommand(emission.part);
      } else if (emission.kind === "item") {
        lines.push(command(emission.itemId, emission.tag));
      } else if (!holders.has(emission.index) && firstTime(emission.index)) {
        lines.push(
          command(VARIABLE_ITEM_ID, writer.cards[emission.index]!.tag)
        );
      }
    }
  } else {
    const emitItems = (): void => {
      for (const emission of emissions) {
        if (emission.kind === "item") {
          lines.push(command(emission.itemId, emission.tag));
        }
      }
    };
    const itemsLead = emissions[0]?.kind === "item";
    if (itemsLead) emitItems();
    const cards = emissions
      .filter((emission) => emission.kind === "card")
      .map((emission) => (emission as { index: number }).index)
      .filter((index) => !holders.has(index) && firstTime(index));
    for (let index = 0; index < cards.length; index += VARSTORE_CAPACITY) {
      const store = cards.slice(index, index + VARSTORE_CAPACITY);
      lines.push(
        command(
          VARIABLESTORE_ITEM_ID,
          new CompoundTag({ inventory: inventoryOf(writer, store) })
        )
      );
      for (const cardIndex of store) {
        const part = writer.partForCard(cardIndex);
        if (part !== undefined) partCommand(part);
      }
    }
    for (const emission of emissions) {
      if (emission.kind === "part") partCommand(emission.part);
    }
    if (!itemsLead) emitItems();
  }

  if (writer.entitySpawns.length > 0) {
    const summons = writer.entitySpawns.map((spawn) => {
      const data = new CompoundTag({
        ...(spawn.tag ?? {}),
        UUID: intArrayTag(uuidToInts(spawn.uuid)),
      });
      return `/summon ${spawn.id} ~ ~ ~ ${TagToSNBT(data, { layout: "minimize" })}`;
    });
    lines.unshift(...summons);
  }

  const overlong: { line: number; length: number }[] = [];
  const marked = lines.map((line, index) => {
    if (line.length <= CHAT_LIMIT) return line;
    overlong.push({ line: index, length: line.length });
    return markOverlong ? `${line}${overlongMarker(line.length)}` : line;
  });

  return { lines: marked, text: marked.join("\n"), warnings, overlong };
};
