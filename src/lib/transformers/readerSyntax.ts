import { localize } from "lib/i18n/messages";
import {
  InvalidArityParseError,
  StructuralParseError,
} from "lib/transformers/parseErrors";

type ReaderSyntaxFormat = "condensed" | "codeline";

type ReaderArg = { type: string; value?: unknown };

const BLOCK_ID_PATTERN = /^[a-z0-9_.-]+:[a-z0-9_./-]+$/i;

export const coerceReaderBlockArg = <T extends ReaderArg>(
  arg: T
): T | undefined => {
  if (arg.type === "Block") return arg;
  if (arg.type === "String") {
    const value = String(arg.value ?? "").trim();
    if (BLOCK_ID_PATTERN.test(value)) {
      return { type: "Block", value: { id: value } } as unknown as T;
    }
  }
  return undefined;
};

export const parseReaderConstructorArgs = <T extends ReaderArg>(
  args: T[],
  format: ReaderSyntaxFormat
): { partId?: string; block?: T } => {
  const prefix = `message.error.${format}`;
  if (args.length > 2) {
    throw new InvalidArityParseError(
      localize(`${prefix}.reader-constructor-takes-at-most-one-part-id`)
    );
  }

  let partId: string | undefined;
  let block: T | undefined;
  for (const arg of args) {
    const blockArg = coerceReaderBlockArg(arg);
    if (blockArg) {
      if (block !== undefined) {
        throw new InvalidArityParseError(
          localize(`${prefix}.reader-constructor-takes-at-most-one-part-id`)
        );
      }
      block = blockArg;
      continue;
    }

    if (
      arg.type === "Integer" ||
      arg.type === "Long" ||
      arg.type === "Double" ||
      arg.type === "String"
    ) {
      if (partId !== undefined) {
        throw new InvalidArityParseError(
          localize(`${prefix}.reader-constructor-takes-at-most-one-part-id`)
        );
      }
      const value = String(arg.value ?? "");
      if (!/^\d+$/.test(value)) {
        throw new StructuralParseError(
          localize(
            `${prefix}.reader-part-id-must-be-a-non-negative-integer-got-s`,
            value
          )
        );
      }
      partId = value;
      continue;
    }

    throw new InvalidArityParseError(
      localize(`${prefix}.reader-part-id-must-be-a-literal-value`)
    );
  }

  return { partId, block };
};

export const parseReaderFunctionalArgs = <T extends ReaderArg>(
  args: T[],
  format: ReaderSyntaxFormat
): { block?: T; aspectArg: T; extraArgs: T[] } => {
  const prefix = `message.error.${format}`;
  if (args.length === 0) {
    throw new InvalidArityParseError(
      localize(`${prefix}.reader-constructor-requires-an-aspect`)
    );
  }
  const blockArg = coerceReaderBlockArg(args[0]!);
  if (blockArg) {
    if (args.length < 2) {
      throw new InvalidArityParseError(
        localize(`${prefix}.reader-constructor-requires-an-aspect`)
      );
    }
    return {
      block: blockArg,
      aspectArg: args[1]!,
      extraArgs: args.slice(2),
    };
  }
  return { aspectArg: args[0]!, extraArgs: args.slice(1) };
};

export const mergeReaderBlockAndSimulatedOutput = <T>(
  block: T | undefined,
  simulatedOutput: T | undefined,
  format: ReaderSyntaxFormat
): T | undefined => {
  if (block === undefined) return simulatedOutput;
  if (simulatedOutput !== undefined) {
    throw new InvalidArityParseError(
      localize(
        `message.error.${format}.reader-call-may-only-contain-one-simulated-output`
      )
    );
  }
  return block;
};
