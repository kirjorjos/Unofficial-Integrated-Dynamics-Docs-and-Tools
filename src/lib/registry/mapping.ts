import type {
  FluidMappingEntry,
  ItemMappingEntry,
  RegistryMapping,
} from "./types";

export const MAPPING_SCHEMA_VERSION = 2;
export const TINT_RE = /^#[0-9A-Fa-f]{6}$/;

export class RegistryMappingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "RegistryMappingError";
  }
}

export const isSafeMemberPath = (path: string): boolean => {
  if (typeof path !== "string" || path === "") return false;
  if (path.startsWith("/") || path.includes("\\") || path.includes("\0")) {
    return false;
  }
  if (/^[A-Za-z]:/.test(path)) return false;
  const segments = path.split("/");
  return segments.every(
    (segment) => segment !== "" && segment !== "." && segment !== ".."
  );
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const parseTextures = (value: unknown, label: string): string[] => {
  if (!Array.isArray(value)) {
    throw new RegistryMappingError(`${label}.textures must be an array`);
  }
  const seen = new Set<string>();
  const textures: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || !isSafeMemberPath(entry)) {
      throw new RegistryMappingError(
        `${label}.textures contains an invalid path: ${String(entry)}`
      );
    }
    if (!seen.has(entry)) {
      seen.add(entry);
      textures.push(entry);
    }
  }
  return textures;
};

export const validateMapping = (input: unknown): RegistryMapping => {
  if (!isPlainObject(input)) {
    throw new RegistryMappingError("mapping.json must be a JSON object");
  }
  if (input["schemaVersion"] !== MAPPING_SCHEMA_VERSION) {
    throw new RegistryMappingError(
      `mapping.json schemaVersion must be ${MAPPING_SCHEMA_VERSION}, got ${JSON.stringify(
        input["schemaVersion"]
      )}`
    );
  }
  const rawItems = input["items"];
  const rawFluids = input["fluids"];
  if (!isPlainObject(rawItems)) {
    throw new RegistryMappingError("mapping.json items must be an object");
  }
  if (!isPlainObject(rawFluids)) {
    throw new RegistryMappingError("mapping.json fluids must be an object");
  }

  const items: Record<string, ItemMappingEntry> = Object.create(null);
  for (const [id, raw] of Object.entries(rawItems)) {
    if (!isPlainObject(raw)) {
      throw new RegistryMappingError(`mapping items.${id} must be an object`);
    }
    const icon = raw["icon"];
    if (icon !== undefined && icon !== null) {
      if (typeof icon !== "string" || !isSafeMemberPath(icon)) {
        throw new RegistryMappingError(
          `mapping items.${id}.icon is not a safe zip path`
        );
      }
    }
    const entry: ItemMappingEntry = {
      textures: parseTextures(raw["textures"], `mapping items.${id}`),
    };
    if (typeof icon === "string") entry.icon = icon;
    items[id] = entry;
  }

  const fluids: Record<string, FluidMappingEntry> = Object.create(null);
  for (const [id, raw] of Object.entries(rawFluids)) {
    if (!isPlainObject(raw)) {
      throw new RegistryMappingError(`mapping fluids.${id} must be an object`);
    }
    const tint = raw["tint"];
    if (tint !== undefined && tint !== null) {
      if (typeof tint !== "string" || !TINT_RE.test(tint)) {
        throw new RegistryMappingError(
          `mapping fluids.${id}.tint must be #RRGGBB`
        );
      }
    }
    const entry: FluidMappingEntry = {
      textures: parseTextures(raw["textures"], `mapping fluids.${id}`),
    };
    if (typeof tint === "string") entry.tint = tint;
    fluids[id] = entry;
  }

  return { schemaVersion: MAPPING_SCHEMA_VERSION, items, fluids };
};

export const referencedMappingPaths = (mapping: RegistryMapping): string[] => {
  const paths = new Set<string>();
  for (const entry of Object.values(mapping.items)) {
    if (entry.icon) paths.add(entry.icon);
    for (const texture of entry.textures) paths.add(texture);
  }
  for (const entry of Object.values(mapping.fluids)) {
    for (const texture of entry.textures) paths.add(texture);
  }
  return [...paths].sort();
};
