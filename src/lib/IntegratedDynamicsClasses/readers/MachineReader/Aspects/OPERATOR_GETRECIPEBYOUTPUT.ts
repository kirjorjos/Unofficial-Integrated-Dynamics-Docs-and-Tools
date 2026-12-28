import { MachineAspectBase } from "lib/IntegratedDynamicsClasses/readers/MachineReader/MachineAspectBase";

export class MACHINE_OPERATOR_GETRECIPEBYOUTPUT extends MachineAspectBase {
  static settings = {};
  static icon = "operator/recipehandler/recipeoutputsingle";
  static outputType = "Operator";
  static signature = ["Ingredients", "Recipe"];
  static inGameDisplayName =
    "Virtual operator.integrateddynamics.virtual.recipebyoutput";
}
