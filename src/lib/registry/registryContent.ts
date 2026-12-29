import { ref, shallowRef } from "vue";
import builtinMappingData from "lib/generated/registry/mapping.json";
import { AssetLeaseCache } from "./lru";
import { referencedMappingPaths, validateMapping } from "./mapping";
import { resolveBlockItemId } from "./registryLookup";
import {
  configureUploadedRecipeHandlersProvider,
  parseRecipeHandlers,
  type RecipeHandlersDocument,
} from "./recipeHandlers";
import { tintFluidTexture } from "./fluidTint";
import { ZipArchive } from "./zip";
import type {
  RegistryKind,
  RegistryMapping,
  RegistrySourceInfo,
} from "./types";
import type { RegistryKind as I18nRegistryKind } from "lib/i18n/registry";

export const MISSING_ASSET_PATH = "registry/missing.png";

const BUILTIN_MAPPING: RegistryMapping = validateMapping(builtinMappingData);

export const registrySource = ref<RegistrySourceInfo>({ kind: "builtin" });
export const registryError = ref<string | null>(null);
export const registryRevision = ref(0);
export const registryMapping = shallowRef<RegistryMapping>(BUILTIN_MAPPING);

export const registryAssetCache = new AssetLeaseCache(192);

let uploadedZip: ZipArchive | null = null;
let uploadedLocaleDoc: Record<string, unknown> | null = null;
let uploadedRecipeHandlers: RecipeHandlersDocument | null = null;
let sourceVersion = 0;

let registryBaseUrl = "/";

export const configureRegistryBaseUrl = (baseUrl: string): void => {
  registryBaseUrl = baseUrl.endsWith("/") ? baseUrl : `${baseUrl}/`;
};

export const registryPublicUrl = (path: string): string =>
  `${registryBaseUrl}registry/${path}`;
export const missingRegistryUrl = (): string =>
  `${registryBaseUrl}${MISSING_ASSET_PATH}`;

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const REGISTRY_MEMBER_RE = /^registry(?:-[A-Za-z0-9_-]+)?\.json$/;

export const selectRegistryMemberName = (
  names: readonly string[],
  locale: string
): string | null => {
  const localized = `registry-${locale}.json`;
  if (names.includes(localized)) return localized;
  if (names.includes("registry.json")) return "registry.json";
  return null;
};

interface ParsedRegistryDocument {
  document: Record<string, unknown>;
  recipeHandlers: RecipeHandlersDocument | null;
}

const parseRegistryDocument = async (
  zip: ZipArchive,
  member: string
): Promise<ParsedRegistryDocument> => {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await zip.readText(member));
  } catch (error) {
    throw new Error(
      `${member} is not valid JSON: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
  if (!isPlainObject(parsed)) {
    throw new Error(`${member} must be a JSON object`);
  }
  for (const key of ["metadata", "items", "blocks", "fluids", "entities"]) {
    if (!isPlainObject(parsed[key])) {
      throw new Error(`${member} is missing the ${key} root`);
    }
  }
  const metadata = parsed["metadata"] as Record<string, unknown>;
  const schemaVersion =
    metadata["schemaVersion"] === undefined
      ? undefined
      : String(metadata["schemaVersion"]);
  const rawRecipeHandlers = parsed["recipeHandlers"];
  if (rawRecipeHandlers === undefined) {
    if (schemaVersion === "3") {
      throw new Error(`${member} is missing the recipeHandlers root`);
    }
    return { document: parsed, recipeHandlers: null };
  }
  try {
    return {
      document: parsed,
      recipeHandlers: parseRecipeHandlers(rawRecipeHandlers),
    };
  } catch (error) {
    throw new Error(
      `${member}: invalid recipeHandlers: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
};

export const uploadRegistryZip = async (
  file: File,
  locale = "en_US"
): Promise<void> => {
  if (!file.name.toLowerCase().endsWith(".zip")) {
    throw new Error("Only RegistryExtractor .zip files are accepted");
  }
  const zip = await ZipArchive.open(file);
  if (!zip.has("mapping.json")) {
    throw new Error("zip carries no mapping.json");
  }
  let mapping: RegistryMapping;
  try {
    mapping = validateMapping(JSON.parse(await zip.readText("mapping.json")));
  } catch (error) {
    throw new Error(
      `invalid mapping.json: ${
        error instanceof Error ? error.message : String(error)
      }`
    );
  }
  const names = zip.names();
  const absent = referencedMappingPaths(mapping).filter(
    (name) => !zip.has(name)
  );
  if (absent.length > 0) {
    throw new Error(
      `mapping.json names absent zip entries: ${absent.slice(0, 3).join(", ")}`
    );
  }
  const registryMembers = names.filter((name) => REGISTRY_MEMBER_RE.test(name));
  if (registryMembers.length === 0) {
    throw new Error("zip carries no registry.json or registry-<locale>.json");
  }
  const member = selectRegistryMemberName(names, locale) ?? registryMembers[0]!;
  const parsed = await parseRegistryDocument(zip, member);

  uploadedZip = zip;
  uploadedLocaleDoc = parsed.document;
  uploadedRecipeHandlers = parsed.recipeHandlers;
  sourceVersion++;
  registryAssetCache.reset();
  registryMapping.value = mapping;
  registrySource.value = { kind: "uploaded", fileName: file.name };
  registryError.value = null;
  registryRevision.value++;
};

export const refreshUploadedRegistryLocale = async (
  locale: string
): Promise<void> => {
  if (!uploadedZip) return;
  const member = selectRegistryMemberName(uploadedZip.names(), locale);
  if (!member) return;
  try {
    const parsed = await parseRegistryDocument(uploadedZip, member);
    uploadedLocaleDoc = parsed.document;
    uploadedRecipeHandlers = parsed.recipeHandlers;
    registryRevision.value++;
  } catch (error) {
    registryError.value =
      error instanceof Error ? error.message : String(error);
  }
};

export const resetRegistryContent = (): void => {
  uploadedZip = null;
  uploadedLocaleDoc = null;
  uploadedRecipeHandlers = null;
  sourceVersion++;
  registryAssetCache.reset();
  registryMapping.value = BUILTIN_MAPPING;
  registrySource.value = { kind: "builtin" };
  registryError.value = null;
  registryRevision.value++;
};

const splitId = (id: string): [string, string] => {
  const normalized = id.trim().toLowerCase();
  const separator = normalized.indexOf(":");
  if (separator < 0) return ["minecraft", normalized];
  return [normalized.slice(0, separator), normalized.slice(separator + 1)];
};

const kebabRoot = (kind: I18nRegistryKind): string =>
  kind === "entity" ? "entities" : `${kind}s`;

const uploadedEntry = (
  kind: I18nRegistryKind,
  id: string
): Record<string, unknown> | null => {
  if (!uploadedZip || !uploadedLocaleDoc) return null;
  const [namespace, path] = splitId(id);
  const root = uploadedLocaleDoc[kebabRoot(kind)];
  if (!isPlainObject(root)) return null;
  const byNamespace = root[namespace];
  if (!isPlainObject(byNamespace)) return null;
  const entry = byNamespace[path];
  if (!isPlainObject(entry)) return null;
  if (entry["translated"] === false) return null;
  return entry;
};

export const getUploadedRegistryField = (
  kind: I18nRegistryKind,
  id: string,
  field: "name" | "modName"
): string | undefined => {
  void registryRevision.value;
  const entry = uploadedEntry(kind, id);
  const value = entry?.[field];
  return typeof value === "string" && value !== "" ? value : undefined;
};

export const getUploadedRegistryTooltip = (
  kind: I18nRegistryKind,
  id: string
): string[] | undefined => {
  void registryRevision.value;
  const entry = uploadedEntry(kind, id);
  const tooltip = entry?.["tooltip"];
  if (!Array.isArray(tooltip)) return undefined;
  const lines = tooltip.filter(
    (line): line is string => typeof line === "string"
  );
  return lines.length > 0 ? lines : undefined;
};

export const getUploadedRecipeHandlers = (): RecipeHandlersDocument | null => {
  void registryRevision.value;
  return uploadedRecipeHandlers;
};

configureUploadedRecipeHandlersProvider(getUploadedRecipeHandlers);

export interface RegistryAssetLease {
  url: string;
  tint: string | null;
  release: () => void;
}

const staticLease = (
  url: string,
  tint: string | null = null
): RegistryAssetLease => ({
  url,
  tint,
  release: () => {},
});

const asBlobPart = (bytes: Uint8Array): BlobPart =>
  bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength
  ) as ArrayBuffer;

