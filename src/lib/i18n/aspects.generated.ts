import audio from "./lang/en_US/aspects/audio.json";
import block from "./lang/en_US/aspects/block.json";
import entity from "./lang/en_US/aspects/entity.json";
import extradimensional from "./lang/en_US/aspects/extradimensional.json";
import fluid from "./lang/en_US/aspects/fluid.json";
import inventory from "./lang/en_US/aspects/inventory.json";
import machine from "./lang/en_US/aspects/machine.json";
import network from "./lang/en_US/aspects/network.json";
import redstone from "./lang/en_US/aspects/redstone.json";
import world from "./lang/en_US/aspects/world.json";

export const ASPECT_STRINGS = {
  audio: audio.aspect.audio,
  block: block.aspect.block,
  entity: entity.aspect.entity,
  extradimensional: extradimensional.aspect.extradimensional,
  fluid: fluid.aspect.fluid,
  inventory: inventory.aspect.inventory,
  machine: machine.aspect.machine,
  network: network.aspect.network,
  redstone: redstone.aspect.redstone,
  world: world.aspect.world,
} as const;
