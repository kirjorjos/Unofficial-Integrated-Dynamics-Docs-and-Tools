import { localize } from "lib/i18n/messages";
import { operatorRegistry } from "lib/IntegratedDynamicsClasses/registries/operatorRegistry";
import { RegistryHub } from "lib/IntegratedDynamicsClasses/registries/registryHub";
import { getReaderClassByTypeName } from "lib/IntegratedDynamicsClasses/readers/readerRegistry";
import { getAspectStrings } from "lib/i18n/aspects";
import { ASTToCodeLine, CodeLineToAST } from "lib/transformers/CodeLine";
import {
  ASTToCondensed,
  CondensedToAST,
  QuoteDelimiter,
  unquoteString,
} from "lib/transformers/Condensed";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import {
  getOpName,
  getNicknameRegex,
  formatVarName,
  formatDefinitionName,
  getOperatorSourceName,
  setOperatorSourceName,
  flattenAnonymousBaseOperatorApplication,
  getArity,
  getNodeComment,
} from "lib/transformers/helpers";
import {
  astContentKey,
  buildNetworkCards,
  getNetworkDefLastCardIds,
} from "lib/transformers/NetworkCards";
import { normalizeSegments } from "lib/transformers/MixedLists";
import {
  aliasesAfterShadowing,
  clearShadowedOperatorNames,
  collectOperatorSourceNames,
  decideOperatorShadow,
  isReservedName,
  operatorLabel,
  reservedNameMessage,
  shadowedOperatorKey,
  type OperatorShadowMode,
} from "lib/transformers/nicknameShadow";
import { StructuralParseError } from "lib/transformers/parseErrors";
import { parseParamType } from "lib/transformers/lambdaParams";
import {
  astContainsLambda,
  lowerLambda,
  lowerLambdasInAst,
  lowerLambdasInAstWithSteps,
} from "lib/transformers/lambdaLowering";
import { mapAst, visitAst } from "lib/transformers/astTraversal";
import {
  delayPromiseNode,
  validatePromises,
} from "lib/transformers/delayPromises";
import {
  getSourceCards,
  isSourceNode,
  sourceToNetworkCards,
  withSourceCards,
} from "lib/transformers/sourceNodes";

const getLabel = (index: number): string => {
  let label = "";
  let i = index;
  while (i >= 0) {
    label = String.fromCharCode(97 + (i % 26)) + label;
    i = Math.floor(i / 26) - 1;
  }
  return label;
};

const SIGNATURE_ARROW = "→";

export interface ExpandedSignatureOptions {
  depth: number | null;
  labels: boolean;
  arrow: "→" | "->";
  hideOperatorWrappers: boolean;
  forceUnwrapOperators?: boolean;
  noReturnParens?: boolean;
  resolveAnys?: boolean;
  parenFromFns?: boolean;
}

const splitLambdaParamEntries = (text: string): string[] => {
  const entries: string[] = [];
  let current = "";
  let depth = 0;
  let sawComma = false;
  for (const char of text) {
    if (char === "<") depth++;
    else if (char === ">" && depth > 0) depth--;
    if (char === "," && depth === 0) {
      entries.push(current.trim());
      current = "";
      sawComma = true;
      continue;
    }
    current += char;
  }
  if (current.trim().length > 0) entries.push(current.trim());
  if (
    !sawComma &&
    entries.length === 1 &&
    /\s/.test(entries[0]!) &&
    !entries[0]!.includes(":")
  ) {
    return entries[0]!.split(/\s+/).filter((part) => part.length > 0);
  }
  return entries;
};

const parseLambdaParamText = (
  text: string,
  index: number
): TypeAST.LambdaParam => {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    throw new StructuralParseError(
      localize(
        "message.error.expanded.missing-parameter-name-at-position-s",
        index + 1
      )
    );
  }
  const colon = trimmed.indexOf(":");
  if (colon === -1) return { name: trimmed };
  const name = trimmed.slice(0, colon).trim();
  const type = trimmed.slice(colon + 1).trim();
  if (name.length === 0) {
    throw new StructuralParseError(
      localize(
        "message.error.expanded.missing-parameter-name-at-position-s",
        index + 1
      )
    );
  }
  if (type.length === 0) {
    throw new StructuralParseError(
      localize(
        "message.error.expanded.missing-type-for-parameter-s-s",
        index + 1,
        name
      )
    );
  }
  return { name, type: parseParamType(type, name, index) };
};

const parseDefinitionVarName = (
  raw: string,
  splitParams: boolean
): { name: string; quoted: boolean; params: TypeAST.LambdaParam[] } => {
  const trimmed = raw.trim();
  const wrapper = trimmed.match(/^Variable\s*\(\s*(.*?)\s*\)$/i);
  if (wrapper) {
    const inner = wrapper[1]!.trim();
    if (
      inner.length >= 2 &&
      ((inner.startsWith('"') && inner.endsWith('"')) ||
        (inner.startsWith("'") && inner.endsWith("'")))
    ) {
      return { name: unquoteString(inner), quoted: true, params: [] };
    }
  }
  if (!splitParams) {
    return { name: trimmed, quoted: false, params: [] };
  }
  const match = trimmed.match(/^(\S+)\s*([\s\S]*)$/);
  if (!match) return { name: trimmed, quoted: false, params: [] };
  const name = match[1]!;
  let rest = match[2]!.trim();
  if (rest.length === 0) return { name, quoted: false, params: [] };
  if (rest.startsWith("(")) {
    if (!rest.endsWith(")")) {
      throw new StructuralParseError(
        localize(
          "message.error.expanded.expected-after-the-parameter-list-of-s",
          name
        )
      );
    }
    rest = rest.slice(1, -1);
  }
  const params = splitLambdaParamEntries(rest)
    .filter((entry) => entry.length > 0)
    .map((entry, index) => parseLambdaParamText(entry, index));
  return { name, quoted: false, params };
};

const applyLambdaParams = (
  exprStr: string,
  params: TypeAST.LambdaParam[]
): string =>
  params.length === 0
    ? exprStr
    : params.length === 1 && params[0]!.type === undefined
      ? `${params[0]!.name} => ${exprStr}`
      : `(${params
          .map((param) =>
            param.type === undefined
              ? param.name
              : `${param.name}: ${param.type}`
          )
          .join(", ")}) => ${exprStr}`;

class SignatureFormatter {
  private typeIDToLabel = new Map<number, string>();
  private counter = 0;

  private getLabelForID(typeID: number): string {
    if (!this.typeIDToLabel.has(typeID)) {
      this.typeIDToLabel.set(typeID, getLabel(this.counter++));
    }
    return this.typeIDToLabel.get(typeID)!;
  }

  format(sig: ParsedSignature, isReturnType = false): string {
    return this.formatDepth(
      sig,
      {
        depth: null,
        labels: false,
        arrow: SIGNATURE_ARROW,
        hideOperatorWrappers: false,
      },
      isReturnType
    );
  }

  formatDepth(
    sig: ParsedSignature,
    opts: ExpandedSignatureOptions,
    isReturnType = false
  ): string {
    const dec = (d: number | null): number | null =>
      d === null ? null : Math.max(0, d - 1);
    const exhausted = (d: number | null): boolean => d !== null && d <= 0;

    const tainted = sig.applyTainted;
    const obscuredArity = (
      fn: TypeRawSignatureAST.RawSignatureFunction
    ): number => {
      let count = 0;
      let current: TypeRawSignatureAST.RawSignatureNode = fn;
      while (current.type === "Function") {
        count++;
        current = (current as TypeRawSignatureAST.RawSignatureFunction).to;
      }
      return count;
    };

    const render = (
      node: TypeRawSignatureAST.RawSignatureNode,
      depth: number | null,
      isReturn: boolean,
      isRoot: boolean
    ): string => {
      if (node.type === "Operator") {
        const inner = node.obscured;
        if (
          opts.hideOperatorWrappers &&
          (isRoot ||
            opts.forceUnwrapOperators ||
            !(tainted || obscuredArity(inner) >= 2))
        ) {
          const innerRendered = render(inner, dec(depth), false, false);
          return isRoot ? innerRendered : `(${innerRendered})`;
        }
        if (exhausted(depth)) {
          return isRoot ? render(inner, 0, false, false) : "Operator";
        }
        return `Operator<${render(inner, dec(depth), false, false)}>`;
      }

      if (node.type === "Function") {
        const fromRendered = render(node.from, depth, false, false);
        const from =
          opts.parenFromFns && node.from.type === "Function"
            ? `(${fromRendered})`
            : fromRendered;
        const to = render(node.to, depth, true, false);
        const body = `${from} ${opts.arrow} ${to}`;
        return isReturn && !opts.noReturnParens ? `(${body})` : body;
      }

      if (exhausted(depth)) {
        return node.type;
      }

      if (node.type === "List") {
        const inner = render(node.listType, dec(depth), false, false);
        if (opts.labels) {
          const label = this.getLabelForID(
            (node as unknown as { typeID: number }).typeID
          );
          return `${label}<List<${inner}>>`;
        }
        return `List<${inner}>`;
      }

      if (node.type === "Any") {
        if (opts.labels) {
          const label = this.getLabelForID(
            (node as TypeRawSignatureAST.RawSignatureAny).typeID
          );
          return `${label}<Any<typeID${node.typeID}>>`;
        }
        return "Any";
      }

      if (opts.labels) {
        const label = this.getLabelForID(
          (node as unknown as { typeID: number }).typeID
        );
        return `${label}<${node.type}>`;
      }
      return node.type;
    };

    const node = sig.getAst() as TypeRawSignatureAST.RawSignatureNode;
    return render(node, opts.depth, isReturnType, true);
  }
}

const wrapInOperator = (
  sig: ParsedSignature,
  resolve: boolean
): ParsedSignature => {
  const ast = sig.getAst();
  if (ast.type === "Function") {
    const wrapped = new ParsedSignature(
      { type: "Operator", obscured: ast },
      !resolve
    );
    wrapped.applyTainted = sig.applyTainted;
    return wrapped;
  }
  return sig;
};

