import { MachineAspectBase } from "lib/IntegratedDynamicsClasses/readers/MachineReader/MachineAspectBase";

export class MACHINE_OPERATOR_GETRECIPEBYINPUT extends MachineAspectBase {
  static settings = {};
  static icon = "operator/recipehandler/recipeinputsingle";
  static outputType = "Operator";
  static signature = ["Ingredients", "Recipe"];
  static inGameDisplayName =
    "Virtual operator.integrateddynamics.virtual.recipebyinput";
}
