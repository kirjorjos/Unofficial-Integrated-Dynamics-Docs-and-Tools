import arithmetic from "./lang/en_US/operators/arithmetic.json";
import binary from "./lang/en_US/operators/binary.json";
import block from "./lang/en_US/operators/block.json";
import double from "./lang/en_US/operators/double.json";
import entity from "./lang/en_US/operators/entity.json";
import fluidstack from "./lang/en_US/operators/fluidstack.json";
import general from "./lang/en_US/operators/general.json";
import ingredients from "./lang/en_US/operators/ingredients.json";
import itemstack from "./lang/en_US/operators/itemstack.json";
import list from "./lang/en_US/operators/list.json";
import logical from "./lang/en_US/operators/logical.json";
import nbt from "./lang/en_US/operators/nbt.json";
import number from "./lang/en_US/operators/number.json";
import operator from "./lang/en_US/operators/operator.json";
import parse from "./lang/en_US/operators/parse.json";
import recipe from "./lang/en_US/operators/recipe.json";
import relational from "./lang/en_US/operators/relational.json";
import string from "./lang/en_US/operators/string.json";

export const OPERATOR_STRINGS = {
  arithmetic: arithmetic.operator.integrateddynamics.arithmetic,
  binary: binary.operator.integrateddynamics.binary,
  block: block.operator.integrateddynamics.block,
  double: double.operator.integrateddynamics.double,
  entity: entity.operator.integrateddynamics.entity,
  fluidstack: fluidstack.operator.integrateddynamics.fluidstack,
  general: general.operator.integrateddynamics.general,
  ingredients: ingredients.operator.integrateddynamics.ingredients,
  itemstack: itemstack.operator.integrateddynamics.itemstack,
  list: list.operator.integrateddynamics.list,
  logical: logical.operator.integrateddynamics.logical,
  nbt: nbt.operator.integrateddynamics.nbt,
  number: number.operator.integrateddynamics.number,
  operator: operator.operator.integrateddynamics.operator,
  parse: parse.operator.integrateddynamics.parse,
  recipe: recipe.operator.integrateddynamics.recipe,
  relational: relational.operator.integrateddynamics.relational,
  string: string.operator.integrateddynamics.string,
} as const;

export const OPERATOR_CATEGORIES = {
  arithmetic: arithmetic.operator.integrateddynamics.categories.arithmetic,
  binary: binary.operator.integrateddynamics.categories.binary,
  block: block.operator.integrateddynamics.categories.block,
  double: double.operator.integrateddynamics.categories.double,
  entity: entity.operator.integrateddynamics.categories.entity,
  fluidstack: fluidstack.operator.integrateddynamics.categories.fluidstack,
  general: general.operator.integrateddynamics.categories.general,
  ingredients: ingredients.operator.integrateddynamics.categories.ingredients,
  itemstack: itemstack.operator.integrateddynamics.categories.itemstack,
  list: list.operator.integrateddynamics.categories.list,
  logical: logical.operator.integrateddynamics.categories.logical,
  nbt: nbt.operator.integrateddynamics.categories.nbt,
  number: number.operator.integrateddynamics.categories.number,
  operator: operator.operator.integrateddynamics.categories.operator,
  parse: parse.operator.integrateddynamics.categories.parse,
  recipe: recipe.operator.integrateddynamics.categories.recipe,
  relational: relational.operator.integrateddynamics.categories.relational,
  string: string.operator.integrateddynamics.categories.string,
} as const;
