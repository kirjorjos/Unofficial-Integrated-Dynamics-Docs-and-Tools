<script setup lang="ts">
import { computed, watch } from "vue";
import FitText from "./FitText.vue";
import RegistryIcon from "./RegistryIcon.vue";
import HoverMinecraftTooltip from "./HoverMinecraftTooltip.vue";
import VisualTransformerStep from "./VisualTransformerStep.vue";
import LabellerGuiView from "./LabellerGuiView.vue";
import MaterializerGuiView from "./MaterializerGuiView.vue";
import DelayGuiView from "./DelayGuiView.vue";
import {
  getDelayHistoryText,
  getDelayResultCard,
} from "pages-lib/visualTransformerLogic";
import {
  delayCapacity,
  delayInterval,
  simulateDocument,
} from "lib/transformers/delaySimulation";
import ReaderGuiView from "./ReaderGuiView.vue";
import {
  getReaderAspectDefaultValue,
  getReaderAspectOperatorDisplayText,
  getReaderClassByTypeName,
} from "lib/IntegratedDynamicsClasses/readers/readerRegistry";
import {
  isResolvedReaderSimulatedValueError,
  resolveReaderSimulatedValue,
} from "lib/IntegratedDynamicsClasses/readers/readerSimulatedValueResolver";
import { parseRecipeHandlerOperatorOpName } from "lib/IntegratedDynamicsClasses/readers/machineRecipeHandlers";
import type { ReaderStatic } from "lib/IntegratedDynamicsClasses/readers/ReaderBase";
import {
  ASTToCondensed,
  getExpandedVarName,
  operatorRegistry,
  resetExpandedVarCounter,
  getCurryTooltipKey,
  isTypeAssignable,
  evaluateFullyAppliedCurry,
  evaluateFullyAppliedCurryWithSteps,
  buildVariableValueByIdOperator,
  isVariableValueByIdReader,
  astContainsVariableValueByIdReader,
  type StepLikeWithNode,
} from "lib";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { localize } from "lib/i18n";
import { getAspectStrings } from "lib/i18n/aspects";
import {
  getOperatorStringsForClass,
  operatorFallbackLabel,
} from "lib/i18n/operators";
import { ASTtoOperator } from "lib/transformers/Operator";
import { CodeLineToAST } from "lib/transformers/CodeLine";
import { resolveOpaqueOperatorKey } from "lib/transformers/opaqueOperator";
import { astChildren } from "lib/transformers/astTraversal";
import { getOpaqueAtomType } from "pages-lib/visualTransformer";
import {
  BaseOperator,
  type LogicProgrammerRenderPatternKey,
} from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import {
  flattenAnonymousBaseOperatorApplication,
  getNodeComment,
} from "lib/transformers/helpers";
import { internalBugMessage } from "lib/transformers/parseErrors";
import { abstractDynamicParts } from "lib/transformers/lambdaAbstraction";
import { lowerLambdasInAst } from "lib/transformers/lambdaLowering";
import { astContentKey } from "lib/transformers/NetworkCards";
import {
  setLastInternalBugDetail,
  setLastInternalBugStep,
} from "lib/issueReporter";
import { iError } from "lib/IntegratedDynamicsClasses/typeWrappers/iError";
import tooltipInfo from "lib/generated/integratedDynamicsTooltipInfo.json";
import { LOGIC_PROGRAMMER_RENDER_PATTERNS } from "./logicProgrammerRenderPatterns";
import { toInfoLines } from "pages-lib/tooltipWidth";
import {
  getDisplayPanelVisual,
  getPanelVisualFromAst,
} from "lib/registry/valueVisual";
import {
  buildAspectCardTooltip,
  getDisplayPanelSourceStep,
  getMaterializerResultCard,
  getProxyPartIdForStep,
  getProxyResultCard,
  getReaderPartIdForStep,
  withCachedVisualSteps,
} from "pages-lib/visualTransformerLogic";

type OperatorClassLike = {
  new (normalizeSignature?: boolean): BaseOperator<any, any>;
  internalName?: string;
  operatorName?: string;
  stringsKey?: string;
  interactName?: string;
  kind?: string;
  symbol?: string;
  renderPattern?: LogicProgrammerRenderPatternKey;
};

type VisualStep = {
  id: string;
  title: string;
  searchLabel: string;
  panelLabel?: string;
  symbol: string;
  kind: "operator" | "value" | "labeller";
  sourceType: TypeAST.AST["type"];
  renderPattern?: LogicProgrammerRenderPatternKey;
  inputs: VisualCardRef[];
  output: string;
  detail?: string;
  node: TypeAST.AST;
  variableId: number;
  tooltip: TooltipData;
  tooltipOperatorKey?: TypeOperatorKey;
  expectedInputTypes?: string[];
  expectedOutputType?: string;
  forceOperatorTabActive?: boolean;
  workspaceMode?: "operatorValue" | "pattern";
  typeError?: string;
  comment?: string;
  delayHistory?: TypeAST.AST[];
  delayError?: string;
  delayTick?: number;
  delayInterval?: number;
  delayCapacity?: number;
  delayFrozen?: boolean;
};

type VisualCardRef = {
  name: string;
  type: TypeAST.AST["type"];
  variableId: number;
  tooltip: TooltipData;
  node?: TypeAST.AST;
};

type VisibleListEntry = {
  symbol: string;
  registryKey?: string;
  active: boolean;
  tabKind: "type" | "operator";
  color: string;
};

type TooltipData = {
  title: string;
  lines: string[];
};

type OperatorSignatureLine = {
  prefix: string;
  label: string;
  color: string;
};

const LOGIC_PROGRAMMER_DATA_TYPE_TABS = [
  "Boolean",
  "Integer",
  "Double",
  "Long",
  "String",
  "List",
  "Operator",
  "NBT",
  "Block",
  "Item",
  "Entity",
  "Fluid",
  "Ingredients",
  "Recipe",
] as const;

type ValueTypeColor = {
  primary: string;
  alt?: string;
};

const LOGIC_PROGRAMMER_TYPE_COLORS: Record<string, ValueTypeColor> = {
  Any: { primary: "#000000", alt: "#ffffff" },
  Number: { primary: "#ffaa00" },
  Named: { primary: "#ff5555" },
  UniquelyNamed: { primary: "#ff5555" },
  Nullable: { primary: "#ff55ff" }, // Bright to signify error
  Boolean: { primary: "#2b2fe7" },
  Integer: { primary: "#f39604" },
  Double: { primary: "#ebea17" },
  Long: { primary: "#d7fe17" },
  String: { primary: "#fa0a0d" },
  List: { primary: "#af0301" },
  Operator: { primary: "#2be72f" },
  NBT: { primary: "#00aaaa" },
  Block: { primary: "#aaaaaa" },
  Item: { primary: "#aaaaaa" },
  Entity: { primary: "#aaaaaa" },
  Fluid: { primary: "#aaaaaa" },
  Ingredients: { primary: "#aaaaaa" },
  Recipe: { primary: "#aaaaaa" },
  Null: { primary: "#ff55ff" },
};

const getTypeColor = (typeName: string): string => {
  return LOGIC_PROGRAMMER_TYPE_COLORS[typeName]?.primary ?? "#f0f0f0";
};

const props = withDefaults(
  defineProps<{
    ast: TypeAST.AST;
    startVariableId: number;
    showStepNumbers?: boolean;
    showStepTitles?: boolean;
    operatorPreviewMode?: "value" | "pattern";
    forceShowOutputCard?: boolean;
    reproUrl?: string;
    renderStepId?: string;
    discoveryOnly?: boolean;
    showDisplayPanels?: boolean;
    labeller?: boolean;
    targetTick?: number;
  }>(),
  { showDisplayPanels: true }
);

const emit = defineEmits<{
  (event: "steps", ids: string[]): void;
}>();

const SHIFT_HELD_TOOLTIP_INFO = tooltipInfo as Record<string, string>;
const VARIABLE_CARD_NAME_KEY = "ui.common.visual.variableCard";
const VARIABLE_CARD_ID_TEMPLATE_KEY = "ui.common.visual.variableIdLine";
const VARIABLE_CARD_INFO_KEY = "item.integrateddynamics.variable.info";
const VALUE_TYPE_NAME_TEMPLATE_KEY = "ui.common.visual.typeLine";
const VALUE_TEMPLATE_KEY = "ui.common.visual.valueLine";
const OPERATOR_NAME_TEMPLATE_KEY = "ui.common.visual.operatorLine";
const OPERATOR_CATEGORY_TEMPLATE_KEY = "ui.common.visual.categoryLine";
const OPERATOR_INPUT_TYPE_TEMPLATE_KEY = "ui.common.visual.inputTypeLine";
const OPERATOR_OUTPUT_TYPE_TEMPLATE_KEY = "ui.common.visual.outputTypeLine";
const OPERATOR_VARIABLE_IDS_TEMPLATE_KEY = "ui.common.visual.variableIdsLine";
const OPERATOR_SIGNATURE_TEMPLATE_KEY = "ui.common.visual.signatureLine";
const EXPECTED_INPUT_TYPE_TEMPLATE_KEY = "ui.common.visual.expectedInputLine";
const EXPECTED_OUTPUT_TYPE_TEMPLATE_KEY = "ui.common.visual.expectedOutputLine";

const publicAsset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

const formatVariableId = (value: number): string => `${value}`;

const getCardTitle = (name: string): string => {
  const trimmed = name.trim();
  return trimmed ? `§o${trimmed}` : localize(VARIABLE_CARD_NAME_KEY);
};

type ValueTypeTooltipMeta = {
  label: string;
  labelKey?: string;
  colorCode: string;
  altColorCode?: string;
  infoKey?: string;
};

const VALUE_TYPE_TOOLTIP_META: Record<string, ValueTypeTooltipMeta> = {
  Any: {
    label: "Any",
    labelKey: "ui.common.visual.any",
    colorCode: "§0",
    altColorCode: "§f",
    infoKey: "valuetype.integrateddynamics.any.info",
  },
  Number: {
    label: "Number",
    colorCode: "§6",
    infoKey: "valuetype.integrateddynamics.number.info",
  },
  Named: {
    label: "Named",
    labelKey: "ui.common.visual.named",
    colorCode: "§c",
    infoKey: "valuetype.integrateddynamics.named.info",
  },
  UniquelyNamed: {
    label: "Uniquely Named",
    labelKey: "ui.common.visual.uniquelyNamed",
    colorCode: "§c",
    infoKey: "valuetype.integrateddynamics.uniquely_named.info",
  },
  Nullable: {
    label: "Nullable",
    colorCode: "§8",
  },
  Boolean: {
    label: "Boolean",
    colorCode: "§1",
  },
  Integer: {
    label: "Integer",
    colorCode: "§6",
  },
  Double: {
    label: "Double",
    colorCode: "§e",
  },
  Long: {
    label: "Long",
    colorCode: "§e",
  },
  String: {
    label: "String",
    colorCode: "§c",
  },
  Operator: {
    label: "Operator",
    colorCode: "§2",
    infoKey: "valuetype.integrateddynamics.operator.info",
  },
  NBT: {
    label: "NBT",
    colorCode: "§3",
  },
  List: {
    label: "List",
    colorCode: "§4",
  },
  Block: {
    label: "Block",
    colorCode: "§7",
  },
  Item: {
    label: "Item",
    colorCode: "§7",
  },
  Entity: {
    label: "Entity",
    colorCode: "§7",
  },
  Fluid: {
    label: "Fluid",
    colorCode: "§7",
  },
  Ingredients: {
    label: "Ingredients",
    colorCode: "§7",
  },
  Recipe: {
    label: "Recipe",
    colorCode: "§7",
  },
};

const getValueTypeMeta = (typeName: string): ValueTypeTooltipMeta => {
  const meta =
    VALUE_TYPE_TOOLTIP_META[typeName === "Variable" ? "Operator" : typeName];

  if (!meta) {
    return { label: typeName, colorCode: "§f" };
  }

  return meta.labelKey ? { ...meta, label: localize(meta.labelKey) } : meta;
};

const getValueTypeMetaForAst = (
  type: TypeAST.AST["type"]
): ValueTypeTooltipMeta => {
  if (type === "Null") return getValueTypeMeta("Any");
  return getValueTypeMeta(type);
};

const getTooltipInfoLines = (infoKey?: string): string[] => {
  if (!infoKey) return [];

  return toInfoLines(SHIFT_HELD_TOOLTIP_INFO[infoKey] ?? "");
};

const getOperatorClass = (
  opName: TypeOperatorKey
): OperatorClassLike | undefined => {
  return operatorRegistry[
    opName as keyof typeof operatorRegistry
  ] as unknown as OperatorClassLike | undefined;
};

const getOperatorTooltipMeta = (opName: TypeOperatorKey) => {
  const operatorClass = getOperatorClass(opName);
  if (!operatorClass) {
    return {
      displayName: opName,
      categoryName: "Operator",
      symbol: opName,
      inputTypes: [] as string[],
      outputType: "Any",
      tooltipInfo: undefined as string | undefined,
      fullName: opName,
    };
  }

  const operator = new operatorClass(false);
  const signature = operator.getParsedSignature();
  const inputTypes = Array.from({ length: signature.getArity() }, (_, index) =>
    signature.getInput(index).getRootType()
  );

  return {
    displayName: operator.getDisplayOperatorName(),
    categoryName: operator.getCategoryName(),
    symbol: operator.symbol,
    inputTypes,
    outputType: signature.getOutput(-1).getRootType(),
    tooltipInfo: operator.tooltipInfo,
    fullName: operator.getFullDisplayName(),
  };
};

