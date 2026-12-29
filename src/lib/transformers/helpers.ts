import { localize } from "lib/i18n/messages";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { BaseOperator } from "lib/IntegratedDynamicsClasses/operators/BaseOperator";
import { Operator } from "lib/IntegratedDynamicsClasses/operators/Operator";
import { getReaderClassByTypeName } from "lib/IntegratedDynamicsClasses/readers/readerRegistry";
import { operatorRegistry } from "lib/IntegratedDynamicsClasses/registries/operatorRegistry";
import {
  isMachineRecipeOperatorAspect,
  isMachineReaderRecipeAspect,
  makeRecipeHandlerOperatorOpName,
  parseRecipeHandlerOperatorOpName,
} from "lib/IntegratedDynamicsClasses/readers/machineRecipeHandlers";
import { resolveReaderSimulatedValue } from "lib/IntegratedDynamicsClasses/readers/readerSimulatedValueResolver";
import { iError } from "lib/IntegratedDynamicsClasses/typeWrappers/iError";
import { ASTtoOperator, OperatortoAST } from "lib/transformers/Operator";
import { visitAst } from "lib/transformers/astTraversal";
import { isConvenienceExpression } from "lib/transformers/convenienceOperators";
import { StructuralParseError } from "lib/transformers/parseErrors";

const isWrapperAstNode = (
  node: TypeAST.AST
): node is
  | TypeAST.Materialize
  | TypeAST.Dynamic
  | TypeAST.Static
  | TypeAST.Display
  | TypeAST.Card =>
  node.type === "Materialize" ||
  node.type === "Dynamic" ||
  node.type === "Static" ||
  node.type === "Display" ||
  node.type === "Card";

export const unwrapParamWrapper = <
  T extends
    | TypeAST.Materialize
    | TypeAST.Dynamic
    | TypeAST.Static
    | TypeAST.Display
    | TypeAST.Card,
>(
  node: T
): TypeAST.AST => {
  let innermost: TypeAST.AST = node;
  while (isWrapperAstNode(innermost)) innermost = innermost.value;
  return innermost.type === "Param" ? innermost : node;
};

const INT_MIN = BigInt("-2147483648");
const INT_MAX = BigInt("2147483647");
const LONG_MIN = BigInt("-9223372036854775808");
const LONG_MAX = BigInt("9223372036854775807");

export interface ParsedNumericLiteral {
  type: "Integer" | "Long" | "Double";
  value: TypeNumericString;
}

const expandExponent = (text: string): string => {
  const match = /^(-?)(\d+)(?:\.(\d+))?[eE]([+-]?\d+)$/.exec(text);
  if (!match) return text;
  const sign = match[1] ?? "";
  const integerPart = match[2]!;
  const fractionPart = match[3] ?? "";
  const exponent = Number.parseInt(match[4]!, 10);
  const digits = integerPart + fractionPart;
  const point = integerPart.length + exponent;
  if (point <= 0) return `${sign}0.${"0".repeat(-point)}${digits}`;
  if (point >= digits.length) {
    return `${sign}${digits}${"0".repeat(point - digits.length)}.0`;
  }
  return `${sign}${digits.slice(0, point)}.${digits.slice(point)}`;
};

export const canonicalDoubleString = (
  value: number
): TypeNumericString | undefined => {
  if (!Number.isFinite(value)) return undefined;
  const text = expandExponent(String(value));
  return (text.includes(".") ? text : `${text}.0`) as TypeNumericString;
};

const DECIMAL_LITERAL = /^-?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/;
const INTEGER_LITERAL = /^-?\d+$/;

export const parseNumericLiteral = (
  token: string
): ParsedNumericLiteral | null => {
  if (/^-?\d+$/.test(token)) {
    const negative = token.startsWith("-");
    const digits = negative ? token.slice(1) : token;
    let big: bigint;
    try {
      big = (negative ? -BigInt(1) : BigInt(1)) * BigInt(digits);
    } catch {
      return null;
    }
    if (big >= INT_MIN && big <= INT_MAX) {
      return { type: "Integer", value: big.toString() as TypeNumericString };
    }
    if (big >= LONG_MIN && big <= LONG_MAX) {
      return { type: "Long", value: big.toString() as TypeNumericString };
    }
    const asDouble = canonicalDoubleString(Number(big.toString()));
    if (asDouble === undefined) {
      throw new StructuralParseError(
        localize(
          "message.error.parser.numeric-literal-s-is-too-large-to-be-represented-as-",
          token
        )
      );
    }
    return { type: "Double", value: asDouble };
  }
  if (DECIMAL_LITERAL.test(token)) {
    const asDouble = canonicalDoubleString(Number(token));
    if (asDouble === undefined) {
      throw new StructuralParseError(
        localize(
          "message.error.parser.numeric-literal-s-is-too-large-to-be-represented-as-",
          token
        )
      );
    }
    return { type: "Double", value: asDouble };
  }
  return null;
};

