import { localize } from "lib/i18n/messages";
import {
  InvalidArityParseError,
  StructuralParseError,
} from "lib/transformers/parseErrors";

const capitalize = (lowerName: string): string =>
  lowerName.charAt(0).toUpperCase() + lowerName.slice(1);

const isListOf = (
  arg: TypeAST.AST,
  expected: TypeAST.AST["type"]
): arg is TypeAST.List =>
  arg.type === "List" && arg.value.every((entry) => entry.type === expected);

export const buildBlockLikeConstructor = (
  lowerName: "block" | "item" | "fluid" | "entity",
  args: TypeAST.AST[]
): TypeAST.AST => {
  const label = capitalize(lowerName);
  if (args.length === 0 || args[0]!.type !== "String") {
    throw new StructuralParseError(
      localize(
        "message.error.parser.s-expects-a-quoted-id-as-its-first-argument",
        label
      )
    );
  }
  const maxArgs = lowerName === "entity" ? 2 : 3;
  if (args.length > maxArgs) {
    throw new StructuralParseError(
      localize(
        "message.error.parser.s-expects-at-most-s-arguments",
        label,
        maxArgs
      )
    );
  }

  const id = (args[0] as TypeAST.String).value;
  let size: TypeNumericString | undefined = undefined;
  let props: jsonData | undefined = undefined;

  if (lowerName === "entity") {
    if (args.length === 2) {
      const arg1 = args[1]!;
      if (arg1.type !== "NBT") {
        throw new StructuralParseError(
          localize(
            "message.error.parser.entity-accepts-only-a-quoted-id-and-an-optional-nbt-"
          )
        );
      }
      props = arg1.value;
    }
  } else if (args.length > 1) {
    const arg1 = args[1]!;
    if (arg1.type === "Integer") {
      size = arg1.value;
      if (args.length > 2) {
        const arg2 = args[2]!;
        if (arg2.type !== "NBT") {
          throw new StructuralParseError(
            localize(
              "message.error.parser.s-expects-an-nbt-object-as-its-third-argument",
              label
            )
          );
        }
        props = arg2.value;
      }
    } else if (arg1.type === "NBT") {
      if (args.length > 2) {
        throw new StructuralParseError(
          localize(
            "message.error.parser.s-accepts-at-most-an-id-a-size-and-an-nbt-object",
            label
          )
        );
      }
      props = arg1.value;
    } else {
      throw new StructuralParseError(
        localize(
          "message.error.parser.s-expects-its-second-argument-to-be-an-integer-size-",
          label
        )
      );
    }
  }

  const value: jsonObject = { id };
  if (size !== undefined) {
    if (lowerName === "block") value["size"] = size;
    if (lowerName === "item") value["size"] = size;
    if (lowerName === "fluid") value["amount"] = size;
  }
  if (props !== undefined) {
    if (lowerName === "block") value["properties"] = props as jsonObject;
    else value["tag"] = props;
  }

  const type = capitalize(lowerName) as "Block" | "Item" | "Fluid" | "Entity";
  return { type, value } as TypeAST.AST;
};

export const buildIngredientsConstructor = (
  args: TypeAST.AST[]
): TypeAST.Ingredients => {
  if (args.length === 0 || !isListOf(args[0]!, "Item")) {
    throw new StructuralParseError(
      localize(
        "message.error.parser.ingredients-expects-a-list-of-item-as-its-first-argu"
      )
    );
  }
  if (args.length > 3) {
    throw new StructuralParseError(
      localize(
        "message.error.parser.ingredients-expects-at-most-three-arguments-items-fl"
      )
    );
  }
  if (args.length > 1 && !isListOf(args[1]!, "Fluid")) {
    throw new StructuralParseError(
      localize(
        "message.error.parser.ingredients-expects-a-list-of-fluid-as-its-second-ar"
      )
    );
  }
  if (args.length > 2 && !isListOf(args[2]!, "Long")) {
    throw new StructuralParseError(
      localize(
        "message.error.parser.ingredients-expects-a-list-of-long-values-as-its-thi"
      )
    );
  }

  const items = (args[0] as TypeAST.List).value as TypeAST.Item[];
  const fluids = args[1]
    ? ((args[1] as TypeAST.List).value as TypeAST.Fluid[])
    : [];
  const energy = args[2]
    ? ((args[2] as TypeAST.List).value as TypeAST.Long[])
    : [];
  return { type: "Ingredients", value: { items, fluids, energy } };
};

export const buildRecipeConstructor = (args: TypeAST.AST[]): TypeAST.Recipe => {
  if (args.length !== 2) {
    throw new InvalidArityParseError(
      localize(
        "message.error.parser.recipe-expects-exactly-two-arguments-an-input-and-an"
      )
    );
  }
  const [input, output] = args as [TypeAST.AST, TypeAST.AST];
  if (input.type !== "Ingredients") {
    throw new StructuralParseError(
      localize(
        "message.error.parser.recipe-expects-an-ingredients-as-its-first-argument"
      )
    );
  }
  if (output.type !== "Ingredients") {
    throw new StructuralParseError(
      localize(
        "message.error.parser.recipe-expects-an-ingredients-as-its-second-argument"
      )
    );
  }
  return {
    type: "Recipe",
    value: {
      input,
      output,
      inputReuseable: { items: [], fluids: [], energies: [] },
    },
  };
};

type Stringify = (node: TypeAST.AST) => string;

export const ingredientsToText = (
  ingredients: TypeAST.Ingredients,
  stringify: Stringify
): string => {
  const items = `[${(ingredients.value.items ?? []).map(stringify).join(", ")}]`;
  const fluids = `[${(ingredients.value.fluids ?? []).map(stringify).join(", ")}]`;
  const energy = `[${(ingredients.value.energy ?? []).map(stringify).join(", ")}]`;
  if (energy !== "[]") return `Ingredients(${items}, ${fluids}, ${energy})`;
  if (fluids !== "[]") return `Ingredients(${items}, ${fluids})`;
  return `Ingredients(${items})`;
};

export const recipeToText = (
  recipe: TypeAST.Recipe,
  stringify: Stringify
): string =>
  `Recipe(${ingredientsToText(recipe.value.input, stringify)}, ${ingredientsToText(
    recipe.value.output,
    stringify
  )})`;
