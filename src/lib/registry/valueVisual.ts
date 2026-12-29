import { isMachineRecipeOperatorAspect } from "lib/IntegratedDynamicsClasses/readers/machineRecipeHandlers";
import { evaluateStaticAst } from "lib/transformers/helpers";

export type ValueCell =
  | { kind: "item"; id: string; count: number; isBlock: boolean }
  | { kind: "fluid"; id: string; amount: number }
  | { kind: "energy"; amount: string };

type ItemPanelVisual = {
  kind: "item";
  id: string;
  count: number;
  isBlock: boolean;
};
type FluidPanelVisual = { kind: "fluid"; id: string; amount: number };
type IngredientsPanelVisual = { kind: "ingredients"; cells: ValueCell[] };
type RecipePanelVisual = {
  kind: "recipe";
  input: ValueCell[];
  output: ValueCell[];
};

export type PanelVisual =
  | ItemPanelVisual
  | FluidPanelVisual
  | IngredientsPanelVisual
  | RecipePanelVisual;

type StepLike = {
  kind?: string;
  node?: TypeAST.AST | null;
  sourceType?: string;
  output?: string;
};

const asRecord = (value: unknown): Record<string, unknown> => {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  const record = value as Record<string, unknown>;
  const data = record["data"];
  if (
    typeof data === "object" &&
    data !== null &&
    !Array.isArray(data) &&
    !("id" in record) &&
    !("itemName" in record) &&
    !("blockName" in record) &&
    !("FluidName" in record) &&
    !("fluid" in record)
  ) {
    return data as Record<string, unknown>;
  }
  return record;
};

const unwrapScalar = (value: unknown): unknown => {
  if (typeof value === "string" || typeof value === "number") return value;
  if (typeof value !== "object" || value === null) return undefined;
  const wrapped = value as {
    toJSNumber?: () => number;
    valueOf?: () => unknown;
  };
  try {
    if (typeof wrapped.toJSNumber === "function") {
      const number = wrapped.toJSNumber();
      if (typeof number === "number" && Number.isFinite(number)) return number;
    }
    if (typeof wrapped.valueOf === "function") {
      const raw = wrapped.valueOf();
      if (typeof raw === "string" || typeof raw === "number") return raw;
    }
  } catch {}
  return undefined;
};

const readString = (
  record: Record<string, unknown>,
  keys: readonly string[]
): string | undefined => {
  for (const key of keys) {
    const value = unwrapScalar(record[key]);
    if (typeof value === "string" && value.trim() !== "") return value.trim();
  }
  return undefined;
};

const readNumber = (
  record: Record<string, unknown>,
  keys: readonly string[],
  fallback: number
): number => {
  for (const key of keys) {
    const value = unwrapScalar(record[key]);
    if (typeof value === "number" && Number.isFinite(value)) return value;
    if (typeof value === "string" && value.trim() !== "") {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) return parsed;
    }
  }
  return fallback;
};

const unwrapAst = (ast: TypeAST.AST): TypeAST.AST => {
  switch (ast.type) {
    case "Materialize":
    case "Dynamic":
    case "Static":
    case "Display":
    case "Card":
      return unwrapAst(ast.value);
    case "Proxy":
      return ast.value ? unwrapAst(ast.value) : ast;
    case "Reader":
      if (
        ast.value.simulatedOutput &&
        !isMachineRecipeOperatorAspect(ast.value.aspect)
      ) {
        return unwrapAst(ast.value.simulatedOutput);
      }
      return ast;
    default:
      return ast;
  }
};

const itemVisual = (value: unknown): ItemPanelVisual | null => {
  const record = asRecord(value);
  const id = readString(record, ["id", "itemName", "blockName"]);
  if (!id) return null;
  const count = Math.max(
    1,
    Math.trunc(readNumber(record, ["size", "Count"], 1))
  );
  return { kind: "item", id, count, isBlock: false };
};

const blockVisual = (value: unknown): ItemPanelVisual | null => {
  const record = asRecord(value);
  const id = readString(record, ["id", "blockName"]);
  if (!id) return null;
  return { kind: "item", id, count: 0, isBlock: true };
};

const fluidVisual = (value: unknown): FluidPanelVisual | null => {
  const record = asRecord(value);
  const id = readString(record, ["id", "FluidName", "fluid"]);
  if (!id) return null;
  const amount = Math.trunc(readNumber(record, ["amount", "Amount"], 0));
  return { kind: "fluid", id, amount };
};

const itemCell = (ast: TypeAST.AST): ValueCell | null => {
  const node = unwrapAst(ast);
  if (node.type === "Item") {
    const visual = itemVisual(node.value);
    return visual
      ? { kind: "item", id: visual.id, count: visual.count, isBlock: false }
      : null;
  }
  if (node.type === "Block") {
    const visual = blockVisual(node.value);
    return visual
      ? { kind: "item", id: visual.id, count: 0, isBlock: true }
      : null;
  }
  return null;
};

const fluidCell = (ast: TypeAST.AST): ValueCell | null => {
  const node = unwrapAst(ast);
  if (node.type !== "Fluid") return null;
  const visual = fluidVisual(node.value);
  return visual
    ? { kind: "fluid", id: visual.id, amount: visual.amount }
    : null;
};

const energyCell = (ast: TypeAST.AST): ValueCell | null => {
  const node = unwrapAst(ast);
  if (node.type !== "Long" && node.type !== "Integer") return null;
  return { kind: "energy", amount: String(node.value ?? "0") };
};

const ingredientsCells = (
  node: TypeAST.Ingredients | undefined | null
): ValueCell[] => {
  if (!node || node.type !== "Ingredients") return [];
  const value = node.value;
  const cells: ValueCell[] = [];
  for (const item of value.items ?? []) {
    const cell = itemCell(item);
    if (cell) cells.push(cell);
  }
  for (const fluid of value.fluids ?? []) {
    const cell = fluidCell(fluid);
    if (cell) cells.push(cell);
  }
  for (const energy of value.energy ?? []) {
    const cell = energyCell(energy);
    if (cell) cells.push(cell);
  }
  return cells;
};

export const getPanelVisualFromAst = (
  ast: TypeAST.AST | null | undefined
): PanelVisual | null => {
  if (!ast) return null;
  const node = unwrapAst(ast);
  if (node.type === "Curry") {
    const evaluated = evaluateStaticAst(node);
    return evaluated ? getPanelVisualFromAst(evaluated) : null;
  }
  switch (node.type) {
    case "Item":
      return itemVisual(node.value);
    case "Block":
      return blockVisual(node.value);
    case "Fluid":
      return fluidVisual(node.value);
    case "Ingredients": {
      const cells = ingredientsCells(node);
      return cells.length > 0 ? { kind: "ingredients", cells } : null;
    }
    case "Recipe": {
      const input = ingredientsCells(node.value.input);
      const output = ingredientsCells(node.value.output);
      if (input.length === 0 && output.length === 0) return null;
      return { kind: "recipe", input, output };
    }
    default:
      return null;
  }
};

export const getDisplayPanelVisual = (step: StepLike): PanelVisual | null => {
  if (step.kind === "labeller") return null;
  return getPanelVisualFromAst(step.node);
};
