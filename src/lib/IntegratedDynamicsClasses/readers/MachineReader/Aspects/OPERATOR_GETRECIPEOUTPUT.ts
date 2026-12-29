import { MachineAspectBase } from "lib/IntegratedDynamicsClasses/readers/MachineReader/MachineAspectBase";

export class MACHINE_OPERATOR_GETRECIPEOUTPUT extends MachineAspectBase {
  static settings = {};
  static icon = "operator/recipehandler/recipeinput";
  static outputType = "Operator";
  static signature = ["Ingredients", "Ingredients"];
  static inGameDisplayName =
    "Virtual operator.integrateddynamics.virtual.recipeoutputbyinput";
}
