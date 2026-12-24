import { localize } from "lib/i18n/messages";

export class BitWriter {
  private bits: number[] = [];

  writeBit(bit: boolean) {
    this.bits.push(bit ? 1 : 0);
  }

  writeBits(value: bigint | number, width: number) {
    const bigValue = typeof value === "bigint" ? value : BigInt(value);
    if (width < 0)
      throw new Error(
        localize("message.error.compressed.invalid-bit-width-s", width)
      );
    for (let i = width - 1; i >= 0; i--) {
      this.bits.push(Number((bigValue >> BigInt(i)) & 1n));
    }
  }

  writeBytes(bytes: Uint8Array) {
    for (const byte of bytes) {
      this.writeBits(byte, 8);
    }
  }

  toBits(): number[] {
    return [...this.bits];
  }

  toBase64URL(): string {
    const byteLength = Math.ceil(this.bits.length / 8);
    const bytes = new Uint8Array(byteLength);
    for (let i = 0; i < this.bits.length; i++) {
      if (this.bits[i]) {
        bytes[Math.floor(i / 8)]! |= 1 << (7 - (i % 8));
      }
    }
    let binary = "";
    for (const byte of bytes) {
      binary += String.fromCharCode(byte);
    }
    return btoa(binary)
      .replace(/\+/g, "-")
      .replace(/\//g, "_")
      .replace(/=+$/g, "");
  }
}

export class BitReader {
  private bits: number[];
  private pos = 0;

  static fromBits(bits: readonly number[]): BitReader {
    const reader = new BitReader("");
    reader.bits = [...bits];
    return reader;
  }

  constructor(base64URL: string) {
    const padded =
      base64URL + "=".repeat((4 - (base64URL.length % 4 || 4)) % 4);
    const binary = atob(padded.replace(/-/g, "+").replace(/_/g, "/"));
    this.bits = [];
    for (let i = 0; i < binary.length; i++) {
      const byte = binary.charCodeAt(i);
      for (let j = 7; j >= 0; j--) {
        this.bits.push((byte >> j) & 1);
      }
    }
  }

  readBit(): boolean {
    if (this.pos >= this.bits.length) {
      throw new Error(
        localize("message.error.compressed.unexpected-end-of-compressed-input")
      );
    }
    return this.bits[this.pos++] === 1;
  }

  readBits(width: number): bigint {
    if (width < 0)
      throw new Error(
        localize("message.error.compressed.invalid-bit-width-s", width)
      );
    let value = 0n;
    for (let i = 0; i < width; i++) {
      value = (value << 1n) | (this.readBit() ? 1n : 0n);
    }
    return value;
  }

  readNumber(width: number): number {
    const value = this.readBits(width);
    if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
      throw new Error(
        localize(
          "message.error.compressed.decoded-number-exceeds-safe-integer-width-s-bits",
          width
        )
      );
    }
    return Number(value);
  }

  readBytes(length: number): Uint8Array {
    const bytes = new Uint8Array(length);
    for (let i = 0; i < length; i++) {
      bytes[i] = this.readNumber(8);
    }
    return bytes;
  }

  isExhausted() {
    for (let i = this.pos; i < this.bits.length; i++) {
      if (this.bits[i] !== 0) return false;
    }
    return true;
  }
}

export const writeVarUint = (writer: BitWriter, value: bigint | number) => {
  let current = typeof value === "bigint" ? value : BigInt(value);
  if (current < 0n)
    throw new Error(
      localize(
        "message.error.compressed.varuint-can-not-encode-negative-values"
      )
    );
  const groups: bigint[] = [];
  do {
    groups.push(current & 0x7fn);
    current >>= 7n;
  } while (current > 0n);
  groups.reverse();
  for (let i = 0; i < groups.length; i++) {
    writer.writeBit(i < groups.length - 1);
    writer.writeBits(groups[i]!, 7);
  }
};

export const readVarUint = (reader: BitReader): number => {
  let value = 0n;
  while (true) {
    const hasMore = reader.readBit();
    value = (value << 7n) | reader.readBits(7);
    if (!hasMore) break;
  }
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) {
    throw new Error(
      localize(
        "message.error.compressed.decoded-varuint-exceeds-safe-integer-range"
      )
    );
  }
  return Number(value);
};
