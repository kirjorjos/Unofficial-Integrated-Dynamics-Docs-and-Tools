import { Ingredients } from "lib/IntegratedDynamicsClasses/Ingredients";
import { Operator } from "lib/IntegratedDynamicsClasses/operators/Operator";
import {
  evaluateRecipeHandlerOperator,
  parseRecipeHandlerOperatorOpName,
  recipeHandlerOperatorInteractName,
  type MachineRecipeOperatorAspect,
} from "lib/IntegratedDynamicsClasses/readers/machineRecipeHandlers";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";

const recipeOperatorOutputSignature = (
  aspect: MachineRecipeOperatorAspect
): TypeRawSignatureAST.RawSignatureNode => {
  switch (aspect) {
    case "OPERATOR_GETRECIPEOUTPUT":
      return { type: "Ingredients" };
    case "OPERATOR_GETRECIPEINPUTS":
      return { type: "List", listType: { type: "Ingredients" } };
    case "OPERATOR_GETRECIPESBYINPUT":
    case "OPERATOR_GETRECIPESBYOUTPUT":
      return { type: "List", listType: { type: "Recipe" } };
    case "OPERATOR_GETRECIPEBYINPUT":
    case "OPERATOR_GETRECIPEBYOUTPUT":
      return { type: "Recipe" };
  }
};

export class RecipeHandlerOperator extends Operator<
  Ingredients,
  IntegratedValue
> {
  readonly aspect: MachineRecipeOperatorAspect;
  readonly blockId: string;

  constructor(
    aspect: MachineRecipeOperatorAspect,
    blockId: string,
    normalizeSignature = true
  ) {
    super({
      parsedSignature: new ParsedSignature(
        {
          type: "Function",
          from: { type: "Ingredients" },
          to: recipeOperatorOutputSignature(aspect),
        },
        normalizeSignature
      ),
      function: ((
        ingredients: Ingredients
      ): IntegratedValue | ((real: Ingredients) => IntegratedValue) => {
        if (ingredients instanceof Ingredients) {
          return evaluateRecipeHandlerOperator(aspect, blockId, ingredients);
        }
        return (real: Ingredients): IntegratedValue =>
          evaluateRecipeHandlerOperator(aspect, blockId, real);
      }) as unknown as Function,
      interactName: recipeHandlerOperatorInteractName(aspect),
      baseDisplayName: recipeHandlerOperatorInteractName(aspect),
    });
    this.aspect = aspect;
    this.blockId = blockId.trim().toLowerCase();
  }
}

export const recipeHandlerOperatorFromOpName = (
  opName: string
): RecipeHandlerOperator | undefined => {
  const parsed = parseRecipeHandlerOperatorOpName(opName);
  if (!parsed) return undefined;
  return new RecipeHandlerOperator(parsed.aspect, parsed.blockId);
};

export const isRecipeHandlerOpName = (opName: string): boolean =>
  parseRecipeHandlerOperatorOpName(opName) !== undefined;
