import { MachineAspectBase } from "lib/IntegratedDynamicsClasses/readers/MachineReader/MachineAspectBase";

export class MACHINE_OPERATOR_GETRECIPEINPUTS extends MachineAspectBase {
  static settings = {};
  static icon = "operator/recipehandler/recipeoutput";
  static outputType = "Operator";
  static signature = ["Ingredients", "List"];
  static inGameDisplayName =
    "Virtual operator.integrateddynamics.virtual.recipeinputsbyoutput";
}