const cloneAstWithoutVarNames = (ast: TypeAST.AST): TypeAST.AST => {
  switch (ast.type) {
    case "Curry":
      return {
        type: "Curry",
        base: cloneAstWithoutVarNames(ast.base) as TypeAST.Operator,
        args: ast.args.map(cloneAstWithoutVarNames),
      };
    case "Pipe":
      return {
        type: "Pipe",
        op1: cloneAstWithoutVarNames(ast.op1) as TypeAST.Operator,
        op2: cloneAstWithoutVarNames(ast.op2) as TypeAST.Operator,
      };
    case "Pipe2":
      return {
        type: "Pipe2",
        op1: cloneAstWithoutVarNames(ast.op1) as TypeAST.Operator,
        op2: cloneAstWithoutVarNames(ast.op2) as TypeAST.Operator,
        op3: cloneAstWithoutVarNames(ast.op3) as TypeAST.Operator,
      };
    case "Flip":
      return {
        type: "Flip",
        arg: cloneAstWithoutVarNames(ast.arg) as TypeAST.Operator,
      };
    case "List":
      return {
        type: "List",
        value: ast.value.map(cloneAstWithoutVarNames),
      };
    case "Delay":
      return {
        type: "Delay",
        value: cloneAstWithoutVarNames(ast.value),
        ...(ast.interval !== undefined ? { interval: ast.interval } : {}),
        ...(ast.capacity !== undefined ? { capacity: ast.capacity } : {}),
        ...(ast.freezeAt !== undefined ? { freezeAt: ast.freezeAt } : {}),
        ...(ast.seeds ? { seeds: ast.seeds.map(cloneAstWithoutVarNames) } : {}),
      };
    case "Variable":
      return {
        type: "Variable",
        ...(ast.id !== undefined ? { id: ast.id } : {}),
        ...(ast.label !== undefined ? { label: ast.label } : {}),
        ...(ast.valueType !== undefined ? { valueType: ast.valueType } : {}),
      };
    case "Param":
      return {
        type: "Param",
        index: ast.index,
        ...(ast.binderDepth !== undefined
          ? { binderDepth: ast.binderDepth }
          : {}),
        ...(ast.name !== undefined ? { name: ast.name } : {}),
      };
    case "Lambda":
      return {
        type: "Lambda",
        params: ast.params.map((param) => ({ ...param })),
        body: cloneAstWithoutVarNames(ast.body),
        ...(ast.text !== undefined ? { text: ast.text } : {}),
      };
    case "Operator":
      return {
        type: "Operator",
        opName: ast.opName,
      };
    case "Integer":
      return { type: "Integer", value: ast.value };
    case "Long":
      return { type: "Long", value: ast.value };
    case "Double":
      return { type: "Double", value: ast.value };
    case "String":
      return { type: "String", value: ast.value };
    case "Boolean":
      return { type: "Boolean", value: ast.value };
    case "Null":
      return { type: "Null" };
    case "NBT":
      return { type: "NBT", value: ast.value };
    case "Block":
      return { type: "Block", value: ast.value };
    case "Item":
      return { type: "Item", value: ast.value };
    case "Fluid":
      return { type: "Fluid", value: ast.value };
    case "Entity":
      return { type: "Entity", value: ast.value };
    case "Ingredients":
      return {
        type: "Ingredients",
        value: {
          items: (ast.value.items ?? []).map((item) =>
            cloneAstWithoutVarNames(item)
          ) as TypeAST.Item[],
          fluids: (ast.value.fluids ?? []).map((fluid) =>
            cloneAstWithoutVarNames(fluid)
          ) as TypeAST.Fluid[],
          energy: (ast.value.energy ?? []).map((energy) =>
            cloneAstWithoutVarNames(energy)
          ) as TypeAST.Long[],
        },
      };
    case "Recipe":
      return {
        type: "Recipe",
        value: {
          input: cloneAstWithoutVarNames(
            ast.value.input
          ) as TypeAST.Ingredients,
          output: cloneAstWithoutVarNames(
            ast.value.output
          ) as TypeAST.Ingredients,
          inputReuseable: ast.value.inputReuseable,
        },
      };
    case "Reader":
      return {
        type: "Reader",
        value: {
          reader: ast.value.reader,
          partId: ast.value.partId,
          aspect: ast.value.aspect,
          settings: ast.value.settings,
          simulatedOutput: ast.value.simulatedOutput
            ? cloneAstWithoutVarNames(ast.value.simulatedOutput)
            : undefined,
        },
      };
    case "NetworkCards":
      return {
        type: "NetworkCards",
        definitions: ast.definitions.map((def) => ({
          name: def.name,
          node: cloneAstWithoutVarNames(def.node),
        })),
      };
    case "Materialize":
      return {
        type: "Materialize",
        value: cloneAstWithoutVarNames(ast.value),
      };
    case "Proxy":
      return {
        type: "Proxy",
        ...(ast.value === undefined
          ? {}
          : { value: cloneAstWithoutVarNames(ast.value) }),
        ...(ast.proxyId === undefined ? {} : { proxyId: ast.proxyId }),
      };
    case "Dynamic":
      return {
        type: "Dynamic",
        value: cloneAstWithoutVarNames(ast.value),
      };
    case "Static":
      return {
        type: "Static",
        value: cloneAstWithoutVarNames(ast.value),
      };
    case "Display":
      return {
        type: "Display",
        value: cloneAstWithoutVarNames(ast.value),
      };
    case "Card":
      return {
        type: "Card",
        value: cloneAstWithoutVarNames(ast.value),
      };
    case "VarStore":
      return {
        type: "VarStore",
        value: {
          id: ast.value.id,
          cards: ast.value.cards.map(cloneAstWithoutVarNames),
        },
      };
    case "DisplayPanel":
      return {
        type: "DisplayPanel",
        value: {
          id: ast.value.id,
          settings: ast.value.settings,
          inventory: ast.value.inventory.map(cloneAstWithoutVarNames),
        },
      };
    case "Writer":
    case "Exporter":
    case "Importer":
      return {
        type: ast.type,
        value: {
          partType: ast.value.partType,
          id: ast.value.id,
          settings: ast.value.settings,
          inventory: ast.value.inventory.map(cloneAstWithoutVarNames),
        },
      };
  }
};

const getCompactValueTextForAst = (ast: TypeAST.AST): string => {
  switch (ast.type) {
    case "String":
      return ast.value;
    case "Boolean":
      return String(ast.value);
    case "Integer":
    case "Long":
    case "Double":
      return ast.value;
    case "Null":
      return "null";
    case "NBT":
      return JSON.stringify(ast.value);
    case "List":
      return `[${ast.value.map(getCompactValueTextForAst).join(", ")}]`;
    case "Operator": {
      const parsed = parseRecipeHandlerOperatorOpName(ast.opName);
      if (parsed) {
        return getAspectStrings("machine", parsed.aspect).fullDisplayName;
      }
      return ASTToCondensed(cloneAstWithoutVarNames(ast));
    }
    case "Block":
    case "Item":
    case "Fluid":
    case "Entity":
    case "Ingredients":
    case "Recipe": {
      const value = ASTtoOperator(cloneAstWithoutVarNames(ast));
      if ("getName" in value && typeof value.getName === "function") {
        return value.getName().valueOf();
      }
      break;
    }
    case "Reader": {
      const readerClass = getReaderClassByTypeName(ast.value.reader);
      if (ast.value.simulatedOutput && readerClass) {
        const resolved = resolveReaderSimulatedValue(
          readerClass,
          ast.value.aspect,
          ast.value.simulatedOutput
        );
        if (resolved.ok) return getCompactValueTextForAst(resolved.value);
      }
      return readerClass
        ? getReaderAspectDefaultValue(readerClass, ast.value.aspect)
        : "";
    }
    case "Proxy":
      return ast.value === undefined
        ? ""
        : getCompactValueTextForAst(ast.value);
    case "Variable":
      if (ast.opaque === true) return ast.label ?? "";
      return ast.label !== undefined
        ? `@${ast.label}`
        : ast.id !== undefined
          ? `@${ast.id}`
          : "";
  }

  return ASTToCondensed(cloneAstWithoutVarNames(ast));
};

const getCompactValueText = (
  step: Pick<VisualStep, "sourceType" | "detail" | "node">
): string => {
  if (step.sourceType === "Operator" && step.detail) {
    return getOperatorTooltipMeta(step.detail as TypeOperatorKey).fullName;
  }

  return getCompactValueTextForAst(step.node);
};

const getOperatorDisplay = (opName: TypeOperatorKey) => {
  const operatorClass = operatorRegistry[
    opName as keyof typeof operatorRegistry
  ] as unknown as OperatorClassLike | undefined;

  const strings = operatorClass
    ? getOperatorStringsForClass(operatorClass)
    : undefined;

  return {
    title:
      strings?.displayName ||
      (operatorClass ? operatorFallbackLabel(operatorClass) : opName),
    searchLabel: operatorClass?.operatorName ?? "Filter",
    panelLabel: strings?.fullDisplayName || opName,
    symbol: operatorClass?.symbol ?? opName,
    renderPattern: operatorClass?.renderPattern ?? "NONE",
  };
};

const getOperatorInternalName = (
  opName: TypeOperatorKey
): string | undefined => {
  return getOperatorClass(opName)?.internalName;
};

const getVirtualOperatorDisplay = (
  key: "apply" | "pipe" | "pipe2" | "flip"
) => {
  const displayNames: Record<typeof key, string> = {
    apply: localize("ui.common.visual.apply"),
    pipe: "Virtual Piped",
    pipe2: "Virtual Piped 2",
    flip: "Virtual Flipped",
  };

  const registryKeyMap = {
    apply: "OPERATOR_APPLY",
    pipe: "OPERATOR_PIPE",
    pipe2: "OPERATOR_PIPE2",
    flip: "OPERATOR_FLIP",
  } as const;
  const operatorClass = operatorRegistry[registryKeyMap[key]] as unknown as
    | OperatorClassLike
    | undefined;

  if (!operatorClass) {
    return {
      title: displayNames[key],
      searchLabel: key,
      symbol: key,
      renderPattern: "NONE" as const,
    };
  }

  return {
    title: displayNames[key],
    searchLabel: operatorClass.operatorName ?? key,
    symbol: operatorClass.symbol ?? key,
    renderPattern: operatorClass.renderPattern ?? "NONE",
  };
};

const getValueTypeSearchLabel = (type: TypeAST.AST["type"]): string => {
  switch (type) {
    case "Boolean":
    case "Integer":
    case "Double":
    case "Long":
    case "String":
    case "List":
    case "Operator":
    case "NBT":
    case "Block":
    case "Item":
    case "Entity":
    case "Fluid":
    case "Ingredients":
    case "Recipe":
      return type;
    case "Null":
      return "Any";
    case "Variable":
      return "Operator";
    default:
      return type;
  }
};

const valueTypeDisplayEntries = LOGIC_PROGRAMMER_DATA_TYPE_TABS.map((tab) => ({
  symbol: tab,
  matchString: tab.toLowerCase(),
  registryKey: undefined as string | undefined,
  tabKind: "type" as const,
  color: getTypeColor(tab),
}));

const getValueTypeDisplayEntries = () => valueTypeDisplayEntries;

const getValueTypeTextureName = (type: string): string => {
  switch (type) {
    case "Boolean":
      return "boolean";
    case "Integer":
      return "integer";
    case "Double":
      return "double";
    case "Long":
      return "long";
    case "String":
      return "string";
    case "List":
      return "list";
    case "Operator":
    case "Curry":
    case "Pipe":
    case "Pipe2":
    case "Flip":
      return "operator";
    case "NBT":
      return "nbt";
    case "Block":
    case "Item":
    case "Entity":
    case "Fluid":
    case "Ingredients":
    case "Recipe":
      return "object";
    case "Number":
      return "number";
    case "Named":
      return "named";
    case "Nullable":
      return "nullable";
    default:
      return "any";
  }
};

const isItemStackBackedValueType = (type: TypeAST.AST["type"]) =>
  type === "Item" || type === "Block" || type === "Fluid";

const getRegistryIconForNode = (
  node: TypeAST.AST | null | undefined
): { kind: "item" | "block" | "fluid"; id: string } | null => {
  const visual = getPanelVisualFromAst(node);
  if (!visual) return null;
  if (visual.kind === "item") {
    return { kind: visual.isBlock ? "block" : "item", id: visual.id };
  }
  if (visual.kind === "fluid") {
    return { kind: "fluid", id: visual.id };
  }
  return null;
};

const hexToRgb = (hex: string) => {
  const normalized = hex.replace("#", "");
  const value = Number.parseInt(normalized, 16);
  return {
    r: (value >> 16) & 255,
    g: (value >> 8) & 255,
    b: value & 255,
  };
};

const smoothChannel = (channel: number, active: boolean) =>
  Math.round(255 - (255 - channel) / (active ? 2 : 4));

const getEntryStyle = (entry: VisibleListEntry) => {
  const { r, g, b } = hexToRgb(entry.color);
  const sr = smoothChannel(r, entry.active);
  const sg = smoothChannel(g, entry.active);
  const sb = smoothChannel(b, entry.active);

  return {
    backgroundColor: `rgba(${sr}, ${sg}, ${sb}, ${entry.active ? 0.45 : 0.28})`,
  };
};

const getCardName = (ast: TypeAST.AST): string => {
  if (ast.varName) return ast.varName;
  return getExpandedVarName(ast);
};

