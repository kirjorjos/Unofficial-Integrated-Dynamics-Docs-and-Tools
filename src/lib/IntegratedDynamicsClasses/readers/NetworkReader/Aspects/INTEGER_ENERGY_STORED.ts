import { NetworkAspectBase } from "lib/IntegratedDynamicsClasses/readers/NetworkReader/NetworkAspectBase";

export class NETWORK_INTEGER_ENERGY_STORED extends NetworkAspectBase {
  static settings = { channel: -1 };
  static icon = "integer/network/energy/stored";
  static outputType = "Integer";
}
