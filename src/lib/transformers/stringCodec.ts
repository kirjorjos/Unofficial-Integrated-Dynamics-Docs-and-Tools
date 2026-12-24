import { localize } from "lib/i18n/messages";
import {
  BitReader,
  BitWriter,
  readVarUint,
  writeVarUint,
} from "lib/transformers/bitStream";

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

const recordString = (value: string): void => {
  const sink = (globalThis as Record<string, unknown>)["__STRING_SINK__"] as
    | string[]
    | undefined;
  if (sink) sink.push(value);
};

const writeString = (writer: BitWriter, value: string) => {
  recordString(value);
  const asciiOnly = [...value].every((c) => c.charCodeAt(0) <= 127);
  writer.writeBit(asciiOnly);
  if (asciiOnly) {
    writeVarUint(writer, value.length);
    for (let i = 0; i < value.length; i++) {
      writer.writeBits(value.charCodeAt(i), 7);
    }
  } else {
    const bytes = textEncoder.encode(value);
    writeVarUint(writer, bytes.length);
    writer.writeBytes(bytes);
  }
};

const CLUSTERED_SYMBOLS = [
  " ",
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  ",",
  ".",
  ":",
  ";",
  "-",
  "_",
  "<",
  ">",
  "=",
] as const;

const writeClusteredString = (writer: BitWriter, value: string) => {
  const asciiOnly = [...value].every((c) => c.charCodeAt(0) <= 127);
  if (!asciiOnly) {
    writer.writeBit(false); // legacy format
    writeString(writer, value);
    return;
  }
  writer.writeBit(true); // clustered format
  writeClusteredChars(writer, value);
};

const writeClusteredChars = (writer: BitWriter, value: string) => {
  writeVarUint(writer, value.length);
  for (const c of value) {
    const code = c.charCodeAt(0);
    if (code >= 97 && code <= 122) {
      writer.writeBit(false);
      writer.writeBits(code - 97, 5);
    } else if (code >= 65 && code <= 90) {
      writer.writeBits(0b10, 2);
      writer.writeBits(code - 65, 5);
    } else if (code >= 48 && code <= 57) {
      writer.writeBits(0b110, 3);
      writer.writeBits(code - 48, 4);
    } else {
      const idx = CLUSTERED_SYMBOLS.indexOf(
        c as (typeof CLUSTERED_SYMBOLS)[number]
      );
      if (idx !== -1) {
        writer.writeBits(0b1110, 4);
        writer.writeBits(idx, 4);
      } else {
        writer.writeBits(0b1111, 4);
        writer.writeBits(code, 7);
      }
    }
  }
};

const readClusteredString = (reader: BitReader): string => {
  if (!reader.readBit()) return readString(reader); // legacy format
  return readClusteredChars(reader);
};

const readClusteredChar = (reader: BitReader): string => {
  if (!reader.readBit()) return String.fromCharCode(97 + reader.readNumber(5));
  if (!reader.readBit()) return String.fromCharCode(65 + reader.readNumber(5));
  if (!reader.readBit()) return String.fromCharCode(48 + reader.readNumber(4));
  if (!reader.readBit()) return CLUSTERED_SYMBOLS[reader.readNumber(4)]!;
  return String.fromCharCode(reader.readNumber(7));
};

const readClusteredChars = (reader: BitReader): string => {
  const length = readVarUint(reader);
  let result = "";
  for (let i = 0; i < length; i++) result += readClusteredChar(reader);
  return result;
};

const writeDefName = (writer: BitWriter, name: string) => {
  const chars = [...name];
  const asciiOnly = chars.every((c) => c.charCodeAt(0) <= 127);
  if (asciiOnly && name.length < 128) {
    let clusteredBits = 0;
    for (const c of chars) {
      const code = c.charCodeAt(0);
      if (code >= 97 && code <= 122) clusteredBits += 6;
      else if (code >= 65 && code <= 90) clusteredBits += 7;
      else if (code >= 48 && code <= 57) clusteredBits += 7;
      else if (
        CLUSTERED_SYMBOLS.includes(c as (typeof CLUSTERED_SYMBOLS)[number])
      )
        clusteredBits += 8;
      else clusteredBits += 11;
    }
    if (clusteredBits < 7 * chars.length - 1) {
      writer.writeBit(true); // 11: clustered
      writer.writeBit(true);
      writeClusteredChars(writer, name);
      return;
    }
    writer.writeBit(true); // 10: legacy ASCII (identical to old writeString)
    writeVarUint(writer, name.length);
    for (let i = 0; i < name.length; i++) {
      writer.writeBits(name.charCodeAt(i), 7);
    }
    return;
  }
  writer.writeBit(false);
  const bytes = textEncoder.encode(name);
  writeVarUint(writer, bytes.length);
  writer.writeBytes(bytes);
};