export const parseNumericLiteralToken = (
  token: string
): ParsedNumericLiteral | null => {
  const suffix = token.slice(-1);
  const body = token.slice(0, -1);
  const hasLongSuffix = /[lL]/.test(suffix) && INTEGER_LITERAL.test(body);
  const hasDoubleSuffix = /[dD]/.test(suffix) && DECIMAL_LITERAL.test(body);
  if (!hasLongSuffix && !hasDoubleSuffix) return parseNumericLiteral(token);

  const digits = token.slice(0, -1);
  const parsed = parseNumericLiteral(digits);
  if (parsed === null) return null;
  if (hasLongSuffix) {
    if (/^-?\d+$/.test(digits)) {
      return {
        type: "Long",
        value: BigInt(digits).toString() as TypeNumericString,
      };
    }
    return { type: "Long", value: parsed.value };
  }
  if (parsed.type === "Double") return parsed;
  const asDouble = canonicalDoubleString(Number(digits));
  return asDouble === undefined ? null : { type: "Double", value: asDouble };
};

export interface FlattenedBaseOperatorApplication {
  operator: TypeAST.Operator;
  args: TypeAST.AST[];
  fullyApplied: boolean;
}

export const flattenAnonymousBaseOperatorApplication = (
  node: TypeAST.AST
): FlattenedBaseOperatorApplication | null => {
  if (node.type !== "Curry") return null;

  const args = [...node.args];
  let currentBase: TypeAST.AST = node.base;

  while (
    currentBase.type === "Curry" &&
    !currentBase.varName &&
    !isConvenienceExpression(currentBase)
  ) {
    args.unshift(...currentBase.args);
    currentBase = currentBase.base;
  }

  const finalBase = currentBase as TypeAST.AST;
  if (
    finalBase.type === "Reader" &&
    finalBase.value.reader === "MachineReader" &&
    isMachineRecipeOperatorAspect(finalBase.value.aspect)
  ) {
    const simulatedOutput = finalBase.value.simulatedOutput;
    const target =
      simulatedOutput === undefined
        ? ""
        : extractBlockIdFromAst(simulatedOutput);
    if (target !== undefined) {
      const operator: TypeAST.Operator = {
        type: "Operator",
        opName: makeRecipeHandlerOperatorOpName(
          finalBase.value.aspect,
          target
        ) as TypeOperatorKey,
      };
      return {
        operator,
        args,
        fullyApplied: args.length === 1,
      };
    }
  }

  if (finalBase.type !== "Operator") return null;
  currentBase = finalBase;

  const isInternalRecipeOperator =
    parseRecipeHandlerOperatorOpName(currentBase.opName) !== undefined;
  const opClass = operatorRegistry[currentBase.opName];
  if (
    !isInternalRecipeOperator &&
    (typeof opClass !== "function" ||
      !(opClass.prototype instanceof BaseOperator))
  ) {
    return null;
  }

  return {
    operator: currentBase,
    args,
    fullyApplied: args.length === getArity(currentBase),
  };
};

