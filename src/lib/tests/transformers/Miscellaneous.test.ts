import { operatorRegistry } from "lib/IntegratedDynamicsClasses/registries/operatorRegistry";
import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { getOperatorStringsForClass } from "lib/i18n/operators";
import { getNicknameRegex } from "lib/transformers/helpers";

const stringsFor = (opClass: typeof BaseOperator) =>
  getOperatorStringsForClass(opClass);

/**
 * Miscellaneous validation tests for operators.
 * @author kirjorjos
 */
describe("MiscellaneousTests", () => {
  const operatorClasses: (typeof BaseOperator)[] = [];

  beforeAll(() => {
    for (const opClass of Object.values(operatorRegistry)) {
      if (
        typeof opClass === "function" &&
        opClass.prototype instanceof BaseOperator
      ) {
        operatorClasses.push(opClass);
      }
    }
  });

  describe("UniquenessTests", () => {
    it("testRegistryClassUniqueness", () => {
      const classes = new Set<typeof BaseOperator>();
      for (const [key, opClass] of Object.entries(operatorRegistry)) {
        if (opClass.prototype instanceof BaseOperator) {
          if (classes.has(opClass)) {
            throw new Error(
              `Duplicate class registration found in operatorRegistry for key "${key}"`
            );
          }
          classes.add(opClass);
        }
      }
    });

    it("testInternalNameUniqueness", () => {
      const names = new Set<string>();
      for (const opClass of operatorClasses) {
        const name = opClass.internalName;
        if (names.has(name)) {
          throw new Error(`Duplicate internal name found: "${name}"`);
        }
        names.add(name);
      }
    });

    it("testLocalNicknameUniqueness", () => {
      for (const opClass of operatorClasses) {
        const uniqueName = opClass.internalName;
        const seenNicknames = new Set<string>();
        for (const nickname of stringsFor(opClass).nicknames) {
          if (seenNicknames.has(nickname)) {
            throw new Error(
              `Duplicate nickname "${nickname}" found within operator "${uniqueName}"`
            );
          }
          seenNicknames.add(nickname);
        }
      }
    });

    it("testConcatNicknameRegression", () => {
      const concatOwners: string[] = [];

      for (const [key, opClass] of Object.entries(operatorRegistry)) {
        if (
          key === "find" ||
          key === "operatorByNickname" ||
          typeof opClass !== "function" ||
          !(opClass.prototype instanceof BaseOperator)
        ) {
          continue;
        }

        if (stringsFor(opClass).nicknames.includes("concat")) {
          concatOwners.push(key);
        }
      }

      expect(concatOwners).toEqual([]);
    });

    for (const [key1, opClass1] of Object.entries(operatorRegistry) as [
      string,
      typeof BaseOperator,
    ][]) {
      for (const [key2, opClass2] of Object.entries(operatorRegistry) as [
        string,
        typeof BaseOperator,
      ][]) {
        if (key2 <= key1) continue; // Avoid duplicate pairs and self-comparison
        it(`nicknameUniqueness-${key1}-${key2}`, () => {
          const mutualNickname = stringsFor(opClass1).nicknames.filter(
            (nickname: string) =>
              stringsFor(opClass2).nicknames.includes(nickname)
          );
          expect(mutualNickname).toHaveLength(0);
        });
      }
    }

    it("testResolvableNameCrossOperatorUniqueness", () => {
      const fullOwners = new Map<string, number>();
      operatorClasses.forEach((c, i) => {
        const fullDisplayName = stringsFor(c).fullDisplayName;
        if (fullDisplayName) {
          if (!fullOwners.has(fullDisplayName))
            fullOwners.set(fullDisplayName, i);
          else fullOwners.set(fullDisplayName, -1);
        }
      });

      const owner = new Map<string, string>();
      const dupes: string[] = [];
      operatorClasses.forEach((c, i) => {
        const strings = stringsFor(c);
        const names = new Set<string>([
          ...strings.nicknames,
          ...strings.stringDisplayNames,
        ]);
        if (
          strings.fullDisplayName &&
          fullOwners.get(strings.fullDisplayName) === i
        ) {
          names.add(strings.fullDisplayName);
        }
        for (const n of names) {
          if (!n) continue;
          const existing = owner.get(n);
          if (existing !== undefined) {
            dupes.push(`"${n}" used by both ${existing} and ${c.internalName}`);
          } else {
            owner.set(n, c.internalName);
          }
        }
      });

      expect(dupes).toEqual([]);
    });
  });

  describe("ValidationTests", () => {
    it("testNicknameRegex", () => {
      for (const opClass of operatorClasses) {
        const uniqueName = opClass.internalName;
        for (const nickname of stringsFor(opClass).nicknames) {
          if (!getNicknameRegex().test(nickname)) {
            throw new Error(
              `Nickname "${nickname}" in operator "${uniqueName}" matches regex blacklist`
            );
          }
        }
      }
    });

    it("testNicknameRegexRejectsAtAndSemicolon", () => {
      expect(getNicknameRegex().test("a@b")).toBe(false);
      expect(getNicknameRegex().test("a;b")).toBe(false);
      expect(getNicknameRegex().test("@0")).toBe(false);
      expect(getNicknameRegex().test("normalName")).toBe(true);
    });

    it("testNicknameCountLimit", () => {
      for (const opClass of operatorClasses) {
        const uniqueName = opClass.internalName;
        const nicknames = stringsFor(opClass).nicknames;
        if (nicknames.length > 32) {
          throw new Error(
            `Operator "${uniqueName}" has ${nicknames.length} nicknames, exceeding the 32-name limit of the 5-bit compressed encoding`
          );
        }
      }
    });
  });
});
