import { humanizeIdentifier } from "../HelperClasses/UtilityFunctions";
import { localizeList } from "./namedArray";
import { formatTemplate, isPlainObject } from "./resolve";
import { localizeRuntimeOptional, runtimeNode } from "./runtime";

export interface OperatorStrings {
  kind: string;
  key: string;
  categoryName: string;
  basename: string;
  displayName: string;
  fullDisplayName: string;
  tooltipInfo: string | undefined;
  nicknames: string[];
  stringDisplayNames: string[];
  signatureNames: string[];
}

export interface OperatorIdentity {
  kind?: string;
  operatorName?: string;
  stringsKey?: string;
}

const OPERATOR_ROOT = "operator.integrateddynamics";

const cache = new Map<string, OperatorStrings | null>();

const cacheKey = (kind: string, key: string): string => `${kind}\u0000${key}`;

export const clearOperatorStringCache = (): void => {
  cache.clear();
};

const composeFullDisplayName = (
  basename: string,
  categoryName: string,
  displayName: string
): string => {
  if (displayName === "") {
    return "";
  }

  if (basename === "") {
    return `${categoryName} ${displayName}`.trim();
  }

  if (!basename.includes("%s")) {
    return basename;
  }

  return formatTemplate(basename, [displayName], { dev: false });
};

const operatorNodeKey = (kind: string, key: string): string =>
  `${OPERATOR_ROOT}.${kind}.${key}`;

const categoryNodeKey = (kind: string): string =>
  `${OPERATOR_ROOT}.categories.${kind}`;

export const operatorStringsKey = (identity: OperatorIdentity): string =>
  identity.stringsKey || identity.operatorName || "";

export const operatorFallbackLabel = (identity: OperatorIdentity): string =>
  humanizeIdentifier(
    (identity.operatorName || identity.stringsKey || "").replace(
      /([a-z0-9])([A-Z])/g,
      "$1_$2"
    )
  );

export function tryGetOperatorStrings(
  kind: string,
  key: string
): OperatorStrings | undefined {
  if (kind === "" || key === "") {
    return undefined;
  }

  const memoKey = cacheKey(kind, key);
  const cached = cache.get(memoKey);

  if (cached !== undefined) {
    return cached ?? undefined;
  }

  const node = runtimeNode(operatorNodeKey(kind, key));

  if (!isPlainObject(node)) {
    cache.set(memoKey, null);
    return undefined;
  }

  const name = localizeRuntimeOptional(`${categoryNodeKey(kind)}.name`);
  const basename = localizeRuntimeOptional(`${categoryNodeKey(kind)}.basename`);
  const displayName =
    localizeRuntimeOptional(`${operatorNodeKey(kind, key)}.displayName`) ?? "";
  const tooltipInfo = localizeRuntimeOptional(
    `${operatorNodeKey(kind, key)}.tooltipInfo`
  );
  const resolvedCategoryName =
    typeof name === "string" && name !== "" ? name : humanizeIdentifier(kind);
  const resolvedBasename = typeof basename === "string" ? basename : "";

  const strings: OperatorStrings = {
    kind,
    key,
    categoryName: resolvedCategoryName,
    basename: resolvedBasename,
    displayName,
    fullDisplayName: composeFullDisplayName(
      resolvedBasename,
      resolvedCategoryName,
      displayName
    ),
    tooltipInfo:
      typeof tooltipInfo === "string" && tooltipInfo !== ""
        ? tooltipInfo
        : undefined,
    nicknames: localizeList(
      runtimeNode(`${operatorNodeKey(kind, key)}.nicknames`)
    ),
    stringDisplayNames: localizeList(
      runtimeNode(`${operatorNodeKey(kind, key)}.stringDisplayNames`)
    ),
    signatureNames: localizeList(
      runtimeNode(`${operatorNodeKey(kind, key)}.signatureNames`)
    ),
  };

  cache.set(memoKey, strings);
  return strings;
}

export const getOperatorStrings = (
  kind: string,
  key: string
): OperatorStrings =>
  tryGetOperatorStrings(kind, key) ?? {
    kind,
    key,
    categoryName: humanizeIdentifier(kind),
    basename: "",
    displayName: "",
    fullDisplayName: "",
    tooltipInfo: undefined,
    nicknames: [],
    stringDisplayNames: [],
    signatureNames: [],
  };

export const tryGetOperatorStringsForClass = (
  identity: OperatorIdentity
): OperatorStrings | undefined =>
  tryGetOperatorStrings(identity.kind ?? "", operatorStringsKey(identity));

export const getOperatorStringsForClass = (
  identity: OperatorIdentity
): OperatorStrings =>
  getOperatorStrings(identity.kind ?? "", operatorStringsKey(identity));