const getExpandedCurryChunks = (
  ast: TypeAST.Curried
): { node: TypeAST.Curried; args: TypeAST.AST[] }[] => {
  const flattened = flattenAnonymousBaseOperatorApplication(ast);

  if (flattened?.fullyApplied) {
    return [];
  }

  const chunks: { node: TypeAST.Curried; args: TypeAST.AST[] }[] = [];
  const isApplyN =
    ast.base.type === "Operator" &&
    getOperatorInternalName(ast.base.opName) ===
      "integrateddynamics:operator_apply_n";

  let currentBase = ast.base;
  let index = 0;

  while (index < ast.args.length) {
    let take = 1;
    if (isApplyN && index === 0 && ast.args.length >= 2) {
      take = 2;
    }

    const chunkArgs = ast.args.slice(index, index + take);
    const isLast = index + take === ast.args.length;
    const chunkNode: TypeAST.Curried = {
      type: "Curry",
      base: currentBase,
      args: chunkArgs,
    };
    const namedChunk: TypeAST.Curried = {
      ...chunkNode,
      varName: isLast
        ? ast.varName || getExpandedVarName(chunkNode)
        : getExpandedVarName(chunkNode),
    };

    chunks.push({
      node: namedChunk,
      args: chunkArgs,
    });

    currentBase = namedChunk;
    index += take;
  }

  return chunks;
};

const primitiveDetail = (ast: TypeAST.AST): string | undefined => {
  switch (ast.type) {
    case "String":
      return ast.value;
    case "Boolean":
      return String(ast.value);
    case "Integer":
    case "Long":
    case "Double":
      return ast.value;
    case "Null":
      return "null";
    case "NBT":
      return JSON.stringify(ast.value);
    case "Variable":
      if (ast.opaque === true) return ast.label ?? "";
      return ast.label !== undefined ? `@${ast.label}` : `@${ast.id}`;
    case "Param":
      return ast.name ?? `p${ast.index}`;
    default:
      return undefined;
  }
};

const getOperatorValueSignatureText = (opName: TypeOperatorKey): string => {
  const operatorClass = getOperatorClass(opName);
  if (!operatorClass) return "";

  const signature = new ParsedSignature(
    new operatorClass(false).getParsedSignature().getAst(),
    false
  ).toFlatSignature();

  return signature
    .map((typeName) => {
      const meta = getValueTypeMeta(typeName);
      return `${meta.altColorCode ?? meta.colorCode}${meta.label}`;
    })
    .join(" §r-> ");
};

const runtimeErrors = new WeakMap<
  TypeAST.AST,
  { message: string; isIError: boolean }
>();

/**
 * Recursively checks whether an AST contains any Flip/Pipe/Pipe2 (serializer)
 * node, either as the Curry base, in the Curry args, or nested inside a List /
 * Recipe / Ingredients value.
 */
const astContainsOpaqueVariable = (node: TypeAST.AST): boolean => {
  if (node.type === "Variable" && node.opaque === true) return true;
  return astChildren(node).some(astContainsOpaqueVariable);
};

const astContainsSerializerNode = (node: TypeAST.AST): boolean => {
  switch (node.type) {
    case "Flip":
    case "Pipe":
    case "Pipe2":
      return true;
    case "Curry":
      return (
        astContainsSerializerNode(node.base as TypeAST.AST) ||
        node.args.some(astContainsSerializerNode)
      );
    case "List":
      return node.value.some(astContainsSerializerNode);
    case "Ingredients":
      return (
        (node.value.items ?? []).some(astContainsSerializerNode) ||
        (node.value.fluids ?? []).some(astContainsSerializerNode) ||
        (node.value.energy ?? []).some(astContainsSerializerNode)
      );
    case "Recipe":
      return (
        astContainsSerializerNode(node.value.input) ||
        astContainsSerializerNode(node.value.output)
      );
    default:
      return false;
  }
};

/**
 * Fallback display text for a step whose AST contains a Flip/Pipe/Pipe2 node
 * that can't be constructed (e.g. flipping an operator with fewer than two
 * inputs). Walks the Curry base chain to find the outermost serializer and
 * shows its virtual display title.
 */
const getSerializerFallbackText = (
  step: Pick<VisualStep, "output" | "node">
): string => {
  let current: TypeAST.AST = step.node;
  while (current.type === "Curry") {
    current = current.base as TypeAST.AST;
  }
  if (current.type === "Flip") return getVirtualOperatorDisplay("flip").title;
  if (current.type === "Pipe") return getVirtualOperatorDisplay("pipe").title;
  if (current.type === "Pipe2") return getVirtualOperatorDisplay("pipe2").title;
  return step.output || "";
};

/**
 * Whether a runtime value is an operator (any Operator subclass — e.g. a
 * CurriedOperator that still expects arguments, or a Flip/Pipe value).
 * Plain value types (Integer, iString, Block, ...) don't expose getFn.
 */
const isOperatorValue = (value: any): boolean =>
  value != null &&
  typeof value === "object" &&
  typeof value.getFn === "function";

/**
 * Renders an operator instance as "<name> ::\n<signature>" so that
 * operator-valued results (e.g. an arity-1 curried operator) display their
 * signature instead of "[object Object]".
 */
const getOperatorSignatureText = (op: any): string => {
  const sig =
    typeof op.getParsedSignature === "function"
      ? op.getParsedSignature()
      : op.getSignatureNode();
  const name =
    typeof op.getName === "function" ? String(op.getName().valueOf()) : "";
  const flatSig = new ParsedSignature(sig.getAst(), false).toFlatSignature();
  const indent = "\u00A0";
  const sigLines = flatSig
    .map((type: string, i: number) => (i === 0 ? type : `${indent}-> ${type}`))
    .join("\n");
  return `${name} ::\n${sigLines}`;
};

/**
 * Display name for Named value objects (Block/Item/Fluid/Entity/Ingredients/
 * Recipe) via getName(), or undefined when not applicable.
 */
const getNamedValueText = (value: any): string | undefined => {
  if (typeof value?.getName !== "function") return undefined;
  try {
    const name = value.getName();
    if (name != null && typeof name.valueOf === "function") {
      return String(name.valueOf());
    }
  } catch {
    // fall through
  }
  return undefined;
};

/**
 * Safely stringifies a scalar for the display panel. Never renders
 * "[object Object]": raw objects with no primitive form return "".
 */
const getScalarDisplayText = (value: any): string => {
  if (value == null) return String(value);
  if (typeof value !== "object") return String(value);
  let raw: any = value;
  try {
    if (typeof value.toJSON === "function") {
      return JSON.stringify(value.toJSON()) ?? "";
    }
    if (typeof value.valueOf === "function") raw = value.valueOf();
  } catch {
    // fall through
  }
  if (raw === value) return "";
  if (raw !== null && typeof raw === "object") return "";
  return String(raw);
};

const VALUE_NODE_TYPES = new Set<string>([
  "Integer",
  "Long",
  "Double",
  "Boolean",
  "Null",
  "NBT",
  "Block",
  "Item",
  "Fluid",
  "Entity",
  "Ingredients",
  "Recipe",
  "Reader",
  "Variable",
]);

const DIRECT_LIST_ELEMENT_TYPES = new Set<string>([
  "Integer",
  "Long",
  "Double",
  "String",
  "Boolean",
  "Null",
  "NBT",
  "Block",
  "Item",
  "Fluid",
  "Entity",
  "Ingredients",
  "Recipe",
  "Operator",
  "Variable",
]);

const isDirectListStep = (step: VisualStep): boolean => {
  const node = step.node;
  if (!node || node.type !== "List") return false;
  const elements = (node as TypeAST.List).value;
  if (elements.length === 0) return false;
  const firstType = elements[0]!.type;
  if (!DIRECT_LIST_ELEMENT_TYPES.has(firstType)) return false;
  return elements.every((element) => element.type === firstType);
};

const getDirectListElements = (step: VisualStep): TypeAST.AST[] => {
  const node = step.node;
  return node?.type === "List" ? (node as TypeAST.List).value : [];
};

const parseOpaqueListLiteral = (
  node: TypeAST.Variable
): TypeAST.List | undefined => {
  if (node.opaque !== true) return undefined;
  const label = (node.label ?? "").trim();
  if (!label.startsWith("[") || !label.endsWith("]")) return undefined;
  try {
    const parsed = CodeLineToAST(label);
    return parsed.type === "List" ? (parsed as TypeAST.List) : undefined;
  } catch {
    return undefined;
  }
};