export const evaluateFullyAppliedCurry = (
  node: TypeAST.AST
): IntegratedValue | undefined => {
  const flat = flattenAnonymousBaseOperatorApplication(node);
  if (!flat || !flat.fullyApplied || flat.operator.type !== "Operator") {
    return undefined;
  }

  const resolveArgAst = (argAst: TypeAST.AST): IntegratedValue | undefined => {
    if (argAst.type === "Curry") {
      const nested = evaluateFullyAppliedCurry(argAst);
      if (nested !== undefined) return nested;
    }
    try {
      const arg = ASTtoOperator(argAst);
      if (arg instanceof Operator) {
        const result = arg.getFn()(null);
        if (
          result != null &&
          typeof result !== "function" &&
          !(result instanceof Operator)
        ) {
          return result;
        }
      }
      return arg;
    } catch {
      return undefined;
    }
  };

  try {
    const argValues: IntegratedValue[] = [];
    for (const argAst of flat.args) {
      const argValue = resolveArgAst(argAst);
      if (argValue === undefined) return undefined;
      argValues.push(argValue);
    }

    const baseOp = ASTtoOperator(flat.operator);
    if (!(baseOp instanceof Operator)) {
      return undefined;
    }

    let result: unknown = baseOp.getFn();
    for (const argVal of argValues) {
      if (typeof result === "function") {
        result = (result as (arg: IntegratedValue) => unknown)(argVal);
      } else if (result instanceof Operator) {
        result = result.apply(argVal);
      } else {
        break;
      }
    }

    if (typeof result === "function" || result instanceof Operator) {
      return undefined;
    }
    return result as IntegratedValue;
  } catch {
    return undefined;
  }
};

const extractBlockIdFromAst = (ast: TypeAST.AST): string | undefined => {
  if (ast.type === "Block") {
    const value = ast.value as { id?: unknown };
    if (typeof value.id === "string" && value.id.trim() !== "") {
      return value.id.trim().toLowerCase();
    }
  }
  if (ast.type === "Curry") {
    const base = ast.base as TypeAST.AST;
    if (base.type === "Block") return extractBlockIdFromAst(base);
  }
  return undefined;
};

const isStaticallyEvaluable = (node: TypeAST.AST): boolean => {
  switch (node.type) {
    case "Materialize":
    case "Static":
    case "Display":
    case "Card":
      return isStaticallyEvaluable(node.value);
    case "Proxy":
      return node.value !== undefined && isStaticallyEvaluable(node.value);
    case "Dynamic":
    case "Delay":
    case "Variable":
    case "Lambda":
    case "Param":
    case "NetworkCards":
    case "Pipe":
    case "Pipe2":
    case "Flip":
    case "VarStore":
    case "DisplayPanel":
    case "Writer":
    case "Exporter":
    case "Importer":
      return false;
    case "Reader": {
      if (node.value.simulatedOutput !== undefined) {
        return isStaticallyEvaluable(node.value.simulatedOutput);
      }
      const readerClass = getReaderClassByTypeName(node.value.reader);
      return (
        readerClass?.typeName === "MachineReader" &&
        isMachineRecipeOperatorAspect(node.value.aspect)
      );
    }
    case "Curry":
      return (
        isStaticallyEvaluable(node.base) &&
        node.args.every(isStaticallyEvaluable)
      );
    case "List":
      return node.value.every(isStaticallyEvaluable);
    default:
      return true;
  }
};

export const evaluateStaticValue = (
  node: TypeAST.AST
): IntegratedValue | undefined => {
  if (!isStaticallyEvaluable(node)) return undefined;

  let current = node;
  while (true) {
    if (current.type === "Proxy") {
      if (current.value === undefined) break;
      current = current.value;
      continue;
    }
    if (
      current.type === "Materialize" ||
      current.type === "Static" ||
      current.type === "Display" ||
      current.type === "Card"
    ) {
      current = current.value;
      continue;
    }
    break;
  }
  if (current.type === "Reader") {
    const readerClass = getReaderClassByTypeName(current.value.reader);
    if (current.value.simulatedOutput === undefined) {
      if (
        readerClass?.typeName === "MachineReader" &&
        isMachineRecipeOperatorAspect(current.value.aspect)
      ) {
        current = {
          type: "Operator",
          opName: makeRecipeHandlerOperatorOpName(
            current.value.aspect,
            ""
          ) as TypeOperatorKey,
        };
      } else {
        return undefined;
      }
    } else if (
      readerClass &&
      readerClass.typeName === "MachineReader" &&
      isMachineReaderRecipeAspect(current.value.aspect)
    ) {
      const resolved = resolveReaderSimulatedValue(
        readerClass,
        current.value.aspect,
        current.value.simulatedOutput
      );
      if (!resolved.ok) return undefined;
      current = resolved.value;
    } else {
      current = current.value.simulatedOutput;
    }
  }

  const evaluated = evaluateFullyAppliedCurry(current);
  if (evaluated !== undefined) return evaluated;

  try {
    const value = ASTtoOperator(current);
    return value instanceof Operator ? undefined : value;
  } catch {
    return undefined;
  }
};

