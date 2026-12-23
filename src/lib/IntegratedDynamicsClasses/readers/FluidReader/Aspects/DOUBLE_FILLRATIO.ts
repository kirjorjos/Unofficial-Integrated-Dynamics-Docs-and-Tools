import { FluidAspectBase } from "lib/IntegratedDynamicsClasses/readers/FluidReader/FluidAspectBase";

export class FLUID_DOUBLE_FILLRATIO extends FluidAspectBase {
  static settings = { tankid: 0 };
  static icon = "double/fluid/fillratio";
  static outputType = "Double";
}
