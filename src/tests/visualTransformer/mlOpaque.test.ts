import { MLToAST } from "lib/transformers/mlLowering";
import { internalBugMessage } from "lib/transformers/parseErrors";
import {
  generateVisualSteps,
  getCompactValueTextForAst,
  getCumulativeStepError,
  getDisplayPanelText,
  getVisibleListEntries,
} from "pages-lib/visualTransformerLogic";
import { beforeEachVisualTransformer } from "./fixtures";

const bundledExample = `let modifyList list num =
    let mappedList = map (fun x -> + x num) list in
    concat (append [] num) (append mappedList num)
;

let exampleList = modifyList [1,2,3] 5;

let U f = f f;
let fac = U (fun fac n ->
    ? (eq n 0) (
        fun fac -> 1
    ) (
        fun fac -> mul n (U fac (decr n))
    ) fac
);
let test = fac 5;
`;

describe("TestMlOpaqueVisual", () => {
  beforeEach(beforeEachVisualTransformer);

  it("usesInternalErrorPathForUnknownOpaqueAtoms", () => {
    const node: TypeAST.Variable = {
      type: "Variable",
      label: "unknownAtom",
      opaque: true,
    };
    expect(getCompactValueTextForAst(node)).toBe("unknownAtom");
    expect(
      getDisplayPanelText({
        output: "unknownAtom",
        node,
      })
    ).toBe("unknownAtom");
    const consoleError = jest
      .spyOn(console, "error")
      .mockImplementation(() => {});
    try {
      expect(
        getCumulativeStepError([{ variableId: 0, node, inputs: [] }], 0)
      ).toBe(internalBugMessage());
    } finally {
      consoleError.mockRestore();
    }
  });

  it("infersValidLogicProgrammerTypesForOpaqueAtoms", () => {
    const stepsFor = (label: string) => {
      const ast: TypeAST.NetworkCards = {
        type: "NetworkCards",
        definitions: [
          { name: "atom", node: { type: "Variable", label, opaque: true } },
        ],
      };
      return generateVisualSteps(ast, 0);
    };
    const stepFor = (label: string) => stepsFor(label)[0]!;

    const mapStep = stepFor("map");
    expect(mapStep.searchLabel).toBe("Operator");
    expect(mapStep.kind).toBe("operator");
    expect(mapStep.sourceType).toBe("Operator");
    expect(getDisplayPanelText(mapStep)).toContain("::");
    const plusStep = stepFor("+");
    expect(plusStep.searchLabel).toBe("Operator");
    expect(plusStep.sourceType).toBe("Operator");
    expect(plusStep.kind).toBe("operator");
    expect(getDisplayPanelText(plusStep)).toContain("Arithmetic Addition ::");
    expect(getDisplayPanelText(stepFor("concat"))).toContain("List Concat ::");
    expect(getDisplayPanelText(stepFor("decr"))).toContain(
      "Arithmetic Decrement ::"
    );
    expect(getDisplayPanelText(stepFor("mul"))).toContain(
      "Arithmetic Multiplication ::"
    );
    expect(stepFor("5").searchLabel).toBe("Integer");
    expect(stepFor("5").sourceType).toBe("Integer");
    expect(stepFor("1.5").searchLabel).toBe("Double");
    expect(stepFor('"hi"').searchLabel).toBe("String");
    const listSteps = stepsFor("[1,2,3]");
    expect(listSteps.map((step) => step.searchLabel)).toEqual([
      "Integer",
      "Integer",
      "Integer",
      "List",
    ]);
    expect(listSteps[3]!.sourceType).toBe("List");
    expect(listSteps[3]!.inputs.map((input) => input.variableId)).toEqual([
      0, 1, 2,
    ]);
    expect(listSteps[3]!.output).toBe("list");
    const emptyListSteps = stepsFor("[]");
    expect(emptyListSteps).toHaveLength(1);
    expect(emptyListSteps[0]!.sourceType).toBe("List");
    expect(emptyListSteps[0]!.output).toBe("list");
    expect(getDisplayPanelText(emptyListSteps[0]!)).toBe("list");

    const entries = getVisibleListEntries(stepFor("map"));
    expect(entries.length).toBeGreaterThan(0);
    expect(entries.some((entry) => entry.tabKind === "type")).toBe(true);
  });

  it("generatesStepsForTheBundledExampleWithoutInternalErrors", () => {
    const ast = MLToAST(bundledExample);
    const steps = generateVisualSteps(ast, 0);
    for (const step of steps) {
      expect(() => getDisplayPanelText(step)).not.toThrow();
    }
    const opaqueFlipPanels = steps
      .filter((step) => {
        if (step.node.type !== "Flip") return false;
        const arg = step.node.arg as TypeAST.AST;
        return arg.type === "Variable" && arg.opaque === true;
      })
      .map((step) => getDisplayPanelText(step));
    expect(opaqueFlipPanels.length).toBeGreaterThan(0);
    for (const panel of opaqueFlipPanels) {
      expect(panel).toContain("::");
    }
    expect(steps.some((step) => step.sourceType === "Variable")).toBe(false);
    const operatorPanels = steps
      .filter((step) => step.kind === "operator")
      .map((step) => getDisplayPanelText(step));
    for (const panel of operatorPanels) {
      expect(panel).toContain("::");
    }
    expect(
      getCumulativeStepError(steps, steps[steps.length - 1]!.variableId)
    ).toBeUndefined();
  });
});