const getDisplayPanelText = (
  step: Pick<
    VisualStep,
    | "output"
    | "node"
    | "kind"
    | "tooltipOperatorKey"
    | "sourceType"
    | "detail"
    | "delayHistory"
  >,
  allSteps: StepLikeWithNode[],
  harden = false
): string => {
  const flattenSignature = (sig: any): string[] => {
    const parsed = new ParsedSignature(sig.getAst(), false);
    return (harden ? parsed.rewrite() : parsed).toFlatSignature();
  };
  if (step.kind === "labeller") return step.output;
  if (step.sourceType === "Delay") {
    return getDelayHistoryText(step);
  }
  if (
    step.node?.type === "Variable" &&
    step.node.opaque === true &&
    getOpaqueAtomType(step.node) !== "Operator"
  ) {
    return getCompactValueTextForAst(step.node);
  }
  if (
    step.sourceType === "String" &&
    step.detail &&
    step.detail !== step.output
  ) {
    return step.detail;
  }
  // For List types, show each element as a bullet point
  if (step.sourceType === "List") {
    const elements = Array.isArray((step.node as any)?.value)
      ? ((step.node as any).value as TypeAST.AST[])
      : [];
    if (elements.length === 0) return "";
    return elements
      .map((elem: TypeAST.AST) => `- ${getCompactValueTextForAst(elem)}`)
      .join("\n");
  }
  if (step.node) {
    const nodeType = step.node.type;

    if (nodeType === "Reader") {
      const readerClass = getReaderClassByTypeName(step.node.value.reader);
      if (readerClass && step.node.value.simulatedOutput) {
        const resolved = resolveReaderSimulatedValue(
          readerClass,
          step.node.value.aspect,
          step.node.value.simulatedOutput
        );
        if (resolved.ok && resolved.value.type === "Operator") {
          const compact = getCompactValueTextForAst(resolved.value);
          return (
            getReaderAspectOperatorDisplayText(
              readerClass,
              step.node.value.aspect,
              compact
            ) ?? compact
          );
        }
      }
      if (readerClass) {
        const operatorText = getReaderAspectOperatorDisplayText(
          readerClass,
          step.node.value.aspect
        );
        if (operatorText) return operatorText;
      }
    }

    // Plain value nodes (numbers, booleans, named values, ...) have no
    // operator instance — show the value directly instead of an empty panel.
    if (step.node.type === "Variable" && step.node.opaque === true) {
      if (getOpaqueAtomType(step.node) !== "Operator") {
        return getCompactValueTextForAst(step.node);
      }
    } else if (VALUE_NODE_TYPES.has(nodeType)) {
      return getCompactValueTextForAst(step.node);
    }

    // For serializer types (Flip, Pipe, Pipe2), try to resolve the
    // signature from the AST node directly. If ASTtoOperator fails
    // (e.g. Flip on an arity-1 operator), fall back to showing just
    // the operator name — don't store an error for this.
    if (nodeType === "Flip" || nodeType === "Pipe" || nodeType === "Pipe2") {
      const opKey = step.tooltipOperatorKey;
      if (opKey) {
        // Map tooltip keys to virtual operator keys
        const virtualKeyMap: Record<
          string,
          "flip" | "pipe" | "pipe2" | "apply"
        > = {
          OPERATOR_FLIP: "flip",
          OPERATOR_PIPE: "pipe",
          OPERATOR_PIPE2: "pipe2",
          OPERATOR_APPLY: "apply",
          OPERATOR_APPLY_2: "apply",
          OPERATOR_APPLY_3: "apply",
          OPERATOR_APPLY_0: "apply",
          OPERATOR_APPLY_N: "apply",
        };
        const virtualKey = virtualKeyMap[opKey];
        if (virtualKey) {
          const operatorDisplay = getVirtualOperatorDisplay(virtualKey);
          // Try to get the resolved operator signature — may fail for
          // invalid Flip/Pipe/Pipe2 constructs (e.g. flipping an arity-1 op)
          try {
            const op = ASTtoOperator(step.node, {
              tolerateInvalidFlip: true,
            }) as any;
            const resolvedSig = op.getParsedSignature();
            const flatSig = flattenSignature(resolvedSig);
            const indent = "\u00A0";
            const sigLines = flatSig
              .map((type: string, i: number) =>
                i === 0 ? type : `${indent}-> ${type}`
              )
              .join("\n");
            return `${operatorDisplay.title} ::\n${sigLines}`;
          } catch {
            // Can't resolve the operator — show just the display name
            return operatorDisplay.title;
          }
        }
      }
      return "";
    }

    try {
      if (
        step.node.type === "Variable" &&
        step.node.opaque === true &&
        getOpaqueAtomType(step.node) === "Operator" &&
        !(step.kind === "operator" && step.sourceType === "Operator")
      ) {
        throw new Error(`Unsupported opaque atom: ${step.node.label ?? ""}`);
      }
      const op = ASTtoOperator(step.node, {
        tolerateInvalidFlip: true,
      }) as any;

      // For Curry types, show the resolved value when fully applied,
      // or operator name + signature when partially applied
      if (nodeType === "Curry") {
        if (typeof (op as any).getName !== "function") {
          return "";
        }
        const sig = (op as any).getParsedSignature();
        const hasVarById = astContainsVariableValueByIdReader(
          step.node as TypeAST.AST
        );
        if (sig.getRootType() !== "Function" || hasVarById) {
          // Helper: try to resolve an AST/operator to a concrete value
          const resolveArg = (arg: any): any => {
            try {
              if (typeof arg?.getFn === "function") {
                const fn = arg.getFn();
                if (typeof fn === "function") {
                  const result = fn(null);
                  // Only accept if it's a concrete value. Plain JS closures
                  // (returned when evaluating operator-typed args, e.g. a
                  // Flip/Pipe or partially-applied Curry) are NOT values and
                  // must be rejected — otherwise they flow into the
                  // application chain below, where Function.prototype.apply
                  // would be invoked on them and corrupt the argument bindings.
                  if (
                    result != null &&
                    typeof result !== "function" &&
                    typeof result.getFn !== "function"
                  ) {
                    return result;
                  }
                }
              }
            } catch {
              // skip
            }
            return arg;
          };

          // Evaluate via flattened AST only — avoids the issue of calling
          // fn(null) on a CurriedOperator which would inject null as an
          // extra argument and cause operator internal errors.
          runtimeErrors.delete(step.node);
          try {
            const flat = flattenAnonymousBaseOperatorApplication(
              step.node as TypeAST.AST
            );
            if (flat && flat.operator.type === "Operator") {
              const resolveArgAst = (argAst: TypeAST.AST): any => {
                if (isVariableValueByIdReader(argAst)) {
                  return buildVariableValueByIdOperator(allSteps);
                }
                if (argAst.type === "Curry") {
                  const nested = evaluateFullyAppliedCurryWithSteps(
                    argAst,
                    allSteps
                  );
                  if (nested !== undefined) return nested;
                }
                const argOp = ASTtoOperator(argAst);
                return resolveArg(argOp);
              };
              const argValues: any[] = [];
              for (const argAst of flat.args) {
                try {
                  argValues.push(resolveArgAst(argAst));
                } catch {
                  // Argument AST could not be converted to an operator
                  // (e.g. a Flip wrapping an arity-1 operator). Skip it.
                }
              }
              // Apply the base operator with resolved args
              const baseOp = ASTtoOperator(flat.operator) as any;
              let result: any =
                typeof baseOp.getFn === "function" ? baseOp.getFn() : baseOp;
              for (const argVal of argValues) {
                if (argVal == null) continue;
                if (typeof result === "function") {
                  result = result(argVal);
                } else if (typeof result?.apply === "function") {
                  result = result.apply(argVal);
                } else {
                  break;
                }
              }
              if (
                result != null &&
                typeof result !== "function" &&
                typeof result.valueOf === "function"
              ) {
                // Operator-valued results (e.g. a partially-applied curried
                // operator, or an operator-typed output) display their
                // signature — stringifying the object would render
                // "[object Object]" instead.
                if (isOperatorValue(result)) {
                  return getOperatorSignatureText(result);
                }

                const val = result.valueOf();

                // Named objects (Block/Item/Fluid/Entity/Ingredients/
                // Recipe) have no primitive form — valueOf() returns the
                // object itself — so show their display name instead of
                // stringifying the object.
                if (typeof result.getName === "function" && val === result) {
                  const namedText = getNamedValueText(result);
                  if (namedText != null) return namedText;
                }

                if (!Array.isArray(val)) {
                  return getScalarDisplayText(val);
                }
                if (val.length === 0) return "";
                return val
                  .map((item: any) => {
                    if (isOperatorValue(item)) {
                      return `- ${getOperatorSignatureText(item)}`;
                    }
                    const itemVal =
                      typeof item?.valueOf === "function"
                        ? item.valueOf()
                        : item;
                    if (
                      typeof item?.getName === "function" &&
                      itemVal === item
                    ) {
                      const itemNamed = getNamedValueText(item);
                      if (itemNamed != null) return `- ${itemNamed}`;
                    }
                    return `- ${getScalarDisplayText(item)}`;
                  })
                  .join("\n");
              }
            }
          } catch (e) {
            // Only surface operator-level (iError) failures — e.g. "Division
            // by zero" — which are meaningful to the user. Native errors from
            // this best-effort value display are display artifacts, not
            // internal bugs, so don't record them — but log them for
            // developers.
            if (e instanceof iError) {
              if (step.node) {
                runtimeErrors.set(step.node, {
                  message: e instanceof Error ? e.message : String(e),
                  isIError: true,
                });
              }
            } else {
              console.warn("[getDisplayPanelText] value display failed:", e);
            }
          }

          return "";
        }
        const name = (op as any).getName().valueOf();
        const flatSig = flattenSignature(sig);
        const indent = "\u00A0";
        const sigLines = flatSig
          .map((type: string, i: number) =>
            i === 0 ? type : `${indent}-> ${type}`
          )
          .join("\n");
        return `${name} ::\n${sigLines}`;
      }

      const name =
        typeof (op as any).getFullDisplayName === "function"
          ? op.getFullDisplayName()
          : typeof (op as any).getName === "function"
            ? String(op.getName().valueOf())
            : "";
      if (!name) return "";
      const signature = flattenSignature(op.getParsedSignature());
      const indent = "\u00A0";
      const sigLines = signature
        .map((type: string, i: number) =>
          i === 0 ? type : `${indent}-> ${type}`
        )
        .join("\n");
      return `${name} ::\n${sigLines}`;
    } catch (e) {
      if (step.node) {
        // Steps whose AST contains Flip/Pipe/Pipe2 nodes can legitimately
        // fail to construct when the serializer wraps an operator that can't
        // be transformed (e.g. flipping an operator with fewer than two
        // inputs, or flipping a partially-applied operator). Those are user
        // input errors, not internal bugs — degrade gracefully instead of
        // recording them.
        if (astContainsSerializerNode(step.node)) {
          return getSerializerFallbackText(step);
        }
        if (step.node.type === "Variable" && step.node.opaque === true) {
          runtimeErrors.set(step.node, {
            message: e instanceof Error ? e.message : String(e),
            isIError: e instanceof iError,
          });
          return getCompactValueTextForAst(step.node);
        }
        if (astContainsOpaqueVariable(step.node)) {
          return getCompactValueTextForAst(step.node);
        }
        runtimeErrors.set(step.node, {
          message: e instanceof Error ? e.message : String(e),
          isIError: e instanceof iError,
        });
      }
      return "";
    }
  }
  return "";
};

const getStepDisplayError = (step: VisualStep): string | undefined => {
  if (step.typeError) return step.typeError;

  // Follow the input dependency graph by variableId to collect iError messages
  const seen = new Set<number>();
  const iErrorMessages: string[] = [];
  const nativeErrors: { variableId: number; message: string }[] = [];
  const currentSteps = steps.value;

  const collect = (variableId: number) => {
    if (seen.has(variableId)) return;
    seen.add(variableId);

    const step = currentSteps.find((s) => s.variableId === variableId);
    if (!step) return;

    // Process inputs first (prepend their errors before this step's own)
    for (const input of step.inputs) {
      collect(input.variableId);
    }

    // Process this step's own error
    const errorInfo = runtimeErrors.get(step.node);
    if (errorInfo) {
      if (errorInfo.isIError) {
        iErrorMessages.push(errorInfo.message);
      } else {
        nativeErrors.push({ variableId, message: errorInfo.message });
      }
    }
  };

  collect(step.variableId);

  if (iErrorMessages.length > 0) {
    return iErrorMessages.join("\n");
  }

  if (nativeErrors.length > 0) {
    for (const err of nativeErrors) {
      console.error("[iError] Internal error:", err.message);
    }
    setLastInternalBugDetail(nativeErrors.map((err) => err.message).join("\n"));
    setLastInternalBugStep(
      nativeErrors[0]!.variableId - props.startVariableId + 1
    );
    return internalBugMessage();
  }

  return undefined;
};

const getDisplayPanelColor = (
  step: Pick<
    VisualStep,
    "sourceType" | "detail" | "tooltipOperatorKey" | "forceOperatorTabActive"
  > & { node?: TypeAST.AST }
): string => {
  if (step.sourceType === "Operator" || step.forceOperatorTabActive) {
    return getTypeColor("Operator");
  }
  // Fully-applied Curry steps produce a concrete value (a direct base
  // operator call) — color the panel by the actual output type. Partially
  // applied Curries still represent the operator itself.
  if (step.sourceType === "Curry") {
    if (step.node) {
      const flattened = flattenAnonymousBaseOperatorApplication(step.node);
      if (flattened?.fullyApplied) {
        const outputType = getStepActualOutputType(step);
        if (outputType !== "Operator" && outputType !== "Any") {
          return getTypeColor(outputType);
        }
      }
    }
    return getTypeColor("Operator");
  }
  // For serializer types (Flip, Pipe, Pipe2) used from their respective tabs
  const opKey = step.tooltipOperatorKey;
  if (
    opKey &&
    (opKey === "OPERATOR_FLIP" ||
      opKey === "OPERATOR_PIPE" ||
      opKey === "OPERATOR_PIPE2")
  ) {
    return getTypeColor("Operator");
  }
  const outputType = getStepActualOutputType(step);
  return getTypeColor(outputType);
};

// Display panel text is always centered, matching the in-game panel.
const getDisplayPanelAlign = (
  _step: Pick<VisualStep, "sourceType">
): "left" | "center" | "top" => {
  return "center";
};

const getOutputTextureName = (
  step: Pick<
    VisualStep,
    "sourceType" | "detail" | "tooltipOperatorKey" | "forceOperatorTabActive"
  > & { node?: TypeAST.AST }
): TypeAST.AST["type"] => {
  if (step.sourceType === "Operator" || step.forceOperatorTabActive) {
    return "Operator";
  }
  // For Curry types, show operator icon when partially applied,
  // or the actual output type when fully applied
  if (step.sourceType === "Curry") {
    if (step.node) {
      const flattened = flattenAnonymousBaseOperatorApplication(step.node);
      if (flattened?.fullyApplied) {
        return getStepActualOutputType(step) as TypeAST.AST["type"];
      }
    }
    return "Operator";
  }
  // For serializer types (Flip, Pipe, Pipe2) used from their respective tabs
  const opKey = step.tooltipOperatorKey;
  if (
    opKey &&
    (opKey === "OPERATOR_FLIP" ||
      opKey === "OPERATOR_PIPE" ||
      opKey === "OPERATOR_PIPE2")
  ) {
    return "Operator";
  }
  return getStepActualOutputType(step) as TypeAST.AST["type"];
};

const getStepActualOutputType = (
  step: Pick<VisualStep, "sourceType" | "detail" | "tooltipOperatorKey"> & {
    node?: TypeAST.AST;
  }
): string => {
  if (step.sourceType === "Variable") {
    return step.node?.type === "Variable"
      ? getOpaqueAtomType(step.node)
      : "Operator";
  }
  if (step.sourceType === "Materialize") {
    return "Operator";
  }
  if (step.sourceType === "Delay") {
    return "List";
  }
  if (step.sourceType === "Proxy") {
    return step.node?.type === "Proxy" && step.node.value !== undefined
      ? step.node.value.type
      : "Proxy";
  }
  if (step.sourceType === "Reader" && step.node?.type === "Reader") {
    const readerClass = getReaderClassByTypeName(step.node.value.reader);
    return readerClass?.aspects[step.node.value.aspect]?.outputType ?? "Any";
  }
  // For fully-applied Curry types, resolve the actual output type by
  // evaluating the node — it's a direct base-operator call producing a
  // concrete value (e.g. `apply add 1 2` → Integer), not a generic "apply".
  if (step.sourceType === "Curry" && step.node) {
    const evaluated = evaluateFullyAppliedCurry(step.node);
    if (evaluated != null && typeof evaluated.getSignatureNode === "function") {
      const rootType = evaluated.getSignatureNode().getRootType();
      if (rootType !== "Any") return rootType;
    }
    // Evaluation failed (e.g. division by zero) — a fully-applied direct
    // base-operator call still resolves to the base operator's output type.
    const flattened = flattenAnonymousBaseOperatorApplication(step.node);
    if (flattened?.fullyApplied && flattened.operator.type === "Operator") {
      const outputType = getOperatorTooltipMeta(
        flattened.operator.opName
      ).outputType;
      if (outputType !== "Any") return outputType;
    }
    try {
      // Fall back to the CurriedOperator's static signature
      const op = ASTtoOperator(step.node) as any;
      if (typeof op?.getParsedSignature === "function") {
        const sig = op.getParsedSignature();
        if (sig.getRootType() === "Function") {
          return "Operator";
        }
        return sig.getRootType();
      }
    } catch {
      // Fall through to default handling
    }
  }
  const opKey = step.detail ?? step.tooltipOperatorKey;
  if (opKey) {
    const operatorClass = getOperatorClass(opKey as TypeOperatorKey);
    if (operatorClass) {
      return new ParsedSignature(
        new operatorClass(false).getParsedSignature().getAst(),
        false
      )
        .getOutput(-1)
        .getRootType();
    }
  }
  return step.sourceType;
};

const getOperatorReferenceText = (inputs: VisualCardRef[]): string => {
  return `{${inputs
    .map((input) => `${input.name}:${input.variableId}`)
    .join(",")}}`;
};

const getBaseTooltipLines = (variableId: number): string[] => {
  return [
    localize(VARIABLE_CARD_ID_TEMPLATE_KEY, formatVariableId(variableId)),
    ...getTooltipInfoLines(VARIABLE_CARD_INFO_KEY),
  ];
};