const readDefName = (reader: BitReader): string => {
  if (!reader.readBit()) {
    return textDecoder.decode(reader.readBytes(readVarUint(reader)));
  }
  if (reader.readBit()) return readClusteredChars(reader);
  const length = reader.readNumber(7);
  let result = "";
  for (let i = 0; i < length; i++) {
    result += String.fromCharCode(reader.readNumber(7));
  }
  return result;
};

const readString = (reader: BitReader): string => {
  const isAscii = reader.readBit();
  const length = readVarUint(reader);
  if (isAscii) {
    let result = "";
    for (let i = 0; i < length; i++) {
      result += String.fromCharCode(reader.readNumber(7));
    }
    return result;
  }
  return textDecoder.decode(reader.readBytes(length));
};

export interface LegacyStringCodec {
  readonly id: number;
  writeString(writer: BitWriter, value: string): void;
  readString(reader: BitReader): string;
  writeClusteredString(writer: BitWriter, value: string): void;
  readClusteredString(reader: BitReader): string;
  readClusteredChar(reader: BitReader): string;
  writeDefName(writer: BitWriter, value: string): void;
  readDefName(reader: BitReader): string;
}

const LEGACY_EN_US_STRING_CODEC: LegacyStringCodec = {
  id: 0,
  writeString,
  readString,
  writeClusteredString,
  readClusteredString,
  readClusteredChar,
  writeDefName,
  readDefName,
};

const uniqueChars = (value: string): string[] => [...new Set([...value])];

// Latin letters used by German, Spanish, French and Portuguese. The codec
// below keeps every one of these out of the 27-bit Unicode escape path.
const LATIN_ALPHABET = uniqueChars(
  "äöüßÄÖÜñÑáéíóúÁÉÍÓÚàâæçèêëîïôœùûÿÀÂÆÇÈÊËÎÏÔŒÙÛŸ¿¡€"
);
const LATIN_ALPHABET_INDEX = new Map(
  LATIN_ALPHABET.map((char, index) => [char, index])
);

const LATIN_SYMBOLS = [
  " ",
  "(",
  ")",
  "[",
  "]",
  "{",
  "}",
  ",",
  ".",
  ":",
  ";",
  "-",
  "_",
  "<",
  ">",
  "=",
  "\n",
  "\r",
  "\t",
  "!",
  "?",
  "/",
  "\\",
  "*",
  "+",
  "%",
  "&",
  "|",
  "'",
  '"',
  "~",
  "#",
] as const;

const writeLatinChar = (writer: BitWriter, char: string) => {
  const code = char.codePointAt(0)!;
  if (code >= 97 && code <= 122) {
    writer.writeBit(false);
    writer.writeBits(code - 97, 5);
    return;
  }
  if (code >= 65 && code <= 90) {
    writer.writeBits(0b10, 2);
    writer.writeBits(code - 65, 5);
    return;
  }
  if (code >= 48 && code <= 57) {
    writer.writeBits(0b110, 3);
    writer.writeBits(code - 48, 4);
    return;
  }

  const symbolIndex = LATIN_SYMBOLS.indexOf(
    char as (typeof LATIN_SYMBOLS)[number]
  );
  if (symbolIndex !== -1) {
    writer.writeBits(0b1110, 4);
    writer.writeBits(symbolIndex, 5);
    return;
  }

  const alphabetIndex = LATIN_ALPHABET_INDEX.get(char);
  if (alphabetIndex !== undefined) {
    writer.writeBits(0b11110, 5);
    writer.writeBits(alphabetIndex, 6);
    return;
  }

  writer.writeBits(0b111110, 6);
  writer.writeBits(code, 21);
};

