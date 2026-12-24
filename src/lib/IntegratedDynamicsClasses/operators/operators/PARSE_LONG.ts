import { localize } from "lib/i18n/messages";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { Long } from "lib/JavaNumberClasses/Long";
import { iString } from "lib/IntegratedDynamicsClasses/typeWrappers/iString";
import { iError } from "lib/IntegratedDynamicsClasses/typeWrappers/iError";

export class OPERATOR_PARSE_LONG extends BaseOperator<iString, Long> {
  static override internalName =
    "integrateddynamics:operator.integrateddynamics.parse.valuetype.integrateddynamics.long" as const;
  static override numericID = 195;
  static override symbol = "parse_long";
  static override interactName = "stringParseAsLong";
  static override operatorName = "parse_long" as const;

  static override kind = "parse" as const;
  static override renderPattern = "PREFIX_1_LONG" as const;
  constructor(normalizeSignature = true) {
    super({
      parsedSignature: new ParsedSignature(
        {
          type: "Function",
          from: {
            type: "String",
          },
          to: {
            type: "Long",
          },
        },
        normalizeSignature
      ),
      function: (data: iString): Long => {
        try {
          return new Long(data.valueOf());
        } catch (e: any) {
          throw new iError(
            localize(
              "message.error.values.could-not-parse-long-from-s-s",
              data.valueOf(),
              e.message
            )
          );
        }
      },
    });
  }
}