const buildValueCardTooltip = (
  step: Pick<
    VisualStep,
    "output" | "sourceType" | "detail" | "node" | "tooltipOperatorKey"
  >,
  variableId: number
): TooltipData => {
  const stepType =
    step.sourceType === "Variable" && step.node?.type === "Variable"
      ? getOpaqueAtomType(step.node)
      : step.sourceType;
  const typeMeta = getValueTypeMetaForAst(stepType);
  const lines = [
    localize(
      VALUE_TYPE_NAME_TEMPLATE_KEY,
      `${typeMeta.altColorCode ?? typeMeta.colorCode}${typeMeta.label}`
    ),
    ...getTooltipInfoLines(typeMeta.infoKey),
  ];

  // Check for operator/serializer types with their operator key
  const opKey = step.tooltipOperatorKey;
  if (
    opKey &&
    (step.sourceType === "Operator" ||
      step.sourceType === "Curry" ||
      step.sourceType === "Flip" ||
      step.sourceType === "Pipe" ||
      step.sourceType === "Pipe2")
  ) {
    lines.push(
      localize(
        OPERATOR_SIGNATURE_TEMPLATE_KEY,
        getOperatorValueSignatureText(opKey as TypeOperatorKey)
      )
    );
  }

  lines.push(localize(VALUE_TEMPLATE_KEY, getCompactValueText(step)));
  lines.push(...getBaseTooltipLines(variableId));

  return {
    title: getCardTitle(step.output),
    lines,
  };
};

const buildOperatorCardTooltip = (
  step: Pick<
    VisualStep,
    "output" | "inputs" | "tooltipOperatorKey" | "sourceType"
  > & { node?: TypeAST.AST },
  variableId: number
): TooltipData => {
  const operatorKey = step.tooltipOperatorKey;
  if (!operatorKey) {
    return {
      title: getCardTitle(step.output),
      lines: getBaseTooltipLines(variableId),
    };
  }

  // For serializer types (Curry/Pipe/Pipe2/Flip), resolve the actual
  // signature from the AST node instead of showing the generic registry
  // signature (which always shows type variables like Operator -> Any -> Any)
  const serializerTypes: ReadonlySet<string> = new Set([
    "Curry",
    "Pipe",
    "Pipe2",
    "Flip",
  ]);
  if (step.sourceType && serializerTypes.has(step.sourceType) && step.node) {
    try {
      const op = ASTtoOperator(step.node) as any;
      if (typeof op?.getParsedSignature === "function") {
        const resolvedSig = op.getParsedSignature();
        const resolvedInputTypes = Array.from(
          { length: resolvedSig.getArity() },
          (_, index) => resolvedSig.getInput(index).getRootType()
        );
        const resolvedOutputType = resolvedSig.getOutput(-1).getRootType();

        // Determine display name/symbol/category
        let displayName: string = operatorKey;
        let categoryName = "Operator";
        let symbol: string = operatorKey;

        if (step.sourceType === "Curry") {
          // For Curry, try to get the inner operator's info
          const flattened = flattenAnonymousBaseOperatorApplication(step.node);
          if (flattened?.operator.type === "Operator") {
            const baseMeta = getOperatorTooltipMeta(flattened.operator.opName);
            displayName = baseMeta.displayName;
            categoryName = baseMeta.categoryName;
            symbol = baseMeta.symbol;
          }
        } else {
          // For Pipe/Pipe2/Flip, use the virtual operator display
          const virtualKeyMap: Record<string, "pipe" | "pipe2" | "flip"> = {
            Pipe: "pipe",
            Pipe2: "pipe2",
            Flip: "flip",
          };
          const virtualKey = virtualKeyMap[step.sourceType];
          if (virtualKey) {
            const virtualDisplay = getVirtualOperatorDisplay(virtualKey);
            displayName = virtualDisplay.title;
            symbol = virtualDisplay.symbol;
          }
        }

        const lines = [
          localize(OPERATOR_NAME_TEMPLATE_KEY, displayName, symbol),
          localize(OPERATOR_CATEGORY_TEMPLATE_KEY, categoryName),
          ...resolvedInputTypes.map((inputType, index) => {
            const inputMeta = getValueTypeMeta(inputType);
            return localize(
              OPERATOR_INPUT_TYPE_TEMPLATE_KEY,
              `${index + 1}`,
              `${inputMeta.altColorCode ?? inputMeta.colorCode}${inputMeta.label}`
            );
          }),
          localize(
            OPERATOR_OUTPUT_TYPE_TEMPLATE_KEY,
            `${
              getValueTypeMeta(resolvedOutputType).altColorCode ??
              getValueTypeMeta(resolvedOutputType).colorCode
            }${getValueTypeMeta(resolvedOutputType).label}`
          ),
          // Skip tooltip info for virtual serializer operators
          localize(
            OPERATOR_VARIABLE_IDS_TEMPLATE_KEY,
            getOperatorReferenceText(step.inputs)
          ),
          ...getBaseTooltipLines(variableId),
        ];

        return {
          title: getCardTitle(step.output),
          lines,
        };
      }
    } catch {
      // Fallback: for Curry types, use the base operator's info
      if (step.sourceType === "Curry") {
        const flattened = flattenAnonymousBaseOperatorApplication(
          step.node as TypeAST.AST
        );
        if (flattened?.operator.type === "Operator") {
          const baseMeta = getOperatorTooltipMeta(flattened.operator.opName);
          const lines = [
            localize(
              OPERATOR_NAME_TEMPLATE_KEY,
              baseMeta.displayName,
              baseMeta.symbol
            ),
            localize(OPERATOR_CATEGORY_TEMPLATE_KEY, baseMeta.categoryName),
            ...baseMeta.inputTypes.map((inputType, index) => {
              const inputMeta = getValueTypeMeta(inputType);
              return localize(
                OPERATOR_INPUT_TYPE_TEMPLATE_KEY,
                `${index + 1}`,
                `${inputMeta.altColorCode ?? inputMeta.colorCode}${inputMeta.label}`
              );
            }),
            localize(
              OPERATOR_OUTPUT_TYPE_TEMPLATE_KEY,
              `${
                getValueTypeMeta(baseMeta.outputType).altColorCode ??
                getValueTypeMeta(baseMeta.outputType).colorCode
              }${getValueTypeMeta(baseMeta.outputType).label}`
            ),
            localize(
              OPERATOR_VARIABLE_IDS_TEMPLATE_KEY,
              getOperatorReferenceText(step.inputs)
            ),
            ...getBaseTooltipLines(variableId),
          ];
          return {
            title: getCardTitle(step.output),
            lines,
          };
        }
      }
    }
  }

  const operatorMeta = getOperatorTooltipMeta(operatorKey);
  const operatorInfoLines =
    operatorKey === "OPERATOR_FLIP" ||
    operatorKey === "OPERATOR_APPLY" ||
    operatorKey === "OPERATOR_PIPE" ||
    operatorKey === "OPERATOR_PIPE2"
      ? []
      : toInfoLines(operatorMeta.tooltipInfo ?? "");
  const lines = [
    localize(
      OPERATOR_NAME_TEMPLATE_KEY,
      operatorMeta.displayName,
      operatorMeta.symbol
    ),
    localize(OPERATOR_CATEGORY_TEMPLATE_KEY, operatorMeta.categoryName),
    ...operatorMeta.inputTypes.map((inputType, index) => {
      const inputMeta = getValueTypeMeta(inputType);
      return localize(
        OPERATOR_INPUT_TYPE_TEMPLATE_KEY,
        `${index + 1}`,
        `${inputMeta.altColorCode ?? inputMeta.colorCode}${inputMeta.label}`
      );
    }),
    localize(
      OPERATOR_OUTPUT_TYPE_TEMPLATE_KEY,
      `${
        getValueTypeMeta(operatorMeta.outputType).altColorCode ??
        getValueTypeMeta(operatorMeta.outputType).colorCode
      }${getValueTypeMeta(operatorMeta.outputType).label}`
    ),
    ...operatorInfoLines,
    localize(
      OPERATOR_VARIABLE_IDS_TEMPLATE_KEY,
      getOperatorReferenceText(step.inputs)
    ),
    ...getBaseTooltipLines(variableId),
  ];

  return {
    title: getCardTitle(step.output),
    lines,
  };
};

const buildStepTooltip = (
  step: Pick<
    VisualStep,
    | "kind"
    | "output"
    | "sourceType"
    | "detail"
    | "inputs"
    | "node"
    | "tooltipOperatorKey"
  >,
  variableId: number,
  partId?: number
): TooltipData => {
  if (step.node?.type === "Delay") {
    return getDelayResultCard({
      output: step.output,
      variableId,
      delayHistory: (step as VisualStep).delayHistory,
      delayError: (step as VisualStep).delayError,
    }).tooltip;
  }

  if (step.node?.type === "Reader") {
    const readerClass = getReaderClassByTypeName(step.node.value.reader);
    const aspect = readerClass?.aspects[step.node.value.aspect];

    return buildAspectCardTooltip({
      aspectName: readerClass
        ? getAspectStrings(readerClass.shortName, step.node.value.aspect)
            .fullDisplayName
        : step.node.value.aspect,
      typeName: aspect?.outputType ?? getStepActualOutputType(step),
      partId,
      variableId,
    });
  }

  if (step.kind === "operator" && step.sourceType !== "Operator") {
    return buildOperatorCardTooltip(step, variableId);
  }

  return buildValueCardTooltip(step, variableId);
};

