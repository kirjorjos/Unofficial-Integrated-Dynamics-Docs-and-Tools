import { localize } from "lib/i18n/messages";
import { Tag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/Tag";
import { iBoolean } from "lib/IntegratedDynamicsClasses/typeWrappers/iBoolean";
import { Integer } from "lib/JavaNumberClasses/Integer";
import { Double } from "lib/JavaNumberClasses/Double";
import { Long } from "lib/JavaNumberClasses/Long";
import { iString } from "lib/IntegratedDynamicsClasses/typeWrappers/iString";
import { ByteTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/ByteTag";
import { IntTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/IntTag";
import { DoubleTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/DoubleTag";
import { LongTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/LongTag";
import { StringTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/StringTag";
import { ListTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/ListTag";
import { iArrayEager } from "lib/IntegratedDynamicsClasses/typeWrappers/iArrayEager";
import { Item } from "lib/IntegratedDynamicsClasses/Item";
import { Fluid } from "lib/IntegratedDynamicsClasses/Fluid";
import { Block } from "lib/IntegratedDynamicsClasses/Block";
import { Ingredients } from "lib/IntegratedDynamicsClasses/Ingredients";
import { Recipe } from "lib/IntegratedDynamicsClasses/Recipe";
import {
  Operator,
  OperatorSerializationRegistry,
} from "lib/IntegratedDynamicsClasses/operators/Operator";
import { CompoundTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/CompoundTag";
import {
  ValueTypeListProxyFactories,
  ValueTypeListProxyMaterialized,
} from "lib/IntegratedDynamicsClasses/ValueTypeListProxy";

export class ValueHelpers {
  public static serializeRaw(value: IntegratedValue): Tag<any> {
    if (value instanceof iBoolean)
      return new ByteTag(new Integer(value.valueOf() ? 1 : 0));
    if (value instanceof Integer) return new IntTag(value);
    if (value instanceof Double) return new DoubleTag(value);
    if (value instanceof Long) return new LongTag(value);
    if (value instanceof iString) return new StringTag(value);
    if (value instanceof Item) return value.serializeNBT();
    if (value instanceof Fluid) return value.serializeNBT();
    if (value instanceof Block) {
      const data: Record<string, Tag<IntegratedValue>> = {
        Name: new StringTag(value.getUniqueName()),
      };
      const properties = value.getProperties().get("properties");
      if (properties instanceof CompoundTag) data["Properties"] = properties;
      return new CompoundTag(data);
    }
    if (value instanceof Ingredients) return value.serializeNBT();
    if (value instanceof Recipe) return value.serializeNBT();
    if (value instanceof Operator)
      return OperatorSerializationRegistry.serialize(value);
    if (value instanceof Tag) return value;
    if (value instanceof iArrayEager) {
      if (ValueTypeListProxyFactories.REGISTRY.size === 0) {
        ValueTypeListProxyFactories.load();
      }
      return ValueTypeListProxyFactories.serialize(
        new ValueTypeListProxyMaterialized(
          (value as iArrayEager<IntegratedValue>).valueOf()
        )
      );
    }
    throw new Error(
      localize(
        "message.error.values.cannot-serialize-value-of-type-s",
        value.constructor.name
      )
    );
  }

  public static deserializeRaw(
    typeName: string,
    tag: Tag<any>
  ): IntegratedValue {
    switch (typeName) {
      case "integrateddynamics:boolean":
        return new iBoolean((tag as ByteTag).valueOf().toJSNumber() === 1);
      case "integrateddynamics:integer":
        return (tag as IntTag).valueOf();
      case "integrateddynamics:double":
        return (tag as DoubleTag).valueOf();
      case "integrateddynamics:long":
        return (tag as LongTag).valueOf();
      case "integrateddynamics:string":
        return (tag as StringTag).valueOf();
      case "integrateddynamics:itemstack":
        return Item.deserializeNBT(tag);
      case "integrateddynamics:fluidstack":
        return Fluid.deserializeNBT(tag);
      case "integrateddynamics:ingredients":
        return Ingredients.deserializeNBT(tag);
      case "integrateddynamics:recipe":
        return Recipe.deserializeNBT(tag);
      case "integrateddynamics:operator":
        return OperatorSerializationRegistry.deserialize(tag);
      case "integrateddynamics:nbt":
        return tag;
      case "integrateddynamics:list": {
        if (tag instanceof CompoundTag) {
          const nameNode = tag.get(new iString("proxyName"));
          if (nameNode instanceof StringTag) {
            if (ValueTypeListProxyFactories.REGISTRY.size === 0) {
              ValueTypeListProxyFactories.load();
            }
            const proxy = ValueTypeListProxyFactories.deserialize(tag);
            return new iArrayEager(proxy.isInfinite() ? [] : proxy.valueOf());
          }
        }
        if (tag instanceof ListTag) {
          const values = tag
            .valueOf()
            .valueOf()
            .map((t) => {
              if (t instanceof CompoundTag) {
                const typeNode = t.get(new iString("valueType"));
                const valNode = t.get(new iString("value"));
                if (typeNode instanceof StringTag) {
                  return this.deserializeRaw(
                    typeNode.valueOf().valueOf(),
                    valNode
                  );
                }
              }
              return t;
            });
          return new iArrayEager(values);
        }
        return new iArrayEager([]);
      }
      default:
        throw new Error(
          localize(
            "message.error.values.cannot-deserialize-value-of-type-s",
            typeName
          )
        );
    }
  }

  public static getTypeName(value: IntegratedValue): string {
    if (value instanceof iBoolean) return "integrateddynamics:boolean";
    if (value instanceof Integer) return "integrateddynamics:integer";
    if (value instanceof Double) return "integrateddynamics:double";
    if (value instanceof Long) return "integrateddynamics:long";
    if (value instanceof iString) return "integrateddynamics:string";
    if (value instanceof Item) return "integrateddynamics:itemstack";
    if (value instanceof Fluid) return "integrateddynamics:fluidstack";
    if (value instanceof Block) return "integrateddynamics:block";
    if (value instanceof Ingredients) return "integrateddynamics:ingredients";
    if (value instanceof Recipe) return "integrateddynamics:recipe";
    if (value instanceof Operator) return "integrateddynamics:operator";
    if (value instanceof iArrayEager) return "integrateddynamics:list";
    if (value instanceof Tag) return "integrateddynamics:nbt";
    throw new Error(
      localize(
        "message.error.values.cannot-get-type-name-for-value-of-type-s",
        value.constructor.name
      )
    );
  }
}
