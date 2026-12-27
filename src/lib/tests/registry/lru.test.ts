import { AssetCacheError, AssetLeaseCache, LruCache } from "lib/registry/lru";

describe("LruCache", () => {
  it("testRejectsInvalidMaxEntries", () => {
    expect(() => new LruCache<number>(0)).toThrow(/positive integer/);
    expect(() => new LruCache<number>(1.5)).toThrow(/positive integer/);
  });

  it("testUpdatesExistingEntriesAndDeletesThem", () => {
    const evicted: string[] = [];
    const cache = new LruCache<number>(2, (key) => evicted.push(key));
    cache.set("a", 1);
    cache.set("a", 2);
    expect(cache.size).toBe(1);
    expect(cache.has("a")).toBe(true);
    expect(cache.get("a")).toBe(2);
    expect(cache.peek("a")).toBe(2);
    expect(cache.peek("missing")).toBeUndefined();
    expect(cache.get("missing")).toBeUndefined();
    expect(cache.delete("missing")).toBe(false);
    expect(cache.delete("a")).toBe(true);
    expect(evicted).toEqual(["a"]);
  });

  it("testEvictsLeastRecentlyUsedEntry", () => {
    const evicted: string[] = [];
    const cache = new LruCache<number>(2, (key) => evicted.push(key));
    cache.set("a", 1);
    cache.set("b", 2);
    expect(cache.get("a")).toBe(1);
    cache.set("c", 3);
    expect(evicted).toEqual(["b"]);
    expect(cache.keys()).toEqual(["a", "c"]);
  });

  it("testClearEvictsAllEntries", () => {
    const evicted: string[] = [];
    const cache = new LruCache<number>(2, (key) => evicted.push(key));
    cache.set("a", 1);
    cache.set("b", 2);
    cache.clear();
    expect(evicted.sort()).toEqual(["a", "b"]);
    expect(cache.size).toBe(0);
  });
});

describe("AssetLeaseCache", () => {
  it("testCachesObjectUrlsAndRevokesOnEviction", async () => {
    let next = 0;
    const revoked: string[] = [];
    const cache = new AssetLeaseCache(
      2,
      () => `blob:${++next}`,
      (url) => revoked.push(url)
    );
    const first = await cache.acquire("a", async () => new Blob(["a"]));
    const second = await cache.acquire("b", async () => new Blob(["b"]));
    expect(first?.url).toBe("blob:1");
    expect(second?.url).toBe("blob:2");
    first?.release();
    second?.release();

    await cache.acquire("c", async () => new Blob(["c"]));
    expect(revoked).toEqual(["blob:1"]);
    expect(cache.has("b")).toBe(true);
    expect(cache.has("c")).toBe(true);
  });

  it("testDoesNotRevokeLeasedEntryUntilReleased", async () => {
    let next = 0;
    const revoked: string[] = [];
    const cache = new AssetLeaseCache(
      1,
      () => `blob:${++next}`,
      (url) => revoked.push(url)
    );
    const first = await cache.acquire("a", async () => new Blob(["a"]));
    await cache.acquire("b", async () => new Blob(["b"]));
    expect(revoked).toEqual([]);
    first?.release();
    expect(revoked).toContain(first?.url);
  });

  it("testResetRevokesAllObjectUrls", async () => {
    let next = 0;
    const revoked: string[] = [];
    const cache = new AssetLeaseCache(
      4,
      () => `blob:${++next}`,
      (url) => revoked.push(url)
    );
    await cache.acquire("a", async () => new Blob(["a"]));
    await cache.acquire("b", async () => new Blob(["b"]));
    cache.reset();
    expect(revoked.sort()).toEqual(["blob:1", "blob:2"]);
    expect(cache.size).toBe(0);
  });

  it("testStaticUrlsAreNotRevoked", async () => {
    const revoked: string[] = [];
    const cache = new AssetLeaseCache(
      1,
      () => "blob:unused",
      (url) => revoked.push(url)
    );
    await cache.acquire("a", async () => "/registry/a.png");
    await cache.acquire("b", async () => "/registry/b.png");
    expect(revoked).toEqual([]);
  });

  it("testReturnsNullWhenLoaderHasNoAsset", async () => {
    const cache = new AssetLeaseCache(2);
    await expect(cache.acquire("a", async () => null)).rejects.toThrow(
      AssetCacheError
    );
    expect(cache.has("a")).toBe(false);
  });

  it("testSharesPendingLoadsAndReleasesIdempotently", async () => {
    let next = 0;
    const revoked: string[] = [];
    let resolveLoader: (() => void) | undefined;
    const cache = new AssetLeaseCache(
      2,
      () => `blob:${++next}`,
      (url) => revoked.push(url)
    );
    const firstPromise = cache.acquire(
      "a",
      () =>
        new Promise<Blob>((resolve) => {
          resolveLoader = () => resolve(new Blob(["a"]));
        })
    );
    const secondPromise = cache.acquire("a", async () => new Blob(["b"]));
    expect(resolveLoader).toBeDefined();
    resolveLoader?.();
    const [first, second] = await Promise.all([firstPromise, secondPromise]);
    expect(first?.url).toBe("blob:1");
    expect(second?.url).toBe("blob:1");
    expect(cache.size).toBe(1);
    first?.release();
    first?.release();
    second?.release();
    cache.reset();
    expect(revoked).toEqual(["blob:1"]);
  });

  it("testReturnsNullWhenEntryIsResetWhileLoading", async () => {
    let next = 0;
    const revoked: string[] = [];
    let resolveLoader: (() => void) | undefined;
    const cache = new AssetLeaseCache(
      2,
      () => `blob:${++next}`,
      (url) => revoked.push(url)
    );
    const promise = cache.acquire(
      "a",
      () =>
        new Promise<Blob>((resolve) => {
          resolveLoader = () => resolve(new Blob(["a"]));
        })
    );
    expect(cache.size).toBe(1);
    cache.reset();
    resolveLoader?.();
    await expect(promise).resolves.toBeNull();
    expect(revoked).toEqual(["blob:1"]);
  });

  it("testEvictsUnleasedEntriesWhenOverCapacity", async () => {
    let next = 0;
    const revoked: string[] = [];
    const cache = new AssetLeaseCache(
      1,
      () => `blob:${++next}`,
      (url) => revoked.push(url)
    );
    const first = await cache.acquire("a", async () => new Blob(["a"]));
    first?.release();
    expect(cache.size).toBe(1);
    const second = await cache.acquire("a", async () => new Blob(["other"]));
    expect(second?.url).toBe("blob:1");
    second?.release();
    const third = await cache.acquire("b", async () => new Blob(["b"]));
    expect(third?.url).toBe("blob:2");
    expect(revoked).toEqual(["blob:1"]);
    third?.release();
  });
});