export const evaluateStaticAst = (
  node: TypeAST.AST
): TypeAST.AST | undefined => {
  const value = evaluateStaticValue(node);
  if (value === undefined) return undefined;
  try {
    return OperatortoAST(value);
  } catch {
    return undefined;
  }
};

export interface StepLikeWithNode {
  variableId: number;
  node?: TypeAST.AST;
}

export const isVariableValueByIdReader = (ast: TypeAST.AST): boolean => {
  if (ast.type !== "Reader") return false;
  const aspect = getReaderClassByTypeName(ast.value.reader)?.aspects[
    ast.value.aspect
  ];
  return (
    (aspect?.signature?.length ?? 0) > 0 &&
    ast.value.aspect === "OPERATOR_GETVARIABLEBYID"
  );
};

export const astContainsVariableValueByIdReader = (
  ast: TypeAST.AST
): boolean => {
  let found = false;
  visitAst(ast, (node) => {
    if (!found && isVariableValueByIdReader(node)) found = true;
  });
  return found;
};

export const buildVariableValueByIdOperator = (
  steps: StepLikeWithNode[]
): Operator<IntegratedValue, IntegratedValue> => {
  return new Operator({
    parsedSignature: new ParsedSignature(
      {
        type: "Function",
        from: { type: "Integer" },
        to: { type: "Any", typeID: ParsedSignature.getNewTypeID() },
      },
      false
    ),
    function: (n: IntegratedValue): IntegratedValue => {
      const id = Number((n as any)?.valueOf?.());
      const step = steps.find((s) => s.variableId === id);
      if (!step?.node) {
        throw new iError(
          localize(
            "message.error.parser.variable-with-id-s-is-not-in-the-network",
            id
          )
        );
      }
      return ASTtoOperator(step.node);
    },
    interactName: "variableValueById",
    baseDisplayName: "Variable Value By ID",
  });
};

export const evaluateFullyAppliedCurryWithSteps = (
  node: TypeAST.AST,
  steps: StepLikeWithNode[]
): IntegratedValue | undefined => {
  const flat = flattenAnonymousBaseOperatorApplication(node);
  if (!flat || !flat.fullyApplied || flat.operator.type !== "Operator") {
    return undefined;
  }

  const resolveArgAst = (argAst: TypeAST.AST): IntegratedValue | undefined => {
    if (isVariableValueByIdReader(argAst)) {
      return buildVariableValueByIdOperator(steps);
    }
    if (argAst.type === "Curry") {
      const nested = evaluateFullyAppliedCurryWithSteps(argAst, steps);
      if (nested !== undefined) return nested;
    }
    try {
      const op = ASTtoOperator(argAst);
      if (op instanceof Operator) {
        const result = op.getFn()(null);
        if (
          result != null &&
          typeof result !== "function" &&
          !(result instanceof Operator)
        ) {
          return result;
        }
      }
      return op;
    } catch {
      return undefined;
    }
  };

  try {
    const argValues = flat.args.map(resolveArgAst);
    if (argValues.some((value) => value === undefined)) return undefined;
    const resolvedArgs = argValues as IntegratedValue[];

    const baseOp = ASTtoOperator(flat.operator);
    if (!(baseOp instanceof Operator)) return undefined;

    let result: unknown = baseOp.getFn();
    for (const argVal of resolvedArgs) {
      if (typeof result === "function") {
        result = (result as (arg: IntegratedValue) => unknown)(argVal);
      } else if (result instanceof Operator) {
        result = result.apply(argVal);
      } else {
        break;
      }
    }

    if (typeof result === "function" || result instanceof Operator) {
      return undefined;
    }
    return result as IntegratedValue;
  } catch {
    return undefined;
  }
};

const operatorSourceNameMap = new WeakMap<TypeAST.BaseOperator, string>();

export const setOperatorSourceName = <T extends TypeAST.BaseOperator>(
  node: T,
  sourceName: string
): T => {
  operatorSourceNameMap.set(node, sourceName);
  return node;
};

const NODE_COMMENT = Symbol("nodeComment");

type NodeWithComment = TypeAST.AST & { [NODE_COMMENT]?: string[] };

export const setNodeComment = (node: TypeAST.AST, comment: string): void => {
  const target = node as NodeWithComment;
  const existing = target[NODE_COMMENT];
  if (existing) {
    existing.push(comment);
    return;
  }
  Object.defineProperty(target, NODE_COMMENT, {
    value: [comment],
    enumerable: false,
    configurable: true,
    writable: true,
  });
};

