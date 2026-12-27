import { CodeLineToAST } from "lib/transformers/CodeLine";
import { ASTtoOperator } from "lib/transformers/Operator";
import { Fluid } from "lib/IntegratedDynamicsClasses/Fluid";

describe("Fluid ASTtoOperator", () => {
  it("testConvertsNumericStringAmountToInteger", () => {
    const operator = ASTtoOperator(
      CodeLineToAST('Fluid("minecraft:water", 1000)')
    ) as Fluid;

    expect(operator.getAmount().toJSNumber()).toBe(1000);
    expect(operator.getUniqueName().valueOf()).toBe("minecraft:water (1000)");
    expect(() => operator.getName()).not.toThrow();
    expect(operator.getName().valueOf()).toBe("");
  });

  it("testOmittedAmountDefaultsToZero", () => {
    const operator = ASTtoOperator(
      CodeLineToAST('Fluid("minecraft:water")')
    ) as Fluid;

    expect(operator.getAmount().toJSNumber()).toBe(0);
    expect(operator.getUniqueName().valueOf()).toBe("minecraft:water");
  });
});
