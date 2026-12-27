import { isSafeMemberPath } from "./mapping";

export class ZipReaderError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ZipReaderError";
  }
}

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const LOCAL_SIGNATURE = 0x04034b50;
const EOCD_MIN_SIZE = 22;
const MAX_COMMENT = 65535;
const MAX_ENTRIES = 20000;
const MAX_ENTRY_BYTES = 128 * 1024 * 1024;
const MAX_CENTRAL_DIRECTORY_BYTES = 64 * 1024 * 1024;

interface CentralEntry {
  name: string;
  method: number;
  compressedSize: number;
  uncompressedSize: number;
  localOffset: number;
}

const readU16 = (view: DataView, offset: number): number =>
  view.getUint16(offset, true);
const readU32 = (view: DataView, offset: number): number =>
  view.getUint32(offset, true);

const blobBytes = async (blob: Blob): Promise<Uint8Array> =>
  new Uint8Array(await blob.arrayBuffer());

export class ZipArchive {
  private readonly blob: Blob;
  private readonly entries: Map<string, CentralEntry>;

  private constructor(blob: Blob, entries: Map<string, CentralEntry>) {
    this.blob = blob;
    this.entries = entries;
  }

  static async open(blob: Blob): Promise<ZipArchive> {
    if (blob.size < EOCD_MIN_SIZE) {
      throw new ZipReaderError("file is too small to be a zip archive");
    }
    const tailSize = Math.min(blob.size, EOCD_MIN_SIZE + MAX_COMMENT);
    const tailStart = blob.size - tailSize;
    const tail = await blobBytes(blob.slice(tailStart));
    const tailView = new DataView(
      tail.buffer,
      tail.byteOffset,
      tail.byteLength
    );
    let eocd = -1;
    for (let i = tail.length - EOCD_MIN_SIZE; i >= 0; i--) {
      if (tailView.getUint32(i, true) === EOCD_SIGNATURE) {
        const commentLength = tailView.getUint16(i + 20, true);
        if (i + EOCD_MIN_SIZE + commentLength === tail.length) {
          eocd = i;
          break;
        }
      }
    }
    if (eocd < 0) {
      throw new ZipReaderError("not a zip archive (end record not found)");
    }
    const diskNumber = tailView.getUint16(eocd + 4, true);
    const cdStartDisk = tailView.getUint16(eocd + 6, true);
    const entryCount = tailView.getUint16(eocd + 10, true);
    const cdSize = tailView.getUint32(eocd + 12, true);
    const cdOffset = tailView.getUint32(eocd + 16, true);
    if (diskNumber !== 0 || cdStartDisk !== 0) {
      throw new ZipReaderError("multi-disk zip archives are not supported");
    }
    if (
      entryCount === 0xffff ||
      cdSize === 0xffffffff ||
      cdOffset === 0xffffffff
    ) {
      throw new ZipReaderError("ZIP64 archives are not supported");
    }
    if (entryCount > MAX_ENTRIES) {
      throw new ZipReaderError(`zip has too many entries (${entryCount})`);
    }
    if (cdSize > MAX_CENTRAL_DIRECTORY_BYTES) {
      throw new ZipReaderError("zip central directory is too large");
    }
    if (cdOffset + cdSize > blob.size) {
      throw new ZipReaderError("zip central directory is out of bounds");
    }

    const directory = await blobBytes(blob.slice(cdOffset, cdOffset + cdSize));
    const view = new DataView(
      directory.buffer,
      directory.byteOffset,
      directory.byteLength
    );
    const decoder = new TextDecoder();
    const entries = new Map<string, CentralEntry>();
    let cursor = 0;
    for (let index = 0; index < entryCount; index++) {
      if (cursor + 46 > directory.length) {
        throw new ZipReaderError("zip central directory is truncated");
      }
      if (readU32(view, cursor) !== CENTRAL_SIGNATURE) {
        throw new ZipReaderError("zip central directory entry is corrupt");
      }
      const flags = readU16(view, cursor + 8);
      const method = readU16(view, cursor + 10);
      const compressedSize = readU32(view, cursor + 20);
      const uncompressedSize = readU32(view, cursor + 24);
      const nameLength = readU16(view, cursor + 28);
      const extraLength = readU16(view, cursor + 30);
      const commentLength = readU16(view, cursor + 32);
      const localOffset = readU32(view, cursor + 42);
      const nameStart = cursor + 46;
      const next = nameStart + nameLength + extraLength + commentLength;
      if (next > directory.length) {
        throw new ZipReaderError("zip central directory entry is truncated");
      }
      const name = decoder.decode(
        directory.subarray(nameStart, nameStart + nameLength)
      );
      cursor = next;

      if ((flags & 0x1) !== 0) {
        throw new ZipReaderError(`zip entry "${name}" is encrypted`);
      }
      if (method !== 0 && method !== 8) {
        throw new ZipReaderError(
          `zip entry "${name}" uses unsupported compression method ${method}`
        );
      }
      if (
        compressedSize === 0xffffffff ||
        uncompressedSize === 0xffffffff ||
        localOffset === 0xffffffff
      ) {
        throw new ZipReaderError("ZIP64 entries are not supported");
      }
      if (uncompressedSize > MAX_ENTRY_BYTES) {
        throw new ZipReaderError(`zip entry "${name}" is too large`);
      }
      if (name.endsWith("/")) continue;
      if (!isSafeMemberPath(name)) {
        throw new ZipReaderError(`zip entry has an unsafe path: "${name}"`);
      }
      if (entries.has(name)) {
        throw new ZipReaderError(`zip entry "${name}" is duplicated`);
      }
      if (localOffset + 30 + compressedSize > blob.size) {
        throw new ZipReaderError(`zip entry "${name}" is out of bounds`);
      }
      entries.set(name, {
        name,
        method,
        compressedSize,
        uncompressedSize,
        localOffset,
      });
    }
    if (entries.size === 0) {
      throw new ZipReaderError("zip archive has no files");
    }
    return new ZipArchive(blob, entries);
  }

