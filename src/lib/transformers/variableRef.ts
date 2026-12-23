import { localize } from "lib/i18n/messages";
export const variableFromAt = (raw: string): TypeAST.Variable => {
  const rest = raw.slice(1);
  return /^\d+$/.test(rest)
    ? { type: "Variable", id: rest }
    : { type: "Variable", label: rest };
};

export const variableFromLabel = (label: string): TypeAST.Variable => ({
  type: "Variable",
  label,
});

export const variableFromName = (name: string): TypeAST.Variable =>
  /^\d+$/.test(name) ? variableFromId(name) : variableFromLabel(name);

export const variableFromId = (id: string): TypeAST.Variable => ({
  type: "Variable",
  id,
});

export const variableRefText = (node: TypeAST.Variable): string | undefined =>
  node.label ?? node.id;

export const assertVariableShape = (node: TypeAST.Variable): void => {
  if (node.id === undefined && node.label === undefined) {
    throw new Error(
      localize("message.error.parser.a-variable-node-requires-an-id-or-a-label")
    );
  }
  if (node.id !== undefined && !/^\d+$/.test(node.id)) {
    throw new Error(
      localize(
        "message.error.parser.invalid-variable-id-s-expected-a-decimal-id",
        node.id
      )
    );
  }
};
