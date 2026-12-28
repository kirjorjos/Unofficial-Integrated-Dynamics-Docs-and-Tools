import { Fluid } from "lib/IntegratedDynamicsClasses/Fluid";
import { Ingredients } from "lib/IntegratedDynamicsClasses/Ingredients";
import { Item } from "lib/IntegratedDynamicsClasses/Item";
import { CompoundTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/CompoundTag";
import { NullTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/NullTag";
import { Tag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/Tag";
import { Properties } from "lib/IntegratedDynamicsClasses/Properties";
import { Recipe } from "lib/IntegratedDynamicsClasses/Recipe";
import { getRecipeHandlerForBlock } from "lib/registry/recipeHandlers";
import type {
  RawIngredient,
  RawIngredients,
  RawRecipeRecord,
  RecipeHandlerEntry,
} from "lib/registry/recipeHandlers";
import { iArrayEager } from "lib/IntegratedDynamicsClasses/typeWrappers/iArrayEager";
import { iNull } from "lib/IntegratedDynamicsClasses/typeWrappers/iNull";
import { Integer } from "lib/JavaNumberClasses/Integer";
import { Long } from "lib/JavaNumberClasses/Long";

export const MACHINE_RECIPE_OPERATOR_ASPECTS = [
  "OPERATOR_GETRECIPEOUTPUT",
  "OPERATOR_GETRECIPEINPUTS",
  "OPERATOR_GETRECIPESBYINPUT",
  "OPERATOR_GETRECIPESBYOUTPUT",
  "OPERATOR_GETRECIPEBYINPUT",
  "OPERATOR_GETRECIPEBYOUTPUT",
] as const;

export type MachineRecipeOperatorAspect =
  (typeof MACHINE_RECIPE_OPERATOR_ASPECTS)[number];

const RECIPE_OPERATOR_ASPECT_SET = new Set<string>(
  MACHINE_RECIPE_OPERATOR_ASPECTS
);

const MACHINE_RECIPE_ASPECT_SET = new Set<string>([
  "BOOLEAN_ISRECIPEHANDLER",
  "LIST_GETRECIPES",
  ...MACHINE_RECIPE_OPERATOR_ASPECTS,
]);

export const isMachineRecipeOperatorAspect = (
  aspect: string
): aspect is MachineRecipeOperatorAspect =>
  RECIPE_OPERATOR_ASPECT_SET.has(aspect);

export const isMachineReaderRecipeAspect = (aspect: string): boolean =>
  MACHINE_RECIPE_ASPECT_SET.has(aspect);

export const RECIPE_HANDLER_OPERATOR_PREFIX = "__recipeHandlerOperator__|";

export const makeRecipeHandlerOperatorOpName = (
  aspect: MachineRecipeOperatorAspect,
  blockId: string
): string =>
  `${RECIPE_HANDLER_OPERATOR_PREFIX}${aspect}|${blockId.trim().toLowerCase()}`;

export const parseRecipeHandlerOperatorOpName = (
  opName: string
): { aspect: MachineRecipeOperatorAspect; blockId: string } | undefined => {
  if (!opName.startsWith(RECIPE_HANDLER_OPERATOR_PREFIX)) return undefined;
  const rest = opName.slice(RECIPE_HANDLER_OPERATOR_PREFIX.length);
  const separator = rest.indexOf("|");
  if (separator <= 0) return undefined;
  const aspect = rest.slice(0, separator);
  const blockId = rest.slice(separator + 1);
  if (!isMachineRecipeOperatorAspect(aspect)) return undefined;
  return { aspect, blockId };
};

export const recipeHandlerOperatorInteractName = (
  aspect: MachineRecipeOperatorAspect
): string => {
  switch (aspect) {
    case "OPERATOR_GETRECIPEOUTPUT":
      return "recipeOutputByInput";
    case "OPERATOR_GETRECIPEINPUTS":
      return "recipeInputsByOutput";
    case "OPERATOR_GETRECIPESBYINPUT":
      return "recipesByInput";
    case "OPERATOR_GETRECIPESBYOUTPUT":
      return "recipesByOutput";
    case "OPERATOR_GETRECIPEBYINPUT":
      return "recipeByInput";
    case "OPERATOR_GETRECIPEBYOUTPUT":
      return "recipeByOutput";
  }
};

/* --------------------------- Raw <-> AST helpers -------------------------- */

const tagToJson = (tag: unknown): unknown => {
  if (tag instanceof Tag) return tag.toJSON();
  if (tag instanceof NullTag) return null;
  if (tag === undefined) return undefined;
  return tag;
};

const hasTagValue = (tag: unknown): boolean => {
  const json = tagToJson(tag);
  if (json === undefined || json === null) return false;
  if (typeof json === "object" && Object.keys(json).length === 0) return false;
  return true;
};

const rawIngredientToItemAst = (entry: RawIngredient): TypeAST.Item => {
  const value: Record<string, unknown> = {
    id: String(entry.id ?? "minecraft:air"),
    size: String(entry.count ?? 1),
  };
  if (entry.tag !== undefined) value["NBT"] = entry.tag;
  if (entry.nbt !== undefined) value["NBT"] = entry.nbt;
  if (entry.condition !== undefined) value["condition"] = entry.condition;
  if (entry.alternatives !== undefined)
    value["alternatives"] = entry.alternatives;
  if (entry.keys !== undefined) value["keys"] = entry.keys;
  if (entry.quantity !== undefined) value["quantity"] = entry.quantity;
  return { type: "Item", value: value as TypeAST.Item["value"] };
};

const rawIngredientToFluidAst = (entry: RawIngredient): TypeAST.Fluid => {
  const value: Record<string, unknown> = {
    id: String(entry.id ?? ""),
    amount: String(entry.amount ?? 0),
  };
  if (entry.tag !== undefined) value["tag"] = entry.tag;
  if (entry.nbt !== undefined) value["nbt"] = entry.nbt;
  if (entry.condition !== undefined) value["condition"] = entry.condition;
  if (entry.alternatives !== undefined)
    value["alternatives"] = entry.alternatives;
  if (entry.keys !== undefined) value["keys"] = entry.keys;
  if (entry.quantity !== undefined) value["quantity"] = entry.quantity;
  return { type: "Fluid", value: value as TypeAST.Fluid["value"] };
};

const rawIngredientToLongAst = (entry: RawIngredient): TypeAST.Long => ({
  type: "Long",
  value: String(entry.value ?? 0) as TypeNumericString,
});

export const rawIngredientsToAst = (
  raw: RawIngredients
): TypeAST.Ingredients => ({
  type: "Ingredients",
  value: {
    items: (raw.items ?? []).map(rawIngredientToItemAst),
    fluids: (raw.fluids ?? []).map(rawIngredientToFluidAst),
    energy: (raw.energies ?? []).map(rawIngredientToLongAst),
  },
});

export const rawRecipeRecordToAst = (
  record: RawRecipeRecord
): TypeAST.Recipe => ({
  type: "Recipe",
  value: {
    input: rawIngredientsToAst(record.inputs),
    output: rawIngredientsToAst(record.outputs),
    inputReuseable: record.inputReuseable ?? {
      items: [],
      fluids: [],
      energies: [],
    },
  },
});

/* ------------------------ Domain value conversion ------------------------- */

const rawItemToDomain = (entry: RawIngredient): Item => {
  const props: Record<string, unknown> = {
    id: String(entry.id ?? "minecraft:air").toLowerCase(),
    size: new Integer(Math.trunc(Number(entry.count ?? 1))),
  };
  const tag = entry.tag ?? entry.nbt;
  if (hasTagValue(tag))
    props["NBT"] = new CompoundTag(tag as Record<string, unknown>);
  if (entry.condition !== undefined) props["condition"] = entry.condition;
  if (entry.alternatives !== undefined)
    props["alternatives"] = entry.alternatives;
  if (entry.keys !== undefined) props["keys"] = entry.keys;
  if (entry.quantity !== undefined) props["quantity"] = entry.quantity;
  return new Item(new Properties(props));
};

const rawFluidToDomain = (entry: RawIngredient): Fluid => {
  const props: Record<string, unknown> = {
    id: String(entry.id ?? "").toLowerCase(),
    amount: new Integer(Math.trunc(Number(entry.amount ?? 0))),
  };
  const tag = entry.tag ?? entry.nbt;
  if (hasTagValue(tag))
    props["nbt"] = new CompoundTag(tag as Record<string, unknown>);
  if (entry.condition !== undefined) props["condition"] = entry.condition;
  if (entry.alternatives !== undefined)
    props["alternatives"] = entry.alternatives;
  if (entry.keys !== undefined) props["keys"] = entry.keys;
  if (entry.quantity !== undefined) props["quantity"] = entry.quantity;
  return new Fluid(new Properties(props));
};

const rawEnergyToDomain = (entry: RawIngredient): Long =>
  new Long(Number(entry.value ?? 0));

export const rawIngredientsToDomain = (raw: RawIngredients): Ingredients =>
  new Ingredients(
    new iArrayEager((raw.items ?? []).map(rawItemToDomain)),
    new iArrayEager((raw.fluids ?? []).map(rawFluidToDomain)),
    new iArrayEager((raw.energies ?? []).map(rawEnergyToDomain))
  );

export const rawRecipeRecordToDomain = (record: RawRecipeRecord): Recipe =>
  new Recipe(
    rawIngredientsToDomain(record.inputs),
    rawIngredientsToDomain(record.outputs),
    record.inputReuseable ?? { items: [], fluids: [], energies: [] }
  );

/* --------------------------- Matching semantics --------------------------- */

const normalizeId = (value: unknown): string =>
  String(value ?? "")
    .trim()
    .toLowerCase();

const canonicalJson = (value: unknown): string => {
  if (value === undefined) return "undefined";
  if (value === null) return "null";
  if (typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value))
    return `[${value.map((entry) => canonicalJson(entry)).join(",")}]`;
  const object = value as Record<string, unknown>;
  const keys = Object.keys(object).sort();
  return `{${keys
    .map((key) => `${JSON.stringify(key)}:${canonicalJson(object[key])}`)
    .join(",")}}`;
};

const tagsEqual = (left: unknown, right: unknown): boolean => {
  const leftEmpty = !hasTagValue(left);
  const rightEmpty = !hasTagValue(right);
  if (leftEmpty && rightEmpty) return true;
  if (leftEmpty !== rightEmpty) return false;
  return canonicalJson(tagToJson(left)) === canonicalJson(tagToJson(right));
};

const itemEntryMatches = (
  given: RawIngredient,
  actual: RawIngredient
): boolean => {
  if (normalizeId(given.id) !== normalizeId(actual.id)) return false;
  if (Number(given.count ?? 1) !== Number(actual.count ?? 1)) return false;
  return tagsEqual(given.tag ?? given.nbt, actual.tag ?? actual.nbt);
};

const fluidEntryMatches = (
  given: RawIngredient,
  actual: RawIngredient
): boolean => {
  if (normalizeId(given.id) !== normalizeId(actual.id)) return false;
  if (Number(given.amount ?? 0) !== Number(actual.amount ?? 0)) return false;
  return tagsEqual(given.tag ?? given.nbt, actual.tag ?? actual.nbt);
};

const energyEntryMatches = (
  given: RawIngredient,
  actual: RawIngredient
): boolean => Number(given.value ?? 0) === Number(actual.value ?? 0);

const entriesEqual = (
  kind: "items" | "fluids" | "energies",
  given: RawIngredient,
  actual: RawIngredient
): boolean => {
  if (kind === "items") return itemEntryMatches(given, actual);
  if (kind === "fluids") return fluidEntryMatches(given, actual);
  return energyEntryMatches(given, actual);
};

type Kind = "items" | "fluids" | "energies";
const KINDS: Kind[] = ["items", "fluids", "energies"];

const hasAnyIngredient = (ingredients: RawIngredients): boolean =>
  KINDS.some((kind) => (ingredients[kind] ?? []).length > 0);

const ingredientsExact = (
  given: RawIngredients,
  actual: RawIngredients
): boolean => {
  for (const kind of KINDS) {
    const actualEntries = actual[kind] ?? [];
    if (actualEntries.length === 0) continue;
    const givenEntries = given[kind] ?? [];
    if (givenEntries.length !== actualEntries.length) return false;
    for (let i = 0; i < actualEntries.length; i++) {
      if (!entriesEqual(kind, givenEntries[i]!, actualEntries[i]!))
        return false;
    }
  }
  return true;
};

const ingredientsPartial = (
  given: RawIngredients,
  actual: RawIngredients
): boolean => {
  for (const kind of KINDS) {
    const actualEntries = actual[kind] ?? [];
    if (actualEntries.length === 0) continue;
    const givenEntries = given[kind] ?? [];
    if (givenEntries.length > actualEntries.length) return false;
    const used = new Set<number>();
    for (const givenEntry of givenEntries) {
      let matched = false;
      for (let i = 0; i < actualEntries.length; i++) {
        if (used.has(i)) continue;
        if (entriesEqual(kind, givenEntry, actualEntries[i]!)) {
          used.add(i);
          matched = true;
          break;
        }
      }
      if (!matched) return false;
    }
  }
  return true;
};

const numericValue = (value: unknown, fallback = 0): number => {
  if (typeof value === "number") return value;
  if (value && typeof value === "object") {
    const candidate = value as {
      toJSNumber?: () => number;
      valueOf?: () => unknown;
    };
    if (typeof candidate.toJSNumber === "function") {
      return candidate.toJSNumber();
    }
    if (typeof candidate.valueOf === "function") {
      const unwrapped = candidate.valueOf();
      if (typeof unwrapped === "number") return unwrapped;
      const parsed = Number(unwrapped);
      return Number.isFinite(parsed) ? parsed : fallback;
    }
  }
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : fallback;
};

const ingredientsFromDomain = (ingredients: Ingredients): RawIngredients => ({
  items: ingredients
    .getItems()
    .valueOf()
    .map((item) => ({
      id: normalizeId(item.getUniqueName().valueOf()),
      count: numericValue(item.getSize(), 1),
      ...(hasTagValue(item.getNBT()) ? { tag: tagToJson(item.getNBT()) } : {}),
    })),
  fluids: ingredients
    .getFluids()
    .valueOf()
    .map((fluid) => ({
      id: normalizeId((fluid.getProperties().get("id") as any)?.valueOf?.()),
      amount: numericValue(fluid.getAmount(), 0),
      ...(hasTagValue(fluid.getNBT())
        ? { tag: tagToJson(fluid.getNBT()) }
        : {}),
    })),
  energies: ingredients
    .getEnergies()
    .valueOf()
    .map((energy) => ({ value: energy.toJSNumber() })),
});

/* ------------------------------ Evaluation -------------------------------- */

const sortRecipes = (recipes: RawRecipeRecord[]): RawRecipeRecord[] =>
  [...recipes].sort((a, b) => a.id - b.id);

const getHandlerRecipes = (blockId: string): RawRecipeRecord[] | undefined => {
  const entry: RecipeHandlerEntry | undefined =
    getRecipeHandlerForBlock(blockId);
  if (!entry) return undefined;
  return sortRecipes(entry.recipes);
};

export const evaluateRecipeHandlerOperator = (
  aspect: MachineRecipeOperatorAspect,
  blockId: string,
  ingredients: Ingredients
): IntegratedValue => {
  const recipes = getHandlerRecipes(blockId);
  const given = ingredientsFromDomain(ingredients);

  if (!recipes) {
    switch (aspect) {
      case "OPERATOR_GETRECIPEOUTPUT":
        return new Ingredients();
      case "OPERATOR_GETRECIPEINPUTS":
      case "OPERATOR_GETRECIPESBYINPUT":
      case "OPERATOR_GETRECIPESBYOUTPUT":
        return new iArrayEager<IntegratedValue>([]);
      case "OPERATOR_GETRECIPEBYINPUT":
      case "OPERATOR_GETRECIPEBYOUTPUT":
        return new iNull();
    }
  }

  switch (aspect) {
    case "OPERATOR_GETRECIPEOUTPUT": {
      const recipe = recipes.find((candidate) =>
        ingredientsExact(given, candidate.inputs)
      );
      return recipe
        ? rawIngredientsToDomain(recipe.outputs)
        : new Ingredients();
    }
    case "OPERATOR_GETRECIPEINPUTS": {
      const matched = recipes.filter((candidate) =>
        ingredientsPartial(given, candidate.outputs)
      );
      return new iArrayEager<IntegratedValue>(
        matched.map((recipe) => rawIngredientsToDomain(recipe.inputs))
      );
    }
    case "OPERATOR_GETRECIPESBYINPUT": {
      const matched = hasAnyIngredient(given)
        ? recipes.filter(
            (candidate) =>
              hasAnyIngredient(candidate.inputs) &&
              hasAnyIngredient(candidate.outputs) &&
              ingredientsExact(given, candidate.inputs)
          )
        : [];
      return new iArrayEager<IntegratedValue>(
        matched.map(rawRecipeRecordToDomain)
      );
    }
    case "OPERATOR_GETRECIPESBYOUTPUT": {
      const matched = hasAnyIngredient(given)
        ? recipes.filter(
            (candidate) =>
              hasAnyIngredient(candidate.inputs) &&
              hasAnyIngredient(candidate.outputs) &&
              ingredientsPartial(given, candidate.outputs)
          )
        : [];
      return new iArrayEager<IntegratedValue>(
        matched.map(rawRecipeRecordToDomain)
      );
    }
    case "OPERATOR_GETRECIPEBYINPUT": {
      const recipe = hasAnyIngredient(given)
        ? recipes.find(
            (candidate) =>
              hasAnyIngredient(candidate.inputs) &&
              hasAnyIngredient(candidate.outputs) &&
              ingredientsExact(given, candidate.inputs)
          )
        : undefined;
      return recipe ? rawRecipeRecordToDomain(recipe) : new iNull();
    }
    case "OPERATOR_GETRECIPEBYOUTPUT": {
      const recipe = hasAnyIngredient(given)
        ? recipes.find(
            (candidate) =>
              hasAnyIngredient(candidate.inputs) &&
              hasAnyIngredient(candidate.outputs) &&
              ingredientsPartial(given, candidate.outputs)
          )
        : undefined;
      return recipe ? rawRecipeRecordToDomain(recipe) : new iNull();
    }
  }
};

export const rawRecipeListToAst = (
  recipes: RawRecipeRecord[]
): TypeAST.AST => ({
  type: "List",
  value: sortRecipes(recipes).map(rawRecipeRecordToAst),
});

export const recipeHandlerOperatorLabel = (
  aspect: MachineRecipeOperatorAspect,
  blockId: string
): string => `${recipeHandlerOperatorInteractName(aspect)} (${blockId})`;