export const getNodeComment = (node: TypeAST.AST): string[] | undefined =>
  (node as NodeWithComment)[NODE_COMMENT];

export interface CommentSpan {
  start: number;
  end: number;
  node: TypeAST.AST;
}

export interface TokenComment {
  afterToken: number;
  text: string;
}

export const attachNodeComments = (
  spans: CommentSpan[],
  comments: TokenComment[]
): void => {
  for (const comment of comments) {
    let best: CommentSpan | undefined;
    for (const span of spans) {
      if (span.end > comment.afterToken) continue;
      if (
        !best ||
        span.end > best.end ||
        (span.end === best.end && span.start > best.start)
      ) {
        best = span;
      }
    }
    if (best) setNodeComment(best.node, comment.text);
  }
};

export const getOperatorSourceName = (
  node: TypeAST.BaseOperator
): string | undefined => {
  return operatorSourceNameMap.get(node);
};

export const clearOperatorSourceName = (node: TypeAST.BaseOperator): void => {
  operatorSourceNameMap.delete(node);
};

export const getOpName = (opName: TypeOperatorKey): string => {
  const opClass = operatorRegistry[opName];
  if (opClass && opClass.interactName) return opClass.interactName;
  const internalKey = operatorRegistry.operatorByNickname(opName);
  if (internalKey) {
    const opClass2 = operatorRegistry[internalKey];
    if (opClass2 && opClass2.interactName) return opClass2.interactName;
  }
  const op = operatorRegistry.find(opName);
  if (op)
    return (
      op.constructor as typeof BaseOperator<IntegratedValue, IntegratedValue>
    ).interactName;
  return opName;
};

export const getNicknameRegex = (): RegExp =>
  new RegExp(
    `^(?!.*--)(?!.*::)(?!.*=>)(?!.*->)[^${BaseOperator.nicknameRegexDisallowedChars.join("")}]+$`
  );

const hasUnbalancedBraces = (name: string): boolean => {
  let depth = 0;
  for (const char of name) {
    if (char === "{") depth++;
    else if (char === "}") depth--;
  }
  return depth !== 0;
};

const isLiteralLikeName = (name: string): boolean => {
  const lower = name.toLowerCase();
  if (lower === "null" || lower === "true" || lower === "false") return true;
  if (/^-?\d+$/.test(name)) return true;
  if (/^-?\d+[lL]$/.test(name)) return true;
  if (/^-?(?:\d+\.\d+[dD]?|\d+\.|\d+[dD])$/.test(name)) return true;
  return false;
};

export const isVarNameExpandedSafe = (name: string): boolean =>
  getNicknameRegex().test(name) &&
  !name.startsWith("#") &&
  !name.includes("=") &&
  !name.includes("'") &&
  name !== "{}" &&
  !hasUnbalancedBraces(name) &&
  !isLiteralLikeName(name);

export const formatVarName = (name: string): string =>
  isVarNameExpandedSafe(name) ? name : `Variable(${JSON.stringify(name)})`;

const isBareDefinitionName = (name: string): boolean =>
  getNicknameRegex().test(name) &&
  !name.includes("=") &&
  !name.includes("'") &&
  name !== "{}" &&
  !hasUnbalancedBraces(name) &&
  (isVarNameExpandedSafe(name) || isLiteralLikeName(name));

export const formatDefinitionName = (name: string): string =>
  isBareDefinitionName(name) ? name : `Variable(${JSON.stringify(name)})`;

export const getNicknameCharacterRegex = (): RegExp =>
  new RegExp(`^[^${BaseOperator.nicknameRegexDisallowedChars.join("")}]$`);

export const getImplicitFlipNameRegex = (): RegExp => {
  return new RegExp(
    `^(?!.*--)(?!.*::)(?!.*=>)(?!.*->)flip([A-Z][^${BaseOperator.nicknameRegexDisallowedChars.join("")}]*)$`
  );
};

export const resolveImplicitFlipOperator = (
  name: string
): TypeAST.Flip | undefined => {
  const match = name.match(getImplicitFlipNameRegex());
  if (!match) return undefined;

  const baseNickname = match[1]!.charAt(0).toLowerCase() + match[1]!.slice(1);
  const internalName = operatorRegistry.operatorByNickname(baseNickname);
  if (!internalName) return undefined;

  return {
    type: "Flip",
    arg: setOperatorSourceName(
      { type: "Operator", opName: internalName },
      baseNickname
    ),
  };
};

