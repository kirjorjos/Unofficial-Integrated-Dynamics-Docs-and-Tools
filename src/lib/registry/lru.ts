export interface LruEntry<V> {
  key: string;
  value: V;
}

export class LruCache<V> {
  private readonly entries = new Map<string, LruEntry<V>>();
  private readonly onEvict?: (key: string, value: V) => void;

  constructor(
    private readonly maxEntries: number,
    onEvict?: (key: string, value: V) => void
  ) {
    if (!Number.isInteger(maxEntries) || maxEntries <= 0) {
      throw new Error("maxEntries must be a positive integer");
    }
    this.onEvict = onEvict;
  }

  get size(): number {
    return this.entries.size;
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  get(key: string): V | undefined {
    const existing = this.entries.get(key);
    if (!existing) return undefined;
    this.entries.delete(key);
    this.entries.set(key, existing);
    return existing.value;
  }

  peek(key: string): V | undefined {
    return this.entries.get(key)?.value;
  }

  set(key: string, value: V): void {
    const existing = this.entries.get(key);
    if (existing) {
      this.entries.delete(key);
      this.entries.set(key, { key, value });
      return;
    }
    this.entries.set(key, { key, value });
    while (this.entries.size > this.maxEntries) {
      const oldest = this.entries.values().next().value as
        | LruEntry<V>
        | undefined;
      if (!oldest) break;
      this.entries.delete(oldest.key);
      this.onEvict?.(oldest.key, oldest.value);
    }
  }

  delete(key: string): boolean {
    const existing = this.entries.get(key);
    if (!existing) return false;
    this.entries.delete(key);
    this.onEvict?.(key, existing.value);
    return true;
  }

  clear(): void {
    const entries = [...this.entries.values()];
    this.entries.clear();
    for (const entry of entries) {
      this.onEvict?.(entry.key, entry.value);
    }
  }

  keys(): string[] {
    return [...this.entries.keys()];
  }
}

export interface AssetLease {
  url: string;
  release: () => void;
}

interface CachedAsset {
  url: string;
  objectUrl: boolean;
  refs: number;
  pending: Promise<string> | null;
}

export class AssetCacheError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "AssetCacheError";
  }
}

export class AssetLeaseCache {
  private readonly entries = new Map<string, CachedAsset>();

  constructor(
    private readonly maxEntries = 192,
    private readonly createObjectURL: (blob: Blob) => string = (blob) =>
      URL.createObjectURL(blob),
    private readonly revokeObjectURL: (url: string) => void = (url) =>
      URL.revokeObjectURL(url)
  ) {}

  get size(): number {
    return this.entries.size;
  }

  has(key: string): boolean {
    return this.entries.has(key);
  }

  async acquire(
    key: string,
    loader: () => Promise<Blob | string | null>
  ): Promise<AssetLease | null> {
    let entry = this.entries.get(key);
    if (entry) {
      this.entries.delete(key);
      this.entries.set(key, entry);
      if (entry.pending) {
        await entry.pending;
      } else {
        entry.refs++;
        return this.lease(key, entry);
      }
      entry = this.entries.get(key);
      if (!entry) {
        return this.acquire(key, loader);
      }
      entry.refs++;
      return this.lease(key, entry);
    }

    const created: CachedAsset = {
      url: "",
      objectUrl: false,
      refs: 1,
      pending: null,
    };
    this.entries.set(key, created);
    const pending = (async () => {
      const loaded = await loader();
      if (typeof loaded === "string") {
        created.url = loaded;
        created.objectUrl = false;
      } else if (loaded instanceof Blob) {
        created.url = this.createObjectURL(loaded);
        created.objectUrl = true;
      } else {
        throw new AssetCacheError(`no asset available for ${key}`);
      }
      return created.url;
    })();
    created.pending = pending;
    try {
      await pending;
    } catch (error) {
      this.entries.delete(key);
      throw error;
    } finally {
      created.pending = null;
    }
    if (this.entries.get(key) !== created) {
      if (created.objectUrl) this.revokeObjectURL(created.url);
      return null;
    }
    this.trim();
    return this.lease(key, created);
  }

  private lease(key: string, entry: CachedAsset): AssetLease {
    let released = false;
    return {
      url: entry.url,
      release: () => {
        if (released) return;
        released = true;
        entry.refs = Math.max(0, entry.refs - 1);
        void key;
        if (entry.refs === 0 && this.entries.get(key) !== entry) {
          if (entry.objectUrl) this.revokeObjectURL(entry.url);
        } else {
          this.trim();
        }
      },
    };
  }

  private trim(): void {
    if (this.entries.size <= this.maxEntries) return;
    for (const [key, entry] of this.entries) {
      if (this.entries.size <= this.maxEntries) break;
      if (entry.pending) continue;
      if (entry.refs > 0) continue;
      this.entries.delete(key);
      if (entry.objectUrl) this.revokeObjectURL(entry.url);
    }
  }

  reset(): void {
    for (const entry of this.entries.values()) {
      if (entry.objectUrl && entry.url !== "") {
        this.revokeObjectURL(entry.url);
      }
      entry.refs = 0;
    }
    this.entries.clear();
  }
}
