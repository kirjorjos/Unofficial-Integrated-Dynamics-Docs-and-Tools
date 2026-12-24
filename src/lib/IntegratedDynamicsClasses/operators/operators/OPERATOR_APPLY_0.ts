import { localize } from "lib/i18n/messages";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { Operator } from "lib/IntegratedDynamicsClasses/operators/Operator";
import { iError } from "lib/IntegratedDynamicsClasses/typeWrappers/iError";

export class OPERATOR_OPERATOR_APPLY_0 extends BaseOperator<
  Operator<IntegratedValue, IntegratedValue>,
  IntegratedValue
> {
  static override internalName = "integrateddynamics:operator_apply0" as const;
  static override numericID = 279;
  static override symbol = "apply0";
  static override interactName = "operatorApply0";
  static override operatorName = "apply0" as const;

  static override kind = "operator" as const;
  static override renderPattern = "PREFIX_1_LONG" as const;
  constructor(normalizeSignature = true) {
    super({
      parsedSignature: new ParsedSignature(
        {
          type: "Function",
          from: {
            type: "Operator",
            obscured: {
              type: "Function",
              from: { type: "Any", typeID: 1 },
              to: { type: "Any", typeID: 2 },
            },
          },
          to: {
            type: "Any",
            typeID: 2,
          },
        },
        normalizeSignature
      ),
      serializer: "integrateddynamics:curry",
      function: (
        op: Operator<IntegratedValue, IntegratedValue>
      ): IntegratedValue => {
        return new Operator<IntegratedValue, IntegratedValue>({
          function:
            op.getParsedSignature().getArity() > 0 ? op.getFn() : op.getFn()(),
          parsedSignature: op.getParsedSignature(),
        });
      },
    });
  }

  override evaluate(...args: IntegratedValue[]): IntegratedValue {
    if (args.length !== 1)
      throw new iError(
        localize(
          "message.error.values.operator-expected-1-arg-got-s",
          args.length
        )
      );
    const op = args[0] as Operator<IntegratedValue, IntegratedValue>;
    if (op.getParsedSignature().getArity() === 0) return op.getFn()();
    return new Operator<IntegratedValue, IntegratedValue>({
      function: op.getFn(),
      parsedSignature: op.getParsedSignature(),
    });
  }
}
