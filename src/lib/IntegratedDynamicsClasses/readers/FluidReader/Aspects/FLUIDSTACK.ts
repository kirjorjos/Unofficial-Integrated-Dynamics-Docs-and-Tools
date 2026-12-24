import { FluidAspectBase } from "lib/IntegratedDynamicsClasses/readers/FluidReader/FluidAspectBase";

export class FLUID_FLUIDSTACK extends FluidAspectBase {
  static settings = { tankid: 0 };
  static icon = "fluidstack/fluid";
  static outputType = "Fluid";
}
