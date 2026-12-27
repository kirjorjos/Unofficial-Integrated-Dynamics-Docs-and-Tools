import {
  getUploadedRegistryField,
  getUploadedRegistryTooltip,
} from "lib/registry/registryContent";
import { localizeList } from "./namedArray";
import { isNamedArrayNode } from "./resolve";
import { localizeRuntimeOptional, runtimeNode } from "./runtime";

export type RegistryKind = "item" | "block" | "fluid" | "entity";

const splitRegistryId = (id: string): [string, string] | undefined => {
  const trimmed = id.trim();

  if (trimmed === "") {
    return undefined;
  }

  const separator = trimmed.indexOf(":");
  const namespace =
    separator === -1 ? "minecraft" : trimmed.slice(0, separator);
  const path = separator === -1 ? trimmed : trimmed.slice(separator + 1);

  if (namespace === "" || path === "") {
    return undefined;
  }

  return [namespace, path];
};

export const registryStringKey = (
  kind: RegistryKind,
  id: string,
  field: string
): string | undefined => {
  const parts = splitRegistryId(id);

  if (parts === undefined) {
    return undefined;
  }

  return `registry.${kind}.${parts[0]}.${parts[1]}.${field}`;
};

export const localizeRegistryName = (
  kind: RegistryKind,
  id: string,
  fallback: string
): string => {
  const uploaded = getUploadedRegistryField(kind, id, "name");
  if (uploaded !== undefined) return uploaded;
  const key = registryStringKey(kind, id, "name");
  return key === undefined
    ? fallback
    : (localizeRuntimeOptional(key) ?? fallback);
};

export const localizeRegistryModName = (
  kind: RegistryKind,
  id: string,
  fallback: string
): string => {
  const uploaded = getUploadedRegistryField(kind, id, "modName");
  if (uploaded !== undefined) return uploaded;
  const key = registryStringKey(kind, id, "modName");
  return key === undefined
    ? fallback
    : (localizeRuntimeOptional(key) ?? fallback);
};

export const localizeRegistryTooltip = (
  kind: RegistryKind,
  id: string,
  fallback: readonly string[]
): string[] => {
  const uploaded = getUploadedRegistryTooltip(kind, id);
  if (uploaded !== undefined) return uploaded;
  const base = registryStringKey(kind, id, "tooltip");

  if (base === undefined) {
    return [...fallback];
  }

  const node = runtimeNode(base);

  if (isNamedArrayNode(node)) {
    return localizeList(node);
  }

  return fallback.map(
    (line, index) => localizeRuntimeOptional(`${base}.${index}`) ?? line
  );
};
