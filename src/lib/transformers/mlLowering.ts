import { localize } from "lib/i18n/messages";
import { BinderScope } from "lib/transformers/binderScope";
import {
  getOperatorSourceName,
  setOperatorSourceName,
} from "lib/transformers/helpers";
import { lowerLambdasInAst } from "lib/transformers/lambdaLowering";
import { normalizeSegments } from "lib/transformers/MixedLists";
import { parseMl, type MlExpr } from "lib/transformers/mlParser";
import { buildNetworkCards } from "lib/transformers/NetworkCards";
import { StructuralParseError } from "lib/transformers/parseErrors";

const RESERVED_COMBINATORS: Record<string, TypeOperatorKey> = {
  id: "GENERAL_IDENTITY",
  K: "GENERAL_CONSTANT",
  apply: "OPERATOR_APPLY",
  apply_2: "OPERATOR_APPLY_2",
  apply_3: "OPERATOR_APPLY_3",
  pipe: "OPERATOR_PIPE",
  pipe_2: "OPERATOR_PIPE2",
  flip: "OPERATOR_FLIP",
};

export const ML_RESERVED_NAMES: ReadonlySet<string> = new Set(
  Object.keys(RESERVED_COMBINATORS)
);

const operatorNode = (
  opName: TypeOperatorKey,
  sourceName?: string
): TypeAST.BaseOperator => {
  const node: TypeAST.BaseOperator = { type: "Operator", opName };
  if (sourceName !== undefined) setOperatorSourceName(node, sourceName);
  return node;
};

const opaqueAtom = (name: string): TypeAST.Variable => ({
  type: "Variable",
  label: name,
  opaque: true,
});

const cloneAst = <T extends TypeAST.AST>(node: T): T => {
  switch (node.type) {
    case "Operator": {
      const copy = { ...node } as TypeAST.BaseOperator;
      const sourceName = getOperatorSourceName(node as TypeAST.BaseOperator);
      if (sourceName !== undefined) setOperatorSourceName(copy, sourceName);
      return copy as T;
    }
    case "Curry":
      return {
        ...node,
        base: cloneAst(node.base) as TypeAST.Operator,
        args: node.args.map((arg) => cloneAst(arg)),
      } as T;
    case "Pipe":
      return {
        ...node,
        op1: cloneAst(node.op1) as TypeAST.Operator,
        op2: cloneAst(node.op2) as TypeAST.Operator,
      } as T;
    case "Pipe2":
      return {
        ...node,
        op1: cloneAst(node.op1) as TypeAST.Operator,
        op2: cloneAst(node.op2) as TypeAST.Operator,
        op3: cloneAst(node.op3) as TypeAST.Operator,
      } as T;
    case "Flip":
      return { ...node, arg: cloneAst(node.arg) as TypeAST.Operator } as T;
    case "List":
      return {
        ...node,
        value: node.value.map((entry) => cloneAst(entry)),
      } as T;
    case "Lambda":
      return { ...node, body: cloneAst(node.body) } as T;
    case "Param":
    case "Variable":
      return { ...node } as T;
    default:
      return structuredClone(node);
  }
};

const resolveAtom = (atom: string): TypeAST.AST => {
  const reserved = RESERVED_COMBINATORS[atom];
  if (reserved !== undefined) return operatorNode(reserved, atom);
  return opaqueAtom(atom);
};

const applyAst = (fn: TypeAST.AST, args: TypeAST.AST[]): TypeAST.AST => {
  if (args.length === 0) return fn;
  if (fn.type === "Curry" && !fn.varName) {
    return {
      ...fn,
      args: [...fn.args, ...args],
    };
  }
  return {
    type: "Curry",
    base: fn as TypeAST.Operator,
    args,
  };
};

interface LoweringEnvironment {
  values: Map<string, TypeAST.AST>;
}

const lowerExpr = (
  expr: MlExpr,
  scope: BinderScope,
  env: LoweringEnvironment
): TypeAST.AST => {
  switch (expr.kind) {
    case "name": {
      const binding = scope.lookup(expr.name);
      if (binding !== undefined) {
        return {
          type: "Param",
          index: binding.index,
          ...(binding.binderDepth > 0
            ? { binderDepth: binding.binderDepth }
            : {}),
          name: expr.name,
        };
      }
      const value = env.values.get(expr.name);
      if (value !== undefined) return cloneAst(value);
      return resolveAtom(expr.name);
    }
    case "app": {
      const fn = lowerExpr(expr.fn, scope, env);
      const arg = lowerExpr(expr.arg, scope, env);
      return applyAst(fn, [arg]);
    }
    case "lambda": {
      const body = lowerExpr(expr.body, scope.push(expr.params), env);
      return {
        type: "Lambda",
        params: expr.params.map((name) => ({ name })),
        body,
      };
    }
    case "let": {
      const valueBody =
        expr.params.length > 0
          ? {
              type: "Lambda" as const,
              params: expr.params.map((name) => ({ name })),
              body: lowerExpr(expr.value, scope.push(expr.params), env),
            }
          : lowerExpr(expr.value, scope, env);
      const body = lowerExpr(expr.body, scope.push([expr.name]), env);
      const binding = {
        type: "Lambda" as const,
        params: [{ name: expr.name }],
        body,
      };
      return applyAst(binding, [valueBody]);
    }
  }
};

export const MLToAST = (source: string, startVariableId = 0): TypeAST.AST => {
  const program = parseMl(source);
  const env: LoweringEnvironment = { values: new Map() };
  const definitions = new Map<string, TypeAST.AST>();

  for (const definition of program.definitions) {
    if (ML_RESERVED_NAMES.has(definition.name)) {
      throw new StructuralParseError(
        localize("message.error.parser.ml-redefine", definition.name)
      );
    }

    const scope = new BinderScope().push(definition.params);
    const rawNode =
      definition.params.length > 0
        ? {
            type: "Lambda" as const,
            params: definition.params.map((name) => ({ name })),
            body: lowerExpr(definition.value, scope, env),
          }
        : lowerExpr(definition.value, new BinderScope(), env);

    const lowered = lowerLambdasInAst(rawNode);
    env.values.set(definition.name, lowered);
    definitions.set(definition.name, lowered);
  }

  if (definitions.size === 0) {
    return { type: "NetworkCards", definitions: [] };
  }

  const names = [...definitions.keys()];
  const namedNodes = names.map((name) => {
    const node = cloneAst(definitions.get(name)!);
    node.varName = name;
    return node;
  });

  return buildNetworkCards(
    normalizeSegments(namedNodes, names),
    startVariableId,
    names
  );
};