const steps = computed<VisualStep[]>(() =>
  withCachedVisualSteps(
    props.ast,
    `component|${props.startVariableId}|${props.operatorPreviewMode ?? ""}|${
      props.labeller === true
    }|${props.targetTick ?? 0}`,
    () => {
      resetExpandedVarCounter();
      const ast = lowerLambdasInAst(props.ast);

      const toStepComment = (
        comments: string[] | undefined
      ): string | undefined => {
        if (!comments) return undefined;
        const text = comments
          .map((line) => line.replace(/^--\s*/, "").trim())
          .filter((line) => line !== "")
          .join("\n");
        return text === "" ? undefined : text;
      };

      const isPatternMode = props.operatorPreviewMode === "pattern";

      if (isPatternMode && ast.type === "Operator") {
        const operator = getOperatorDisplay(ast.opName);
        const operatorMeta = getOperatorTooltipMeta(ast.opName);
        const signatureTypes = getOperatorValueSignatureTypes(ast.opName);
        const variableId = props.startVariableId;
        const step: Omit<VisualStep, "variableId" | "tooltip"> = {
          id: "operator-pattern-preview",
          title: operator.title,
          searchLabel: "Operator",
          panelLabel: operator.panelLabel,
          symbol: operator.symbol,
          kind: "value",
          sourceType: "Operator",
          renderPattern: operator.renderPattern,
          inputs: [],
          output: getCardName(ast),
          detail: ast.opName,
          node: ast,
          tooltipOperatorKey: ast.opName,
          expectedInputTypes: operatorMeta.inputTypes,
          expectedOutputType:
            signatureTypes.length > 0
              ? signatureTypes[signatureTypes.length - 1]
              : operatorMeta.outputType,
          forceOperatorTabActive: true,
          workspaceMode: "pattern",
        };

        const fullStep = {
          ...step,
          variableId,
          tooltip: buildStepTooltip(step, variableId),
        };
        const nodeComment = toStepComment(getNodeComment(ast));
        if (nodeComment) fullStep.comment = nodeComment;
        return [fullStep];
      }

      let delaySimulation: ReturnType<typeof simulateDocument> | undefined;
      let delaySimulationError: string | undefined;
      try {
        delaySimulation = simulateDocument(ast, props.targetTick ?? 0);
      } catch (error) {
        delaySimulationError =
          error instanceof Error ? error.message : String(error);
      }

      const result: VisualStep[] = [];
      const seen = new Map<TypeAST.AST, VisualCardRef>();
      const contentSeen = new Map<string, VisualCardRef>();
      let cardCount = 0;

      const attachDefinitionComment = (
        card: VisualCardRef,
        comments: string[] | undefined
      ): void => {
        const comment = toStepComment(comments);
        if (!comment) return;
        const step = result.find((s) => s.variableId === card.variableId);
        if (step && step.comment === undefined) step.comment = comment;
      };

      const visit = (ast: TypeAST.AST, forceNew = false): VisualCardRef => {
        if (seen.has(ast)) return seen.get(ast)!;

        const contentKey = astContentKey(ast);
        const existing = contentSeen.get(contentKey);
        if (existing && !forceNew) {
          seen.set(ast, existing);
          return existing;
        }

        const nextName = getCardName(ast);
        const register = (
          step: Omit<VisualStep, "id" | "variableId" | "tooltip">
        ): VisualCardRef => {
          const stepId = `step-${result.length + 1}`;
          const getsLabeller =
            props.labeller === true &&
            (step.sourceType === "Reader" ||
              step.sourceType === "Materialize" ||
              step.sourceType === "Proxy" ||
              step.sourceType === "Delay");
          const variableId = props.startVariableId + cardCount;
          cardCount += 1;

          const partId =
            step.sourceType === "Reader"
              ? getReaderPartIdForStep(
                  [...result, step],
                  result.length,
                  props.startVariableId
                )
              : step.sourceType === "Proxy"
                ? getProxyPartIdForStep(
                    [...result, step],
                    result.length,
                    props.startVariableId
                  )
                : undefined;
          const tooltip = buildStepTooltip(
            getsLabeller ? { ...step, output: "" } : step,
            variableId,
            partId
          );
          const labelTooltip = getsLabeller
            ? buildStepTooltip(step, variableId, partId)
            : tooltip;
          const fullStep = {
            ...step,
            id: stepId,
            variableId,
            tooltip,
          };
          result.push(fullStep);
          const nodeComment = toStepComment(getNodeComment(step.node));
          if (nodeComment && fullStep.comment === undefined) {
            fullStep.comment = nodeComment;
          }
          const card = {
            name: fullStep.output,
            type:
              step.sourceType === "Operator"
                ? "Operator"
                : step.sourceType === "Reader" && step.node?.type === "Reader"
                  ? (getStepActualOutputType(fullStep) as TypeAST.AST["type"])
                  : step.sourceType === "Curry" && step.node
                    ? flattenAnonymousBaseOperatorApplication(step.node)
                        ?.fullyApplied
                      ? (getStepActualOutputType(
                          fullStep
                        ) as TypeAST.AST["type"])
                      : "Operator"
                    : (getStepActualOutputType(
                        fullStep
                      ) as TypeAST.AST["type"]),
            variableId,
            tooltip,
            node: step.node,
          };
          seen.set(ast, card);
          contentSeen.set(contentKey, card);
          if (getsLabeller) {
            const resultCard =
              step.sourceType === "Materialize"
                ? getMaterializerResultCard(fullStep)
                : step.sourceType === "Proxy"
                  ? getProxyResultCard(fullStep, { partId })
                  : step.sourceType === "Delay"
                    ? getDelayResultCard(fullStep)
                    : undefined;
            const labellerCard = {
              ...card,
              type: (resultCard?.type ?? card.type) as TypeAST.AST["type"],
              tooltip: resultCard?.tooltip ?? labelTooltip,
            };
            result.push({
              id: `${stepId}-labeller`,
              title: localize("ui.common.visual.labeller"),
              searchLabel: localize("ui.common.visual.labeller"),
              panelLabel: localize("ui.common.visual.labeller"),
              symbol: "L",
              kind: "labeller",
              sourceType: labellerCard.type,
              inputs: [labellerCard],
              output: fullStep.output,
              detail: step.detail,
              node: step.node,
              variableId,
              tooltip: labellerCard.tooltip,
            });
          }
          return card;
        };

        switch (ast.type) {
          case "NetworkCards": {
            let lastCard: VisualCardRef | undefined;
            for (const def of ast.definitions) {
              lastCard = visit(def.node, true);
              attachDefinitionComment(lastCard, def.comment);
            }
            return lastCard!;
          }
          case "Operator": {
            const operator = getOperatorDisplay(ast.opName);
            return register({
              title: operator.title,
              searchLabel: isPatternMode ? "Operator" : operator.searchLabel,
              panelLabel: operator.panelLabel,
              symbol: operator.symbol,
              kind: "operator",
              sourceType: ast.type,
              renderPattern: operator.renderPattern,
              inputs: [],
              output: nextName,
              detail: ast.opName,
              node: ast,
              tooltipOperatorKey: ast.opName,
              forceOperatorTabActive: isPatternMode ? true : undefined,
              workspaceMode: isPatternMode ? "pattern" : "operatorValue",
            });
          }
          case "Curry": {
            const virtualOperator = getVirtualOperatorDisplay("apply");
            const flattened = flattenAnonymousBaseOperatorApplication(ast);

            if (
              flattened?.fullyApplied &&
              flattened.operator.type === "Operator"
            ) {
              const argOutputs = flattened.args.map((a) => visit(a));
              const finalVarName = ast.varName || getExpandedVarName(ast);

              // Validate input types against operator's expected types
              let typeError: string | undefined;
              const opMeta = getOperatorTooltipMeta(flattened.operator.opName);
              const isArityOne = opMeta.inputTypes.length === 1;
              for (
                let i = 0;
                i < Math.min(opMeta.inputTypes.length, argOutputs.length);
                i++
              ) {
                const expected = opMeta.inputTypes[i]!;
                const actual: string = argOutputs[i]!.type;
                if (
                  expected !== "Any" &&
                  expected !== "Operator" &&
                  !isTypeAssignable(actual, expected)
                ) {
                  if (actual === "Any" && isArityOne) {
                    try {
                      const argOp = ASTtoOperator(flattened.args[i]!) as any;
                      const sig =
                        typeof argOp?.getParsedSignature === "function"
                          ? argOp.getParsedSignature()
                          : typeof argOp?.getSignatureNode === "function"
                            ? argOp.getSignatureNode()
                            : null;
                      if (sig) {
                        let hardened = sig.rewrite().getRootType();
                        if (
                          hardened === "Any" &&
                          typeof argOp?.getFn === "function"
                        ) {
                          try {
                            const evaluated = argOp.getFn()(null);
                            if (
                              evaluated != null &&
                              typeof evaluated.getSignatureNode === "function"
                            ) {
                              const evalType = evaluated
                                .getSignatureNode()
                                .getRootType();
                              if (evalType !== "Any") {
                                hardened = evalType;
                              }
                            }
                          } catch {}
                        }
                        if (!isTypeAssignable(hardened, expected)) {
                          if (hardened === "Any") {
                            continue;
                          }
                          typeError = `Type mismatch: expected ${expected}, got ${hardened}`;
                          break;
                        }
                        continue;
                      }
                    } catch {}
                  }
                  if (isArityOne || actual !== "Any") {
                    typeError = `Type mismatch: expected ${expected}, got ${actual}`;
                    break;
                  }
                }
              }

              const step = {
                title: getOperatorDisplay(flattened.operator.opName).title,
                searchLabel: getOperatorDisplay(flattened.operator.opName)
                  .searchLabel,
                symbol: getOperatorDisplay(flattened.operator.opName).symbol,
                kind: "operator" as const,
                sourceType: ast.type,
                renderPattern: getOperatorDisplay(flattened.operator.opName)
                  .renderPattern,
                inputs: argOutputs,
                output: finalVarName,
                detail: flattened.operator.opName,
                node: ast,
                tooltipOperatorKey: getCurryTooltipKey(flattened.args.length),
                typeError,
              };
              const finalCard = register(step);
              seen.set(ast, finalCard);
              return finalCard;
            }

            const chunks = getExpandedCurryChunks(ast);

            let currentBaseOutput = visit(ast.base);
            let finalCard = currentBaseOutput;

            for (const chunk of chunks) {
              const stepBase = chunk.node.base;
              const argOutputs = chunk.args.map((a) => visit(a));
              const step = {
                title:
                  stepBase.type === "Operator"
                    ? getOperatorDisplay(stepBase.opName).title
                    : virtualOperator.title,
                searchLabel: virtualOperator.searchLabel,
                symbol: virtualOperator.symbol,
                kind: "operator" as const,
                sourceType: chunk.node.type,
                renderPattern:
                  stepBase.type === "Operator"
                    ? getOperatorDisplay(stepBase.opName).renderPattern
                    : virtualOperator.renderPattern,
                inputs: [currentBaseOutput, ...argOutputs],
                output: chunk.node.varName!,
                node: chunk.node,
                tooltipOperatorKey: getCurryTooltipKey(chunk.args.length),
              };

              finalCard = register(step);
              currentBaseOutput = finalCard;
            }

            seen.set(ast, finalCard);
            return finalCard;
          }
          case "Pipe": {
            const virtualOperator = getVirtualOperatorDisplay("pipe");
            return register({
              title: virtualOperator.title,
              searchLabel: virtualOperator.searchLabel,
              symbol: virtualOperator.symbol,
              kind: "operator",
              sourceType: ast.type,
              renderPattern: virtualOperator.renderPattern,
              inputs: [visit(ast.op1), visit(ast.op2)],
              output: nextName,
              node: ast,
              tooltipOperatorKey: "OPERATOR_PIPE",
            });
          }
          case "Pipe2": {
            const virtualOperator = getVirtualOperatorDisplay("pipe2");
            return register({
              title: virtualOperator.title,
              searchLabel: virtualOperator.searchLabel,
              symbol: virtualOperator.symbol,
              kind: "operator",
              sourceType: ast.type,
              renderPattern: virtualOperator.renderPattern,
              inputs: [visit(ast.op1), visit(ast.op2), visit(ast.op3)],
              output: nextName,
              node: ast,
              tooltipOperatorKey: "OPERATOR_PIPE2",
            });
          }
          case "Flip": {
            const virtualOperator = getVirtualOperatorDisplay("flip");
            return register({
              title: virtualOperator.title,
              searchLabel: virtualOperator.searchLabel,
              symbol: virtualOperator.symbol,
              kind: "operator",
              sourceType: ast.type,
              renderPattern: virtualOperator.renderPattern,
              inputs: [visit(ast.arg)],
              output: nextName,
              node: ast,
              tooltipOperatorKey: "OPERATOR_FLIP",
            });
          }
          case "List": {
            const embedsElementValues =
              ast.value.length > 0 &&
              ast.value.every((a) => isItemStackBackedValueType(a.type));
            const elementCards = embedsElementValues
              ? []
              : ast.value.map((a) => visit(a));
            return register({
              title: "List",
              searchLabel: "List",
              symbol: "[]",
              kind: "value",
              sourceType: ast.type,
              inputs: elementCards,
              output: nextName,
              node: ast,
            });
          }
          case "Dynamic":
          case "Static":
            return visit(ast.value);
          case "Materialize": {
            const abstraction = abstractDynamicParts(ast.value);
            const lambdaCard = visit(abstraction.lambda);

            let finalCard = register({
              title: "Materialize",
              searchLabel: "Materialize",
              panelLabel: localize("ui.common.visual.materializer"),
              symbol: "M",
              kind: "value",
              sourceType: "Materialize",
              inputs: [lambdaCard],
              output: nextName,
              detail: abstraction.params.length > 0 ? "lambda" : undefined,
              node: ast,
            });

            for (const param of abstraction.params) {
              const leafCard = visit(param.node, true);
              const applyDisplay = getVirtualOperatorDisplay("apply");
              finalCard = register({
                title: applyDisplay.title,
                searchLabel: applyDisplay.searchLabel,
                symbol: applyDisplay.symbol,
                kind: "operator",
                sourceType: "Curry",
                renderPattern: applyDisplay.renderPattern,
                inputs: [finalCard, leafCard],
                output: getCardName(ast.value),
                node: ast.value,
                tooltipOperatorKey: getCurryTooltipKey(1),
              });
            }

            seen.set(ast, finalCard);
            return finalCard;
          }
          case "Proxy": {
            const inputCard =
              ast.value === undefined ? undefined : visit(ast.value);
            return register({
              title: localize("ui.common.visual.proxy"),
              searchLabel: localize("ui.common.visual.proxy"),
              panelLabel: localize("ui.common.visual.proxy"),
              symbol: "P",
              kind: "value",
              sourceType: ast.type,
              inputs: inputCard === undefined ? [] : [inputCard],
              output: nextName,
              node: ast,
            });
          }
          case "Delay": {
            const inputCard = visit(ast.value);
            const simulation = delaySimulation?.byNode.get(ast);
            const error = simulation?.error ?? delaySimulationError;
            return register({
              title: "Delay",
              searchLabel: "Delay",
              panelLabel: localize("ui.common.visual.delayer"),
              symbol: "D",
              kind: "value",
              sourceType: ast.type,
              inputs: [inputCard],
              output: nextName,
              node: ast,
              typeError: error,
              delayHistory: simulation?.history ?? [],
              delayError: error,
              delayTick: simulation?.tick ?? 0,
              delayInterval: delayInterval(ast),
              delayCapacity: delayCapacity(ast),
              delayFrozen: simulation?.frozen ?? false,
            });
          }
          case "Reader": {
            const readerClass = getReaderClassByTypeName(ast.value.reader);
            let typeError: string | undefined;
            if (ast.value.simulatedOutput && readerClass) {
              const resolved = resolveReaderSimulatedValue(
                readerClass,
                ast.value.aspect,
                ast.value.simulatedOutput
              );
              if (isResolvedReaderSimulatedValueError(resolved)) {
                typeError = resolved.error;
              }
            }
            return register({
              title: readerClass?.shortName ?? ast.value.reader,
              searchLabel: getValueTypeSearchLabel(ast.type),
              panelLabel: readerClass?.typeName ?? ast.value.reader,
              symbol: readerClass?.shortName ?? "R",
              kind: "value",
              sourceType: ast.type,
              inputs: [],
              output: nextName,
              detail: ast.value.aspect,
              node: ast,
              typeError,
            });
          }
          default: {
            if (ast.type === "Variable" && ast.opaque === true) {
              const listNode = parseOpaqueListLiteral(ast);
              if (listNode) {
                const listCard = visit(listNode, forceNew);
                seen.set(ast, listCard);
                return listCard;
              }
              const opKey = resolveOpaqueOperatorKey(ast.label ?? "");
              if (opKey) {
                const operator = getOperatorDisplay(opKey);
                return register({
                  title: operator.title,
                  searchLabel: "Operator",
                  panelLabel: operator.panelLabel,
                  symbol: operator.symbol,
                  kind: "operator",
                  sourceType: "Operator",
                  renderPattern: operator.renderPattern,
                  inputs: [],
                  output: nextName,
                  detail: opKey,
                  node: ast,
                  tooltipOperatorKey: opKey,
                  forceOperatorTabActive: isPatternMode ? true : undefined,
                  workspaceMode: isPatternMode ? "pattern" : "operatorValue",
                });
              }
            }
            if (ast.type === "Variable" && ast.opaque === true) {
              const label = (ast.label ?? "").trim();
              const opaqueType = getOpaqueAtomType(ast);
              if (opaqueType === "Operator") {
                return register({
                  title: label,
                  searchLabel: "Operator",
                  symbol: "#",
                  kind: "value",
                  sourceType: "Operator",
                  inputs: [],
                  output: nextName,
                  detail: label,
                  node: ast,
                });
              }
              return register({
                title: opaqueType,
                searchLabel: getValueTypeSearchLabel(opaqueType),
                symbol:
                  opaqueType === "String"
                    ? "S"
                    : opaqueType === "Boolean"
                      ? "T"
                      : opaqueType === "NBT"
                        ? "{}"
                        : opaqueType === "List"
                          ? "[]"
                          : "#",
                kind: "value",
                sourceType: opaqueType,
                inputs: [],
                output: nextName,
                detail: primitiveDetail(ast),
                node: ast,
              });
            }
            return register({
              title: ast.type,
              searchLabel: getValueTypeSearchLabel(ast.type),
              symbol:
                ast.type === "String"
                  ? "S"
                  : ast.type === "Boolean"
                    ? "T"
                    : ast.type === "NBT"
                      ? "{}"
                      : "#",
              kind: "value",
              sourceType: ast.type,
              inputs: [],
              output: nextName,
              detail: primitiveDetail(ast),
              node: ast,
            });
          }
        }
      };

      visit(ast);
      return result;
    }
  )
);