const unwrapOperator = (sig: ParsedSignature): ParsedSignature => {
  const ast = sig.getAst();
  if (ast.type === "Operator") {
    const unwrapped = new ParsedSignature(ast.obscured, false);
    unwrapped.applyTainted = sig.applyTainted;
    return unwrapped;
  }
  return sig;
};

const isOperatorValue = (node: TypeAST.AST): boolean =>
  node.type === "Operator" ||
  node.type === "Flip" ||
  node.type === "Pipe" ||
  node.type === "Pipe2";

const isApplyVariantNode = (node: TypeAST.AST): boolean =>
  node.type === "Curry" &&
  !node.varName &&
  isOperatorValue(node.base) &&
  (node.args[0] ? isOperatorValue(node.args[0]) : false);

const collectDynamicParams = (
  node: TypeAST.AST,
  collected: TypeAST.Dynamic[] = [],
  seen: Set<TypeAST.AST> = new Set()
): TypeAST.Dynamic[] => {
  if (seen.has(node)) return collected;
  seen.add(node);
  switch (node.type) {
    case "Dynamic":
      collected.push(node);
      return collected;
    case "Static":
    case "Materialize":
      return collected;
    case "Proxy":
      if (node.value !== undefined) {
        collectDynamicParams(node.value, collected, seen);
      }
      return collected;
    case "Curry":
      collectDynamicParams(node.base, collected, seen);
      for (const arg of node.args) collectDynamicParams(arg, collected, seen);
      return collected;
    case "Pipe":
      collectDynamicParams(node.op1, collected, seen);
      collectDynamicParams(node.op2, collected, seen);
      return collected;
    case "Pipe2":
      collectDynamicParams(node.op1, collected, seen);
      collectDynamicParams(node.op2, collected, seen);
      collectDynamicParams(node.op3, collected, seen);
      return collected;
    case "Flip":
      collectDynamicParams(node.arg, collected, seen);
      return collected;
    case "List":
      for (const entry of node.value) {
        collectDynamicParams(entry, collected, seen);
      }
      return collected;
    case "Reader":
      if (node.value.simulatedOutput) {
        collectDynamicParams(node.value.simulatedOutput, collected, seen);
      }
      return collected;
    case "Display":
    case "Card":
      collectDynamicParams(node.value, collected, seen);
      return collected;
    case "NetworkCards":
      for (const definition of node.definitions) {
        collectDynamicParams(definition.node, collected, seen);
      }
      return collected;
    default:
      return collected;
  }
};

const instantiateSignature = (sig: ParsedSignature): ParsedSignature => {
  const copy = new ParsedSignature(sig.getAst(), true);
  copy.applyTainted = sig.applyTainted;
  copy.errorInfo = sig.errorInfo;
  return copy;
};

const rawSignatureForParamType = (
  raw: string | undefined
): TypeRawSignatureAST.RawSignatureNode => {
  const text = raw?.trim();
  if (!text) return { type: "Any", typeID: ParsedSignature.getNewTypeID() };

  let depth = 0;
  for (let i = 0; i < text.length - 1; i++) {
    const char = text[i];
    if (char === "<") depth++;
    else if (char === ">" && depth > 0) depth--;
    if (depth === 0 && char === "-" && text[i + 1] === ">") {
      return {
        type: "Function",
        from: rawSignatureForParamType(text.slice(0, i)),
        to: rawSignatureForParamType(text.slice(i + 2)),
      };
    }
    if (depth === 0 && char === "→") {
      return {
        type: "Function",
        from: rawSignatureForParamType(text.slice(0, i)),
        to: rawSignatureForParamType(text.slice(i + 1)),
      };
    }
  }

  const generic = text.match(/^([A-Za-z0-9_.]+)\s*<([\s\S]*)>$/);
  if (generic) {
    const name = generic[1]!.toLowerCase();
    const inner = generic[2]!;
    if (name === "list") {
      return {
        type: "List",
        listType: rawSignatureForParamType(inner) as
          | TypeRawSignatureAST.RawSignatureDefiniteValue
          | TypeRawSignatureAST.RawSignatureAny,
      };
    }
    if (name === "operator") {
      const fn = rawSignatureForParamType(inner);
      return {
        type: "Operator",
        obscured:
          fn.type === "Function"
            ? fn
            : {
                type: "Function",
                from: { type: "Any", typeID: ParsedSignature.getNewTypeID() },
                to: fn,
              },
      };
    }
  }

  const lower = text.toLowerCase();
  if (lower === "any") {
    return { type: "Any", typeID: ParsedSignature.getNewTypeID() };
  }
  if (lower === "list") {
    return {
      type: "List",
      listType: { type: "Any", typeID: ParsedSignature.getNewTypeID() },
    };
  }
  if (lower === "operator") {
    return {
      type: "Operator",
      obscured: {
        type: "Function",
        from: { type: "Any", typeID: ParsedSignature.getNewTypeID() },
        to: { type: "Any", typeID: ParsedSignature.getNewTypeID() },
      },
    };
  }
  return {
    type: text as TypeRawSignatureAST.RawSignatureDefiniteValue["type"],
  } as TypeRawSignatureAST.RawSignatureNode;
};

type ParamBinderFrame = (ParsedSignature | undefined)[];

const isOpaqueFunctionBase = (node: TypeAST.AST): boolean => {
  if (node.type === "Variable" && node.opaque === true) return true;
  if (node.type === "Curry") return isOpaqueFunctionBase(node.base);
  return false;
};

const signatureInputCount = (signature: ParsedSignature): number => {
  let count = 0;
  let raw = signature.getAst();
  while (raw.type === "Function") {
    count += 1;
    raw = raw.to;
  }
  return count;
};

const asPipeableSignature = (
  node: TypeAST.AST,
  signature: ParsedSignature,
  arity = 1
): ParsedSignature => {
  if (signature.getRootType() === "Function") {
    if (signatureInputCount(signature) >= arity) return signature;
  } else if (!isOpaqueFunctionBase(node)) {
    return signature;
  }
  let raw: TypeRawSignatureAST.RawSignatureNode = {
    type: "Any",
    typeID: ParsedSignature.getNewTypeID(),
  };
  for (let i = 0; i < arity; i++) {
    raw = {
      type: "Function",
      from: { type: "Any", typeID: ParsedSignature.getNewTypeID() },
      to: raw,
    };
  }
  return new ParsedSignature(raw, false);
};

