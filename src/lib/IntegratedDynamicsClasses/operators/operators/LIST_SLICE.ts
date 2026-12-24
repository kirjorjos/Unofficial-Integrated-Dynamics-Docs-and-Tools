import { localize } from "lib/i18n/messages";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { iArray } from "lib/IntegratedDynamicsClasses/typeWrappers/iArray";
import { Integer } from "lib/JavaNumberClasses/Integer";
import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { Operator } from "lib/IntegratedDynamicsClasses/operators/Operator";
import { iArrayEager } from "lib/IntegratedDynamicsClasses/typeWrappers/iArrayEager";
import { iError } from "lib/IntegratedDynamicsClasses/typeWrappers/iError";

export class OPERATOR_LIST_SLICE extends BaseOperator<
  iArray<IntegratedValue>,
  Operator<Integer, Operator<Integer, iArrayEager<IntegratedValue>>>
> {
  static override internalName = "integrateddynamics:list_slice" as const;
  static override numericID = 138;
  static override symbol = "slice";
  static override interactName = "listSlice";
  static override operatorName = "slice" as const;

  static override kind = "list" as const;
  static override renderPattern = "PREFIX_3" as const;
  constructor(normalizeSignature = true) {
    super({
      parsedSignature: new ParsedSignature(
        {
          type: "Function",
          from: { type: "List", listType: { type: "Any", typeID: 1 } },
          to: {
            type: "Function",
            from: {
              type: "Integer",
            },
            to: {
              type: "Function",
              from: {
                type: "Integer",
              },
              to: { type: "List", listType: { type: "Any", typeID: 1 } },
            },
          },
        },
        normalizeSignature
      ),
      function: (
        list: iArray<IntegratedValue>
      ): TypeLambda<Integer, TypeLambda<Integer, iArray<IntegratedValue>>> => {
        return (
          start: Integer
        ): TypeLambda<Integer, iArray<IntegratedValue>> => {
          return (end: Integer): iArray<IntegratedValue> => {
            if (start.lt(Integer.ZERO) || start.gte(end)) {
              throw new iError(
                localize(
                  "message.error.values.invalid-slice-range-s-s-for-list-of-length-s",
                  start.toString(),
                  end.toString(),
                  list.size().toString()
                )
              );
            }
            return list.slice(start, end);
          };
        };
      },
    });
  }
}
