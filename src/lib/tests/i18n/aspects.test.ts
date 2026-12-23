import { getAspectStrings, tryGetAspectStrings } from "lib/i18n/aspects";
import golden from "./fixtures/aspect-strings.golden.json";

interface GoldenSetting {
  displayName: string;
  description?: string;
}

interface GoldenAspect {
  reader: string;
  readerType: string;
  aspectKey: string;
  className: string;
  displayName: string;
  fullDisplayName: string;
  tooltipInfo: string | null;
  nicknames: string[];
  settings: Record<string, GoldenSetting>;
}

const aspects = Object.entries(golden) as [string, GoldenAspect][];

const describeValue = (value: unknown): string => JSON.stringify(value);

describe("AspectLocaleStrings", () => {
  it("testKeepsOneUniqueLocaleNodePerMigratedAspect", () => {
    expect(aspects).toHaveLength(115);

    const keys = new Set(
      aspects.map(([, entry]) => `${entry.reader}/${entry.aspectKey}`)
    );

    expect(keys.size).toBe(aspects.length);
  });

  it("testMatchesThePreMigrationDisplayStringsAliasesAndSettings", () => {
    const failures: string[] = [];

    for (const [id, entry] of aspects) {
      const strings = tryGetAspectStrings(entry.reader, entry.aspectKey);

      if (strings === undefined) {
        failures.push(`${id}: no locale node`);
        continue;
      }

      const checks: [string, unknown, unknown][] = [
        ["displayName", strings.displayName, entry.displayName],
        ["fullDisplayName", strings.fullDisplayName, entry.fullDisplayName],
        [
          "tooltipInfo",
          strings.tooltipInfo,
          entry.tooltipInfo === null ? undefined : entry.tooltipInfo,
        ],
        ["nicknames", strings.nicknames, entry.nicknames],
      ];

      for (const [field, actual, expected] of checks) {
        if (describeValue(actual) !== describeValue(expected)) {
          failures.push(
            `${id}.${field}: ${describeValue(actual)} !== ${describeValue(
              expected
            )}`
          );
        }
      }

      const settingKeys = Object.keys(strings.settings).sort();
      const expectedKeys = Object.keys(entry.settings).sort();

      if (describeValue(settingKeys) !== describeValue(expectedKeys)) {
        failures.push(
          `${id}.settings: ${describeValue(settingKeys)} !== ${describeValue(
            expectedKeys
          )}`
        );
        continue;
      }

      for (const key of expectedKeys) {
        const actual = strings.settings[key];
        const expected = entry.settings[key]!;

        if (actual?.displayName !== expected.displayName) {
          failures.push(
            `${id}.settings.${key}.displayName: ${describeValue(
              actual?.displayName
            )} !== ${describeValue(expected.displayName)}`
          );
        }

        if (actual?.description !== expected.description) {
          failures.push(
            `${id}.settings.${key}.description: ${describeValue(
              actual?.description
            )} !== ${describeValue(expected.description)}`
          );
        }
      }
    }

    expect(failures).toEqual([]);
  });

  it("testFallsBackToTheStructuralKeyWhenTheTreeHasNoNode", () => {
    const strings = getAspectStrings("block", "NOT_AN_ASPECT");

    expect(strings.displayName).toBe("NOT_AN_ASPECT");
    expect(strings.fullDisplayName).toBe("NOT_AN_ASPECT");
    expect(strings.tooltipInfo).toBeUndefined();
    expect(strings.nicknames).toEqual([]);
    expect(strings.settings).toEqual({});
  });
});