const getOperatorValueSignatureTypes = (opName: TypeOperatorKey): string[] => {
  const operatorClass = operatorRegistry[
    opName as keyof typeof operatorRegistry
  ] as unknown as OperatorClassLike | undefined;

  if (!operatorClass) {
    return String(opName ?? "").trim() ? ["Any", "Any", "Any"] : [];
  }

  const operator = new operatorClass(false);
  const signature = new ParsedSignature(
    operator.getParsedSignature().getAst(),
    false
  );
  const flatSignature = signature.toFlatSignature();

  return flatSignature;
};

const getOperatorValueSignatureLines = (
  opName: TypeOperatorKey
): OperatorSignatureLine[] => {
  const flatSignature = getOperatorValueSignatureTypes(opName);
  if (flatSignature.length === 0) return [];

  return flatSignature.map((typeName, index) => {
    const typeMeta = getValueTypeMeta(typeName);
    return {
      prefix: index === 0 ? "" : "  -> ",
      label: typeMeta.label,
      color: getTypeColor(typeName),
    };
  });
};

const getExpectedInputTooltip = (typeName: string): TooltipData => {
  const typeMeta = getValueTypeMeta(typeName);
  return {
    title: localize("ui.common.visual.expectedInput"),
    lines: [
      localize(
        EXPECTED_INPUT_TYPE_TEMPLATE_KEY,
        `${typeMeta.altColorCode ?? typeMeta.colorCode}${typeMeta.label}`
      ),
    ],
  };
};

const getExpectedOutputTooltip = (typeName: string): TooltipData => {
  const typeMeta = getValueTypeMeta(typeName);
  return {
    title: localize("ui.common.visual.expectedOutput"),
    lines: [
      localize(
        EXPECTED_OUTPUT_TYPE_TEMPLATE_KEY,
        `${typeMeta.altColorCode ?? typeMeta.colorCode}${typeMeta.label}`
      ),
    ],
  };
};

const getInputSlotTooltip = (
  step: VisualStep,
  inputIndex: number
): TooltipData | null => {
  if (step.inputs[inputIndex]) {
    return step.inputs[inputIndex]!.tooltip;
  }

  const expectedType = step.expectedInputTypes?.[inputIndex];
  return expectedType ? getExpectedInputTooltip(expectedType) : null;
};

const getOutputSlotTooltip = (step: VisualStep): TooltipData => {
  if (step.workspaceMode === "pattern" && step.expectedOutputType) {
    return getExpectedOutputTooltip(step.expectedOutputType);
  }

  return step.tooltip;
};

const getPatternBox = (step: VisualStep) => {
  const workspaceX = 88;
  const workspaceY = 18;
  const workspaceWidth = 160;
  const workspaceHeight = 87;

  if (step.workspaceMode === "operatorValue") {
    // If the operator has a render pattern, use it for slots and symbol
    if (step.renderPattern && step.renderPattern !== "NONE") {
      const pattern = LOGIC_PROGRAMMER_RENDER_PATTERNS[step.renderPattern];
      const left =
        workspaceX + Math.floor((workspaceWidth - pattern.width) / 2);
      const top =
        workspaceY + Math.floor((workspaceHeight - pattern.height) / 2);

      return {
        slots: pattern.slotPositions.map((slot) => ({
          left: left + slot.left,
          top: top + slot.top,
        })),
        symbol: pattern.symbolPosition
          ? {
              left: left + pattern.symbolPosition.left,
              top: top + pattern.symbolPosition.top,
            }
          : null,
        valueBox: null as { left: number; top: number; width: number } | null,
        canvas: { left, top, width: pattern.width, height: pattern.height },
      };
    }

    // Fallback: no render pattern - show generic NONE_CANVAS
    const pattern = LOGIC_PROGRAMMER_RENDER_PATTERNS.NONE_CANVAS;
    const left = workspaceX + Math.floor((workspaceWidth - pattern.width) / 2);
    const top = workspaceY + Math.floor((workspaceHeight - pattern.height) / 2);

    return {
      slots: [] as { left: number; top: number }[],
      symbol: null,
      valueBox: null as { left: number; top: number; width: number } | null,
      canvas: { left, top, width: pattern.width, height: pattern.height },
    };
  }

  if (step.workspaceMode === "pattern") {
    // Pattern mode: always show the generic NONE_CANVAS (dropdown + signature)
    const pattern = LOGIC_PROGRAMMER_RENDER_PATTERNS.NONE_CANVAS;
    const left = workspaceX + Math.floor((workspaceWidth - pattern.width) / 2);
    const top = workspaceY + Math.floor((workspaceHeight - pattern.height) / 2);

    return {
      slots: [] as { left: number; top: number }[],
      symbol: null,
      valueBox: null as { left: number; top: number; width: number } | null,
      canvas: { left, top, width: pattern.width, height: pattern.height },
    };
  }

  if (isItemStackBackedValueType(step.sourceType)) {
    const pattern = LOGIC_PROGRAMMER_RENDER_PATTERNS.SINGLE_SLOT;
    const left = workspaceX + Math.floor((workspaceWidth - pattern.width) / 2);
    const top = workspaceY + Math.floor((workspaceHeight - pattern.height) / 2);

    return {
      slots: pattern.slotPositions.map((slot) => ({
        left: left + slot.left,
        top: top + slot.top,
      })),
      symbol: null,
      valueBox: null as { left: number; top: number; width: number } | null,
      canvas: { left, top, width: pattern.width, height: pattern.height },
    };
  }

  if (step.renderPattern && step.renderPattern !== "NONE") {
    const pattern = LOGIC_PROGRAMMER_RENDER_PATTERNS[step.renderPattern];
    const left = workspaceX + Math.floor((workspaceWidth - pattern.width) / 2);
    const top = workspaceY + Math.floor((workspaceHeight - pattern.height) / 2);

    return {
      slots: pattern.slotPositions.map((slot) => ({
        left: left + slot.left,
        top: top + slot.top,
      })),
      symbol: pattern.symbolPosition
        ? {
            left: left + pattern.symbolPosition.left,
            top: top + pattern.symbolPosition.top,
          }
        : null,
      valueBox: null as { left: number; top: number; width: number } | null,
      canvas: { left, top, width: pattern.width, height: pattern.height },
    };
  }

  const inputCount = step.inputs.length;
  const slotSize = 18;
  const gap = 8;

  if (inputCount <= 0) {
    const pattern = LOGIC_PROGRAMMER_RENDER_PATTERNS.NONE;
    const left = workspaceX + Math.floor((workspaceWidth - pattern.width) / 2);
    const top = workspaceY + Math.floor((workspaceHeight - pattern.height) / 2);

    return {
      slots: [] as { left: number; top: number }[],
      symbol: null,
      valueBox: { left: left + 14, top: top + 6, width: pattern.width - 28 },
      canvas: { left, top, width: pattern.width, height: pattern.height },
    };
  }

  const totalWidth = inputCount * slotSize + Math.max(0, inputCount - 1) * gap;
  const left = workspaceX + Math.floor((workspaceWidth - totalWidth) / 2);
  const top = workspaceY + Math.floor((workspaceHeight - slotSize) / 2);

  return {
    slots: Array.from({ length: inputCount }, (_, index) => ({
      left: left + index * (slotSize + gap),
      top,
    })),
    symbol: {
      left: workspaceX + Math.floor(workspaceWidth / 2) - 5,
      top: workspaceY + 18,
    },
    valueBox: null,
    canvas: null as {
      left: number;
      top: number;
      width: number;
      height: number;
    } | null,
  };
};

const getCanvasBox = (step: VisualStep) =>
  getPatternBox(step).canvas ?? { left: 0, top: 0, width: 0, height: 0 };
const getSymbolPos = (step: VisualStep) =>
  getPatternBox(step).symbol ?? { left: 0, top: 0 };
const getValueBox = (step: VisualStep) => getPatternBox(step).valueBox;
const getValueBoxLeft = (step: VisualStep) => getValueBox(step)?.left ?? 0;
const getValueBoxTop = (step: VisualStep) => getValueBox(step)?.top ?? 0;
const getValueBoxWidth = (step: VisualStep) => getValueBox(step)?.width ?? 0;

const operatorListEntries = Object.entries(operatorRegistry).filter(
  ([, value]) =>
    typeof value === "function" && value.prototype instanceof BaseOperator
) as [string, OperatorClassLike][];

interface OperatorListSearchEntry {
  symbol: string;
  tabKind: "operator";
  matchString: string;
  registryKey: string;
  color: string;
  searchText: string[];
}

let cachedOperatorListEntries: OperatorListSearchEntry[] | undefined;

const getOperatorListEntries = (): OperatorListSearchEntry[] => {
  if (cachedOperatorListEntries) return cachedOperatorListEntries;
  cachedOperatorListEntries = operatorListEntries.map(
    ([registryKey, operatorClass]) => {
      const instance = new operatorClass(false);
      const fullName = instance.getFullDisplayName().toLowerCase();
      const symbol = (operatorClass.symbol ?? "").toLowerCase();
      const operatorName = (operatorClass.operatorName ?? "").toLowerCase();
      return {
        symbol: operatorClass.symbol ?? "",
        tabKind: "operator" as const,
        matchString: operatorName,
        registryKey,
        color: getTypeColor(
          instance.getParsedSignature().getOutput(-1).getRootType()
        ),
        searchText: [fullName, symbol, operatorName],
      };
    }
  );
  return cachedOperatorListEntries;
};

const getVisibleListEntries = (step: VisualStep): VisibleListEntry[] => {
  const search = step.searchLabel.trim().toLowerCase();
  const valueTypeEntries = getValueTypeDisplayEntries().filter(
    (entry) => !search || entry.matchString.includes(search)
  );

  const operatorEntries = getOperatorListEntries()
    .filter(
      (entry) =>
        !search || entry.searchText.some((text) => text.includes(search))
    )
    .map(({ searchText: _searchText, ...entry }) => entry);

  const filtered = [...valueTypeEntries, ...operatorEntries]
    .sort((a, b) => {
      if (step.sourceType !== "Operator") {
        if (a.symbol === step.symbol) return -1;
        if (b.symbol === step.symbol) return 1;
      }
      return 0;
    })
    .slice(0, 10)
    .map((entry) => ({
      symbol: entry.symbol,
      tabKind: entry.tabKind,
      color: entry.color,
      registryKey: entry.registryKey,
      active:
        entry.tabKind === "type"
          ? entry.symbol ===
            (step.sourceType === "Operator"
              ? "Operator"
              : getValueTypeSearchLabel(step.sourceType))
          : entry.tabKind === "operator" &&
            !step.forceOperatorTabActive &&
            step.sourceType !== "Operator" &&
            !!step.detail &&
            entry.registryKey === step.detail,
    }));

  if (filtered.length === 0) {
    return getValueTypeDisplayEntries()
      .slice(0, 10)
      .map((entry, index) => ({
        symbol: entry.symbol,
        tabKind: entry.tabKind,
        color: entry.color,
        registryKey: entry.registryKey,
        active: index === 0,
      }));
  }

  if (filtered.some((entry) => entry.active)) {
    return filtered;
  }

  filtered[0]!.active = true;
  return filtered;
};

const getReaderViewReader = (step: VisualStep): ReaderStatic | undefined => {
  if (step.node?.type === "Reader") {
    return getReaderClassByTypeName(step.node.value.reader);
  }
  return undefined;
};

const getReaderViewFocusedAspect = (step: VisualStep): string | undefined => {
  if (step.node?.type === "Reader") return step.node.value.aspect;
  return undefined;
};

const getReaderViewValues = (
  step: VisualStep
): Record<string, string> | undefined => {
  if (step.node?.type === "Reader") {
    return {
      [step.node.value.aspect]: getCompactValueTextForAst(step.node),
    };
  }
  return undefined;
};

const getMaterializerTopCard = (step: VisualStep) => step.inputs[0];

const hasLabellerAfter = (index: number): boolean =>
  steps.value[index + 1]?.kind === "labeller";

const panelSourceStep = (step: VisualStep): VisualStep =>
  getDisplayPanelSourceStep(step, steps.value);

const displaySteps = computed<{ step: VisualStep; index: number }[]>(() => {
  const all = steps.value;
  if (!props.renderStepId) return all.map((step, index) => ({ step, index }));
  const index = all.findIndex((step) => step.id === props.renderStepId);
  return index < 0 ? [] : [{ step: all[index]!, index }];
});

watch(
  () => steps.value.map((step) => step.id).join("|"),
  () =>
    emit(
      "steps",
      steps.value.map((step) => step.id)
    ),
  { immediate: true }
);

defineExpose({ steps, displaySteps });
</script>

