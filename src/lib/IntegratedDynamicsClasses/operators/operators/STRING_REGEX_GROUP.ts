import { localize } from "lib/i18n/messages";
import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { iString } from "lib/IntegratedDynamicsClasses/typeWrappers/iString";
import { Integer } from "lib/JavaNumberClasses/Integer";
import { Operator } from "lib/IntegratedDynamicsClasses/operators/Operator";
import { RE2 } from "re2-wasm";
import { sanitizeForRe2 } from "lib/HelperClasses/UtilityFunctions";
import { iError } from "lib/IntegratedDynamicsClasses/typeWrappers/iError";

export class OPERATOR_STRING_REGEX_GROUP extends BaseOperator<
  iString,
  Operator<Integer, Operator<iString, iString>>
> {
  static override internalName =
    "integrateddynamics:string_regex_group" as const;
  static override numericID = 159;
  static override symbol = "regex_group";
  static override interactName = "stringRegexGroup";
  static override operatorName = "regex_group" as const;

  static override kind = "string" as const;
  static override renderPattern = "PREFIX_3_LONG" as const;
  constructor(normalizeSignature = true) {
    super({
      parsedSignature: new ParsedSignature(
        {
          type: "Function",
          from: {
            type: "String",
          },
          to: {
            type: "Function",
            from: {
              type: "Integer",
            },
            to: {
              type: "Function",
              from: {
                type: "String",
              },
              to: {
                type: "String",
              },
            },
          },
        },
        normalizeSignature
      ),
      function: (regexString: iString) => {
        return (groupIndex: Integer) => {
          return (fullString: iString) => {
            if (groupIndex.toJSNumber() < 0)
              throw new iError(
                localize(
                  "message.error.values.group-index-cannot-be-negative-got-s",
                  groupIndex.toJSNumber()
                )
              );

            const regex = new RE2(sanitizeForRe2(regexString.valueOf()), "u");
            const match = regex.exec(fullString.valueOf());

            if (!match) {
              throw new iError(
                localize(
                  "message.error.values.no-match-found-for-group-index-s-in-regex-s-on-strin",
                  groupIndex.valueOf(),
                  regexString.valueOf(),
                  fullString.valueOf()
                )
              );
            }

            if (groupIndex.toJSNumber() > match.length - 1)
              throw new iError(
                localize(
                  "message.error.values.index-s-not-found-in-regex-s",
                  groupIndex,
                  regexString.valueOf()
                )
              );

            const m = match[groupIndex.toJSNumber()];
            return new iString(m ?? "");
          };
        };
      },
    });
  }
}