  has(path: string): boolean {
    return this.entries.has(path);
  }

  names(): string[] {
    return [...this.entries.keys()].sort();
  }

  async readText(path: string): Promise<string> {
    const bytes = await this.readBytes(path);
    return new TextDecoder().decode(bytes);
  }

  async readBytes(path: string): Promise<Uint8Array> {
    const entry = this.entries.get(path);
    if (!entry) {
      throw new ZipReaderError(`zip entry "${path}" is missing`);
    }
    const header = new DataView(
      (
        await blobBytes(
          this.blob.slice(entry.localOffset, entry.localOffset + 30)
        )
      ).buffer
    );
    if (header.getUint32(0, true) !== LOCAL_SIGNATURE) {
      throw new ZipReaderError(`zip entry "${path}" has a corrupt header`);
    }
    const nameLength = header.getUint16(26, true);
    const extraLength = header.getUint16(28, true);
    const dataStart = entry.localOffset + 30 + nameLength + extraLength;
    const dataEnd = dataStart + entry.compressedSize;
    if (dataEnd > this.blob.size) {
      throw new ZipReaderError(`zip entry "${path}" is out of bounds`);
    }
    const compressed = await blobBytes(this.blob.slice(dataStart, dataEnd));
    if (entry.method === 0) {
      return compressed;
    }
    if (typeof DecompressionStream === "undefined") {
      throw new ZipReaderError(
        "this browser cannot decompress deflated zip entries (DecompressionStream is unavailable)"
      );
    }
    const compressedBuffer = compressed.buffer.slice(
      compressed.byteOffset,
      compressed.byteOffset + compressed.byteLength
    ) as ArrayBuffer;
    const stream = new Blob([compressedBuffer])
      .stream()
      .pipeThrough(new DecompressionStream("deflate-raw"));
    const inflated = new Uint8Array(await new Response(stream).arrayBuffer());
    if (
      entry.uncompressedSize !== 0 &&
      inflated.length !== entry.uncompressedSize
    ) {
      throw new ZipReaderError(`zip entry "${path}" failed to inflate`);
    }
    return inflated;
  }
}
