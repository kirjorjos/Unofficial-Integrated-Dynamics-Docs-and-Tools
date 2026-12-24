import { ref } from "vue";
import app from "./lang/en_US/ui/app.json";
import aspectUi from "./lang/en_US/ui/aspect.json";
import common from "./lang/en_US/ui/common.json";
import nbtToolsUi from "./lang/en_US/ui/nbtTools.json";
import operatorsUi from "./lang/en_US/ui/operators.json";
import pages from "./lang/en_US/ui/pages.json";
import readers from "./lang/en_US/ui/readers.json";
import transformers from "./lang/en_US/ui/transformers.json";
import errorsCodeline from "./lang/en_US/messages/errors-codeline.json";
import errorsCompressed from "./lang/en_US/messages/errors-compressed.json";
import errorsCondensed from "./lang/en_US/messages/errors-condensed.json";
import errorsExpanded from "./lang/en_US/messages/errors-expanded.json";
import errorsParser from "./lang/en_US/messages/errors-parser.json";
import errorsSnbt from "./lang/en_US/messages/errors-snbt.json";
import errorsValues from "./lang/en_US/messages/errors-values.json";
import warnings from "./lang/en_US/messages/warnings.json";
import nbtToolsDocs from "./lang/en_US/docs/nbtTools.json";
import startingOutDocs from "./lang/en_US/docs/starting-out.json";
import transformersDocs from "./lang/en_US/docs/transformers.json";
import audioAspects from "./lang/en_US/aspects/audio.json";
import blockAspects from "./lang/en_US/aspects/block.json";
import entityAspects from "./lang/en_US/aspects/entity.json";
import extradimensionalAspects from "./lang/en_US/aspects/extradimensional.json";
import fluidAspects from "./lang/en_US/aspects/fluid.json";
import inventoryAspects from "./lang/en_US/aspects/inventory.json";
import machineAspects from "./lang/en_US/aspects/machine.json";
import networkAspects from "./lang/en_US/aspects/network.json";
import redstoneAspects from "./lang/en_US/aspects/redstone.json";
import worldAspects from "./lang/en_US/aspects/world.json";
import arithmeticOperators from "./lang/en_US/operators/arithmetic.json";
import binaryOperators from "./lang/en_US/operators/binary.json";
import blockOperators from "./lang/en_US/operators/block.json";
import doubleOperators from "./lang/en_US/operators/double.json";
import entityOperators from "./lang/en_US/operators/entity.json";
import fluidstackOperators from "./lang/en_US/operators/fluidstack.json";
import generalOperators from "./lang/en_US/operators/general.json";
import ingredientsOperators from "./lang/en_US/operators/ingredients.json";
import itemstackOperators from "./lang/en_US/operators/itemstack.json";
import listOperators from "./lang/en_US/operators/list.json";
import logicalOperators from "./lang/en_US/operators/logical.json";
import nbtOperators from "./lang/en_US/operators/nbt.json";
import numberOperators from "./lang/en_US/operators/number.json";
import operatorOperators from "./lang/en_US/operators/operator.json";
import parseOperators from "./lang/en_US/operators/parse.json";
import recipeOperators from "./lang/en_US/operators/recipe.json";
import relationalOperators from "./lang/en_US/operators/relational.json";
import stringOperators from "./lang/en_US/operators/string.json";
import { createI18n, lookupNode, mergeLocaleModules } from "./resolve";
import type { I18n } from "./resolve";
import type { LocaleCode, LocaleTree, TranslationNode } from "./types";

const DEFAULT_MODULES = {
  "ui/app.json": app,
  "ui/aspect.json": aspectUi,
  "ui/common.json": common,
  "ui/nbtTools.json": nbtToolsUi,
  "ui/operators.json": operatorsUi,
  "ui/pages.json": pages,
  "ui/readers.json": readers,
  "ui/transformers.json": transformers,
  "messages/errors-codeline.json": errorsCodeline,
  "messages/errors-compressed.json": errorsCompressed,
  "messages/errors-condensed.json": errorsCondensed,
  "messages/errors-expanded.json": errorsExpanded,
  "messages/errors-parser.json": errorsParser,
  "messages/errors-snbt.json": errorsSnbt,
  "messages/errors-values.json": errorsValues,
  "messages/warnings.json": warnings,
  "docs/nbtTools.json": nbtToolsDocs,
  "docs/starting-out.json": startingOutDocs,
  "docs/transformers.json": transformersDocs,
  "aspects/audio.json": audioAspects,
  "aspects/block.json": blockAspects,
  "aspects/entity.json": entityAspects,
  "aspects/extradimensional.json": extradimensionalAspects,
  "aspects/fluid.json": fluidAspects,
  "aspects/inventory.json": inventoryAspects,
  "aspects/machine.json": machineAspects,
  "aspects/network.json": networkAspects,
  "aspects/redstone.json": redstoneAspects,
  "aspects/world.json": worldAspects,
  "operators/arithmetic.json": arithmeticOperators,
  "operators/binary.json": binaryOperators,
  "operators/block.json": blockOperators,
  "operators/double.json": doubleOperators,
  "operators/entity.json": entityOperators,
  "operators/fluidstack.json": fluidstackOperators,
  "operators/general.json": generalOperators,
  "operators/ingredients.json": ingredientsOperators,
  "operators/itemstack.json": itemstackOperators,
  "operators/list.json": listOperators,
  "operators/logical.json": logicalOperators,
  "operators/nbt.json": nbtOperators,
  "operators/number.json": numberOperators,
  "operators/operator.json": operatorOperators,
  "operators/parse.json": parseOperators,
  "operators/recipe.json": recipeOperators,
  "operators/relational.json": relationalOperators,
  "operators/string.json": stringOperators,
};

const defaultTree = mergeLocaleModules(DEFAULT_MODULES);
const activeLocale = ref<LocaleCode>("en_US");

let defaultLocale: LocaleCode = "en_US";
let trees: Record<LocaleCode, LocaleTree> = { en_US: defaultTree };
let engine: I18n = createI18n(trees, defaultLocale);

export const configureRuntime = (
  locales: Record<LocaleCode, LocaleTree>,
  locale: LocaleCode,
  fallbacks: Record<LocaleCode, LocaleCode> = {}
): void => {
  trees = locales;
  defaultLocale = locale;
  engine = createI18n(locales, locale, { fallbacks });
  activeLocale.value = locale;
};

export const setRuntimeLocale = (code: LocaleCode): void => {
  engine.setActiveLocale(code);
  activeLocale.value = code;
};

export const localizeRuntime = (key: string, ...args: unknown[]): string => {
  void activeLocale.value;
  return engine.localize(key, ...args);
};

export const localizeRuntimeOptional = (
  key: string,
  ...args: unknown[]
): string | undefined => {
  void activeLocale.value;
  return engine.tOptional(key, ...args);
};

export const formatRuntime = (template: string, ...args: unknown[]): string => {
  void activeLocale.value;
  return engine.format(template, ...args);
};

export const localizeRuntimeCount = (
  key: string,
  count: number,
  ...args: unknown[]
): string => {
  void activeLocale.value;
  return engine.tn(key, count, ...args);
};

export const runtimeNode = (key: string): TranslationNode | undefined => {
  void activeLocale.value;
  const activeNode = lookupNode(trees[activeLocale.value] ?? {}, key);

  if (activeNode !== undefined && activeNode !== null) {
    return activeNode;
  }

  return lookupNode(trees[defaultLocale] ?? {}, key);
};

export const runtimeRaw = (key: string): string | null => engine.raw(key);

export const getRuntimeLocale = (): LocaleCode => activeLocale.value;
