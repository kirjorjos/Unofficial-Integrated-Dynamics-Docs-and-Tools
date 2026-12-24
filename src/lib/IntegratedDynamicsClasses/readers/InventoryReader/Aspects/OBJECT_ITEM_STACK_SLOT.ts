import { InventoryAspectBase } from "lib/IntegratedDynamicsClasses/readers/InventoryReader/InventoryAspectBase";

export class INVENTORY_OBJECT_ITEM_STACK_SLOT extends InventoryAspectBase {
  static settings = { slotid: 0 };
  static icon = "inventory/itemstack";
  static outputType = "Item";
}
