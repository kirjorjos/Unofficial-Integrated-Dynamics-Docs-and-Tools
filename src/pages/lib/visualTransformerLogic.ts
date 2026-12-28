import { operatorRegistry } from "lib";
import {
  getReaderAspect,
  getReaderAspectDefaultValue,
  getReaderAspectOperatorDisplayText,
  getReaderClassByTypeName,
} from "lib/IntegratedDynamicsClasses/readers/readerRegistry";
import { getReaderPartType } from "lib/transformers/aspectNames";
import { parseRecipeHandlerOperatorOpName } from "lib/IntegratedDynamicsClasses/readers/machineRecipeHandlers";
import {
  isResolvedReaderSimulatedValueError,
  resolveReaderSimulatedValue,
} from "lib/IntegratedDynamicsClasses/readers/readerSimulatedValueResolver";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { iError } from "lib/IntegratedDynamicsClasses/typeWrappers/iError";
import { ASTtoOperator } from "lib/transformers/Operator";
import { resolveOpaqueOperatorKey } from "lib/transformers/opaqueOperator";
import { ASTToCondensed } from "lib/transformers/Condensed";
import { CodeLineToAST } from "lib/transformers/CodeLine";
import { astChildren } from "lib/transformers/astTraversal";
import { internalBugMessage } from "lib/transformers/parseErrors";
import {
  setLastInternalBugDetail,
  setLastInternalBugStep,
} from "lib/issueReporter";
import {
  BaseOperator,
  type LogicProgrammerRenderPatternKey,
} from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { getAspectStrings } from "lib/i18n/aspects";
import {
  getOperatorStringsForClass,
  operatorFallbackLabel,
} from "lib/i18n/operators";
import { localizeUi } from "lib/i18n/ui";
import {
  getExpandedVarName,
  resetExpandedVarCounter,
} from "lib/transformers/Expanded";
import {
  evaluateStaticAst,
  flattenAnonymousBaseOperatorApplication,
  getNodeComment,
} from "lib/transformers/helpers";
import {
  delayCapacity,
  delayInterval,
  simulateDocument,
} from "lib/transformers/delaySimulation";
import { abstractDynamicParts } from "lib/transformers/lambdaAbstraction";
import { lowerLambdasInAst } from "lib/transformers/lambdaLowering";
import tooltipInfo from "lib/generated/integratedDynamicsTooltipInfo.json";
import { LOGIC_PROGRAMMER_RENDER_PATTERNS } from "pages-lib/logicProgrammerRenderPatterns";
import { toInfoLines } from "./tooltipWidth";
import {
  getOpaqueAtomType,
  getValueTypeMeta,
  getValueTypeMetaForAst,
  getStepActualOutputType,
  getReaderOutputType,
  getTypeColor,
  LOGIC_PROGRAMMER_DATA_TYPE_TABS,
} from "pages-lib/visualTransformer";

type TypeOperatorKey = globalThis.TypeOperatorKey;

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

