import { FluidAspectBase } from "lib/IntegratedDynamicsClasses/readers/FluidReader/FluidAspectBase";

export class FLUID_INTEGER_CAPACITY extends FluidAspectBase {
  static settings = { tankid: 0 };
  static icon = "integer/fluid/capacity";
  static outputType = "Integer";
}
