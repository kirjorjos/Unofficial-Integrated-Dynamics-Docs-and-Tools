import { operatorRegistry } from "lib";
import { operatorFallbackLabel } from "lib/i18n/operators";
import { operatorLabel } from "lib/transformers/nicknameShadow";
import { getOperatorDisplay } from "pages-lib/visualTransformerLogic";

type OperatorClass = {
  interactName?: string;
  operatorName?: string;
  stringsKey?: string;
};

const operatorEntries = Object.entries(operatorRegistry).filter(
  ([, value]) => typeof value === "function"
) as unknown as Array<[string, OperatorClass]>;

const displayFields = (key: string) => {
  const display = getOperatorDisplay(key as TypeOperatorKey);

  return {
    title: display.title,
    panelLabel: display.panelLabel,
    label: operatorLabel(key as TypeOperatorKey),
  };
};

describe("OperatorDisplayNames", () => {
  it("testNeverUsesTheCamelCaseInteractNameAsDisplayText", () => {
    const offenders: string[] = [];

    for (const [key, operatorClass] of operatorEntries) {
      const interactName = operatorClass.interactName ?? "";
      if (interactName === "") continue;

      for (const [field, value] of Object.entries(displayFields(key))) {
        if (value === interactName) {
          offenders.push(`${key}.${field} = ${interactName}`);
        }
      }
    }

    expect(offenders).toEqual([]);
  });

  it("testHumanizesIdentifiersInsteadOfReturningThemVerbatim", () => {
    const identity = {
      operatorName: "stringConcat",
      interactName: "stringConcat",
    };

    expect(operatorFallbackLabel(identity)).toBe("String Concat");
    expect(operatorFallbackLabel({ operatorName: "cast_integer" })).toBe(
      "Cast Integer"
    );
  });

  it("testKeepsEveryOperatorFallbackFreeOfCamelCaseBoundaries", () => {
    const offenders = operatorEntries
      .map(
        ([key, operatorClass]) =>
          [key, operatorFallbackLabel(operatorClass)] as const
      )
      .filter(([, label]) => /[a-z][A-Z]/.test(label));

    expect(offenders).toEqual([]);
  });
});
