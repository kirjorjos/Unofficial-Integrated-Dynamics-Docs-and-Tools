import { MachineAspectBase } from "lib/IntegratedDynamicsClasses/readers/MachineReader/MachineAspectBase";

export class MACHINE_OPERATOR_GETRECIPESBYINPUT extends MachineAspectBase {
  static settings = {};
  static icon = "operator/recipehandler/recipeinputlist";
  static outputType = "Operator";
  static signature = ["Ingredients", "List"];
  static inGameDisplayName =
    "Virtual operator.integrateddynamics.virtual.recipesbyinput";
}