const readLatinChar = (reader: BitReader): string => {
  if (!reader.readBit()) return String.fromCharCode(97 + reader.readNumber(5));
  if (!reader.readBit()) return String.fromCharCode(65 + reader.readNumber(5));
  if (!reader.readBit()) return String.fromCharCode(48 + reader.readNumber(4));
  if (!reader.readBit()) {
    const symbol = LATIN_SYMBOLS[reader.readNumber(5)];
    if (symbol === undefined) {
      throw new Error(
        localize("message.error.compressed.invalid-clustered-string-marker")
      );
    }
    return symbol;
  }
  if (!reader.readBit()) {
    const char = LATIN_ALPHABET[reader.readNumber(6)];
    if (char === undefined) {
      throw new Error(
        localize("message.error.compressed.invalid-clustered-string-marker")
      );
    }
    return char;
  }
  if (!reader.readBit()) {
    const codePoint = reader.readNumber(21);
    if (codePoint > 0x10ffff) {
      throw new Error(
        localize("message.error.compressed.invalid-clustered-string-marker")
      );
    }
    return String.fromCodePoint(codePoint);
  }
  throw new Error(
    localize("message.error.compressed.invalid-clustered-string-marker")
  );
};

const writeLatinPayload = (writer: BitWriter, value: string) => {
  const chars = [...value];
  writeVarUint(writer, chars.length);
  for (const char of chars) writeLatinChar(writer, char);
};

const readLatinPayload = (reader: BitReader): string => {
  const length = readVarUint(reader);
  let result = "";
  for (let i = 0; i < length; i++) result += readLatinChar(reader);
  return result;
};

const writeLatinString = (writer: BitWriter, value: string) => {
  recordString(value);
  writeLatinPayload(writer, value);
};

const writeLatinClusteredString = (writer: BitWriter, value: string) => {
  writer.writeBit(true);
  writeLatinPayload(writer, value);
};

const readLatinClusteredString = (reader: BitReader): string => {
  if (!reader.readBit()) {
    throw new Error(
      localize("message.error.compressed.invalid-clustered-string-marker")
    );
  }
  return readLatinPayload(reader);
};

const LEGACY_LATIN_STRING_CODEC: LegacyStringCodec = {
  id: 1,
  writeString: writeLatinString,
  readString: readLatinPayload,
  writeClusteredString: writeLatinClusteredString,
  readClusteredString: readLatinClusteredString,
  readClusteredChar: readLatinChar,
  writeDefName: writeLatinString,
  readDefName: readLatinPayload,
};

const legacyCodecs = new Map<number, LegacyStringCodec>([
  [LEGACY_EN_US_STRING_CODEC.id, LEGACY_EN_US_STRING_CODEC],
  [LEGACY_LATIN_STRING_CODEC.id, LEGACY_LATIN_STRING_CODEC],
]);

/** Look up a codec used by a version 2 payload. */
export const getLegacyStringCodec = (id: number): LegacyStringCodec => {
  const codec = legacyCodecs.get(id);
  if (codec === undefined) {
    throw new Error(
      localize(
        "message.error.compressed.unknown-compressed-string-codec-id-s",
        id
      )
    );
  }
  return codec;
};

export interface StringCodec {
  encode(value: string): number[];
  decode(bits: readonly number[]): string;
}

const encodeWith = (
  write: (writer: BitWriter, value: string) => void,
  value: string
): number[] => {
  const writer = new BitWriter();
  write(writer, value);
  return writer.toBits();
};

export const EN_US_STRING_CODEC: StringCodec = {
  encode: (value) => encodeWith(writeString, value),
  decode: (bits) => readString(BitReader.fromBits(bits)),
};

export const LATIN_STRING_CODEC: StringCodec = {
  encode: (value) => encodeWith(writeLatinString, value),
  decode: (bits) => readLatinPayload(BitReader.fromBits(bits)),
};

export const DEFAULT_STRING_CODEC = EN_US_STRING_CODEC;

const localeCodecs = new Map<string, StringCodec>();

const normalizeLocale = (locale: string): string => locale.replace(/-/g, "_");

export const registerLocaleStringCodec = (
  locale: string,
  codec: StringCodec
): void => {
  localeCodecs.set(normalizeLocale(locale), codec);
};

export const getStringCodecForLocale = (locale: string): StringCodec => {
  const normalized = normalizeLocale(locale);
  return (
    localeCodecs.get(normalized) ??
    localeCodecs.get(normalized.split("_")[0]!) ??
    DEFAULT_STRING_CODEC
  );
};

for (const locale of ["de", "de_DE", "es", "es_ES"]) {
  registerLocaleStringCodec(locale, LATIN_STRING_CODEC);
}
