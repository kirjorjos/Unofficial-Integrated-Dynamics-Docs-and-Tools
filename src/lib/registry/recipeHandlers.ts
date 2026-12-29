import { gameData } from "lib/IntegratedDynamicsClasses/registries/registry";

export interface RawIngredient {
  [key: string]: unknown;
  id?: string;
  count?: number;
  amount?: number;
  value?: number;
  condition?: unknown;
  tag?: unknown;
  nbt?: unknown;
  alternatives?: RawIngredient[];
  keys?: unknown;
  quantity?: number;
}

export interface RawIngredients {
  items: RawIngredient[];
  fluids: RawIngredient[];
  energies: RawIngredient[];
}

export interface RawInputReuseable {
  items: number[];
  fluids: number[];
  energies: number[];
}

export interface RawRecipeRecord {
  id: number;
  inputs: RawIngredients;
  outputs: RawIngredients;
  inputReuseable: RawInputReuseable;
}

export interface RecipeHandlerEntry {
  blocks: string[];
  recipes: RawRecipeRecord[];
}

export type RecipeHandlersDocument = Record<string, RecipeHandlerEntry>;

export interface ResolvedRecipeHandler {
  handlerId: string;
  entry: RecipeHandlerEntry;
}

export class RecipeHandlersValidationError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RecipeHandlersValidationError";
  }
}

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const fail = (path: string, message: string): RecipeHandlersValidationError =>
  new RecipeHandlersValidationError(`${path}: ${message}`);

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === "number" && Number.isFinite(value);

const validateIngredient = (
  kind: "items" | "fluids" | "energies",
  value: unknown,
  path: string
): void => {
  if (!isPlainObject(value)) throw fail(path, "must be an object");

  if (kind === "energies") {
    if (value["value"] !== undefined && !isFiniteNumber(value["value"])) {
      throw fail(`${path}.value`, "must be a finite number");
    }
  } else {
    if (value["id"] !== undefined && typeof value["id"] !== "string") {
      throw fail(`${path}.id`, "must be a string");
    }
    const quantityKey = kind === "items" ? "count" : "amount";
    if (
      value[quantityKey] !== undefined &&
      !isFiniteNumber(value[quantityKey])
    ) {
      throw fail(`${path}.${quantityKey}`, "must be a finite number");
    }
  }

  if (value["quantity"] !== undefined && !isFiniteNumber(value["quantity"])) {
    throw fail(`${path}.quantity`, "must be a finite number");
  }
  if (value["alternatives"] !== undefined) {
    if (!Array.isArray(value["alternatives"])) {
      throw fail(`${path}.alternatives`, "must be an array");
    }
    value["alternatives"].forEach((alternative, index) =>
      validateIngredient(kind, alternative, `${path}.alternatives[${index}]`)
    );
  }
};

const validateIngredients = (value: unknown, path: string): void => {
  if (!isPlainObject(value)) throw fail(path, "must be an object");
  for (const kind of ["items", "fluids", "energies"] as const) {
    const entries = value[kind];
    if (!Array.isArray(entries))
      throw fail(`${path}.${kind}`, "must be an array");
    entries.forEach((entry, index) =>
      validateIngredient(kind, entry, `${path}.${kind}[${index}]`)
    );
  }
};

const validateIndexArray = (value: unknown, path: string): void => {
  if (!Array.isArray(value)) throw fail(path, "must be an array");
  value.forEach((entry, index) => {
    if (typeof entry !== "number" || !Number.isInteger(entry) || entry < 0) {
      throw fail(`${path}[${index}]`, "must be a non-negative integer");
    }
  });
};

const validateRecipe = (value: unknown, path: string, index: number): void => {
  if (!isPlainObject(value)) throw fail(path, "must be an object");
  if (
    typeof value["id"] !== "number" ||
    !Number.isInteger(value["id"]) ||
    value["id"] !== index
  ) {
    throw fail(`${path}.id`, "must equal its 0-based recipe index");
  }
  validateIngredients(value["inputs"], `${path}.inputs`);
  validateIngredients(value["outputs"], `${path}.outputs`);
  if (!isPlainObject(value["inputReuseable"])) {
    throw fail(`${path}.inputReuseable`, "must be an object");
  }
  for (const kind of ["items", "fluids", "energies"] as const) {
    validateIndexArray(
      value["inputReuseable"][kind],
      `${path}.inputReuseable.${kind}`
    );
  }
};