<template>
  <section v-if="!props.discoveryOnly" class="logic-programmer-sequence">
    <VisualTransformerStep
      v-for="{ step, index } in displaySteps"
      :key="step.id"
      :step="step"
      :index="index"
      :all-steps="steps"
      :show-step-numbers="props.showStepNumbers"
      :show-step-titles="props.showStepTitles"
      :force-show-output-card="props.forceShowOutputCard"
      :show-display-panels="props.showDisplayPanels"
      :display-panel-text="getDisplayPanelText(panelSourceStep(step), steps)"
      :display-panel-hardened-text="
        getDisplayPanelText(panelSourceStep(step), steps, true)
      "
      :display-panel-color="getDisplayPanelColor(panelSourceStep(step))"
      :display-panel-align="getDisplayPanelAlign(panelSourceStep(step))"
      :display-panel-type-name="panelSourceStep(step).sourceType"
      :display-panel-visual="getDisplayPanelVisual(panelSourceStep(step))"
      :display-panel-error="getStepDisplayError(step)"
      :repro-url="props.reproUrl"
    >
      <LabellerGuiView
        v-if="step.kind === 'labeller'"
        :card="step.inputs[0]"
        :label="step.output"
      />
      <ReaderGuiView
        v-else-if="step.sourceType === 'Reader'"
        :reader="getReaderViewReader(step)!"
        :focused-aspect="getReaderViewFocusedAspect(step)"
        :values="getReaderViewValues(step)"
        :type-error="step.typeError"
        :part-id="getReaderPartIdForStep(steps, index, startVariableId)"
        :variable-id="step.variableId"
      />
      <DelayGuiView
        v-else-if="step.sourceType === 'Delay'"
        :input-card="step.inputs[0]"
        :result-card="
          getDelayResultCard(step, { unnamed: hasLabellerAfter(index) })
        "
        :value-text="getDelayHistoryText(step)"
        :tick="step.delayTick"
        :interval="step.delayInterval"
        :capacity="step.delayCapacity"
        :frozen="step.delayFrozen"
        :error="step.delayError"
      />
      <MaterializerGuiView
        v-else-if="step.sourceType === 'Proxy'"
        :title="localize('ui.common.visual.proxy')"
        :top-card="step.inputs[0]"
        :result-card="
          getProxyResultCard(step, {
            unnamed: hasLabellerAfter(index),
            partId: getProxyPartIdForStep(steps, index, startVariableId),
          })
        "
      />
      <MaterializerGuiView
        v-else-if="step.sourceType === 'Materialize'"
        :top-card="getMaterializerTopCard(step)"
        :result-card="
          getMaterializerResultCard(step, { unnamed: hasLabellerAfter(index) })
        "
      />
      <div v-else class="logic-programmer-frame">
        <div class="logic-programmer-overlay">
          <div class="logic-search-overlay">
            <FitText :text="step.searchLabel" />
          </div>

          <div
            v-for="(entry, entryIndex) in getVisibleListEntries(step)"
            :key="`${step.id}-entry-${entryIndex}`"
            class="logic-element-tab"
            :class="[
              `logic-element-tab-${entry.tabKind}`,
              { 'logic-element-tab-active': entry.active },
            ]"
            :style="{
              top: `${18 + entryIndex * 18}px`,
              ...getEntryStyle(entry),
            }"
          >
            <span
              v-if="entry.active"
              class="logic-element-tab-arrow"
              aria-hidden="true"
            >
              ▶
            </span>
            <FitText
              class="logic-element-tab-symbol"
              :text="entry.symbol"
              align="center"
              exact-fit
            />
          </div>

          <div class="logic-clear-button-overlay">
            {{ localize("ui.common.clear") }}
          </div>

          <template v-if="isDirectListStep(step)">
            <div class="logic-list-nav-btn logic-list-nav-prev">◀</div>
            <div class="logic-list-search">
              <FitText
                :text="getDirectListElements(step)[0]?.type ?? 'Any'"
                align="left"
              />
            </div>
            <div class="logic-list-nav-btn logic-list-nav-next">▶</div>
            <div class="logic-list-add-btn">+</div>

            <div
              v-if="getDirectListElements(step).length > 0"
              class="logic-list-editor"
            >
              <div
                class="logic-list-editor-prev"
                :class="{
                  'logic-list-editor-btn-disabled':
                    getDirectListElements(step).length <= 1,
                }"
              >
                ◀
              </div>
              <div class="logic-list-editor-pos">
                1 / {{ getDirectListElements(step).length }}
              </div>
              <div
                class="logic-list-editor-next"
                :class="{
                  'logic-list-editor-btn-disabled':
                    getDirectListElements(step).length <= 1,
                }"
              >
                ▶
              </div>

              <!-- Operator type: show operator dropdown + signature -->
              <template v-if="(step.node as any).value[0]?.type === 'Operator'">
                <div class="logic-list-editor-op-canvas" />
                <div class="logic-list-editor-op-field">
                  <FitText
                    :text="
                      getOperatorDisplay((step.node as any).value[0].opName)
                        .title
                    "
                    align="left"
                    end-fit
                  />
                </div>
                <div
                  v-for="(line, lineIndex) in getOperatorValueSignatureLines(
                    (step.node as any).value[0].opName
                  )"
                  :key="`list-op-sig-${lineIndex}`"
                  class="logic-list-editor-sig-line"
                  :style="{
                    top: `${44 + lineIndex * 9}px`,
                  }"
                >
                  <span style="color: #000">{{ line.prefix }}</span>
                  <span :style="{ color: line.color }">
                    {{ line.label }}
                  </span>
                </div>
              </template>

              <!-- Item/Block/Fluid: show the value's icon in its slot -->
              <template
                v-else-if="
                  isItemStackBackedValueType(
                    getDirectListElements(step)[0]!.type
                  )
                "
              >
                <div
                  class="logic-slot-overlay"
                  :style="{
                    left: `${80}px`,
                    top: `${50}px`,
                  }"
                >
                  <RegistryIcon
                    v-if="
                      getRegistryIconForNode(getDirectListElements(step)[0]!)
                    "
                    class="logic-slot-registry-icon"
                    :kind="
                      getRegistryIconForNode(getDirectListElements(step)[0]!)!
                        .kind
                    "
                    :id="
                      getRegistryIconForNode(getDirectListElements(step)[0]!)!
                        .id
                    "
                    :alt="getCardName(getDirectListElements(step)[0]!)"
                    :bright="
                      getRegistryIconForNode(getDirectListElements(step)[0]!)!
                        .kind === 'item'
                    "
                  />
                  <div
                    v-else
                    class="logic-slot-card-composite"
                    :style="{
                      backgroundImage: `url('${publicAsset(`valuetype/${getValueTypeTextureName(getDirectListElements(step)[0]!.type)}.png`)}'), url('${publicAsset('item/variable.png')}')`,
                    }"
                  />
                </div>
              </template>

              <!-- Primitive value types: show value box -->
              <template v-else>
                <div class="logic-list-editor-value-box">
                  <FitText
                    :text="
                      getCompactValueTextForAst((step.node as any).value[0])
                    "
                    align="left"
                    end-fit
                  />
                </div>
              </template>

              <div class="logic-list-editor-minus">−</div>
            </div>
          </template>

          <template
            v-else-if="
              step.workspaceMode === 'operatorValue' ||
              step.workspaceMode === 'pattern'
            "
          >
            <div
              class="logic-operator-canvas"
              :style="{
                left: `${getCanvasBox(step).left}px`,
                top: `${getCanvasBox(step).top}px`,
                width: `${getCanvasBox(step).width}px`,
                height: `${getCanvasBox(step).height}px`,
              }"
            />

            <!-- When operator has a render pattern, show its slots and symbol -->
            <template v-if="getPatternBox(step).slots.length > 0">
              <div
                v-for="(slot, inputIndex) in getPatternBox(step).slots"
                :key="`${step.id}-op-slot-${inputIndex}`"
                class="logic-slot-overlay"
                :class="{
                  'logic-card-overlay-has-tooltip': !!getInputSlotTooltip(
                    step,
                    inputIndex
                  ),
                }"
                :style="{ left: `${slot.left}px`, top: `${slot.top}px` }"
              >
                <HoverMinecraftTooltip
                  v-if="getInputSlotTooltip(step, inputIndex)"
                  :title="getInputSlotTooltip(step, inputIndex)!.title"
                  :lines="getInputSlotTooltip(step, inputIndex)!.lines"
                >
                  <div
                    v-if="step.inputs[inputIndex]"
                    class="logic-slot-card-composite"
                    :style="{
                      backgroundImage: `url('${publicAsset(`valuetype/${getValueTypeTextureName(step.inputs[inputIndex]?.type ?? 'Null')}.png`)}'), url('${publicAsset('item/variable.png')}')`,
                    }"
                  />
                </HoverMinecraftTooltip>
              </div>

              <div
                v-if="getPatternBox(step).symbol"
                class="logic-symbol-overlay"
                :class="{
                  'logic-symbol-overlay-text': step.symbol.length > 2,
                }"
                :style="{
                  left: `${getSymbolPos(step).left}px`,
                  top: `${getSymbolPos(step).top}px`,
                }"
              >
                {{ step.symbol }}
              </div>
            </template>

            <!-- No render pattern: show generic dropdown + signature -->
            <template v-else>
              <div
                class="logic-operator-dropdown-field"
                :style="{
                  left: `${getCanvasBox(step).left + 14}px`,
                  top: `${getCanvasBox(step).top + 6}px`,
                  width: `${getCanvasBox(step).width - 28}px`,
                }"
              >
                <FitText :text="step.panelLabel ?? step.title" end-fit />
              </div>

              <div
                v-for="(line, lineIndex) in getOperatorValueSignatureLines(
                  step.detail as TypeOperatorKey
                )"
                :key="`${step.id}-signature-${lineIndex}`"
                class="logic-operator-signature-line"
                :style="{
                  left: `${getCanvasBox(step).left + 10}px`,
                  top: `${getCanvasBox(step).top + 25 + lineIndex * 9}px`,
                }"
              >
                <span
                  class="logic-operator-signature-prefix"
                  :style="{ color: '#000000' }"
                >
                  {{ line.prefix }}
                </span>
                <span :style="{ color: line.color }">
                  {{ line.label }}
                </span>
              </div>
            </template>
          </template>

          <template v-else-if="getValueBox(step)">
            <div
              v-if="getPatternBox(step).canvas"
              class="logic-operator-canvas"
              :style="{
                left: `${getCanvasBox(step).left}px`,
                top: `${getCanvasBox(step).top}px`,
                width: `${getCanvasBox(step).width}px`,
                height: `${getCanvasBox(step).height}px`,
              }"
            />
            <div
              class="logic-value-box"
              :style="{
                left: `${getValueBoxLeft(step)}px`,
                top: `${getValueBoxTop(step)}px`,
                width: `${getValueBoxWidth(step)}px`,
              }"
            >
              <FitText
                :text="step.detail ?? step.title"
                align="left"
                :min-scale="0.4"
              />
            </div>
          </template>

          <template v-else>
            <div
              v-if="getPatternBox(step).canvas"
              class="logic-operator-canvas"
              :style="{
                left: `${getCanvasBox(step).left}px`,
                top: `${getCanvasBox(step).top}px`,
                width: `${getCanvasBox(step).width}px`,
                height: `${getCanvasBox(step).height}px`,
              }"
            />
            <div
              v-for="(slot, inputIndex) in getPatternBox(step).slots"
              :key="`${step.id}-slot-${inputIndex}`"
              class="logic-slot-overlay"
              :class="{
                'logic-card-overlay-has-tooltip': !!getInputSlotTooltip(
                  step,
                  inputIndex
                ),
              }"
              :style="{ left: `${slot.left}px`, top: `${slot.top}px` }"
            >
              <HoverMinecraftTooltip
                v-if="getInputSlotTooltip(step, inputIndex)"
                :title="getInputSlotTooltip(step, inputIndex)!.title"
                :lines="getInputSlotTooltip(step, inputIndex)!.lines"
              >
                <div
                  v-if="step.inputs[inputIndex]"
                  class="logic-slot-card-composite"
                  :style="{
                    backgroundImage: `url('${publicAsset(`valuetype/${getValueTypeTextureName(step.inputs[inputIndex]?.type ?? 'Null')}.png`)}'), url('${publicAsset('item/variable.png')}')`,
                  }"
                />
              </HoverMinecraftTooltip>
              <RegistryIcon
                v-else-if="getRegistryIconForNode(step.node)"
                class="logic-slot-registry-icon"
                :kind="getRegistryIconForNode(step.node)!.kind"
                :id="getRegistryIconForNode(step.node)!.id"
                :alt="step.title"
                :bright="getRegistryIconForNode(step.node)!.kind === 'item'"
              />
            </div>
            <div
              v-if="getPatternBox(step).symbol"
              class="logic-symbol-overlay"
              :class="{ 'logic-symbol-overlay-text': step.symbol.length > 2 }"
              :style="{
                left: `${getSymbolPos(step).left}px`,
                top: `${getSymbolPos(step).top}px`,
              }"
            >
              {{ step.symbol }}
            </div>
          </template>

          <div class="logic-write-arrow" />

          <div class="logic-label-field">
            <FitText :text="step.output" end-fit />
          </div>

          <div
            v-if="!step.typeError"
            class="logic-label-ok-icon"
            aria-hidden="true"
          />
          <div v-else class="logic-label-error-icon" aria-hidden="true" />

          <div class="logic-labeller-badge">E</div>

          <div class="logic-write-card logic-card-overlay-has-tooltip">
            <HoverMinecraftTooltip
              :title="getOutputSlotTooltip(step).title"
              :lines="getOutputSlotTooltip(step).lines"
            >
              <div
                v-if="
                  props.forceShowOutputCard || step.workspaceMode !== 'pattern'
                "
                class="logic-write-card-composite"
                :style="{
                  // Type-mismatched steps produce a blank (untyped) var card
                  // rather than a card typed by the (wrong) output type.
                  backgroundImage: step.typeError
                    ? `url('${publicAsset('item/variable.png')}')`
                    : `url('${publicAsset(`valuetype/${getValueTypeTextureName(getOutputTextureName(step))}.png`)}'), url('${publicAsset('item/variable.png')}')`,
                }"
              />
            </HoverMinecraftTooltip>
          </div>
        </div>
      </div>
    </VisualTransformerStep>
  </section>
</template>