const isOperatorNode = (n: TypeAST.AST): n is TypeAST.Operator => {
  return (
    n.type === "Operator" ||
    n.type === "Curry" ||
    n.type === "Pipe" ||
    n.type === "Pipe2" ||
    n.type === "Flip"
  );
};

export const getArity = (node: TypeAST.Operator): number => {
  if (node.type === "Operator") {
    if (parseRecipeHandlerOperatorOpName(node.opName) !== undefined) return 1;
    const opClass = operatorRegistry[node.opName];
    let op: BaseOperator<IntegratedValue, IntegratedValue> | void = undefined;
    if (opClass) {
      try {
        op = new opClass(false);
      } catch (e) {}
    }
    if (!op) op = operatorRegistry.find(node.opName);
    if (op) return op.getSignatureNode().getArity();
    return 0;
  }
  if (node.type === "Pipe" || node.type === "Pipe2") return 1;
  if (node.type === "Flip") return getArity(node.arg);
  if (node.type === "Curry") {
    if (node.base.type === "Operator") {
      const opClass = operatorRegistry[node.base.opName];
      let op: BaseOperator<IntegratedValue, IntegratedValue> | void = undefined;
      if (opClass) {
        try {
          op = new opClass(false);
        } catch (e) {}
      }
      if (!op) op = operatorRegistry.find(node.base.opName);
      if (op && op.serializer === "integrateddynamics:curry") {
        if (node.args.length > 0) {
          const firstArg = node.args[0];
          if (firstArg && isOperatorNode(firstArg)) {
            const innerArity = getArity(firstArg);
            const internalName = (op.constructor as typeof BaseOperator)
              .internalName;
            if (internalName === "integrateddynamics:operator_apply")
              return Math.max(0, innerArity - 1);
            if (internalName === "integrateddynamics:operator_apply2")
              return Math.max(0, innerArity - 2);
            if (internalName === "integrateddynamics:operator_apply3")
              return Math.max(0, innerArity - 3);
            if (internalName === "integrateddynamics:operator_apply_n") {
              if (node.args.length > 1) {
                const listArg = node.args[1];
                if (
                  listArg &&
                  listArg.type === "NBT" &&
                  Array.isArray(listArg.value)
                ) {
                  return Math.max(0, innerArity - listArg.value.length);
                }
              }
            }
          }
        }
      }
    }
    const baseArity = getArity(node.base);
    return Math.max(0, baseArity - node.args.length);
  }
  return 0;
};

const APPLY_FAMILY = new Set<TypeOperatorKey>([
  "OPERATOR_APPLY" as TypeOperatorKey,
  "OPERATOR_APPLY_2" as TypeOperatorKey,
  "OPERATOR_APPLY_3" as TypeOperatorKey,
  "OPERATOR_APPLY_N" as TypeOperatorKey,
]);

const isApplyFamilyOperator = (opName: TypeOperatorKey): boolean =>
  APPLY_FAMILY.has(opName);

export const expectsOperatorArgument = (
  node: TypeAST.AST,
  index: number
): boolean => {
  let effectiveIndex = index;
  let current = node;

  while (current.type === "Curry") {
    effectiveIndex += current.args.length;
    current = current.base;
  }

  if (current.type === "Operator") {
    const operatorArity = getArity(current);
    if (
      isApplyFamilyOperator(current.opName) &&
      operatorArity !== 0 &&
      effectiveIndex >= operatorArity
    ) {
      return true;
    }

    const opClass = operatorRegistry[current.opName];
    let op: BaseOperator<IntegratedValue, IntegratedValue> | undefined;
    if (opClass) {
      try {
        op = new opClass(false);
      } catch (e) {}
    }
    if (!op)
      op = operatorRegistry.find(current.opName) as
        | BaseOperator<IntegratedValue, IntegratedValue>
        | undefined;

    if (!op) return false;

    const sig = op.getSignatureNode();
    try {
      const input = sig.getInput(effectiveIndex);
      const inputType = input.getRootType();
      return inputType === "Operator" || inputType === "Any";
    } catch (e) {
      return false;
    }
  }

  if (current.type === "Pipe") return true;
  if (current.type === "Pipe2") return true;
  if (current.type === "Flip") return true;

  return false;
};