const HANDLER_ID_RE = /^[^:\s]+:[^:\s]+$/;

export const parseRecipeHandlers = (value: unknown): RecipeHandlersDocument => {
  if (!isPlainObject(value)) {
    throw fail("recipeHandlers", "must be an object");
  }
  const result: RecipeHandlersDocument = {};
  for (const [handlerId, rawEntry] of Object.entries(value)) {
    if (!HANDLER_ID_RE.test(handlerId)) {
      throw fail(
        `recipeHandlers[${JSON.stringify(handlerId)}]`,
        "handler id must be shaped <namespace>:<path>"
      );
    }
    if (!isPlainObject(rawEntry)) {
      throw fail(`recipeHandlers.${handlerId}`, "must be an object");
    }
    const blocks = rawEntry["blocks"];
    if (!Array.isArray(blocks)) {
      throw fail(`recipeHandlers.${handlerId}.blocks`, "must be an array");
    }
    blocks.forEach((block, index) => {
      if (typeof block !== "string" || block.trim() === "") {
        throw fail(
          `recipeHandlers.${handlerId}.blocks[${index}]`,
          "must be a non-empty string"
        );
      }
    });
    const recipes = rawEntry["recipes"];
    if (!Array.isArray(recipes)) {
      throw fail(`recipeHandlers.${handlerId}.recipes`, "must be an array");
    }
    recipes.forEach((recipe, index) =>
      validateRecipe(
        recipe,
        `recipeHandlers.${handlerId}.recipes[${index}]`,
        index
      )
    );
    result[handlerId] = rawEntry as unknown as RecipeHandlerEntry;
  }
  return result;
};

let builtinRecipeHandlers: RecipeHandlersDocument | null = null;

export const getBuiltinRecipeHandlers = (): RecipeHandlersDocument => {
  if (builtinRecipeHandlers) return builtinRecipeHandlers;
  const raw = (gameData as unknown as { recipeHandlers?: unknown })
    .recipeHandlers;
  builtinRecipeHandlers = raw === undefined ? {} : parseRecipeHandlers(raw);
  return builtinRecipeHandlers;
};

let uploadedProvider: (() => RecipeHandlersDocument | null) | null = null;

export const configureUploadedRecipeHandlersProvider = (
  provider: () => RecipeHandlersDocument | null
): void => {
  uploadedProvider = provider;
};

export const getActiveRecipeHandlers = (): RecipeHandlersDocument => {
  return uploadedProvider?.() ?? getBuiltinRecipeHandlers();
};

const reverseMapCache = new WeakMap<
  RecipeHandlersDocument,
  Map<string, ResolvedRecipeHandler>
>();

const getReverseMap = (
  document: RecipeHandlersDocument
): Map<string, ResolvedRecipeHandler> => {
  const cached = reverseMapCache.get(document);
  if (cached) return cached;
  const map = new Map<string, ResolvedRecipeHandler>();
  const handlerIds = Object.keys(document).sort();
  for (const handlerId of handlerIds) {
    const entry = document[handlerId]!;
    for (const blockId of entry["blocks"]) {
      const normalized = blockId.trim().toLowerCase();
      if (normalized && !map.has(normalized)) {
        map.set(normalized, { handlerId, entry });
      }
    }
  }
  reverseMapCache.set(document, map);
  return map;
};

export const getResolvedRecipeHandlerForBlock = (
  blockId: string,
  document: RecipeHandlersDocument = getActiveRecipeHandlers()
): ResolvedRecipeHandler | undefined => {
  const normalized = blockId.trim().toLowerCase();
  if (!normalized) return undefined;
  return getReverseMap(document).get(normalized);
};

export const getRecipeHandlerForBlock = (
  blockId: string,
  document?: RecipeHandlersDocument
): RecipeHandlerEntry | undefined =>
  getResolvedRecipeHandlerForBlock(blockId, document)?.entry;

export const getRecipeSetForBlock = (
  blockId: string,
  document?: RecipeHandlersDocument
): RawRecipeRecord[] | undefined =>
  getRecipeHandlerForBlock(blockId, document)?.["recipes"];
