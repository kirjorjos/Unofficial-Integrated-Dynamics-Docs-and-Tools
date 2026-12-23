import { getOperatorStrings, tryGetOperatorStrings } from "lib/i18n/operators";
import golden from "./fixtures/operator-strings.golden.json";

interface GoldenOperator {
  internalName: string;
  kind: string;
  operatorName: string;
  stringsKey: string;
  displayName: string;
  fullDisplayName: string;
  tooltipInfo: string | null;
  nicknames: string[];
  stringDisplayNames: string[];
  signatureNames: string[];
}

const operators = Object.entries(golden) as [string, GoldenOperator][];

const describeValue = (value: unknown): string => JSON.stringify(value);

describe("OperatorLocaleStrings", () => {
  it("testKeepsOneUniqueLocaleNodePerMigratedOperator", () => {
    expect(operators).toHaveLength(301);

    const keys = new Set(
      operators.map(([, entry]) => `${entry.kind}/${entry.stringsKey}`)
    );

    expect(keys.size).toBe(operators.length);
  });

  it("testMatchesThePreMigrationDisplayStringsAndArrays", () => {
    const failures: string[] = [];

    for (const [className, entry] of operators) {
      const strings = tryGetOperatorStrings(entry.kind, entry.stringsKey);

      if (strings === undefined) {
        failures.push(`${className}: no locale node`);
        continue;
      }

      const checks: [string, unknown, unknown][] = [
        ["displayName", strings.displayName, entry.displayName],
        [
          "tooltipInfo",
          strings.tooltipInfo,
          entry.tooltipInfo === null ? undefined : entry.tooltipInfo,
        ],
        ["nicknames", strings.nicknames, entry.nicknames],
        [
          "stringDisplayNames",
          strings.stringDisplayNames,
          entry.stringDisplayNames,
        ],
        ["signatureNames", strings.signatureNames, entry.signatureNames],
      ];

      for (const [field, actual, expected] of checks) {
        if (describeValue(actual) !== describeValue(expected)) {
          failures.push(
            `${className}.${field}: ${describeValue(actual)} !== ${describeValue(
              expected
            )}`
          );
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it("testComposesEveryFullNameFromItsCategoryBasename", () => {
    const failures: string[] = [];

    for (const [className, entry] of operators) {
      const strings = getOperatorStrings(entry.kind, entry.stringsKey);

      if (strings.fullDisplayName !== entry.fullDisplayName) {
        failures.push(
          `${className}: "${strings.fullDisplayName}" !== "${entry.fullDisplayName}" (basename "${strings.basename}")`
        );
      }
    }

    expect(failures).toEqual([]);
  });

  it("testFallsBackToTheRawNameWhenTheTreeHasNoNode", () => {
    const strings = getOperatorStrings("string", "not_an_operator");

    expect(strings.displayName).toBe("");
    expect(strings.fullDisplayName).toBe("");
    expect(strings.nicknames).toEqual([]);
    expect(strings.categoryName).toBe("String");
  });
});
