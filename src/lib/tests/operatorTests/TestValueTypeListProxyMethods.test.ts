import { operatorRegistry } from "lib/IntegratedDynamicsClasses/registries/operatorRegistry";
import { iBoolean } from "lib/IntegratedDynamicsClasses/typeWrappers/iBoolean";
import { iString } from "lib/IntegratedDynamicsClasses/typeWrappers/iString";
import { iArrayEager } from "lib/IntegratedDynamicsClasses/typeWrappers/iArrayEager";
import { iArray } from "lib/IntegratedDynamicsClasses/typeWrappers/iArray";
import { Integer } from "lib/JavaNumberClasses/Integer";
import {
  ValueTypeListProxyFactories,
  ValueTypeListProxyAppend,
  ValueTypeListProxyConcat,
  ValueTypeListProxyLazyBuilt,
  ValueTypeListProxyMaterialized,
  ValueTypeListProxyNbtKeys,
  ValueTypeListProxyNbtValueListByte,
  ValueTypeListProxyNbtValueListInt,
  ValueTypeListProxyNbtValueListTag,
  ValueTypeListProxyOperatorMapped,
} from "lib/IntegratedDynamicsClasses/ValueTypeListProxy";
import { CompoundTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/CompoundTag";
import { ByteArrayTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/ByteArrayTag";
import { IntArrayTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/IntArrayTag";
import { ListTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/ListTag";
import { IntTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/IntTag";
import { StringTag } from "lib/IntegratedDynamicsClasses/NBTFunctions/MinecraftClasses/StringTag";
import { Operator } from "lib/IntegratedDynamicsClasses/operators/Operator";

const i = (value: number) => new Integer(value);
const ib = (value: boolean) => new iBoolean(value);
const is = (value: string) => new iString(value);
const increment = () =>
  new operatorRegistry.ARITHMETIC_INCREMENT() as unknown as Operator<
    Integer,
    Integer
  >;
const appendBang = {
  apply: (value: iString) => is(`${value.valueOf()}!`),
} as unknown as Operator<iString, iString>;
const numbers = (value: iArray<Integer, Integer>) =>
  value.valueOf().map((entry) => entry.toJSNumber());

describe("ValueTypeListProxy methods", () => {
  beforeAll(() => {
    ValueTypeListProxyFactories.load();
  });

  it("testMaterializedMethods", () => {
    const list = new ValueTypeListProxyMaterialized([i(1), i(2)]);
    const empty = new ValueTypeListProxyMaterialized<Integer>([]);

    expect(numbers(list as unknown as iArrayEager<Integer>)).toEqual([1, 2]);
    expect(list.append(i(3))).toBeInstanceOf(ValueTypeListProxyAppend);
    expect(list.some((value) => value.toJSNumber() === 2).valueOf()).toBe(true);
    expect(list.every((value) => value.toJSNumber() > 0).valueOf()).toBe(true);
    expect(numbers(list.map(increment()) as iArrayEager<Integer>)).toEqual([
      2, 3,
    ]);
    expect(numbers(list.filter((value) => value.toJSNumber() > 1))).toEqual([
      2,
    ]);
    expect(list.size().toJSNumber()).toBe(2);
    expect(list.get(i(0)).toJSNumber()).toBe(1);
    expect(() => list.get(i(2))).toThrow();
    expect(list.getOrDefault(i(5), i(9)).toJSNumber()).toBe(9);
    expect(list.getOrDefault(i(0), i(9)).toJSNumber()).toBe(1);
    expect(list.includes(i(2)).valueOf()).toBe(true);
    expect(list.concat(new iArrayEager([i(3)])).valueOf()).toHaveLength(3);
    expect(numbers(list.slice(i(1)))).toEqual([2]);
    expect(list.equals(list).valueOf()).toBe(true);
    expect(list.equals(ib(true)).valueOf()).toBe(false);
    expect(
      list.equals(new ValueTypeListProxyMaterialized([i(1)])).valueOf()
    ).toBe(false);
    expect(
      list.equals(new ValueTypeListProxyMaterialized([i(1), i(3)])).valueOf()
    ).toBe(false);
    const signature = list.getSignatureNode();
    expect(list.getSignatureNode()).toBe(signature);
    expect(empty.getSignatureNode()).toBe(empty.getSignatureNode());
  });

  it("testAppendMethods", () => {
    const list = new ValueTypeListProxyAppend(
      new ValueTypeListProxyMaterialized([i(1)]),
      i(2)
    );
    const other = new ValueTypeListProxyAppend(
      new ValueTypeListProxyMaterialized([i(1)]),
      i(3)
    );

    expect(numbers(list as unknown as iArrayEager<Integer>)).toEqual([1, 2]);
    expect(list.append(i(3))).toBeInstanceOf(ValueTypeListProxyAppend);
    expect(list.some((value) => value.toJSNumber() === 2).valueOf()).toBe(true);
    expect(list.every((value) => value.toJSNumber() > 0).valueOf()).toBe(true);
    expect(numbers(list.map(increment()) as iArrayEager<Integer>)).toEqual([
      2, 3,
    ]);
    expect(numbers(list.filter((value) => value.toJSNumber() === 1))).toEqual([
      1,
    ]);
    expect(list.size().toJSNumber()).toBe(2);
    expect(list.get(i(0)).toJSNumber()).toBe(1);
    expect(list.get(i(1)).toJSNumber()).toBe(2);
    expect(() => list.get(i(2))).toThrow();
    expect(list.getOrDefault(i(5), i(9)).toJSNumber()).toBe(9);
    expect(list.getOrDefault(i(1), i(9)).toJSNumber()).toBe(2);
    expect(list.includes(i(2)).valueOf()).toBe(true);
    expect(list.includes(i(9)).valueOf()).toBe(false);
    expect(list.concat(new iArrayEager([i(4)])).valueOf()).toHaveLength(3);
    expect(numbers(list.slice(i(1)))).toEqual([2]);
    expect(list.equals(list).valueOf()).toBe(true);
    expect(list.equals(other).valueOf()).toBe(false);
    expect(list.equals(ib(true)).valueOf()).toBe(false);
    expect(list.getSignatureNode()).toBe(list.getSignatureNode());
  });

  it("testConcatMethods", () => {
    const concat = new ValueTypeListProxyConcat(
      new iArrayEager([i(1)]),
      new ValueTypeListProxyMaterialized([i(2)])
    );
    const same = new ValueTypeListProxyConcat(
      new iArrayEager([i(1)]),
      new ValueTypeListProxyMaterialized([i(2)])
    );
    const shorter = new ValueTypeListProxyConcat(new iArrayEager([i(1)]));
    const different = new ValueTypeListProxyConcat(
      new iArrayEager([i(1)]),
      new ValueTypeListProxyMaterialized([i(3)])
    );

    expect(numbers(concat as unknown as iArrayEager<Integer>)).toEqual([1, 2]);
    expect(concat.append(i(3))).toBeInstanceOf(ValueTypeListProxyAppend);
    expect(concat.some((value) => value.toJSNumber() === 2).valueOf()).toBe(
      true
    );
    expect(concat.every((value) => value.toJSNumber() > 0).valueOf()).toBe(
      true
    );
    expect(numbers(concat.map(increment()) as iArrayEager<Integer>)).toEqual([
      2, 3,
    ]);
    expect(numbers(concat.filter((value) => value.toJSNumber() === 2))).toEqual(
      [2]
    );
    expect(concat.size().toJSNumber()).toBe(2);
    expect(concat.get(i(0)).toJSNumber()).toBe(1);
    expect(concat.get(i(1)).toJSNumber()).toBe(2);
    expect(() => concat.get(i(2))).toThrow();
    expect(concat.getOrDefault(i(5), i(9)).toJSNumber()).toBe(9);
    expect(concat.getOrDefault(i(1), i(9)).toJSNumber()).toBe(2);
    expect(concat.includes(i(2)).valueOf()).toBe(true);
    expect(concat.concat(new iArrayEager([i(4)])).valueOf()).toHaveLength(3);
    expect(numbers(concat.slice(i(1)))).toEqual([2]);
    expect(concat.equals(concat).valueOf()).toBe(true);
    expect(concat.equals(same).valueOf()).toBe(true);
    expect(concat.equals(shorter).valueOf()).toBe(false);
    expect(concat.equals(different).valueOf()).toBe(false);
    expect(concat.equals(ib(true)).valueOf()).toBe(false);
    expect(concat.getSignatureNode()).toBe(concat.getSignatureNode());
    expect(() =>
      new ValueTypeListProxyConcat<Integer>().getSignatureNode()
    ).toThrow();
  });

  it("testLazyBuiltMethods", () => {
    const lazy = new ValueTypeListProxyLazyBuilt(i(0), increment());
    const same = new ValueTypeListProxyLazyBuilt(i(0), increment());
    const different = new ValueTypeListProxyLazyBuilt(i(1), increment());

    expect(lazy.isInfinite()).toBe(true);
    expect(() => lazy.valueOf()).toThrow();
    expect(lazy.append(i(5))).toBeInstanceOf(ValueTypeListProxyAppend);
    expect(() => lazy.some(() => true)).toThrow();
    expect(() => lazy.every(() => true)).toThrow();
    expect(() => lazy.map(appendBang as never)).toThrow();
    expect(() => lazy.filter(() => true)).toThrow();
    expect(lazy.size()).toEqual(Integer.MAX_INT);
    expect(lazy.get(i(0)).toJSNumber()).toBe(0);
    expect(lazy.get(i(2)).toJSNumber()).toBe(2);
    expect(lazy.getOrDefault(i(3), i(9)).toJSNumber()).toBe(3);
    expect(() => lazy.includes(i(1))).toThrow();
    expect(() => lazy.concat(new iArrayEager([i(7)])).valueOf()).toThrow();
    expect(numbers(lazy.slice(i(1), i(4)))).toEqual([1, 2, 3]);
    expect(numbers(lazy.slice(i(1)))).toHaveLength(100);
    expect(lazy.equals(lazy).valueOf()).toBe(true);
    expect(lazy.equals(same).valueOf()).toBe(true);
    expect(lazy.equals(different).valueOf()).toBe(false);
    expect(lazy.equals(ib(true)).valueOf()).toBe(false);
    expect(lazy.getSignatureNode()).toBe(lazy.getSignatureNode());
  });

  it("testNbtKeysMethods", () => {
    const compound = new CompoundTag({ a: new StringTag(is("x")) });
    const keys = new ValueTypeListProxyNbtKeys(compound);
    const nullKeys = new ValueTypeListProxyNbtKeys(null);
    const sameNull = new ValueTypeListProxyNbtKeys(null);
    const other = new ValueTypeListProxyNbtKeys(
      new CompoundTag({ b: new StringTag(is("y")) })
    );
    const keyNames = Object.keys(compound.valueOf());
    const firstKey = keyNames[0]!;

    expect(keys.valueOf().map((value) => value.valueOf())).toEqual(keyNames);
    expect(keys.append(is("b"))).toBeInstanceOf(ValueTypeListProxyAppend);
    expect(keys.some((value) => value.valueOf() === firstKey).valueOf()).toBe(
      true
    );
    expect(keys.every((value) => value.valueOf() === firstKey).valueOf()).toBe(
      false
    );
    expect(
      (keys.map(appendBang) as iArrayEager<iString>)
        .valueOf()
        .map((value) => value.valueOf())
    ).toEqual(keyNames.map((name) => `${name}!`));
    expect(
      keys
        .filter((value) => value.valueOf() === firstKey)
        .valueOf()
        .map((value) => value.valueOf())
    ).toEqual([firstKey]);
    expect(keys.size().toJSNumber()).toBe(keyNames.length);
    expect(keys.get(i(0)).valueOf()).toBe(firstKey);
    expect(() => keys.get(i(99))).toThrow();
    expect(() => nullKeys.get(i(0))).toThrow();
    expect(keys.getOrDefault(i(99), is("fallback")).valueOf()).toBe("fallback");
    expect(keys.getOrDefault(i(0), is("fallback")).valueOf()).toBe(firstKey);
    expect(keys.includes(is(firstKey)).valueOf()).toBe(true);
    expect(keys.concat(new iArrayEager([is("b")])).valueOf()).toHaveLength(
      keyNames.length + 1
    );
    expect(
      keys
        .slice(i(0))
        .valueOf()
        .map((value) => value.valueOf())
    ).toEqual(keyNames);
    expect(keys.equals(keys).valueOf()).toBe(true);
    expect(keys.equals(ib(true)).valueOf()).toBe(false);
    expect(keys.equals(other).valueOf()).toBe(false);
    expect(keys.equals(nullKeys).valueOf()).toBe(false);
    expect(nullKeys.equals(sameNull).valueOf()).toBe(true);
    expect(nullKeys.equals(keys).valueOf()).toBe(false);
    expect(keys.getSignatureNode()).toBe(keys.getSignatureNode());
  });

  it("testNbtValueListByteMethods", () => {
    const tag = new CompoundTag({
      a: new ByteArrayTag(new iArrayEager([i(1), i(2)])),
    });
    const list = new ValueTypeListProxyNbtValueListByte("a", tag);
    const same = new ValueTypeListProxyNbtValueListByte("a", tag);
    const otherKey = new ValueTypeListProxyNbtValueListByte("b", tag);
    const nullList = new ValueTypeListProxyNbtValueListByte("a", null);
    const sameNull = new ValueTypeListProxyNbtValueListByte("a", null);
    const wrongTag = new ValueTypeListProxyNbtValueListByte(
      "a",
      new CompoundTag({ a: new StringTag(is("x")) })
    );

    expect(list.valueOf().map((value) => value.toJSNumber())).toEqual([1, 2]);
    expect(list.append(i(3))).toBeInstanceOf(ValueTypeListProxyAppend);
    expect(list.some((value) => value.toJSNumber() === 2).valueOf()).toBe(true);
    expect(list.every((value) => value.toJSNumber() > 0).valueOf()).toBe(true);
    expect(numbers(list.map(increment()) as iArrayEager<Integer>)).toEqual([
      2, 3,
    ]);
    expect(numbers(list.filter((value) => value.toJSNumber() === 1))).toEqual([
      1,
    ]);
    expect(list.size().toJSNumber()).toBe(2);
    expect(list.get(i(0)).toJSNumber()).toBe(1);
    expect(() => list.get(i(2))).toThrow();
    expect(() => nullList.get(i(0))).toThrow();
    expect(list.getOrDefault(i(5), i(9)).toJSNumber()).toBe(9);
    expect(list.getOrDefault(i(1), i(9)).toJSNumber()).toBe(2);
    expect(list.includes(i(2)).valueOf()).toBe(true);
    expect(list.concat(new iArrayEager([i(3)])).valueOf()).toHaveLength(3);
    expect(numbers(list.slice(i(1)))).toEqual([2]);
    expect(list.equals(list).valueOf()).toBe(true);
    expect(list.equals(same).valueOf()).toBe(true);
    expect(list.equals(otherKey).valueOf()).toBe(false);
    expect(list.equals(nullList).valueOf()).toBe(false);
    expect(list.equals(ib(true)).valueOf()).toBe(false);
    expect(nullList.equals(sameNull).valueOf()).toBe(true);
    expect(nullList.equals(list).valueOf()).toBe(false);
    expect(wrongTag.valueOf()).toEqual([]);
    expect(nullList.valueOf()).toEqual([]);
    expect(list.getSignatureNode()).toBe(list.getSignatureNode());
  });

  it("testNbtValueListIntMethods", () => {
    const tag = new CompoundTag({
      a: new IntArrayTag(new iArrayEager([i(1), i(2)])),
    });
    const list = new ValueTypeListProxyNbtValueListInt("a", tag);
    const same = new ValueTypeListProxyNbtValueListInt("a", tag);
    const otherKey = new ValueTypeListProxyNbtValueListInt("b", tag);
    const nullList = new ValueTypeListProxyNbtValueListInt("a", null);
    const sameNull = new ValueTypeListProxyNbtValueListInt("a", null);
    const wrongTag = new ValueTypeListProxyNbtValueListInt(
      "a",
      new CompoundTag({ a: new StringTag(is("x")) })
    );

    expect(list.valueOf().map((value) => value.toJSNumber())).toEqual([1, 2]);
    expect(list.append(i(3))).toBeInstanceOf(ValueTypeListProxyAppend);
    expect(list.some((value) => value.toJSNumber() === 2).valueOf()).toBe(true);
    expect(list.every((value) => value.toJSNumber() > 0).valueOf()).toBe(true);
    expect(numbers(list.map(increment()) as iArrayEager<Integer>)).toEqual([
      2, 3,
    ]);
    expect(numbers(list.filter((value) => value.toJSNumber() === 1))).toEqual([
      1,
    ]);
    expect(list.size().toJSNumber()).toBe(2);
    expect(list.get(i(0)).toJSNumber()).toBe(1);
    expect(() => list.get(i(2))).toThrow();
    expect(() => nullList.get(i(0))).toThrow();
    expect(list.getOrDefault(i(5), i(9)).toJSNumber()).toBe(9);
    expect(list.getOrDefault(i(1), i(9)).toJSNumber()).toBe(2);
    expect(list.includes(i(2)).valueOf()).toBe(true);
    expect(list.concat(new iArrayEager([i(3)])).valueOf()).toHaveLength(3);
    expect(numbers(list.slice(i(1)))).toEqual([2]);
    expect(list.equals(list).valueOf()).toBe(true);
    expect(list.equals(same).valueOf()).toBe(true);
    expect(list.equals(otherKey).valueOf()).toBe(false);
    expect(list.equals(nullList).valueOf()).toBe(false);
    expect(list.equals(ib(true)).valueOf()).toBe(false);
    expect(nullList.equals(sameNull).valueOf()).toBe(true);
    expect(nullList.equals(list).valueOf()).toBe(false);
    expect(wrongTag.valueOf()).toEqual([]);
    expect(nullList.valueOf()).toEqual([]);
    expect(list.getSignatureNode()).toBe(list.getSignatureNode());
  });

  it("testNbtValueListTagMethods", () => {
    const first = new IntTag(i(1));
    const second = new IntTag(i(2));
    const tag = new CompoundTag({
      a: new ListTag(new iArrayEager([first, second])),
    });
    const list = new ValueTypeListProxyNbtValueListTag("a", tag);
    const same = new ValueTypeListProxyNbtValueListTag("a", tag);
    const otherKey = new ValueTypeListProxyNbtValueListTag("b", tag);
    const nullList = new ValueTypeListProxyNbtValueListTag("a", null);
    const sameNull = new ValueTypeListProxyNbtValueListTag("a", null);
    const wrongTag = new ValueTypeListProxyNbtValueListTag(
      "a",
      new CompoundTag({ a: new StringTag(is("x")) })
    );

    expect(list.valueOf()).toHaveLength(2);
    expect(list.append(first)).toBeInstanceOf(ValueTypeListProxyAppend);
    expect(list.some((value) => value.equals(first).valueOf()).valueOf()).toBe(
      true
    );
    expect(list.every((value) => value instanceof IntTag).valueOf()).toBe(true);
    expect(list.map(appendBang as never)).toBeDefined();
    expect(list.filter(() => true).valueOf()).toHaveLength(2);
    expect(list.size().toJSNumber()).toBe(2);
    expect(list.get(i(0)).equals(first).valueOf()).toBe(true);
    expect(() => list.get(i(2))).toThrow();
    expect(() => nullList.get(i(0))).toThrow();
    expect(list.getOrDefault(i(5), first).equals(first).valueOf()).toBe(true);
    expect(list.getOrDefault(i(0), second).equals(first).valueOf()).toBe(true);
    expect(list.includes(first).valueOf()).toBe(true);
    expect(list.includes(second).valueOf()).toBe(true);
    expect(list.concat(new iArrayEager([first])).valueOf()).toHaveLength(3);
    expect(list.slice(i(1)).valueOf()).toHaveLength(1);
    expect(list.equals(list).valueOf()).toBe(true);
    expect(list.equals(same).valueOf()).toBe(true);
    expect(list.equals(otherKey).valueOf()).toBe(false);
    expect(list.equals(nullList).valueOf()).toBe(false);
    expect(list.equals(ib(true)).valueOf()).toBe(false);
    expect(nullList.equals(sameNull).valueOf()).toBe(true);
    expect(nullList.equals(list).valueOf()).toBe(false);
    expect(wrongTag.valueOf()).toEqual([]);
    expect(nullList.valueOf()).toEqual([]);
    expect(list.getSignatureNode()).toBe(list.getSignatureNode());
  });

  it("testOperatorMappedMethods", () => {
    const source = new ValueTypeListProxyMaterialized([i(1), i(2)]);
    const mapped = new ValueTypeListProxyOperatorMapped(increment(), source);
    const same = new ValueTypeListProxyOperatorMapped(
      increment(),
      new ValueTypeListProxyMaterialized([i(1), i(2)])
    );

    expect(numbers(mapped as unknown as iArrayEager<Integer>)).toEqual([1, 2]);
    expect(() => mapped.append(i(3))).toThrow();
    expect(mapped.some((value) => value.toJSNumber() === 2).valueOf()).toBe(
      true
    );
    expect(mapped.every((value) => value.toJSNumber() > 0).valueOf()).toBe(
      true
    );
    expect(numbers(mapped.map(increment()) as iArrayEager<Integer>)).toEqual([
      3, 4,
    ]);
    expect(
      numbers(mapped.filter((value) => value.toJSNumber() === 2) as never)
    ).toEqual([2]);
    expect(mapped.size().toJSNumber()).toBe(2);
    expect(mapped.get(i(0)).toJSNumber()).toBe(2);
    expect(mapped.getOrDefault(i(5), i(9)).toJSNumber()).toBe(9);
    expect(mapped.getOrDefault(i(0), i(9)).toJSNumber()).toBe(2);
    expect(mapped.includes(i(1)).valueOf()).toBe(true);
    expect(() => mapped.concat(source)).toThrow();
    expect(numbers(mapped.slice(i(0), i(1)))).toEqual([2]);
    expect(mapped.equals(mapped).valueOf()).toBe(true);
    expect(mapped.equals(same).valueOf()).toBe(true);
    expect(mapped.equals(ib(true)).valueOf()).toBe(false);
    expect(
      mapped
        .equals(
          new ValueTypeListProxyOperatorMapped(
            increment(),
            new ValueTypeListProxyMaterialized([i(1)])
          )
        )
        .valueOf()
    ).toBe(false);
    expect(mapped.getSignatureNode()).toBe(mapped.getSignatureNode());
  });

  it("testFactoryErrorPaths", () => {
    const factories = ValueTypeListProxyFactories.REGISTRY;

    expect(() =>
      ValueTypeListProxyFactories.serialize({
        getProxyName: () => "missing:factory",
      } as never)
    ).toThrow();
    expect(() =>
      ValueTypeListProxyFactories.deserialize(is("not-a-compound") as never)
    ).toThrow();
    expect(() =>
      ValueTypeListProxyFactories.deserialize(new CompoundTag({}))
    ).toThrow();
    expect(() =>
      ValueTypeListProxyFactories.deserialize(
        new CompoundTag({ proxyName: new StringTag(is("missing:factory")) })
      )
    ).toThrow();

    const materialized = factories.get("integrateddynamics:materialized")!;
    expect(
      materialized.deserialize(is("not-a-compound") as never)
    ).toBeInstanceOf(ValueTypeListProxyMaterialized);
    expect(
      materialized.deserialize(
        new CompoundTag({ valueType: new StringTag(is("bogus")) })
      )
    ).toBeInstanceOf(ValueTypeListProxyMaterialized);

    const append = factories.get("integrateddynamics:append")!;
    expect(append.deserialize(is("not-a-compound") as never)).toBeInstanceOf(
      ValueTypeListProxyAppend
    );

    const concat = factories.get("integrateddynamics:concat")!;
    expect(concat.deserialize(is("not-a-list") as never)).toBeInstanceOf(
      ValueTypeListProxyConcat
    );

    const lazyBuilt = factories.get("integrateddynamics:lazybuilt")!;
    expect(() =>
      lazyBuilt.deserialize(is("not-a-compound") as never)
    ).toThrow();

    const nbtKeys = factories.get("integrateddynamics:nbt.keys")!;
    expect(nbtKeys.deserialize(is("not-a-compound") as never)).toBeInstanceOf(
      ValueTypeListProxyNbtKeys
    );

    for (const name of [
      "integrateddynamics:nbt.list_value_byte",
      "integrateddynamics:nbt.list_value_int",
      "integrateddynamics:nbt.list_value_tag",
    ]) {
      const proxy = factories.get(name)!.deserialize(new CompoundTag({}));
      expect(proxy.valueOf()).toEqual([]);
    }

    const mapped = factories.get("integrateddynamics:mapped")!;
    expect(() => mapped.deserialize(is("not-a-compound") as never)).toThrow();
  });
});
