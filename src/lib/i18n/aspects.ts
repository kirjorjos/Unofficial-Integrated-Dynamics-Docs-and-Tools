import { localizeList } from "./namedArray";
import { isPlainObject } from "./resolve";
import { localizeRuntimeOptional, runtimeNode } from "./runtime";

export interface AspectSettingStrings {
  displayName: string;
  description?: string;
}

export interface AspectStrings {
  reader: string;
  key: string;
  displayName: string;
  fullDisplayName: string;
  tooltipInfo: string | undefined;
  nicknames: string[];
  settings: Record<string, AspectSettingStrings>;
}

export interface AspectIdentity {
  shortName?: string;
}

const cache = new Map<string, AspectStrings | null>();

const cacheKey = (reader: string, key: string): string =>
  `${reader}\u0000${key}`;

const aspectNodeKey = (reader: string, key: string): string =>
  `aspect.${reader}.${key}`;

export const clearAspectStringCache = (): void => {
  cache.clear();
};

const readSettings = (
  value: unknown,
  prefix: string
): Record<string, AspectSettingStrings> => {
  if (!isPlainObject(value)) {
    return {};
  }

  const settings: Record<string, AspectSettingStrings> = {};

  for (const key of Object.keys(value)) {
    const displayName = localizeRuntimeOptional(`${prefix}.${key}.displayName`);
    const description = localizeRuntimeOptional(`${prefix}.${key}.description`);

    settings[key] = {
      displayName:
        typeof displayName === "string" && displayName !== ""
          ? displayName
          : key,
      description:
        typeof description === "string" && description !== ""
          ? description
          : undefined,
    };
  }

  return settings;
};

export function tryGetAspectStrings(
  reader: string,
  key: string
): AspectStrings | undefined {
  if (reader === "" || key === "") {
    return undefined;
  }

  const memoKey = cacheKey(reader, key);
  const cached = cache.get(memoKey);

  if (cached !== undefined) {
    return cached ?? undefined;
  }

  const base = aspectNodeKey(reader, key);
  const node = runtimeNode(base);

  if (!isPlainObject(node)) {
    cache.set(memoKey, null);
    return undefined;
  }

  const displayName = localizeRuntimeOptional(`${base}.displayName`);
  const fullDisplayName = localizeRuntimeOptional(`${base}.fullDisplayName`);
  const tooltipInfo = localizeRuntimeOptional(`${base}.tooltipInfo`);

  const strings: AspectStrings = {
    reader,
    key,
    displayName: typeof displayName === "string" ? displayName : "",
    fullDisplayName: typeof fullDisplayName === "string" ? fullDisplayName : "",
    tooltipInfo:
      typeof tooltipInfo === "string" && tooltipInfo !== ""
        ? tooltipInfo
        : undefined,
    nicknames: localizeList(runtimeNode(`${base}.nicknames`)),
    settings: readSettings(runtimeNode(`${base}.settings`), `${base}.settings`),
  };

  cache.set(memoKey, strings);
  return strings;
}

export const getAspectStrings = (reader: string, key: string): AspectStrings =>
  tryGetAspectStrings(reader, key) ?? {
    reader,
    key,
    displayName: key,
    fullDisplayName: key,
    tooltipInfo: undefined,
    nicknames: [],
    settings: {},
  };

export const tryGetAspectStringsForClass = (
  identity: AspectIdentity,
  key: string
): AspectStrings | undefined =>
  tryGetAspectStrings(identity.shortName ?? "", key);

export const getAspectStringsForClass = (
  identity: AspectIdentity,
  key: string
): AspectStrings => getAspectStrings(identity.shortName ?? "", key);
