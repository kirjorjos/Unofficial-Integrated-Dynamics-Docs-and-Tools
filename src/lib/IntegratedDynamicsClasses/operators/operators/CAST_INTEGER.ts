import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { Integer } from "lib/JavaNumberClasses/Integer";

export class OPERATOR_CAST_INTEGER extends BaseOperator<TypeNumber, Integer> {
  static override internalName = "integrateddynamics:cast_integer" as const;
  static override numericID = 320;
  static override symbol = "()";
  static override interactName = "castInteger";
  static override operatorName = "cast_integer" as const;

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
            type: "Integer",
          },
        },
        normalizeSignature
      ),
      function: (num: TypeNumber): Integer => {
        return num.toInteger();
      },
    });
  }
}