const computeSignature = (
  node: TypeAST.AST,
  scope?: Map<TypeAST.AST, ParsedSignature>,
  resolve = false,
  binders: ParamBinderFrame[] = []
): ParsedSignature => {
  if (scope && scope.has(node)) return instantiateSignature(scope.get(node)!);

  let signature: ParsedSignature;
  switch (node.type) {
    case "Integer":
    case "Long":
    case "Double":
    case "String":
    case "Boolean":
    case "Null":
    case "NBT":
    case "Block":
    case "Item":
    case "Fluid":
    case "Entity":
    case "Ingredients":
    case "Recipe": {
      signature = new ParsedSignature({ type: node.type }, false);
      break;
    }
    case "List": {
      if (node.value.length === 0) {
        signature = new ParsedSignature(
          {
            type: "List",
            listType: { type: "Any", typeID: ParsedSignature.getNewTypeID() },
          },
          false
        );
        break;
      }

      const elementSignatures = node.value.map((entry) =>
        computeSignature(entry, scope, resolve, binders).getAst()
      );
      const first = elementSignatures[0]!;
      const allSame = elementSignatures.every(
        (entry) => JSON.stringify(entry) === JSON.stringify(first)
      );
      const elementSignature = allSame
        ? first
        : elementSignatures.every((entry) =>
              ["Integer", "Long", "Double", "Number"].includes(entry.type)
            )
          ? ({ type: "Number" } as TypeRawSignatureAST.RawSignatureNode)
          : ({
              type: "Any",
              typeID: ParsedSignature.getNewTypeID(),
            } as TypeRawSignatureAST.RawSignatureNode);
      signature = new ParsedSignature(
        {
          type: "List",
          listType: elementSignature,
        },
        false
      );
      break;
    }
    case "Delay": {
      const elementSignature = computeSignature(
        node.value,
        scope,
        resolve,
        binders
      ).getAst();
      signature = new ParsedSignature(
        {
          type: "List",
          listType: elementSignature,
        },
        false
      );
      break;
    }
    case "Operator": {
      const internalKey = operatorRegistry.operatorByNickname(node.opName);
      if (!internalKey)
        throw new Error(
          localize("message.error.expanded.unknown-operator-s", node.opName)
        );
      const opClass = operatorRegistry[internalKey];
      const op = new opClass();
      signature = wrapInOperator(op.getSignatureNode(), resolve);
      signature.applyTainted = isApplyVariantNode(node);
      break;
    }
    case "Curry": {
      let currentSig = computeSignature(node.base, scope, resolve, binders);
      for (const arg of node.args) {
        currentSig = unwrapOperator(currentSig)
          .apply(computeSignature(arg, scope, resolve, binders))
          .rewrite();
      }
      signature =
        currentSig.getRootType() === "Function"
          ? wrapInOperator(currentSig, resolve)
          : currentSig;
      signature.applyTainted =
        isOperatorValue(node.base) &&
        (node.args[0] ? isOperatorValue(node.args[0]) : false);
      break;
    }
    case "Pipe": {
      const sig1 = asPipeableSignature(
        node.op1,
        unwrapOperator(computeSignature(node.op1, scope, resolve, binders))
      );
      const sig2 = asPipeableSignature(
        node.op2,
        unwrapOperator(computeSignature(node.op2, scope, resolve, binders))
      );
      signature = wrapInOperator(sig1.pipe(sig2).rewrite(), resolve);
      // Piping INTO an apply-variant curry keeps the distinction relevant.
      signature.applyTainted = isApplyVariantNode(node.op2);
      break;
    }
    case "Pipe2": {
      const sig1 = asPipeableSignature(
        node.op1,
        unwrapOperator(computeSignature(node.op1, scope, resolve, binders)),
        1
      );
      const sig2 = asPipeableSignature(
        node.op2,
        unwrapOperator(computeSignature(node.op2, scope, resolve, binders)),
        1
      );
      const sig3 = asPipeableSignature(
        node.op3,
        unwrapOperator(computeSignature(node.op3, scope, resolve, binders)),
        2
      );
      signature = wrapInOperator(sig1.pipe2(sig2, sig3).rewrite(), resolve);
      signature.applyTainted = isApplyVariantNode(node.op3);
      break;
    }
    case "Flip": {
      const innerSignature = asPipeableSignature(
        node.arg,
        unwrapOperator(computeSignature(node.arg, scope, resolve, binders)),
        2
      );
      signature = wrapInOperator(innerSignature.flip().rewrite(), resolve);
      signature.applyTainted = isApplyVariantNode(node.arg);
      break;
    }
    case "Reader": {
      const readerClass = getReaderClassByTypeName(node.value.reader);
      const outputType =
        readerClass?.aspects[node.value.aspect]?.outputType ?? "Any";
      switch (outputType) {
        case "Any":
          signature = new ParsedSignature(
            { type: "Any", typeID: ParsedSignature.getNewTypeID() },
            false
          );
          break;
        case "List":
          signature = new ParsedSignature(
            {
              type: "List",
              listType: {
                type: "Any",
                typeID: ParsedSignature.getNewTypeID(),
              },
            },
            false
          );
          break;
        case "Operator":
          signature = new ParsedSignature(
            {
              type: "Operator",
              obscured: {
                type: "Function",
                from: {
                  type: "Any",
                  typeID: ParsedSignature.getNewTypeID(),
                },
                to: {
                  type: "Any",
                  typeID: ParsedSignature.getNewTypeID(),
                },
              },
            },
            false
          );
          break;
        default:
          signature = new ParsedSignature(
            {
              type: outputType as Exclude<
                TypeRawSignatureAST.RawSignatureDefiniteValue["type"],
                "List" | "Operator" | "Function"
              >,
            },
            false
          );
          break;
      }
      break;
    }
    case "Variable": {
      signature = node.valueType
        ? new ParsedSignature(rawSignatureForParamType(node.valueType), false)
        : new ParsedSignature(
            { type: "Any", typeID: ParsedSignature.getNewTypeID() },
            false
          );
      break;
    }
    case "Param": {
      const depth = node.binderDepth ?? 0;
      const bound = binders[binders.length - 1 - depth]?.[node.index];
      signature = bound
        ? new ParsedSignature(bound.getAst(), false)
        : new ParsedSignature(
            { type: "Any", typeID: ParsedSignature.getNewTypeID() },
            false
          );
      break;
    }
    case "Lambda": {
      const paramBinders: ParamBinderFrame = node.params.map((param) =>
        param.type === undefined
          ? new ParsedSignature(
              { type: "Any", typeID: ParsedSignature.getNewTypeID() },
              false
            )
          : undefined
      );
      let out = computeSignature(node.body, scope, resolve, [
        ...binders,
        paramBinders,
      ]).getAst();
      for (let i = node.params.length - 1; i >= 0; i--) {
        const inferred = paramBinders[i]?.rewrite();
        out = {
          type: "Function",
          from: inferred
            ? inferred.getAst()
            : rawSignatureForParamType(node.params[i]!.type),
          to: out,
        };
      }
      signature = new ParsedSignature(out, false);
      break;
    }
    case "NetworkCards": {
      const root = node.definitions[node.definitions.length - 1]?.node;
      if (!root)
        throw new Error(
          localize(
            "message.error.expanded.networkcards-must-contain-at-least-one-definition"
          )
        );
      signature = computeSignature(root, scope, resolve, binders);
      break;
    }
    case "Materialize": {
      const inner = computeSignature(node.value, scope, resolve, binders);
      const dynamics = collectDynamicParams(node.value);
      if (
        dynamics.length === 0 ||
        inner.getRootType() === "Function" ||
        inner.getRootType() === "Operator"
      ) {
        signature = inner;
        break;
      }
      let out = inner.getAst() as TypeRawSignatureAST.RawSignatureNode;
      for (let i = dynamics.length - 1; i >= 0; i--) {
        out = {
          type: "Function",
          from: computeSignature(
            dynamics[i]!.value,
            scope,
            resolve,
            binders
          ).getAst(),
          to: out,
        };
      }
      signature = new ParsedSignature(out, false);
      break;
    }
    case "Dynamic":
    case "Static":
    case "Display":
    case "Card": {
      signature = computeSignature(node.value, scope, resolve, binders);
      break;
    }
    case "Proxy": {
      signature =
        node.value === undefined
          ? new ParsedSignature(
              { type: "Any", typeID: ParsedSignature.getNewTypeID() },
              false
            )
          : computeSignature(node.value, scope, resolve, binders);
      break;
    }
    case "VarStore":
    case "DisplayPanel":
    case "Writer":
    case "Exporter":
    case "Importer": {
      const cards = getSourceCards(node);
      if (cards.length !== 1) {
        throw new Error(
          localize(
            "message.error.expanded.a-s-is-not-a-value-it-holds-s-cards",
            node.type,
            cards.length
          )
        );
      }
      signature = computeSignature(cards[0]!, scope, resolve, binders);
      break;
    }
  }

  if (scope) scope.set(node, signature);
  return signature;
};

const collectVariables = (
  node: TypeAST.AST,
  collected: Set<TypeAST.AST>,
  seen: Set<TypeAST.AST>,
  inLambda = false
) => {
  if (seen.has(node)) return;
  seen.add(node);
  const collect = (child: TypeAST.AST) =>
    collectVariables(child, collected, seen, inLambda);

  switch (node.type) {
    case "Curry":
      collect(node.base);
      for (const arg of node.args) collect(arg);
      break;
    case "Pipe":
      collect(node.op1);
      collect(node.op2);
      break;
    case "Pipe2":
      collect(node.op1);
      collect(node.op2);
      collect(node.op3);
      break;
    case "Flip":
      collect(node.arg);
      break;
    case "List":
      for (const value of node.value) collect(value);
      break;
    case "NetworkCards":
      for (const def of node.definitions) {
        collect(def.node);
      }
      break;
    case "Dynamic":
    case "Static":
    case "Materialize":
    case "Display":
    case "Card":
      collect(node.value);
      break;
    case "Proxy":
      if (node.value !== undefined) collect(node.value);
      break;
    case "Lambda":
      collectVariables(node.body, collected, seen, true);
      break;
    case "VarStore":
    case "DisplayPanel":
    case "Writer":
    case "Exporter":
    case "Importer":
      for (const card of getSourceCards(node)) {
        collect(card);
      }
      break;
  }

  if (
    node.varName &&
    node.type !== "Lambda" &&
    !(inLambda && containsParam(node))
  ) {
    collected.add(node);
  }
};

let varCounter = 0;
let lambdaCounter = 0;

export const resetExpandedVarCounter = (): void => {
  varCounter = 0;
  lambdaCounter = 0;
  unamedStrings = 0;
  constructorsSeen.item = 0;
  constructorsSeen.block = 0;
  constructorsSeen.fluid = 0;
  constructorsSeen.entity = 0;
};

const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

const getInternalName = (node: TypeAST.AST): string | undefined => {
  if (node.type === "Operator") {
    const internalKey = operatorRegistry.operatorByNickname(node.opName);
    if (internalKey) {
      return operatorRegistry[internalKey].internalName;
    }
  }
  return undefined;
};

const collapseApplyWrappers = (node: TypeAST.AST): TypeAST.AST => {
  const mapped = mapAst(node, collapseApplyWrappers);
  if (mapped.type !== "Curry" || !isApplyNode(mapped.base)) return mapped;
  const [first, ...rest] = mapped.args;
  if (!first) return mapped;
  if (rest.length === 0) return first;
  return {
    type: "Curry",
    base: first as TypeAST.Operator,
    args: rest,
    ...(mapped.varName ? { varName: mapped.varName } : {}),
  };
};

const isApplyNode = (node: TypeAST.AST): boolean => {
  const internalName = getInternalName(node);
  if (
    internalName === "integrateddynamics:operator_apply" ||
    internalName === "integrateddynamics:operator_apply_2" ||
    internalName === "integrateddynamics:operator_apply_3"
  )
    return true;
  if (node.type === "Operator") {
    const n = node.opName;
    return (
      n === "OPERATOR_APPLY" ||
      n === "OPERATOR_APPLY_2" ||
      n === "OPERATOR_APPLY_3"
    );
  }
  return false;
};

const isSelfNicknameShadow = (varName: string, node: TypeAST.AST): boolean => {
  const nicknameInternalKey = operatorRegistry.operatorByNickname(varName);
  if (!nicknameInternalKey) return false;

  if (node.type === "Lambda") {
    if (node.params.length === 0) return false;
    try {
      return isSelfNicknameShadow(varName, lowerLambda(node));
    } catch {
      return false;
    }
  }

  if (node.type !== "Operator") return false;

  return node.opName === nicknameInternalKey;
};

let unamedStrings = 0;

const constructorsSeen = {
  item: 0,
  block: 0,
  fluid: 0,
  entity: 0,
};