const builtinLoadBlob = async (url: string): Promise<Blob> => {
  const response = await fetch(url);
  if (!response.ok) throw new Error(`could not load ${url}`);
  return await response.blob();
};

const pickStillTexture = (textures: readonly string[]): string | undefined =>
  textures.find((texture) => /(^|_)still\.png$/i.test(texture)) ??
  textures.find((texture) => texture.toLowerCase().includes("still")) ??
  textures[0];

const missingLease = (): RegistryAssetLease =>
  staticLease(missingRegistryUrl());

export const acquireRegistryAsset = async (
  kind: RegistryKind,
  rawId: string
): Promise<RegistryAssetLease> => {
  const mapping = registryMapping.value;
  const version = sourceVersion;
  try {
    if (kind === "fluid") {
      const id = rawId.trim().toLowerCase();
      const entry = mapping.fluids[id];
      const still = entry ? pickStillTexture(entry.textures) : undefined;
      if (!entry || !still) return missingLease();
      const tint = entry.tint ?? null;
      if (!uploadedZip && tint === null) {
        return staticLease(registryPublicUrl(still));
      }
      const key = `${version}:fluid:${id}:${still}:${tint ?? ""}`;
      const lease = await registryAssetCache.acquire(key, async () => {
        if (uploadedZip && version === sourceVersion) {
          const bytes = await uploadedZip.readBytes(still);
          const blob = new Blob([asBlobPart(bytes)], { type: "image/png" });
          return tint ? await tintFluidTexture(blob, tint) : blob;
        }
        const blob = await builtinLoadBlob(registryPublicUrl(still));
        return tint ? await tintFluidTexture(blob, tint) : blob;
      });
      if (!lease) return missingLease();
      return { url: lease.url, tint, release: lease.release };
    }

    const itemId =
      kind === "block" ? resolveBlockItemId(rawId) : rawId.trim().toLowerCase();
    const entry =
      mapping.items[itemId] ?? mapping.items[rawId.trim().toLowerCase()];
    const icon = entry?.icon;
    if (!icon) return missingLease();
    if (!uploadedZip) {
      return staticLease(registryPublicUrl(icon));
    }
    const key = `${version}:icon:${itemId}:${icon}`;
    const lease = await registryAssetCache.acquire(key, async () => {
      if (!uploadedZip || version !== sourceVersion) return null;
      const bytes = await uploadedZip.readBytes(icon);
      return new Blob([asBlobPart(bytes)], { type: "image/png" });
    });
    if (!lease) return missingLease();
    return { url: lease.url, tint: null, release: lease.release };
  } catch {
    return missingLease();
  }
};
