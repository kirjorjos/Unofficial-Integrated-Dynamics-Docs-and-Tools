import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { Long } from "lib/JavaNumberClasses/Long";

export class OPERATOR_CAST_LONG extends BaseOperator<TypeNumber, Long> {
  static override internalName = "integrateddynamics:cast_long" as const;
  static override numericID = 319;
  static override symbol = "()";
  static override interactName = "castLong";
  static override operatorName = "cast_long" as const;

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
            type: "Long",
          },
        },
        normalizeSignature
      ),
      function: (num: TypeNumber): Long => {
        return num.toLong();
      },
    });
  }
}
