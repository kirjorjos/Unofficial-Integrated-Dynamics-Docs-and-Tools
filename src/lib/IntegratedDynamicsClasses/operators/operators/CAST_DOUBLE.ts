import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { Double } from "lib/JavaNumberClasses/Double";

export class OPERATOR_CAST_DOUBLE extends BaseOperator<TypeNumber, Double> {
  static override internalName = "integrateddynamics:cast_double" as const;
  static override numericID = 318;
  static override symbol = "()";
  static override interactName = "castDouble";
  static override operatorName = "cast_double" as const;

  static override kind = "number" as const;
  static override renderPattern = "PREFIX_1" as const;
  constructor(normalizeSignature = true) {
    super({
      parsedSignature: new ParsedSignature(
        {
          type: "Function",
          from: {
            type: "Number",
          },
          to: {
            type: "Double",
          },
        },
        normalizeSignature
      ),
      function: (num: TypeNumber): Double => {
        return num.toDouble();
      },
    });
  }
}
