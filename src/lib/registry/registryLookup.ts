import { gameData } from "lib/IntegratedDynamicsClasses/registries/registry";

let blockItemMap: Map<string, string> | null = null;

const loadBlockItemMap = (): Map<string, string> => {
  if (blockItemMap) return blockItemMap;
  const map = new Map<string, string>();
  const blocks = gameData.blocks as unknown as Record<
    string,
    Record<string, Record<string, unknown>>
  >;
  for (const [namespace, byPath] of Object.entries(blocks)) {
    for (const [path, block] of Object.entries(byPath)) {
      const item = block["item"];
      if (
        typeof item === "string" &&
        item !== "" &&
        !item.endsWith(":air") &&
        !item.endsWith(":empty")
      ) {
        map.set(`${namespace}:${path}`, item);
      }
    }
  }
  blockItemMap = map;
  return map;
};

export const resolveBlockItemId = (blockId: string): string => {
  const normalized = blockId.trim().toLowerCase();
  return loadBlockItemMap().get(normalized) ?? normalized;
};
