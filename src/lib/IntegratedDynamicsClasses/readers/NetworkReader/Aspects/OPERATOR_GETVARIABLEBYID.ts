import { NetworkAspectBase } from "lib/IntegratedDynamicsClasses/readers/NetworkReader/NetworkAspectBase";

export class NETWORK_OPERATOR_GETVARIABLEBYID extends NetworkAspectBase {
  static settings = {};
  static icon = "operator/network/variablebyid";
  static outputType = "Operator";
  static signature = ["Integer", "Any"];
  static inGameDisplayName =
    "Virtual operator.integrateddynamics.virtual.variablebyid";
}
