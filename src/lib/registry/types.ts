export interface ItemMappingEntry {
  icon?: string | null;
  textures: string[];
}

export interface FluidMappingEntry {
  tint?: string | null;
  textures: string[];
}

export interface RegistryMapping {
  schemaVersion: 2;
  items: Record<string, ItemMappingEntry>;
  fluids: Record<string, FluidMappingEntry>;
}

export type RegistryKind = "item" | "block" | "fluid";

export interface RegistrySourceInfo {
  kind: "builtin" | "uploaded";
  fileName?: string;
}
