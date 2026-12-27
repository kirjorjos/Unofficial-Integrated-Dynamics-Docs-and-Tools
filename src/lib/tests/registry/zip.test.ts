import { deflateRawSync } from "node:zlib";
import { ZipArchive, ZipReaderError } from "lib/registry/zip";

interface TestEntry {
  name: string;
  data: Uint8Array | string;
  method?: number;
}

const crcTable = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    table[n] = c >>> 0;
  }
  return table;
})();

const crc32 = (bytes: Uint8Array): number => {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc = crcTable[(crc ^ byte) & 0xff]! ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
};

const buildZip = (entries: TestEntry[]): Blob => {
  const chunks: Buffer[] = [];
  const central: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const raw =
      typeof entry.data === "string"
        ? Buffer.from(entry.data, "utf8")
        : Buffer.from(entry.data);
    const method = entry.method ?? 0;
    const compressed = method === 8 ? deflateRawSync(raw) : raw;
    const crc = crc32(raw);

    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4);
    local.writeUInt16LE(0, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(0, 10);
    local.writeUInt16LE(0, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(compressed.length, 18);
    local.writeUInt32LE(raw.length, 22);
    local.writeUInt16LE(name.length, 26);
    local.writeUInt16LE(0, 28);
    chunks.push(local, name, compressed);

    const cd = Buffer.alloc(46);
    cd.writeUInt32LE(0x02014b50, 0);
    cd.writeUInt16LE(20, 4);
    cd.writeUInt16LE(20, 6);
    cd.writeUInt16LE(0, 8);
    cd.writeUInt16LE(method, 10);
    cd.writeUInt16LE(0, 12);
    cd.writeUInt16LE(0, 14);
    cd.writeUInt32LE(crc, 16);
    cd.writeUInt32LE(compressed.length, 20);
    cd.writeUInt32LE(raw.length, 24);
    cd.writeUInt16LE(name.length, 28);
    cd.writeUInt16LE(0, 30);
    cd.writeUInt16LE(0, 32);
    cd.writeUInt16LE(0, 34);
    cd.writeUInt16LE(0, 36);
    cd.writeUInt32LE(0, 38);
    cd.writeUInt32LE(offset, 42);
    central.push(cd, name);

    offset += local.length + name.length + compressed.length;
  }
  const cdBuffer = Buffer.concat(central);
  const eocd = Buffer.alloc(22);
  eocd.writeUInt32LE(0x06054b50, 0);
  eocd.writeUInt16LE(0, 4);
  eocd.writeUInt16LE(0, 6);
  eocd.writeUInt16LE(entries.length, 8);
  eocd.writeUInt16LE(entries.length, 10);
  eocd.writeUInt32LE(cdBuffer.length, 12);
  eocd.writeUInt32LE(offset, 16);
  eocd.writeUInt16LE(0, 20);
  const merged = Buffer.concat([...chunks, cdBuffer, eocd]);
  const copy = new Uint8Array(merged.length);
  copy.set(merged);
  return new Blob([copy.buffer]);
};

