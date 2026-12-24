import { RedstoneAspectBase } from "lib/IntegratedDynamicsClasses/readers/RedstoneReader/RedstoneAspectBase";

export class REDSTONE_BOOLEAN_CLOCK extends RedstoneAspectBase {
  static settings = { interval: 20, length: 1, offset: 0 };
  static icon = "boolean/redstone/clock";
  static outputType = "Boolean";
}