export type VisualStep = {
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

export type VisualStepOptions = {
  labeller?: boolean;
  targetTick?: number;
};

export type VisualCardRef = {
  name: string;
  type: TypeAST.AST["type"];
  variableId: number;
  tooltip: TooltipData;
  node?: TypeAST.AST;
};

export type VisibleListEntry = {
  symbol: string;
  matchString?: string;
  registryKey?: string;
  active: boolean;
  tabKind: "type" | "operator";
  color: string;
};

export type TooltipData = {
  title: string;
  lines: string[];
};

export type PatternBox = {
  slots: { left: number; top: number }[];
  symbol: { left: number; top: number } | null;
  valueBox: { left: number; top: number; width: number } | null;
  canvas: { left: number; top: number; width: number; height: number } | null;
};

const VARIABLE_CARD_NAME_KEY = "ui.common.visual.variableCard";
const VARIABLE_CARD_ID_TEMPLATE_KEY = "ui.common.visual.variableIdLine";
const VARIABLE_CARD_INFO_KEY = "item.integrateddynamics.variable.info";
const SHIFT_HELD_TOOLTIP_INFO = tooltipInfo as Record<string, string>;
const VALUE_TYPE_NAME_TEMPLATE_KEY = "ui.common.visual.typeLine";
const VALUE_TEMPLATE_KEY = "ui.common.visual.valueLine";
const ASPECT_NAME_TEMPLATE_KEY = "ui.common.visual.aspectLine";
const PART_ID_TEMPLATE_KEY = "ui.common.visual.partIdLine";
const PROXY_ID_TEMPLATE_KEY = "ui.common.visual.proxyIdLine";
const OPERATOR_NAME_TEMPLATE_KEY = "ui.common.visual.operatorLine";
const OPERATOR_CATEGORY_TEMPLATE_KEY = "ui.common.visual.categoryLine";
const OPERATOR_INPUT_TYPE_TEMPLATE_KEY = "ui.common.visual.inputTypeLine";
const OPERATOR_OUTPUT_TYPE_TEMPLATE_KEY = "ui.common.visual.outputTypeLine";
const OPERATOR_VARIABLE_IDS_TEMPLATE_KEY = "ui.common.visual.variableIdsLine";
const OPERATOR_SIGNATURE_TEMPLATE_KEY = "ui.common.visual.signatureLine";
const EXPECTED_INPUT_TYPE_TEMPLATE_KEY =
  "ui.common.visual.expectedTypeLinePlain";
const EXPECTED_OUTPUT_TYPE_TEMPLATE_KEY =
  "ui.common.visual.expectedOutputLinePlain";

const runtimeErrors = new WeakMap<
  TypeAST.AST,
  { message: string; isIError: boolean }
>();

const visualStepsCache = new WeakMap<TypeAST.AST, Map<string, VisualStep[]>>();

export const withCachedVisualSteps = (
  ast: TypeAST.AST,
  key: string,
  compute: () => VisualStep[]
): VisualStep[] => {
  let byKey = visualStepsCache.get(ast);
  if (!byKey) {
    byKey = new Map();
    visualStepsCache.set(ast, byKey);
  }
  const cached = byKey.get(key);
  if (cached) return cached;
  const steps = compute();
  byKey.set(key, steps);
  return steps;
};

export const getOperatorClass = (
  opName: TypeOperatorKey
): OperatorClassLike | undefined => {
  return operatorRegistry[
    opName as keyof typeof operatorRegistry
  ] as unknown as OperatorClassLike | undefined;
};

export const isTypeAssignable = (actual: string, expected: string): boolean => {
  if (expected === "Any") return true;
  return (
    ParsedSignature.typeEquals(expected as never, actual as never) ||
    ParsedSignature.typeEquals(actual as never, expected as never)
  );
};

export const getOperatorDisplay = (opName: TypeOperatorKey) => {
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

export const getVirtualOperatorDisplay = (
  key: "apply" | "pipe" | "pipe2" | "flip"
) => {
  const displayNames: Record<typeof key, string> = {
    apply: localizeUi("ui.common.visual.apply"),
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

export type OperatorTooltipMeta = {
  displayName: string;
  categoryName: string;
  symbol: string;
  inputTypes: string[];
  outputType: string;
  tooltipInfo: string | undefined;
  fullName: string;
};

export const getOperatorTooltipMeta = (
  opName: TypeOperatorKey
): OperatorTooltipMeta => {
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

export const getValueTypeSearchLabel = (type: TypeAST.AST["type"]): string => {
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

export const getValueTypeDisplayEntries = () => valueTypeDisplayEntries;

export const getEntryStyle = (entry: VisibleListEntry) => {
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

  const { r, g, b } = hexToRgb(entry.color);
  const sr = smoothChannel(r, entry.active);
  const sg = smoothChannel(g, entry.active);
  const sb = smoothChannel(b, entry.active);

  return {
    backgroundColor: `rgba(${sr}, ${sg}, ${sb}, ${entry.active ? 0.45 : 0.28})`,
  };
};

export const getCardName = (ast: TypeAST.AST): string => {
  if (ast.varName) return ast.varName;
  // For primitives without varName, use the value instead of generated name
  if (ast.type === "String") return (ast as TypeAST.String).value;
  return getExpandedVarName(ast);
};

export const getCompactValueTextForAst = (ast: TypeAST.AST): string => {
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
          ...(ast.seeds
            ? { seeds: ast.seeds.map(cloneAstWithoutVarNames) }
            : {}),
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
      return JSON.stringify(ast);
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

  return JSON.stringify(ast);
};

const unwrapMaterializerMiddleTextNode = (node: TypeAST.AST): TypeAST.AST => {
  if (node.type === "Proxy") {
    return node.value === undefined
      ? node
      : unwrapMaterializerMiddleTextNode(node.value);
  }
  if (
    node.type === "Materialize" ||
    node.type === "Dynamic" ||
    node.type === "Static"
  ) {
    return unwrapMaterializerMiddleTextNode(node.value);
  }
  return node;
};

export const getMaterializerMiddleText = (
  node: TypeAST.AST,
  fallback = ""
): string => {
  const unwrapped =
    evaluateStaticAst(node) ?? unwrapMaterializerMiddleTextNode(node);
  switch (unwrapped.type) {
    case "Operator":
    case "Curry":
    case "Pipe":
    case "Pipe2":
    case "Flip": {
      const text = getDisplayPanelText({ node: unwrapped, output: fallback });
      return text.split("\n")[0] ?? fallback;
    }
    case "List": {
      const first = (unwrapped as TypeAST.List).value[0];
      return first ? getMaterializerMiddleText(first, fallback) : "";
    }
    default:
      return getCompactValueTextForAst(unwrapped);
  }
};

const MATERIALIZER_OPERATOR_LIKE_TYPES: ReadonlySet<string> = new Set([
  "Operator",
  "Curry",
  "Pipe",
  "Pipe2",
  "Flip",
  "Materialize",
  "Dynamic",
  "Static",
]);

export const getMaterializerResultCard = (
  step: Pick<VisualStep, "output" | "inputs" | "variableId">,
  options?: { unnamed?: boolean }
): { name: string; type: string; tooltip: TooltipData } => {
  const topCard = step.inputs[0];
  const folded = topCard?.node ? evaluateStaticAst(topCard.node) : undefined;
  const node = folded
    ? folded
    : topCard?.node
      ? unwrapMaterializerMiddleTextNode(topCard.node)
      : undefined;
  const variableId = topCard ? topCard.variableId + 1 : step.variableId;

  const valueType = node?.type ?? "Operator";
  const panelLines = node
    ? getDisplayPanelText({ node, output: topCard!.name }).split("\n")
    : [];
  const signature = panelLines
    .slice(1)
    .map((line) => line.replace(/^\s*->\s*/, "").trim())
    .filter((line) => line.length > 0)
    .join(" -> ");
  const isOperator =
    node !== undefined &&
    MATERIALIZER_OPERATOR_LIKE_TYPES.has(valueType) &&
    signature.includes("->");
  const firstType = signature.split(/[<\s]/)[0];
  const typeName = isOperator ? "Operator" : firstType || valueType;
  const typeMeta = getValueTypeMetaForAst(typeName as TypeAST.AST["type"]);

  const lines = [
    localizeUi(
      VALUE_TYPE_NAME_TEMPLATE_KEY,
      `${typeMeta.altColorCode ?? typeMeta.colorCode}${typeMeta.label}`
    ),
  ];

  if (node && isOperator) {
    const valueText = (panelLines[0] ?? "").replace(/\s*::\s*$/, "");
    if (signature) {
      lines.push(localizeUi(OPERATOR_SIGNATURE_TEMPLATE_KEY, signature));
    }
    lines.push(localizeUi(VALUE_TEMPLATE_KEY, valueText));
  } else if (node) {
    const panelValue = (panelLines[0] ?? "").replace(/\s*::\s*$/, "");
    const valueText = MATERIALIZER_OPERATOR_LIKE_TYPES.has(valueType)
      ? panelValue || getCompactValueTextForAst(node)
      : getCompactValueTextForAst(node);
    lines.push(localizeUi(VALUE_TEMPLATE_KEY, valueText));
  }

  lines.push(...getBaseTooltipLines(variableId));

  return {
    name: step.output,
    type: typeMeta.label,
    tooltip: {
      title: getCardTitle(options?.unnamed ? "" : step.output),
      lines,
    },
  };
};

export const buildProxyCardTooltip = (input: {
  name?: string;
  proxyId?: number;
  partId?: number;
  variableId: number;
  labeller?: boolean;
}): TooltipData => {
  const proxyId = input.proxyId ?? input.partId;
  return {
    title: getCardTitle(input.labeller ? "" : (input.name ?? "")),
    lines: [
      localizeUi(
        PROXY_ID_TEMPLATE_KEY,
        proxyId === undefined ? "" : `${proxyId}`
      ),
      localizeUi(VARIABLE_CARD_ID_TEMPLATE_KEY, `${input.variableId}`),
      ...getTooltipInfoLines(VARIABLE_CARD_INFO_KEY),
    ],
  };
};

export const getProxyResultCard = (
  step: Pick<VisualStep, "output" | "variableId" | "node">,
  options?: { unnamed?: boolean; partId?: number }
): { name: string; type: string; tooltip: TooltipData } => {
  const node = step.node?.type === "Proxy" ? step.node : undefined;
  return {
    name: step.output,
    type: "Proxy",
    tooltip: buildProxyCardTooltip({
      name: options?.unnamed ? "" : step.output,
      proxyId: node?.proxyId ?? options?.partId,
      variableId: step.variableId,
      labeller: options?.unnamed,
    }),
  };
};

export const getDelayHistory = (
  step: Pick<VisualStep, "delayHistory">
): TypeAST.AST[] => step.delayHistory ?? [];

export const getDelayHistoryText = (
  step: Pick<VisualStep, "delayHistory">
): string =>
  `[${getDelayHistory(step)
    .map((entry) => getCompactValueTextForAst(entry))
    .join(", ")}]`;

export const getDelayResultCard = (
  step: Pick<
    VisualStep,
    "output" | "variableId" | "delayHistory" | "delayError"
  >,
  options?: { unnamed?: boolean }
): { name: string; type: string; tooltip: TooltipData } => {
  const elementType = getDelayHistory(step)[0]?.type;
  const typeLabel = elementType ? `List<${elementType}>` : "List";
  const typeMeta = getValueTypeMeta("List");
  const lines = [
    localizeUi(
      VALUE_TYPE_NAME_TEMPLATE_KEY,
      `${typeMeta.altColorCode ?? typeMeta.colorCode}${typeLabel}`
    ),
    localizeUi(VALUE_TEMPLATE_KEY, getDelayHistoryText(step)),
  ];
  if (step.delayError) {
    lines.push(`§c${step.delayError}`);
  }
  lines.push(...getBaseTooltipLines(step.variableId));

  return {
    name: step.output,
    type: "List",
    tooltip: {
      title: getCardTitle(options?.unnamed ? "" : step.output),
      lines,
    },
  };
};

export const getOperatorValueSignatureText = (
  opName: TypeOperatorKey
): string => {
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

export const isDirectListValue = (node: TypeAST.AST): boolean => {
  if (node.type !== "List") return false;
  const elements = (node as TypeAST.List).value;
  if (elements.length === 0) return false;
  const firstType = elements[0]!.type;
  if (!DIRECT_LIST_ELEMENT_TYPES.has(firstType)) return false;
  return elements.every((element) => element.type === firstType);
};

export const getDisplayPanelText = (
  step: Pick<VisualStep, "output" | "node"> & {
    kind?: VisualStep["kind"];
    sourceType?: VisualStep["sourceType"];
    delayHistory?: TypeAST.AST[];
  },
  options?: { harden?: boolean }
): string => {
  if (step.kind === "labeller") return step.output;
  if (step.node) {
    if (step.node.type === "Reader") {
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
    if (step.node.type === "Delay") {
      return getDelayHistoryText(step);
    }
    if (step.node.type === "Proxy") {
      return step.node.value === undefined
        ? ""
        : getCompactValueTextForAst(step.node.value);
    }
    if (step.node.type === "Variable" && step.node.opaque === true) {
      if (getOpaqueAtomType(step.node) !== "Operator") {
        return getCompactValueTextForAst(step.node);
      }
    } else if (VALUE_NODE_TYPES.has(step.node.type)) {
      return getCompactValueTextForAst(step.node);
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
      const name =
        typeof op.getFullDisplayName === "function"
          ? op.getFullDisplayName()
          : typeof op.getName === "function"
            ? String(op.getName().valueOf())
            : step.output;
      const sig = new ParsedSignature(op.getParsedSignature().getAst(), false);
      const signature = (
        options?.harden ? sig.rewrite() : sig
      ).toFlatSignature();
      const indent = "\u00A0";
      const sigLines = signature
        .map((type, i) => (i === 0 ? type : `${indent}-> ${type}`))
        .join("\n");
      return `${name} ::\n${sigLines}`;
    } catch (e) {
      const isUnknownOpaqueAtom =
        step.node?.type === "Variable" && step.node.opaque === true;
      if (
        step.node &&
        !astContainsSerializerNode(step.node) &&
        (!astContainsOpaqueVariable(step.node) || isUnknownOpaqueAtom)
      ) {
        runtimeErrors.set(step.node, {
          message: e instanceof Error ? e.message : String(e),
          isIError: e instanceof iError,
        });
      }
      if (step.node && astContainsOpaqueVariable(step.node)) {
        return ASTToCondensed(step.node);
      }
      return step.output;
    }
  }
  return step.output;
};

export const getCumulativeStepError = (
  steps: Pick<VisualStep, "variableId" | "inputs" | "node">[],
  targetVariableId: number
): string | undefined => {
  const seen = new Set<number>();
  const iErrorMessages: string[] = [];
  const nativeErrors: { variableId: number; message: string }[] = [];

  const collect = (variableId: number) => {
    if (seen.has(variableId)) return;
    seen.add(variableId);

    const step = steps.find((s) => s.variableId === variableId);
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

  collect(targetVariableId);

  if (iErrorMessages.length > 0) {
    return iErrorMessages.join("\n");
  }

  if (nativeErrors.length > 0) {
    for (const err of nativeErrors) {
      console.error("[iError] Internal error:", err.message);
    }
    setLastInternalBugDetail(nativeErrors.map((err) => err.message).join("\n"));
    setLastInternalBugStep(
      nativeErrors[0]!.variableId - (steps[0]?.variableId ?? 0) + 1
    );
    return internalBugMessage();
  }

  return undefined;
};

export const getCurryTooltipKey = (argCount: number): TypeOperatorKey => {
  switch (argCount) {
    case 0:
      return "OPERATOR_APPLY_0" as TypeOperatorKey;
    case 1:
      return "OPERATOR_APPLY" as TypeOperatorKey;
    case 2:
      return "OPERATOR_APPLY_2" as TypeOperatorKey;
    case 3:
      return "OPERATOR_APPLY_3" as TypeOperatorKey;
    default:
      return "OPERATOR_APPLY_N" as TypeOperatorKey;
  }
};

export const getDisplayPanelAlignment = (_sourceType: string): string => {
  return "center";
};

export const getCardTitle = (name: string): string => {
  const trimmed = name.trim();
  return trimmed ? `§o${trimmed}` : localizeUi(VARIABLE_CARD_NAME_KEY);
};

const getTooltipInfoLines = (infoKey?: string): string[] => {
  if (!infoKey) return [];

  return toInfoLines(SHIFT_HELD_TOOLTIP_INFO[infoKey] ?? "");
};

export const getBaseTooltipLines = (variableId: number): string[] => {
  return [
    localizeUi(VARIABLE_CARD_ID_TEMPLATE_KEY, `${variableId}`),
    ...getTooltipInfoLines(VARIABLE_CARD_INFO_KEY),
  ];
};

export const getDisplayPanelSourceStep = <
  S extends Pick<VisualStep, "sourceType" | "inputs" | "variableId">,
>(
  step: S,
  allSteps: S[]
): S => {
  if (step.sourceType !== "Materialize") return step;

  const input = step.inputs[0];
  if (!input) return step;

  const next = allSteps.find((s) => s.variableId === input.variableId);
  if (!next || next.variableId === step.variableId) return step;

  return getDisplayPanelSourceStep(next, allSteps);
};

export const buildValueCardTooltip = (
  step: Pick<VisualStep, "output" | "sourceType" | "detail" | "node">,
  variableId: number
): TooltipData => {
  const stepType =
    step.sourceType === "Variable" && step.node?.type === "Variable"
      ? getOpaqueAtomType(step.node)
      : step.sourceType;
  const typeMeta = getValueTypeMetaForAst(stepType);
  const lines = [
    localizeUi(
      VALUE_TYPE_NAME_TEMPLATE_KEY,
      `${typeMeta.altColorCode ?? typeMeta.colorCode}${typeMeta.label}`
    ),
  ];

  if (step.sourceType === "Operator" && step.detail) {
    lines.push(
      localizeUi(
        OPERATOR_SIGNATURE_TEMPLATE_KEY,
        getOperatorValueSignatureText(step.detail as TypeOperatorKey)
      )
    );
  }

  lines.push(
    localizeUi(
      VALUE_TEMPLATE_KEY,
      getCompactValueTextForAst(
        step.node ?? ({ type: step.sourceType } as TypeAST.AST)
      )
    )
  );
  lines.push(...getBaseTooltipLines(variableId));

  return {
    title: getCardTitle(step.output),
    lines,
  };
};

export const buildAspectCardTooltip = (input: {
  aspectName?: string;
  typeName: string;
  partId?: number | string;
  variableId?: number;
}): TooltipData => {
  const typeMeta = getValueTypeMeta(input.typeName);
  const lines: string[] = [];

  if (input.aspectName) {
    lines.push(localizeUi(ASPECT_NAME_TEMPLATE_KEY, input.aspectName));
  }

  lines.push(
    localizeUi(
      VALUE_TYPE_NAME_TEMPLATE_KEY,
      `${typeMeta.altColorCode ?? typeMeta.colorCode}${typeMeta.label}`
    )
  );

  if (input.partId !== undefined && input.partId !== "") {
    lines.push(localizeUi(PART_ID_TEMPLATE_KEY, `${input.partId}`));
  }

  if (input.variableId !== undefined) {
    lines.push(
      localizeUi(VARIABLE_CARD_ID_TEMPLATE_KEY, `${input.variableId}`)
    );
  }

  lines.push(...getTooltipInfoLines(VARIABLE_CARD_INFO_KEY));

  return {
    title: localizeUi(VARIABLE_CARD_NAME_KEY),
    lines,
  };
};

const parseAuthoredPartId = (
  value: string | number | undefined
): number | undefined => {
  if (value === undefined) return undefined;
  const parsed = typeof value === "number" ? value : Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : undefined;
};

type PartAllocationStep = Pick<VisualStep, "node"> & {
  kind?: VisualStep["kind"];
};

const getPartIdForStep = (
  steps: PartAllocationStep[],
  index: number,
  startPartId: number,
  target: "Reader" | "Proxy"
): number | undefined => {
  const used = new Set<number>();
  const byReaderPart = new Map<string, number>();
  let next = startPartId;

  const take = (): number => {
    while (used.has(next)) next += 1;
    const id = next;
    used.add(id);
    next += 1;
    return id;
  };

  for (let stepIndex = 0; stepIndex <= index; stepIndex += 1) {
    const step = steps[stepIndex];
    if (step?.kind === "labeller") continue;
    const node = step?.node;

    if (node?.type === "Proxy") {
      const authored = parseAuthoredPartId(node.proxyId);
      const id = authored === undefined ? take() : authored;
      if (authored !== undefined) used.add(id);
      if (stepIndex === index) return target === "Proxy" ? id : undefined;
      continue;
    }

    if (node?.type !== "Reader") continue;

    const authored = parseAuthoredPartId(node.value.partId);
    let id: number;
    if (authored !== undefined) {
      id = authored;
      used.add(id);
    } else {
      const readerClass = getReaderClassByTypeName(node.value.reader);
      const key =
        (readerClass && getReaderPartType(readerClass)) ??
        readerClass?.typeName ??
        node.value.reader;
      const known = byReaderPart.get(key);
      if (known !== undefined) {
        id = known;
      } else {
        id = take();
        byReaderPart.set(key, id);
      }
    }

    if (stepIndex === index) return target === "Reader" ? id : undefined;
  }

  return undefined;
};

export const getReaderPartIdForStep = (
  steps: PartAllocationStep[],
  index: number,
  startPartId: number
): number | undefined => getPartIdForStep(steps, index, startPartId, "Reader");

export const getProxyPartIdForStep = (
  steps: PartAllocationStep[],
  index: number,
  startPartId: number
): number | undefined => getPartIdForStep(steps, index, startPartId, "Proxy");

export const buildOperatorCardTooltip = (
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
          localizeUi(OPERATOR_NAME_TEMPLATE_KEY, displayName, symbol),
          localizeUi(OPERATOR_CATEGORY_TEMPLATE_KEY, categoryName),
          ...resolvedInputTypes.map((inputType, index) => {
            const inputMeta = getValueTypeMeta(inputType);
            return localizeUi(
              OPERATOR_INPUT_TYPE_TEMPLATE_KEY,
              `${index + 1}`,
              `${inputMeta.altColorCode ?? inputMeta.colorCode}${inputMeta.label}`
            );
          }),
          localizeUi(
            OPERATOR_OUTPUT_TYPE_TEMPLATE_KEY,
            `${
              getValueTypeMeta(resolvedOutputType).altColorCode ??
              getValueTypeMeta(resolvedOutputType).colorCode
            }${getValueTypeMeta(resolvedOutputType).label}`
          ),
          localizeUi(
            OPERATOR_VARIABLE_IDS_TEMPLATE_KEY,
            `{${step.inputs
              .map((input) => `${input.name}:${input.variableId}`)
              .join(",")}}`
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
            localizeUi(
              OPERATOR_NAME_TEMPLATE_KEY,
              baseMeta.displayName,
              baseMeta.symbol
            ),
            localizeUi(OPERATOR_CATEGORY_TEMPLATE_KEY, baseMeta.categoryName),
            ...baseMeta.inputTypes.map((inputType, index) => {
              const inputMeta = getValueTypeMeta(inputType);
              return localizeUi(
                OPERATOR_INPUT_TYPE_TEMPLATE_KEY,
                `${index + 1}`,
                `${inputMeta.altColorCode ?? inputMeta.colorCode}${inputMeta.label}`
              );
            }),
            localizeUi(
              OPERATOR_OUTPUT_TYPE_TEMPLATE_KEY,
              `${
                getValueTypeMeta(baseMeta.outputType).altColorCode ??
                getValueTypeMeta(baseMeta.outputType).colorCode
              }${getValueTypeMeta(baseMeta.outputType).label}`
            ),
            localizeUi(
              OPERATOR_VARIABLE_IDS_TEMPLATE_KEY,
              `{${step.inputs
                .map((input) => `${input.name}:${input.variableId}`)
                .join(",")}}`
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
  const lines = [
    localizeUi(
      OPERATOR_NAME_TEMPLATE_KEY,
      operatorMeta.displayName,
      operatorMeta.symbol
    ),
    localizeUi(OPERATOR_CATEGORY_TEMPLATE_KEY, operatorMeta.categoryName),
    ...operatorMeta.inputTypes.map((inputType, index) => {
      const inputMeta = getValueTypeMeta(inputType);
      return localizeUi(
        OPERATOR_INPUT_TYPE_TEMPLATE_KEY,
        `${index + 1}`,
        `${inputMeta.altColorCode ?? inputMeta.colorCode}${inputMeta.label}`
      );
    }),
    localizeUi(
      OPERATOR_OUTPUT_TYPE_TEMPLATE_KEY,
      `${
        getValueTypeMeta(operatorMeta.outputType).altColorCode ??
        getValueTypeMeta(operatorMeta.outputType).colorCode
      }${getValueTypeMeta(operatorMeta.outputType).label}`
    ),
    localizeUi(
      OPERATOR_VARIABLE_IDS_TEMPLATE_KEY,
      `{${step.inputs
        .map((input) => `${input.name}:${input.variableId}`)
        .join(",")}}`
    ),
    ...getBaseTooltipLines(variableId),
  ];

  return {
    title: getCardTitle(step.output),
    lines,
  };
};

export const buildStepTooltip = (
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
  if (step.node?.type === "Proxy") {
    return buildProxyCardTooltip({
      name: step.output,
      proxyId: step.node.proxyId,
      partId,
      variableId,
    });
  }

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
    const aspect = readerClass
      ? getReaderAspect(readerClass, step.node.value.aspect)
      : undefined;

    return buildAspectCardTooltip({
      aspectName: readerClass
        ? getAspectStrings(readerClass.shortName, step.node.value.aspect)
            .fullDisplayName
        : step.node.value.aspect,
      typeName: aspect?.outputType ?? getReaderOutputType(step.node),
      partId,
      variableId,
    });
  }

  if (step.kind === "operator" && step.sourceType !== "Operator") {
    return buildOperatorCardTooltip(step as any, variableId);
  }

  return buildValueCardTooltip(step as any, variableId);
};

export const getExpectedInputTooltip = (typeName: string): TooltipData => {
  const typeMeta = getValueTypeMeta(typeName);
  return {
    title: localizeUi("ui.common.visual.expectedInput"),
    lines: [
      localizeUi(
        EXPECTED_INPUT_TYPE_TEMPLATE_KEY,
        `${typeMeta.altColorCode ?? typeMeta.colorCode}${typeMeta.label}`
      ),
    ],
  };
};

export const getExpectedOutputTooltip = (typeName: string): TooltipData => {
  const typeMeta = getValueTypeMeta(typeName);
  return {
    title: localizeUi("ui.common.visual.expectedOutput"),
    lines: [
      localizeUi(
        EXPECTED_OUTPUT_TYPE_TEMPLATE_KEY,
        `${typeMeta.altColorCode ?? typeMeta.colorCode}${typeMeta.label}`
      ),
    ],
  };
};

export const getInputSlotTooltip = (
  step: VisualStep,
  inputIndex: number
): TooltipData | null => {
  if (step.inputs[inputIndex]) {
    return step.inputs[inputIndex]!.tooltip;
  }

  const expectedType = step.expectedInputTypes?.[inputIndex];
  return expectedType ? getExpectedInputTooltip(expectedType) : null;
};

export const getOutputSlotTooltip = (step: VisualStep): TooltipData => {
  if (step.workspaceMode === "pattern" && step.expectedOutputType) {
    return getExpectedOutputTooltip(step.expectedOutputType);
  }

  return step.tooltip;
};

export const isItemStackBackedValueType = (type: TypeAST.AST["type"]) =>
  type === "Item" || type === "Block" || type === "Fluid";

export const getPatternBox = (step: VisualStep): PatternBox => {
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

export const getVisibleListEntries = (step: VisualStep): VisibleListEntry[] => {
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

export const getOperatorValueSignatureTypes = (
  opName: TypeOperatorKey
): string[] => {
  const operatorClass = getOperatorClass(opName);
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

export const getOutputTextureName = (
  step: Pick<
    VisualStep,
    "sourceType" | "detail" | "tooltipOperatorKey" | "forceOperatorTabActive"
  > & { node?: TypeAST.AST }
): TypeAST.AST["type"] => {
  // Operator types or force-operator mode should always show operator icon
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

const astContentKey = (ast: TypeAST.AST): string => {
  switch (ast.type) {
    case "Operator":
      return `Operator:${ast.opName}`;
    case "Curry":
      return `Curry:${astContentKey(ast.base)}(${ast.args
        .map(astContentKey)
        .join(",")})`;
    case "Pipe":
      return `Pipe(${astContentKey(ast.op1)},${astContentKey(ast.op2)})`;
    case "Pipe2":
      return `Pipe2(${astContentKey(ast.op1)},${astContentKey(ast.op2)},${astContentKey(ast.op3)})`;
    case "Flip":
      return `Flip(${astContentKey(ast.arg)})`;
    case "List":
      return `List[${ast.value.map(astContentKey).join(",")}]`;
    case "Variable":
      return `Variable:${ast.id ?? ""}:${ast.label ?? ""}:${ast.valueType ?? ""}`;
    case "Param":
      return `Param:${ast.index}:${ast.binderDepth ?? 0}:${ast.name ?? ""}`;
    case "Lambda":
      return `Lambda(${ast.params
        .map((param) => `${param.name}:${param.type ?? "Any"}`)
        .join(",")})=>${astContentKey(ast.body)}|text:${
        ast.text === undefined ? "<none>" : JSON.stringify(ast.text)
      }`;
    case "String":
      return `String:${ast.value}`;
    case "Boolean":
      return `Boolean:${ast.value}`;
    case "Integer":
    case "Long":
    case "Double":
      return `${ast.type}:${ast.value}`;
    case "Null":
      return "Null";
    case "NBT":
      return `NBT:${JSON.stringify(ast.value)}`;
    case "Block":
    case "Item":
    case "Fluid":
    case "Entity":
    case "Ingredients":
    case "Recipe":
      return `${ast.type}:${JSON.stringify(ast.value)}`;
    case "Reader":
      return `Reader:${ast.value.reader}:${ast.value.aspect}:${ast.value.partId ?? ""}:${
        ast.value.settings ? JSON.stringify(ast.value.settings) : ""
      }:${ast.value.simulatedOutput ? astContentKey(ast.value.simulatedOutput) : ""}`;
    case "Proxy":
      return `Proxy:${ast.proxyId ?? ""}:${
        ast.value === undefined ? "" : astContentKey(ast.value)
      }`;
    default:
      return (ast as TypeAST.AST).type;
  }
};

const generateVisualStepsUncached = (
  inputAst: TypeAST.AST,
  startVariableId: number,
  operatorPreviewMode?: "value" | "pattern",
  options?: VisualStepOptions
): VisualStep[] => {
  resetExpandedVarCounter();
  const ast = lowerLambdasInAst(inputAst);

  const isPatternMode = operatorPreviewMode === "pattern";
  const labellerEnabled = options?.labeller === true;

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
      getOperatorClass(ast.base.opName)?.internalName ===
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

  if (operatorPreviewMode === "pattern" && ast.type === "Operator") {
    const operator = getOperatorDisplay(ast.opName);
    const operatorMeta = getOperatorTooltipMeta(ast.opName);
    const signatureTypes = getOperatorValueSignatureTypes(ast.opName);
    const variableId = startVariableId;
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

    return [
      {
        ...step,
        variableId,
        tooltip: buildStepTooltip(step, variableId),
      },
    ];
  }

  let delaySimulation: ReturnType<typeof simulateDocument> | undefined;
  let delaySimulationError: string | undefined;
  try {
    delaySimulation = simulateDocument(ast, options?.targetTick ?? 0);
  } catch (error) {
    delaySimulationError =
      error instanceof Error ? error.message : String(error);
  }

  const result: VisualStep[] = [];
  const seen = new Map<TypeAST.AST, VisualCardRef>();
  const contentSeen = new Map<string, VisualCardRef>();
  let cardCount = 0;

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
        labellerEnabled &&
        (step.sourceType === "Reader" ||
          step.sourceType === "Materialize" ||
          step.sourceType === "Proxy" ||
          step.sourceType === "Delay");
      const variableId = startVariableId + cardCount;
      cardCount += 1;
      const partId =
        step.sourceType === "Reader"
          ? getReaderPartIdForStep(
              [...result, step],
              result.length,
              startVariableId
            )
          : step.sourceType === "Proxy"
            ? getProxyPartIdForStep(
                [...result, step],
                result.length,
                startVariableId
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
              ? (getReaderOutputType(step.node) as TypeAST.AST["type"])
              : step.sourceType === "Curry" && step.node
                ? flattenAnonymousBaseOperatorApplication(step.node)
                    ?.fullyApplied
                  ? (getStepActualOutputType(fullStep) as TypeAST.AST["type"])
                  : "Operator"
                : (getStepActualOutputType(fullStep) as TypeAST.AST["type"]),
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
          title: localizeUi("ui.common.visual.labeller"),
          searchLabel: localizeUi("ui.common.visual.labeller"),
          panelLabel: localizeUi("ui.common.visual.labeller"),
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
          searchLabel: "Operator",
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

        if (flattened?.fullyApplied && flattened.operator.type === "Operator") {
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
              // For arity 1 operators, try to harden "Any" into a concrete type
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
                    // If type is still unresolved via the type system, try
                    // evaluating the argument to get a concrete value type.
                    // This works because all inputs are known constants.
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
                      } catch {
                        // Evaluation failed, keep type-system result
                      }
                    }
                    if (!isTypeAssignable(hardened, expected)) {
                      // If type is still "Any" after hardening, it's genuinely
                      // unknown — treat as compatible (no error)
                      if (hardened === "Any") {
                        continue;
                      }
                      typeError = `Type mismatch: expected ${expected}, got ${hardened}`;
                      break;
                    }
                    // Hardened matches expected — no error
                    continue;
                  }
                } catch {
                  // Couldn't harden, fall through
                }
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
          panelLabel: localizeUi("ui.common.visual.materializer"),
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
          title: localizeUi("ui.common.visual.proxy"),
          searchLabel: localizeUi("ui.common.visual.proxy"),
          panelLabel: localizeUi("ui.common.visual.proxy"),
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
          panelLabel: localizeUi("ui.common.visual.delayer"),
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
};

export const generateVisualSteps = (
  inputAst: TypeAST.AST,
  startVariableId: number,
  operatorPreviewMode?: "value" | "pattern",
  options?: VisualStepOptions
): VisualStep[] =>
  withCachedVisualSteps(
    inputAst,
    `logic|${startVariableId}|${operatorPreviewMode ?? ""}|${
      options?.labeller === true
    }|${options?.targetTick ?? 0}`,
    () =>
      generateVisualStepsUncached(
        inputAst,
        startVariableId,
        operatorPreviewMode,
        options
      )
  );