describe("ZipArchive", () => {
  it("testReadsStoredAndDeflatedEntries", async () => {
    const zip = await ZipArchive.open(
      buildZip([
        { name: "stored.txt", data: "hello" },
        { name: "dir/deflated.json", data: '{"ok":true}', method: 8 },
      ])
    );
    expect(zip.names()).toEqual(["dir/deflated.json", "stored.txt"]);
    expect(zip.has("stored.txt")).toBe(true);
    expect(await zip.readText("stored.txt")).toBe("hello");
    expect(await zip.readText("dir/deflated.json")).toBe('{"ok":true}');
  });

  it("testReadsBinaryEntryBytes", async () => {
    const bytes = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1, 2, 3]);
    const zip = await ZipArchive.open(
      buildZip([{ name: "icon.png", data: bytes, method: 8 }])
    );
    expect(Array.from(await zip.readBytes("icon.png"))).toEqual(
      Array.from(bytes)
    );
  });

  it("testRejectsMalformedZip", async () => {
    await expect(
      ZipArchive.open(new Blob(["this is not a zip archive"]))
    ).rejects.toThrow(ZipReaderError);
  });

  it("testRejectsMissingEntry", async () => {
    const zip = await ZipArchive.open(buildZip([{ name: "a.txt", data: "a" }]));
    await expect(zip.readText("missing.txt")).rejects.toThrow(/is missing/);
  });

  it("testRejectsUnsafeEntryPaths", async () => {
    await expect(
      ZipArchive.open(buildZip([{ name: "../escape.txt", data: "x" }]))
    ).rejects.toThrow(/unsafe path/);
    await expect(
      ZipArchive.open(buildZip([{ name: "/absolute.txt", data: "x" }]))
    ).rejects.toThrow(/unsafe path/);
  });

  it("testRejectsEncryptedEntries", async () => {
    const blob = buildZip([{ name: "a.txt", data: "a" }]);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const localFlags = new DataView(bytes.buffer, bytes.byteOffset + 6, 2);
    localFlags.setUint16(0, 1, true);
    const centralOffset = bytes.findIndex(
      (_, index) =>
        index + 4 <= bytes.length &&
        new DataView(bytes.buffer).getUint32(index, true) === 0x02014b50
    );
    const centralFlags = new DataView(bytes.buffer, centralOffset + 8, 2);
    centralFlags.setUint16(0, 1, true);
    await expect(ZipArchive.open(new Blob([bytes]))).rejects.toThrow(
      /encrypted/
    );
  });

  it("testRejectsTooSmallFile", async () => {
    await expect(ZipArchive.open(new Blob(["tiny"]))).rejects.toThrow(
      /too small/
    );
  });

  it("testSkipsDirectoryEntries", async () => {
    const zip = await ZipArchive.open(
      buildZip([
        { name: "dir/", data: "" },
        { name: "dir/file.txt", data: "hello" },
      ])
    );
    expect(zip.names()).toEqual(["dir/file.txt"]);
  });

  it("testRejectsEmptyDuplicateAndUnsupportedArchives", async () => {
    await expect(ZipArchive.open(buildZip([]))).rejects.toThrow(/has no files/);
    await expect(
      ZipArchive.open(
        buildZip([
          { name: "a.txt", data: "a" },
          { name: "a.txt", data: "b" },
        ])
      )
    ).rejects.toThrow(/is duplicated/);
    await expect(
      ZipArchive.open(buildZip([{ name: "a.txt", data: "a", method: 99 }]))
    ).rejects.toThrow(/unsupported compression method 99/);
  });

  it("testRejectsCorruptHeadersAndMismatchedSizes", async () => {
    const deflated = buildZip([{ name: "a.txt", data: "hello", method: 8 }]);
    const bytes = new Uint8Array(await deflated.arrayBuffer());
    const centralOffset = bytes.findIndex(
      (_, index) =>
        index + 4 <= bytes.length &&
        new DataView(bytes.buffer).getUint32(index, true) === 0x02014b50
    );
    new DataView(bytes.buffer).setUint32(centralOffset + 24, 6, true);
    const zip = await ZipArchive.open(new Blob([bytes]));
    await expect(zip.readText("a.txt")).rejects.toThrow(/failed to inflate/);

    const localCorrupt = new Uint8Array(await deflated.arrayBuffer());
    new DataView(localCorrupt.buffer).setUint32(0, 0, true);
    const localZip = await ZipArchive.open(new Blob([localCorrupt]));
    await expect(localZip.readText("a.txt")).rejects.toThrow(/corrupt header/);
  });

  it("testRejectsUnsupportedArchiveVariants", async () => {
    const base = new Uint8Array(
      await buildZip([{ name: "a.txt", data: "a" }]).arrayBuffer()
    );
    const eocdOffset = base.length - 22;
    const multiDisk = new Uint8Array(base);
    new DataView(multiDisk.buffer).setUint16(eocdOffset + 4, 1, true);
    await expect(ZipArchive.open(new Blob([multiDisk]))).rejects.toThrow(
      /multi-disk/
    );

    const zip64 = new Uint8Array(base);
    new DataView(zip64.buffer).setUint32(eocdOffset + 12, 0xffffffff, true);
    await expect(ZipArchive.open(new Blob([zip64]))).rejects.toThrow(/ZIP64/);

    const outOfBounds = new Uint8Array(base);
    new DataView(outOfBounds.buffer).setUint32(
      eocdOffset + 16,
      base.length,
      true
    );
    await expect(ZipArchive.open(new Blob([outOfBounds]))).rejects.toThrow(
      /out of bounds/
    );

    const tooMany = new Uint8Array(base);
    new DataView(tooMany.buffer).setUint16(eocdOffset + 10, 2, true);
    await expect(ZipArchive.open(new Blob([tooMany]))).rejects.toThrow(
      /truncated/
    );
  });

  it("testRejectsDeflatedEntryWithoutDecompressionStream", async () => {
    const zip = await ZipArchive.open(
      buildZip([{ name: "a.txt", data: "hello", method: 8 }])
    );
    const original = globalThis.DecompressionStream;
    Object.defineProperty(globalThis, "DecompressionStream", {
      value: undefined,
      configurable: true,
    });
    try {
      await expect(zip.readText("a.txt")).rejects.toThrow(
        /DecompressionStream is unavailable/
      );
    } finally {
      Object.defineProperty(globalThis, "DecompressionStream", {
        value: original,
        configurable: true,
      });
    }
  });
});