const camelCaseDisplayName = (name: string): string => {
  const words = name
    .replace(/'/g, "")
    .split(/[^A-Za-z0-9]+/)
    .filter((word) => word.length > 0);
  if (words.length === 0) return "";
  return words
    .map((word, index) =>
      index === 0
        ? word.charAt(0).toLowerCase() + word.slice(1)
        : word.charAt(0).toUpperCase() + word.slice(1)
    )
    .join("");
};

const getConstructorDisplayName = (
  node: TypeAST.Block | TypeAST.Item | TypeAST.Fluid | TypeAST.Entity
): string | undefined => {
  const raw = node.value;
  const id =
    typeof raw === "string"
      ? raw
      : typeof (raw as jsonObject)["id"] === "string"
        ? ((raw as jsonObject)["id"] as string)
        : undefined;
  if (id === undefined || id.length === 0) return undefined;

  const registryName = `${node.type.toLowerCase()}Registry`;
  const registry = (RegistryHub as unknown as Record<string, unknown>)[
    registryName
  ] as { items?: Record<string, new () => unknown> } | undefined;
  const Constructor = registry?.items?.[id.toLowerCase()];
  if (!Constructor) return undefined;

  try {
    const instance = new Constructor() as {
      getProperties?: () => { get?: (key: string) => unknown };
    };
    const props = instance.getProperties?.();
    for (const key of ["displayName", "itemName", "blockName"]) {
      const value = props?.get?.(key) as
        | { valueOf?: () => unknown }
        | undefined;
      const text = value?.valueOf?.();
      if (typeof text === "string" && text.trim().length > 0) return text;
    }
  } catch {
    return undefined;
  }
  return undefined;
};

const getVarName = (node: TypeAST.AST): string => {
  if (node.varName) return node.varName;

  switch (node.type) {
    case "Integer":
    case "Long":
    case "Double":
      return node.value.toString().replace(/^-/, "neg");
    case "String":
      return `string${++unamedStrings}`;
    case "Boolean":
      return node.value ? "true" : "false";
    case "Null":
      return "null";
    case "Variable":
      return node.label ?? `@${node.id}`;
    case "Param":
      return node.name ?? `p${node.index}`;
    case "Lambda":
      return `lambda${lambdaCounter++ === 0 ? "" : lambdaCounter}`;
    case "Operator": {
      const sourceName = getOperatorSourceName(node);
      if (sourceName) return sourceName;
      const formal = getOpName(node.opName);
      return formal.charAt(0).toLowerCase() + formal.slice(1);
    }
    case "Curry": {
      let base = node.base;
      let args = node.args;

      if (isApplyNode(base) && args.length >= 1) {
        return getVarName({
          type: "Curry",
          base: args[0] as TypeAST.Operator,
          args: args.slice(1),
        });
      }

      const opInternalName = getInternalName(base);

      if (
        opInternalName === "integrateddynamics:operator_apply_n" &&
        args.length >= 2
      ) {
        const fName = getVarName(args[0]!);
        const listName = getVarName(args[1]!);
        let res = `${fName}By_n${capitalize(listName)}`;
        for (let i = 2; i < args.length; i++) {
          res = `{${res}}by${capitalize(getVarName(args[i]!))}`;
        }
        return res;
      }

      const name = getVarName(base);
      if (args.length === 0) return name;

      let res: string;
      if (base.varName) {
        res = `{${base.varName}}by${capitalize(getVarName(args[0]!))}`;
      } else if (base.type === "Curry") {
        res = `{${getVarName(base)}}by${capitalize(getVarName(args[0]!))}`;
      } else {
        res = `${name}By${capitalize(getVarName(args[0]!))}`;
      }

      for (let i = 1; i < args.length; i++) {
        res = `{${res}}by${capitalize(getVarName(args[i]!))}`;
      }
      return res;
    }
    case "Pipe": {
      const fName = getVarName(node.op1);
      const gName = getVarName(node.op2);
      return `${gName}With${capitalize(fName)}`;
    }
    case "Pipe2": {
      const fName = getVarName(node.op1);
      const gName = getVarName(node.op2);
      const hName = getVarName(node.op3);
      return `${hName}With${capitalize(fName)}And${capitalize(gName)}`;
    }
    case "Flip":
      return `flip${capitalize(getVarName(node.arg))}`;
    case "List":
      return "list";
    case "Block":
    case "Item":
    case "Fluid":
    case "Entity": {
      const kind = node.type.toLowerCase() as keyof typeof constructorsSeen;
      const display = getConstructorDisplayName(node);
      const camel = display === undefined ? "" : camelCaseDisplayName(display);
      if (camel.length > 0) return camel;
      return `${kind}${constructorsSeen[kind]++}`;
    }
    case "Materialize":
      return `Materialized{${getVarName(node.value)}}`;
    case "Proxy":
      return node.value === undefined
        ? "Proxy"
        : `Proxy{${getVarName(node.value)}}`;
    case "Delay":
      return `Delayed{${getVarName(node.value)}}`;
    case "Dynamic":
      return `Dynamic{${getVarName(node.value)}}`;
    case "Static":
      return `Static{${getVarName(node.value)}}`;
    case "Display":
    case "Card":
      return getVarName(node.value);
    case "Reader": {
      const readerClass = getReaderClassByTypeName(node.value.reader);
      const shortName = readerClass?.shortName ?? "reader";
      const displayName = readerClass
        ? getAspectStrings(readerClass.shortName, node.value.aspect).displayName
        : undefined;
      let readable = displayName ?? "";
      if (
        readable &&
        readable.toLowerCase().startsWith(shortName.toLowerCase())
      ) {
        readable = readable.slice(shortName.length);
      }
      if (!readable) {
        readable = node.value.aspect
          .toLowerCase()
          .split("_")
          .map(capitalize)
          .join("");
      }
      return `${shortName}${capitalize(readable)}`;
    }
  }

  return `v${++varCounter}`;
};

const isLiteralVarName = (name: string): boolean =>
  /^-?\d+(\.\d+)?$/.test(name) ||
  name === "true" ||
  name === "false" ||
  name === "null";

const containsParam = (node: TypeAST.AST): boolean => {
  let found = false;
  visitAst(node, (current) => {
    if (current.type === "Param") found = true;
  });
  return found;
};

const stripHoistedNamesAroundParams = (node: TypeAST.AST): TypeAST.AST => {
  if (!containsParam(node)) return node;
  const stripped = { ...node } as TypeAST.AST & { varName?: string };
  delete stripped.varName;
  return mapAst(stripped, (child) => stripHoistedNamesAroundParams(child));
};

const decomposeAST = (node: TypeAST.AST, canHoist = true): TypeAST.AST => {
  if (node.type === "Lambda") {
    return {
      ...node,
      body: stripHoistedNamesAroundParams(decomposeAST(node.body, canHoist)),
    };
  }
  if (node.type === "Curry") {
    const flattened = flattenAnonymousBaseOperatorApplication(node);

    if (flattened?.fullyApplied) {
      const result = {
        ...node,
        base: flattened.operator,
        args: flattened.args.map((arg) => decomposeAST(arg, canHoist)),
      };

      if (canHoist && !result.varName) result.varName = getVarName(result);
      return result;
    }

    const args = node.args.map((arg) => decomposeAST(arg, canHoist));
    const base = decomposeAST(node.base, canHoist) as TypeAST.Operator;

    if (base.type === "Operator" && args.length === 0) {
      return base;
    }

    if (canHoist && !base.varName && base.type !== "Operator") {
      base.varName = getVarName(base);
    }

    const opInternalName = getInternalName(base);
    const isApplyN = opInternalName === "integrateddynamics:operator_apply_n";

    let current: TypeAST.Operator = base;
    let i = 0;
    while (i < args.length) {
      let take = 1;
      if (isApplyN && i === 0 && args.length >= 2) {
        take = 2;
      }
      const chunk = args.slice(i, i + take);
      const isLast = i + take === args.length;

      const chunkNode: TypeAST.Curried = {
        type: "Curry",
        base: current,
        args: chunk,
      };

      const newNode: TypeAST.Curried = {
        ...chunkNode,
        ...(canHoist
          ? {
              varName: isLast
                ? node.varName || getVarName(chunkNode)
                : getVarName(chunkNode),
            }
          : {}),
      };
      current = newNode;
      i += take;
    }
    return current;
  }
  if (node.type === "Pipe") {
    const result = {
      ...node,
      op1: decomposeAST(node.op1, canHoist) as TypeAST.Operator,
      op2: decomposeAST(node.op2, canHoist) as TypeAST.Operator,
    };

    if (canHoist && !result.varName) result.varName = getVarName(result);
    return result;
  }
  if (node.type === "Pipe2") {
    const result = {
      ...node,
      op1: decomposeAST(node.op1, canHoist) as TypeAST.Operator,
      op2: decomposeAST(node.op2, canHoist) as TypeAST.Operator,
      op3: decomposeAST(node.op3, canHoist) as TypeAST.Operator,
    };
    if (canHoist && !result.varName) result.varName = getVarName(result);
    return result;
  }
  if (node.type === "Flip") {
    const result = {
      ...node,
      arg: decomposeAST(node.arg, canHoist) as TypeAST.Operator,
    };
    if (canHoist && !result.varName) result.varName = getVarName(result);
    return result;
  }
  if (node.type === "Proxy") {
    if (node.value === undefined) return node;
    const result = {
      ...node,
      value: decomposeAST(node.value, canHoist),
    };
    if (canHoist && !result.varName) result.varName = getVarName(result);
    return result;
  }
  if (
    node.type === "Materialize" ||
    node.type === "Dynamic" ||
    node.type === "Static" ||
    node.type === "Display" ||
    node.type === "Card"
  ) {
    const result = {
      ...node,
      value: decomposeAST(node.value, canHoist),
    };
    if (canHoist && !result.varName) result.varName = getVarName(result);
    return result;
  }
  if (isSourceNode(node)) {
    const result = withSourceCards(
      node,
      getSourceCards(node).map((card) => decomposeAST(card, canHoist))
    );
    if (canHoist && !result.varName) result.varName = getVarName(result);
    return result;
  }
  return node;
};

const decomposeASTRoot = (node: TypeAST.AST): TypeAST.AST => {
  if (node.type === "Lambda") {
    return {
      ...node,
      body: stripHoistedNamesAroundParams(decomposeAST(node.body, true)),
      varName: node.varName ?? getVarName(node),
    };
  }
  return decomposeAST(node);
};

export const getExpandedVarName = (node: TypeAST.AST): string => {
  return getVarName(node);
};

export const decomposeASTForExpanded = (node: TypeAST.AST): TypeAST.AST => {
  resetExpandedVarCounter();
  return decomposeASTRoot(structuredClone(node));
};

export const ASTToExpanded = (
  ast: TypeAST.AST,
  style: "CodeLine" | "Condensed" = "Condensed"
): string =>
  ASTToExpandedWithSignatureOptions(ast, style, null, false, undefined, {
    expandedRefForm: "varId",
  });

export interface ExpandedDisplayOptions {
  signatureLayout?: "own-line" | "inline";
  inlinePlacement?: "after" | "before";
  expandedRefForm?: "varId" | "name";
  resolve?: boolean;
  variableWrapper?: boolean;
  lambdaParamSugar?: boolean;
  lambdaExpansionSteps?: boolean;
  comments?: boolean;
  joinStatements?: ";" | "\n";
  refStyle?: "varId" | "refs";
}

const defComments = (ast: TypeAST.AST): Map<string, string[]> | null => {
  if (ast.type !== "NetworkCards") return null;
  const map = new Map<string, string[]>();
  for (const def of ast.definitions) {
    if (def.comment && def.comment.length > 0 && def.name) {
      map.set(def.name, def.comment);
    }
  }
  return map.size > 0 ? map : null;
};

const argumentComments = (
  node: TypeAST.AST
): { index: number; comment: string }[] => {
  if (node.type !== "Curry") return [];
  const out: { index: number; comment: string }[] = [];
  node.args.forEach((arg, position) => {
    for (const comment of getNodeComment(arg) ?? []) {
      out.push({ index: position + 1, comment });
    }
  });
  return out;
};

const renderLambdaParamSugar = (
  node: TypeAST.AST,
  baseName: string
): string | null => {
  const flattened = flattenAnonymousBaseOperatorApplication(node);
  if (!flattened || flattened.fullyApplied) return null;
  if (flattened.operator.type !== "Operator") return null;
  const arity = getArity(flattened.operator);
  const holes = arity - flattened.args.length;
  if (holes !== 1) return null;
  const param = "x";
  const bodyAst: TypeAST.AST = {
    type: "Curry",
    base: flattened.operator,
    args: [{ type: "Param", index: 0, name: param }, ...flattened.args],
  };
  const lambdaText = ASTToCondensed(
    { type: "Lambda", params: [{ name: param }], body: bodyAst },
    false,
    0,
    false
  );
  const prefix = `${param} => `;
  const body = lambdaText.startsWith(prefix)
    ? lambdaText.slice(prefix.length)
    : lambdaText;
  return `${baseName} ${param} = ${body}`;
};

const renderExpansionSteps = (
  node: TypeAST.AST,
  nameDisplay: string,
  displayOpts: ExpandedDisplayOptions,
  style: "CodeLine" | "Condensed",
  preferSourceNames: boolean,
  formatSig: (sig: ParsedSignature) => string,
  commentLines: string[] | undefined
): string[] | null => {
  let steps: TypeAST.AST[];
  try {
    steps = lowerLambdasInAstWithSteps(node).steps;
  } catch {
    return null;
  }

  const topLevelParamIndices = (node: TypeAST.AST): number[] => {
    const indices = new Set<number>();
    visitAst(node, (child) => {
      if (child.type === "Param" && (child.binderDepth ?? 0) === 0) {
        indices.add(child.index);
      }
    });
    return [...indices].sort((a, b) => a - b);
  };

  const bindRemainingParams = (
    step: TypeAST.AST,
    params: TypeAST.Lambda["params"]
  ): TypeAST.AST => {
    const indices = topLevelParamIndices(step);
    if (indices.length === 0) return step;
    return {
      type: "Lambda",
      params: indices.map((index) => {
        const declared = params[index];
        return {
          name: declared?.name ?? `p${index}`,
          ...(declared?.type ? { type: declared.type } : {}),
        };
      }),
      body: step,
    };
  };

  const lambdaParams = node.type === "Lambda" ? node.params : [];
  const nameReferences = (displayOpts.expandedRefForm ?? "name") === "name";
  const rendered: { text: string; sig: string }[] = [];
  for (const [stepIndex, rawStep] of steps.entries()) {
    const step =
      stepIndex === 0 ? rawStep : bindRemainingParams(rawStep, lambdaParams);
    const stepVarName = step.varName;
    delete step.varName;
    let text: string;
    try {
      text =
        style === "CodeLine"
          ? ASTToCodeLine(step, true, 0, {
              joinStatements: displayOpts.joinStatements,
              refStyle: displayOpts.refStyle,
            })
          : ASTToCondensed(step, false, 0, preferSourceNames, {
              joinStatements: displayOpts.joinStatements,
              refStyle: displayOpts.refStyle,
              useNames: nameReferences,
              atNameRefs: nameReferences,
            });
    } catch {
      if (stepVarName) step.varName = stepVarName;
      return null;
    }
    if (stepVarName) step.varName = stepVarName;

    if (rendered.length > 0 && rendered[rendered.length - 1]!.text === text) {
      continue;
    }
    let sig: string;
    try {
      sig = formatSig(computeSignature(step));
    } catch {
      return null;
    }
    rendered.push({ text, sig });
  }

  if (rendered.length < 2) return null;

  const lines: string[] = commentLines ? [...commentLines] : [];
  let lastSig: string | null = null;
  for (const { text, sig } of rendered) {
    if (displayOpts.signatureLayout === "inline") {
      lines.push(
        displayOpts.inlinePlacement === "before"
          ? `${nameDisplay} :: ${sig} = ${text}`
          : `${nameDisplay} = ${text} :: ${sig}`
      );
    } else {
      if (lastSig === null || lastSig !== sig) {
        lines.push(`${nameDisplay} :: ${sig}`);
      }
      lines.push(`${nameDisplay} = ${text}`);
    }
    lastSig = sig;
  }
  return lines;
};

export const ASTToExpandedWithSignatureOptions = (
  ast: TypeAST.AST,
  style: "CodeLine" | "Condensed" = "Condensed",
  sigOpts: ExpandedSignatureOptions | null,
  preferSourceNames = false,
  sigOverrides?: ReadonlyMap<string, ExpandedSignatureOptions>,
  displayOpts: ExpandedDisplayOptions = {}
): string => {
  resetExpandedVarCounter();

  const root = isSourceNode(ast) ? sourceToNetworkCards(ast) : ast;
  const roots: TypeAST.AST[] =
    root.type === "NetworkCards" ? root.definitions.map((d) => d.node) : [root];
  const comments = displayOpts.comments ? defComments(root) : null;

  const cardIdByName = new Map<string, string>();
  if (root.type === "NetworkCards") {
    const lastCardIds = getNetworkDefLastCardIds(root, 0);
    for (const definition of root.definitions) {
      if (!definition.name) continue;
      const id = lastCardIds.get(definition.node);
      if (id === undefined) continue;
      let isFunctionValue = false;
      try {
        const rootType = computeSignature(definition.node).getRootType();
        isFunctionValue = rootType === "Operator" || rootType === "Function";
      } catch {
        isFunctionValue = false;
      }
      if (isFunctionValue) continue;
      cardIdByName.set(definition.name, String(id));
    }
  }

  const initialVars = new Set<TypeAST.AST>();
  for (const root of roots) {
    collectVariables(root, initialVars, new Set());
    initialVars.add(root);
  }

  const finalVars = new Set<TypeAST.AST>();
  const finalSeen = new Set<TypeAST.AST>();

  const processAndCollect = (node: TypeAST.AST) => {
    const decomposed = decomposeASTRoot(node);
    collectVariables(decomposed, finalVars, finalSeen);
    finalVars.add(decomposed);
    finalSeen.add(decomposed);
  };

  for (const v of initialVars) {
    processAndCollect(v);
  }

  const finalVarsArray = Array.from(finalVars);
  const output: string[] = [];
  const formatter = new SignatureFormatter();
  const signatureCache = new Map<TypeAST.AST, ParsedSignature>();

  for (let i = 0; i < finalVarsArray.length; i++) {
    const v = finalVarsArray[i]!;
    const hadVarName = Boolean(v.varName);
    const name = v.varName || getVarName(v);
    const displayName = formatVarName(name);
    if (
      v.varName &&
      output.some((line) => line.startsWith(`${displayName} = `))
    ) {
      continue;
    }
    if (displayOpts.lambdaExpansionSteps && astContainsLambda(v)) {
      const chainNameDisplay =
        displayOpts.variableWrapper || isReservedName(name)
          ? `Variable("${name.replace(/"/g, '\\"')}")`
          : v.varName
            ? formatDefinitionName(name)
            : displayName;
      const chain = renderExpansionSteps(
        v,
        chainNameDisplay,
        displayOpts,
        style,
        preferSourceNames,
        (sig) =>
          sigOpts ? formatter.formatDepth(sig, sigOpts) : formatter.format(sig),
        displayOpts.comments && v.varName ? comments?.get(v.varName) : undefined
      );
      if (chain !== null) {
        output.push(...chain);
        if (i < finalVarsArray.length - 1) output.push("");
        continue;
      }
    }

    const overrideOpts = v.varName ? sigOverrides?.get(v.varName) : undefined;
    const effOpts = overrideOpts ?? sigOpts;
    const effResolveAnys = Boolean(
      overrideOpts?.resolveAnys ?? effOpts?.resolveAnys
    );
    const useResolveFace = effResolveAnys || displayOpts.resolve === true;
    const sig = useResolveFace
      ? computeSignature(v, undefined, true)
      : computeSignature(v, signatureCache);
    const sigStr = effOpts
      ? formatter.formatDepth(sig, effOpts)
      : formatter.format(sig);

    const nameReferences = (displayOpts.expandedRefForm ?? "name") === "name";
    const oldVarName = v.varName;
    delete v.varName;
    const exprStr =
      style === "CodeLine"
        ? ASTToCodeLine(v, true, 0, {
            joinStatements: displayOpts.joinStatements,
            refStyle: displayOpts.refStyle,
            varIdRefsByName: nameReferences ? undefined : cardIdByName,
          })
        : ASTToCondensed(v, false, 0, preferSourceNames, {
            joinStatements: displayOpts.joinStatements,
            refStyle: displayOpts.refStyle,
            useNames: nameReferences,
            atNameRefs: nameReferences,
            varIdRefsByName: nameReferences ? undefined : cardIdByName,
          });
    if (oldVarName) v.varName = oldVarName;

    if (!hadVarName && isLiteralVarName(name)) {
      if (!output.includes(exprStr)) output.push(exprStr);
      if (i < finalVarsArray.length - 1) output.push("");
      continue;
    }

    const nameDisplay =
      displayOpts.variableWrapper || isReservedName(name)
        ? `Variable("${name.replace(/"/g, '\\"')}")`
        : v.varName
          ? formatDefinitionName(name)
          : displayName;
    let assignment = `${nameDisplay} = ${exprStr}`;
    if (displayOpts.comments) {
      const suffix = argumentComments(v)
        .map(
          ({ index, comment }) =>
            `-- [argument ${index}] ${comment.replace(/^--\s*/, "")}`
        )
        .join(" ");
      if (suffix) assignment = `${assignment} ${suffix}`;
    }
    if (displayOpts.lambdaParamSugar) {
      const sugar = renderLambdaParamSugar(v, nameDisplay);
      if (sugar !== null) assignment = sugar;
    }
    if (output.includes(assignment)) continue;

    const commentLines =
      displayOpts.comments && v.varName ? comments?.get(v.varName) : undefined;
    if (commentLines) {
      output.push(...commentLines);
    }

    if (displayOpts.signatureLayout === "inline") {
      const inline =
        displayOpts.inlinePlacement === "before"
          ? `${nameDisplay} :: ${sigStr} = ${exprStr}`
          : `${nameDisplay} = ${exprStr} :: ${sigStr}`;
      output.push(inline);
    } else {
      output.push(`${nameDisplay} :: ${sigStr}`);
      output.push(assignment);
    }
    if (i < finalVarsArray.length - 1) {
      output.push("");
    }
  }

  return output.join("\n");
};

const computeStringRegions = (line: string): boolean[] => {
  const inside = new Array<boolean>(line.length).fill(false);
  let quote: QuoteDelimiter | null = null;
  for (let i = 0; i < line.length; i++) {
    const char = line[i]!;
    if (quote !== null) {
      inside[i] = true;
      if (quote === '"') {
        if (char === '"' && line[i - 1] !== "\\") quote = null;
      } else if (quote === "'") {
        if (char === "'" && line[i - 1] !== "\\") quote = null;
      } else if (
        char === '"' &&
        line[i + 1] === '"' &&
        line[i + 2] === '"' &&
        line[i - 1] !== "\\"
      ) {
        quote = null;
        inside[i + 1] = true;
        inside[i + 2] = true;
        i += 2;
      }
    } else if (char === '"' && line[i + 1] === '"' && line[i + 2] === '"') {
      quote = '"""';
      inside[i] = true;
      inside[i + 1] = true;
      inside[i + 2] = true;
      i += 2;
    } else if (char === '"') {
      quote = '"';
    } else if (char === "'") {
      quote = "'";
    }
  }
  return inside;
};

const findTopLevelOccurrence = (
  line: string,
  matches: (char: string, next: string | undefined) => boolean
): number => {
  const inside = computeStringRegions(line);
  let inNBT = 0;
  for (let j = 0; j < line.length; j++) {
    if (inside[j]) continue;
    const char = line[j]!;
    if (char === "{") inNBT++;
    if (char === "}") inNBT--;
    if (inNBT === 0 && matches(char, line[j + 1])) return j;
  }
  return -1;
};

const DECLARED_TYPE_NAMES = [
  "Any",
  "Integer",
  "Long",
  "Double",
  "Number",
  "String",
  "Boolean",
  "Null",
  "NBT",
  "Block",
  "Item",
  "Fluid",
  "Entity",
  "Ingredients",
  "Recipe",
  "Operator",
  "List",
] as const;

const isBareDeclaredTypeName = (text: string): boolean =>
  /^[A-Za-z0-9_.]+$/.test(text.trim());

const assertKnownDeclaredType = (text: string): void => {
  const trimmed = text.trim();
  if (!isBareDeclaredTypeName(trimmed)) return;
  if (
    !DECLARED_TYPE_NAMES.some(
      (name) => name.toLowerCase() === trimmed.toLowerCase()
    )
  ) {
    throw new Error(
      localize(
        "message.error.expanded.unknown-declared-type-s-valid-types-s",
        trimmed,
        DECLARED_TYPE_NAMES.join(", ")
      )
    );
  }
};

type DeclaredTypeNode =
  | { kind: "atom"; name: string } // whitelist type, incl. bare `Any` and `List`
  | { kind: "anyVar"; name: string } // `Any<X>` where X is a variable/type name
  | { kind: "param"; name: string; args: DeclaredTypeNode[] } // `List<…>`
  | { kind: "fn"; left: DeclaredTypeNode; right: DeclaredTypeNode };

type DeclaredTypeToken =
  | { type: "id"; value: string }
  | { type: "arrow" }
  | { type: "punctuation"; value: string }; // < > ( ) ,

const hasDeclaredTypeVariable = (node: DeclaredTypeNode): boolean => {
  if (node.kind === "anyVar") return true;
  if (node.kind === "fn") {
    return (
      hasDeclaredTypeVariable(node.left) || hasDeclaredTypeVariable(node.right)
    );
  }
  if (node.kind === "param") return node.args.some(hasDeclaredTypeVariable);
  return false;
};

const tokenizeDeclaredType = (input: string): DeclaredTypeToken[] => {
  const tokens: DeclaredTypeToken[] = [];
  let i = 0;
  while (i < input.length) {
    const char = input[i]!;
    if (/\s/.test(char)) {
      i++;
      continue;
    }
    if (/[A-Za-z0-9_.]/.test(char)) {
      let j = i;
      while (j < input.length && /[A-Za-z0-9_.]/.test(input[j]!)) j++;
      tokens.push({ type: "id", value: input.slice(i, j) });
      i = j;
      continue;
    }
    if (/\(|\)|<|>|,/.test(char)) {
      tokens.push({ type: "punctuation", value: char });
      i++;
      continue;
    }
    if (char === "→" || (char === "-" && input[i + 1] === ">")) {
      tokens.push({ type: "arrow" });
      i += char === "→" ? 1 : 2;
      continue;
    }
    throw new Error(
      localize(
        "message.error.expanded.unexpected-character-s-in-declared-type",
        char
      )
    );
  }
  return tokens;
};

const isWhitelistType = (name: string): boolean =>
  DECLARED_TYPE_NAMES.some(
    (candidate) => candidate.toLowerCase() === name.toLowerCase()
  );

const parseDeclaredType = (input: string): DeclaredTypeNode => {
  const tokens = tokenizeDeclaredType(input);
  let pos = 0;
  const peek = (): DeclaredTypeToken | undefined => tokens[pos];
  const next = (): DeclaredTypeToken | undefined => tokens[pos++];

  const parseArrow = (): DeclaredTypeNode => {
    const left = parseParam();
    if (peek()?.type === "arrow") {
      next();
      return { kind: "fn", left, right: parseArrow() };
    }
    return left;
  };

  const parseParam = (): DeclaredTypeNode => {
    const open = peek();
    if (open?.type === "punctuation" && open.value === "(") {
      next();
      const inner = parseArrow();
      const close = peek();
      if (!close || close.type !== "punctuation" || close.value !== ")") {
        throw new Error(
          localize("message.error.expanded.expected-in-declared-type")
        );
      }
      next();
      return inner;
    }
    return parseAtom();
  };

  const parseAtom = (): DeclaredTypeNode => {
    const nameToken = next();
    if (!nameToken || nameToken.type !== "id") {
      throw new Error(
        localize("message.error.expanded.expected-a-type-name-in-declared-type")
      );
    }
    const name = nameToken.value;

    if (name === "Any" || name.toUpperCase() === "ANY") {
      const lt = peek();
      if (lt?.type === "punctuation" && lt.value === "<") {
        next();
        const inner = next();
        if (!inner || inner.type !== "id") {
          throw new Error(
            localize("message.error.expanded.expected-a-type-name-inside-any")
          );
        }
        const close = peek();
        if (!close || close.type !== "punctuation" || close.value !== ">") {
          throw new Error(
            localize("message.error.expanded.expected-in-declared-type-2")
          );
        }
        next();
        return { kind: "anyVar", name: inner.value };
      }
      return { kind: "atom", name: "Any" };
    }

    if (!isWhitelistType(name)) {
      const lt = peek();
      if (lt?.type === "punctuation" && lt.value === "<") {
        throw new Error(
          localize(
            "message.error.expanded.type-s-is-not-a-declared-type-generic-types-must-be-",
            name
          )
        );
      }
      return { kind: "anyVar", name };
    }

    const lt = peek();
    if (lt?.type === "punctuation" && lt.value === "<") {
      next();
      const args: DeclaredTypeNode[] = [parseArrow()];
      while (true) {
        const comma = peek();
        if (comma?.type !== "punctuation" || comma.value !== ",") break;
        next();
        args.push(parseArrow());
      }
      const close = peek();
      if (!close || close.type !== "punctuation" || close.value !== ">") {
        throw new Error(
          localize("message.error.expanded.expected-in-declared-type-2")
        );
      }
      next();
      return { kind: "param", name, args };
    }
    return { kind: "atom", name };
  };

  const result = parseArrow();
  if (pos !== tokens.length) {
    throw new Error(
      localize(
        "message.error.expanded.unexpected-trailing-characters-in-declared-type"
      )
    );
  }
  return result;
};

const unwrapFunctionNode = (
  node: TypeRawSignatureAST.RawSignatureNode
): TypeRawSignatureAST.RawSignatureFunction | null => {
  if (node.type === "Function") return node;
  if (node.type === "Operator") return node.obscured;
  return null;
};

const NUMERIC_TYPE_NAMES = ["Integer", "Long", "Double"];

const typeNameMatches = (actual: string, declared: string): boolean => {
  const actualName = actual.toLowerCase();
  const declaredName = declared.toLowerCase();
  if (actualName === declaredName) return true;
  return (
    declaredName === "number" &&
    NUMERIC_TYPE_NAMES.some((name) => name.toLowerCase() === actualName)
  );
};

interface DeclaredMatchOptions {
  strictGenericSlots?: boolean;
  bindings?: Map<string, string>;
}

const declaredMatchesComputed = (
  declared: DeclaredTypeNode,
  sig: ParsedSignature,
  options: DeclaredMatchOptions = {}
): boolean => {
  const node = sig.getAst() as TypeRawSignatureAST.RawSignatureNode;
  const bindings = options.bindings ?? new Map<string, string>();

  if (declared.kind === "fn") {
    const fn = unwrapFunctionNode(node);
    if (!fn) return false;
    return (
      declaredMatchesComputed(
        declared.left,
        new ParsedSignature(fn.from, false),
        { ...options, bindings }
      ) &&
      declaredMatchesComputed(
        declared.right,
        new ParsedSignature(fn.to, false),
        { ...options, bindings }
      )
    );
  }

  if (declared.kind === "anyVar") {
    if (options.strictGenericSlots) return node.type === "Any";
    const bound = bindings.get(declared.name);
    if (bound === undefined) {
      bindings.set(declared.name, node.type);
      return true;
    }
    return bound.toLowerCase() === node.type.toLowerCase();
  }

  if (declared.kind === "param") {
    if (declared.name === "List") {
      return (
        node.type === "List" &&
        declaredMatchesComputed(
          declared.args[0]!,
          new ParsedSignature(node.listType, false),
          options
        )
      );
    }
    return typeNameMatches(node.type, declared.name);
  }

  if (declared.name === "Any") return true; // bare `Any` matches anything
  if (declared.name === "Operator")
    return node.type === "Operator" || node.type === "Function";
  if (declared.name === "List") return node.type === "List";
  return typeNameMatches(node.type, declared.name);
};

const assertNoNumericAtRefs = (node: TypeAST.AST): void => {
  const visit = (current: TypeAST.AST): void => {
    if (current.type === "Variable" && current.id !== undefined) {
      throw new Error(
        localize(
          "message.error.expanded.expanded-references-use-names-not-numbers-s-is-not-a",
          current.id
        )
      );
    }
    if (isSourceNode(current)) {
      for (const card of getSourceCards(current)) visit(card);
      return;
    }
    switch (current.type) {
      case "Curry":
        visit(current.base);
        for (const arg of current.args) visit(arg);
        return;
      case "Pipe":
        visit(current.op1);
        visit(current.op2);
        return;
      case "Pipe2":
        visit(current.op1);
        visit(current.op2);
        visit(current.op3);
        return;
      case "Flip":
        visit(current.arg);
        return;
      case "List":
        for (const entry of current.value) visit(entry);
        return;
      case "Lambda":
        visit(current.body);
        return;
      case "NetworkCards":
        for (const definition of current.definitions) visit(definition.node);
        return;
      case "Reader":
        if (current.value.simulatedOutput) visit(current.value.simulatedOutput);
        return;
      case "Materialize":
      case "Dynamic":
      case "Static":
      case "Display":
      case "Card":
        visit(current.value);
        return;
      case "Proxy":
        if (current.value !== undefined) visit(current.value);
        return;
      default:
        return;
    }
  };
  visit(node);
};

export interface ExpandedToASTOptions {
  allowDuplicateNames?: boolean;
  warnings?: string[];
  declarationCards?: "ignore" | "add";
  operatorShadow?: OperatorShadowMode;
}

export const ExpandedToAST = (
  expanded: string,
  startVariableId = 0,
  opts: ExpandedToASTOptions = {}
): TypeAST.AST => {
  const rawLines = expanded.split("\n");
  const processedLines: string[] = [];
  const processedLineOrigins: number[] = [];
  const warnings = opts.warnings ?? [];
  const operatorShadow = opts.operatorShadow ?? "error";
  const operatorUses = new Map<string, { count: number; firstLine: number }>();
  const shadowedOperators = new Map<string, TypeOperatorKey>();
  const lineAsts: TypeAST.AST[] = [];

  let pendingStandaloneComments: string[] = [];
  const lineComments = new Map<number, string[]>();

  const hasTopLevelAssignment = (line: string): boolean =>
    findTopLevelOccurrence(
      line,
      (char, next) => char === "=" && next !== ">"
    ) !== -1;

  const standaloneSignatures: {
    name: string;
    declared: string;
    lineNum: number;
  }[] = [];

  for (let lineIdx = 0; lineIdx < rawLines.length; lineIdx++) {
    const line = rawLines[lineIdx]!;
    const lineHasAssignment = hasTopLevelAssignment(line);
    const inside = computeStringRegions(line);
    let cleanLine = "";
    let isSig = false;
    let trailingComment: string | null = null;

    for (let i = 0; i < line.length; i++) {
      const char = line[i]!;

      if (!inside[i]) {
        if (char === "-" && line[i + 1] === "-") {
          const commentText = line.slice(i).trim();
          const trimmed = line.trim();
          if (trimmed.startsWith("--")) {
            pendingStandaloneComments.push(commentText);
          } else if (!isSig) {
            trailingComment = commentText;
          }
          break; // Ignore comment in the AST
        }
        if (char === ":" && line[i + 1] === ":") {
          if (!lineHasAssignment) {
            isSig = true;
            const declaredRaw = line.slice(i + 2);
            const commentIdx = declaredRaw.indexOf("--");
            const declared = (
              commentIdx === -1 ? declaredRaw : declaredRaw.slice(0, commentIdx)
            ).trim();
            if (declared) {
              const nameText = line.slice(0, i).trim();
              const parsedName = parseDefinitionVarName(nameText, false);
              standaloneSignatures.push({
                name: parsedName.name,
                declared,
                lineNum: lineIdx + 1,
              });
            }
            break; // Signature line dropped from the AST, but validated below
          }
          cleanLine += "::";
          i++;
          continue;
        }
      }
      cleanLine += char;
    }

    if (!isSig && cleanLine.trim()) {
      const origin = processedLines.length;
      processedLines.push(cleanLine.trim());
      processedLineOrigins.push(lineIdx);
      const correlated =
        trailingComment === null
          ? pendingStandaloneComments
          : [...pendingStandaloneComments, trailingComment];
      if (correlated.length > 0) {
        lineComments.set(origin, correlated);
      }
      pendingStandaloneComments = [];
    }
  }

  if (processedLines.length === 0 && standaloneSignatures.length === 0)
    throw new Error(localize("message.error.expanded.empty-expanded-input"));

  type ExpandedEntry = {
    name: string;
    node: TypeAST.AST;
    comment?: string[];
    origin: number;
  };

  const scope = new Map<string, TypeAST.AST>();
  const definitions: ExpandedEntry[] = [];
  const declarations: ExpandedEntry[] = [];

  for (const line of processedLines) {
    const match =
      /^\s*(?:"([^"]*)"|([A-Za-z_][A-Za-z0-9_.]*))\s*(?:::[^=]*)?=(?!=|>)/.exec(
        line
      );
    const definedName = match?.[1] ?? match?.[2];
    if (
      definedName &&
      !scope.has(definedName) &&
      !isReservedName(definedName) &&
      operatorRegistry.operatorByNickname(definedName) === undefined &&
      shadowedOperatorKey(definedName) === undefined
    ) {
      scope.set(definedName, delayPromiseNode(definedName));
    }
  }

  for (let i = 0; i < processedLines.length; i++) {
    const line = processedLines[i]!;

    let eqIdx = -1;
    const inside = computeStringRegions(line);
    let inNBT = 0;
    for (let j = 0; j < line.length; j++) {
      if (inside[j]) continue;
      if (line[j] === "{") inNBT++;
      if (line[j] === "}") inNBT--;
      if (inNBT === 0 && line[j] === "=" && line[j + 1] !== ">") {
        if (j === 0 || line[j - 1] !== "=") {
          eqIdx = j;
          break;
        }
      }
    }

    const colonIdx = findTopLevelOccurrence(
      line,
      (char, next) => char === ":" && next === ":"
    );

    let varName: string | null = null;
    let varNameQuoted = false;
    let exprStr: string;
    let declaredType: string | null = null;

    if (colonIdx !== -1 && eqIdx !== -1 && colonIdx < eqIdx) {
      const lhs = line.substring(0, colonIdx).trim();
      const rest = line.substring(colonIdx + 2).trim();
      const restEqIdx = findTopLevelOccurrence(
        rest,
        (char, next) => char === "=" && next !== ">"
      );
      if (!lhs || restEqIdx === -1) {
        throw new Error(
          localize(
            "message.error.expanded.invalid-typed-definition-on-line-s-s",
            i + 1,
            line
          )
        );
      }
      const parsedLhs = parseDefinitionVarName(lhs, false);
      if (!parsedLhs.quoted && !getNicknameRegex().test(parsedLhs.name)) {
        throw new Error(
          localize("message.error.expanded.invalid-variable-name-s", lhs)
        );
      }
      declaredType = rest.substring(0, restEqIdx).trim();
      exprStr = rest.substring(restEqIdx + 1).trim();
      varName = parsedLhs.name;
      varNameQuoted = parsedLhs.quoted;
    } else if (eqIdx !== -1) {
      const parsedVarName = parseDefinitionVarName(
        line.substring(0, eqIdx),
        true
      );
      varName = parsedVarName.name;
      varNameQuoted = parsedVarName.quoted;

      let rhs = line.substring(eqIdx + 1).trim();
      // Typed definition: `varName = expression :: Type`
      const rhsColonIdx = findTopLevelOccurrence(
        rhs,
        (char, next) => char === ":" && next === ":"
      );
      if (rhsColonIdx !== -1) {
        declaredType = rhs.substring(rhsColonIdx + 2).trim();
        rhs = rhs.substring(0, rhsColonIdx).trim();
      }

      if (!varNameQuoted && !getNicknameRegex().test(varName)) {
        throw new Error(
          localize("message.error.expanded.invalid-variable-name-s", varName)
        );
      }
      exprStr = applyLambdaParams(rhs, parsedVarName.params);
    } else {
      exprStr = line;
    }

    if (varName && exprStr.startsWith(`${varName} = `)) {
      exprStr = exprStr.substring(varName.length + 3).trim();
    }

    let lineAST: TypeAST.AST;
    try {
      lineAST = CondensedToAST(exprStr, scope, 0, true, false, {
        operatorShadow,
        warnings,
      });
    } catch (e) {
      if (!(e instanceof StructuralParseError)) {
        throw new Error(
          localize(
            "message.error.expanded.failed-to-parse-line-s-s-s",
            i + 1,
            exprStr,
            e instanceof Error ? e.message : String(e)
          )
        );
      }
      try {
        lineAST = CodeLineToAST(exprStr, scope, 0, true, false, {
          operatorShadow,
          warnings,
        });
      } catch (e2) {
        console.error(e);
        throw new Error(
          localize(
            "message.error.expanded.failed-to-parse-line-s-s-s",
            i + 1,
            exprStr,
            e2 instanceof Error ? e2.message : String(e2)
          )
        );
      }
    }

    assertNoNumericAtRefs(lineAST);

    collectOperatorSourceNames(lineAST, (sourceName) => {
      const existing = operatorUses.get(sourceName);
      if (existing) existing.count += 1;
      else operatorUses.set(sourceName, { count: 1, firstLine: i });
    });
    lineAsts[i] = lineAST;

    if (lineAST.type === "NetworkCards") {
      throw new Error(
        localize(
          "message.error.expanded.line-s-contains-semicolon-separated-statements-which",
          i + 1
        )
      );
    }

    if (declaredType) {
      assertKnownDeclaredType(declaredType);
      const declared = parseDeclaredType(declaredType);
      if (declared.kind !== "fn" && hasDeclaredTypeVariable(declared)) {
        throw new Error(
          localize(
            "message.error.expanded.line-s-named-type-variables-are-only-valid-inside-a-",
            i + 1,
            varName
          )
        );
      }
      const signature = computeSignature(lineAST);
      if (!declaredMatchesComputed(declared, signature)) {
        throw new Error(
          localize(
            "message.error.expanded.line-s-variable-s-is-declared-as-type-s-but-the-expr",
            i + 1,
            varName,
            declaredType.trim(),
            signature.getAst().type
          )
        );
      }
    }

    if (varName) {
      if (isReservedName(varName)) {
        throw new Error(reservedNameMessage(varName));
      }

      const aliasKey = shadowedOperatorKey(varName);
      if (aliasKey && !isSelfNicknameShadow(varName, lineAST)) {
        const priorUse = operatorUses.get(varName);
        if (priorUse) {
          if (!opts.allowDuplicateNames) {
            throw new Error(
              localize(
                "message.error.expanded.variable-s-is-already-used-as-an-operator-on-line-s-",
                varName,
                priorUse.firstLine + 1
              )
            );
          }
          warnings.push(
            localize(
              "message.warning.expanded.variable-s-is-already-used-as-an-operator-on-line-s-",
              varName,
              priorUse.firstLine + 1
            )
          );
          continue;
        }

        const decision = decideOperatorShadow({
          name: varName,
          key: aliasKey,
          mode: operatorShadow,
          shadowed: new Set(shadowedOperators.keys()),
        });
        if (!decision.allowed) {
          throw new Error(decision.message);
        }
        shadowedOperators.set(varName, aliasKey);
        const fallback =
          decision.fallbackAlias ??
          aliasesAfterShadowing(
            aliasKey,
            new Set([...shadowedOperators.keys(), varName])
          )[0] ??
          getOpName(aliasKey);
        warnings.push(
          localize(
            "message.warning.expanded.variable-s-shadows-the-operator-s-output-will-use-s-",
            varName,
            operatorLabel(aliasKey),
            fallback
          )
        );
      }
    }

    if (varName) {
      const existing = definitions.find((def) => def.name === varName);
      if (existing) {
        if (astContentKey(existing.node) !== astContentKey(lineAST)) {
          let isChainStep = false;
          if (astContainsLambda(existing.node) || astContainsLambda(lineAST)) {
            try {
              isChainStep =
                astContentKey(
                  collapseApplyWrappers(lowerLambdasInAst(existing.node))
                ) ===
                astContentKey(
                  collapseApplyWrappers(lowerLambdasInAst(lineAST))
                );
            } catch {
              isChainStep = false;
            }
          }
          if (isChainStep) continue;
          if (!opts.allowDuplicateNames) {
            throw new Error(
              localize(
                "message.error.expanded.variable-s-is-already-defined-redefinition-is-only-a",
                varName
              )
            );
          }
          warnings.push(
            localize(
              "message.warning.expanded.variable-s-was-defined-twice-the-first-definition-wa",
              varName
            )
          );
        }
        continue;
      }
      if (definitions.some((def) => def.node === lineAST)) {
        lineAST = structuredClone(lineAST);
      }
      lineAST.varName = varName;
      scope.set(varName, lineAST);
      definitions.push({
        name: varName,
        node: lineAST,
        comment: lineComments.get(i),
        origin: processedLineOrigins[i]!,
      });
    } else {
      declarations.push({
        name: "",
        node: lineAST,
        comment: lineComments.get(i),
        origin: processedLineOrigins[i]!,
      });
    }
  }

  validatePromises(definitions);

  for (const sig of standaloneSignatures) {
    const declared = parseDeclaredType(sig.declared);
    const def = definitions.find((d) => d.name === sig.name);
    if (!def) {
      const nicknameKey = operatorRegistry.operatorByNickname(sig.name);
      if (!nicknameKey) {
        throw new Error(
          localize(
            "message.error.expanded.signature-line-s-variable-s-is-not-defined",
            sig.lineNum,
            sig.name
          )
        );
      }
      const opNode: TypeAST.AST = setOperatorSourceName(
        { type: "Operator", opName: nicknameKey },
        sig.name
      );
      if (
        !declaredMatchesComputed(
          declared,
          computeSignature(opNode, undefined, true),
          { strictGenericSlots: true }
        )
      ) {
        throw new Error(
          localize(
            "message.error.expanded.signature-line-s-variable-s-is-declared-as-type-s-bu",
            sig.lineNum,
            sig.name,
            sig.declared
          )
        );
      }
      declarations.push({
        name: "",
        node: opNode,
        origin: sig.lineNum - 1,
      });
      continue;
    }

    const matchesKept = declaredMatchesComputed(
      declared,
      computeSignature(def.node, undefined, true),
      { strictGenericSlots: true }
    );
    if (!matchesKept) {
      const stepIndex = processedLineOrigins.findIndex(
        (origin) => origin >= sig.lineNum - 1
      );
      const stepAst = stepIndex === -1 ? undefined : lineAsts[stepIndex];
      const matchesStep =
        stepAst !== undefined &&
        declaredMatchesComputed(
          declared,
          computeSignature(stepAst, undefined, true),
          { strictGenericSlots: true }
        );
      if (!matchesStep) {
        throw new Error(
          localize(
            "message.error.expanded.signature-line-s-variable-s-is-declared-as-type-s-bu",
            sig.lineNum,
            sig.name,
            sig.declared
          )
        );
      }
    }
  }

  const entries = [
    ...definitions.map((entry) => ({ ...entry, declaration: false })),
    ...declarations.map((entry) => ({ ...entry, declaration: true })),
  ].sort((a, b) => a.origin - b.origin);

  const kept = entries;

  if (kept.length === 0)
    throw new Error(
      localize("message.error.expanded.could-not-determine-final-ast")
    );

  const names = kept.map((entry) => entry.name);
  const network = buildNetworkCards(
    normalizeSegments(
      kept.map((entry) => entry.node),
      names
    ),
    startVariableId,
    names
  );
  const commentBySegment = new Map<number, string[]>();
  kept.forEach((entry, index) => {
    if (entry.comment && entry.comment.length > 0) {
      commentBySegment.set(index, entry.comment);
    }
  });
  for (const def of network.definitions) {
    const segmentIndex = (def as { segmentIndex?: number }).segmentIndex;
    const comment =
      segmentIndex === undefined
        ? undefined
        : commentBySegment.get(segmentIndex);
    if (comment) {
      Object.defineProperty(def, "comment", {
        value: comment,
        enumerable: false,
        configurable: true,
        writable: true,
      });
    }
  }

  const countOperatorUses = (
    name: string
  ): { count: number; firstLine?: number } => {
    let count = 0;
    let firstLine: number | undefined;
    lineAsts.forEach((ast, index) => {
      if (!ast) return;
      let inLine = 0;
      collectOperatorSourceNames(ast, (sourceName) => {
        if (sourceName === name) inLine += 1;
      });
      if (inLine > 0 && firstLine === undefined) firstLine = index + 1;
      count += inLine;
    });
    return { count, firstLine };
  };

  for (const [name] of shadowedOperators) {
    const usage = countOperatorUses(name);
    if (usage.count > 0) {
      warnings.push(
        localize(
          "message.warning.expanded.variable-s-is-still-used-as-an-operator-s-time-s-s",
          name,
          usage.count,
          usage.count === 1 ? "" : "s",
          usage.firstLine !== undefined
            ? `, first on line ${usage.firstLine}`
            : ""
        )
      );
    }
  }

  clearShadowedOperatorNames(network, new Set(shadowedOperators.keys()));
  return network;
};
