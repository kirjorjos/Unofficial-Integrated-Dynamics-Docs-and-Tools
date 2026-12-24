import { localize } from "lib/i18n/messages";
import {
  BitReader,
  BitWriter,
  readVarUint,
  writeVarUint,
} from "lib/transformers/Compressed";

export interface TransformerSettings {
  initialVariableId: number;
  signatureDepth: number;
  depthLabels: boolean;
  arrowGlyph: "→" | "->";
  signatureLayout: "own-line" | "inline";
  inlinePlacement: "after" | "before";
  statementLayout: "same-line" | "newline";
  referenceStyle: "varId" | "refs";
  expandedRefForm: "varId" | "name";
  wrap: boolean;
  comments: boolean;
  variableWrapper: boolean;
  lambdaParamSugar: boolean;
  lambdaExpansionSteps: boolean;
  duplicateNames: "error" | "allow";
  operatorShadow: "error" | "warn";
  hardening: "inGame" | "full";
  hideOperatorWrappers: boolean;
  resolve: boolean;
  preferSourceNames: boolean;
  declarationCards: "ignore" | "add";
  materialize: boolean;
  labeller: boolean;
  outputShape: "cards" | "varstore";
  layout: "minimize" | "readable";
  indentation: number;
  cardIds: "preserve" | "remap";
  missingParts: "error" | "warn";
  conflicts: "error" | "warn";
  entityUuidSeed: number;
  targetTick: number;
}

export const DEFAULT_TRANSFORMER_SETTINGS: TransformerSettings = {
  initialVariableId: 0,
  signatureDepth: -1,
  depthLabels: false,
  arrowGlyph: "→",
  signatureLayout: "own-line",
  inlinePlacement: "after",
  statementLayout: "same-line",
  referenceStyle: "varId",
  expandedRefForm: "name",
  wrap: false,
  comments: false,
  variableWrapper: false,
  lambdaParamSugar: false,
  lambdaExpansionSteps: false,
  duplicateNames: "error",
  operatorShadow: "error",
  hardening: "inGame",
  hideOperatorWrappers: false,
  resolve: false,
  preferSourceNames: false,
  declarationCards: "ignore",
  materialize: false,
  labeller: false,
  outputShape: "cards",
  layout: "minimize",
  indentation: 2,
  cardIds: "remap",
  missingParts: "error",
  conflicts: "error",
  entityUuidSeed: 0,
  targetTick: 0,
};

export const MAX_INDENTATION = 16;

export const isDefaultSettings = (settings: TransformerSettings): boolean => {
  const { initialVariableId, ...rest } = settings;
  const { initialVariableId: _defaultId, ...defaultRest } =
    DEFAULT_TRANSFORMER_SETTINGS;
  void initialVariableId;
  void _defaultId;
  return (
    settings.initialVariableId ===
      DEFAULT_TRANSFORMER_SETTINGS.initialVariableId &&
    Object.keys(defaultRest).every(
      (key) =>
        (rest as Record<string, unknown>)[key] ===
        (defaultRest as Record<string, unknown>)[key]
    )
  );
};

const FLAG_ORDER: {
  bit: (s: TransformerSettings) => boolean;
}[] = [
  { bit: (s) => s.depthLabels }, // row 3
  { bit: (s) => s.arrowGlyph === "->" }, // row 4
  { bit: (s) => s.signatureLayout === "inline" }, // row 5
  { bit: (s) => s.inlinePlacement === "before" }, // row 6
  { bit: (s) => s.statementLayout === "newline" }, // row 7
  { bit: (s) => s.referenceStyle === "refs" }, // row 8
  { bit: (s) => s.expandedRefForm === "name" }, // row 9
  { bit: (s) => s.wrap }, // row 10
  { bit: (s) => s.comments }, // row 11
  { bit: (s) => s.variableWrapper }, // row 12
  { bit: (s) => s.lambdaParamSugar }, // row 13
  { bit: (s) => s.duplicateNames === "allow" }, // row 14
  { bit: (s) => s.hardening === "full" }, // row 15
  { bit: (s) => s.hideOperatorWrappers }, // row 16
  { bit: (s) => s.resolve }, // row 17
  { bit: (s) => s.preferSourceNames }, // row 18
  { bit: (s) => s.declarationCards === "add" }, // row 19
  { bit: (s) => s.materialize }, // row 20
  { bit: (s) => s.outputShape === "varstore" }, // row 21
  { bit: (s) => s.layout === "readable" }, // row 22
  { bit: (s) => s.cardIds === "preserve" }, // row 23
  { bit: (s) => s.missingParts === "warn" }, // row 24
  { bit: (s) => s.conflicts === "warn" }, // row 25
  { bit: (s) => s.labeller }, // row 26
  { bit: (s) => s.operatorShadow === "warn" }, // row 27
  { bit: (s) => s.lambdaExpansionSteps }, // row 28
];

const encodeDepth = (depth: number): number => (depth === -1 ? 0 : depth + 1);

const decodeDepth = (encoded: number): number =>
  encoded === 0 ? -1 : encoded - 1;

const slotIsIndentation = (outputFormat?: string): boolean =>
  outputFormat === "snbt";

export const encodeSettingsOpts = (
  settings: TransformerSettings,
  outputFormat?: string
): string | null => {
  if (isDefaultSettings(settings)) return null;

  const writer = new BitWriter();
  for (const { bit } of FLAG_ORDER) {
    writer.writeBit(bit(settings));
  }
  writeVarUint(
    writer,
    slotIsIndentation(outputFormat)
      ? Math.max(0, Math.trunc(settings.indentation))
      : encodeDepth(settings.signatureDepth)
  );
  writeVarUint(writer, Math.max(0, Math.trunc(settings.entityUuidSeed)));
  writeVarUint(writer, Math.max(0, Math.trunc(settings.targetTick)));
  return writer.toBase64URL();
};

export const decodeSettingsOpts = (
  opts: string | null,
  outputFormat?: string
): TransformerSettings => {
  if (!opts) return { ...DEFAULT_TRANSFORMER_SETTINGS };

  const settings: TransformerSettings = { ...DEFAULT_TRANSFORMER_SETTINGS };
  const reader = new BitReader(opts);

  const setterFor = (index: number, enabled: boolean): void => {
    switch (index) {
      case 0:
        settings.depthLabels = enabled;
        break;
      case 1:
        settings.arrowGlyph = enabled ? "->" : "→";
        break;
      case 2:
        settings.signatureLayout = enabled ? "inline" : "own-line";
        break;
      case 3:
        settings.inlinePlacement = enabled ? "before" : "after";
        break;
      case 4:
        settings.statementLayout = enabled ? "newline" : "same-line";
        break;
      case 5:
        settings.referenceStyle = enabled ? "refs" : "varId";
        break;
      case 6:
        settings.expandedRefForm = enabled ? "name" : "varId";
        break;
      case 7:
        settings.wrap = enabled;
        break;
      case 8:
        settings.comments = enabled;
        break;
      case 9:
        settings.variableWrapper = enabled;
        break;
      case 10:
        settings.lambdaParamSugar = enabled;
        break;
      case 11:
        settings.duplicateNames = enabled ? "allow" : "error";
        break;
      case 12:
        settings.hardening = enabled ? "full" : "inGame";
        break;
      case 13:
        settings.hideOperatorWrappers = enabled;
        break;
      case 14:
        settings.resolve = enabled;
        break;
      case 15:
        settings.preferSourceNames = enabled;
        break;
      case 16:
        settings.declarationCards = enabled ? "add" : "ignore";
        break;
      case 17:
        settings.materialize = enabled;
        break;
      case 18:
        settings.outputShape = enabled ? "varstore" : "cards";
        break;
      case 19:
        settings.layout = enabled ? "readable" : "minimize";
        break;
      case 20:
        settings.cardIds = enabled ? "preserve" : "remap";
        break;
      case 21:
        settings.missingParts = enabled ? "warn" : "error";
        break;
      case 22:
        settings.conflicts = enabled ? "warn" : "error";
        break;
      case 23:
        settings.labeller = enabled;
        break;
      case 24:
        settings.operatorShadow = enabled ? "warn" : "error";
        break;
      case 25:
        settings.lambdaExpansionSteps = enabled;
        break;
      default:
        break;
    }
  };

  for (let i = 0; i < FLAG_ORDER.length; i++) {
    setterFor(i, reader.readBit());
  }

  const slot = readVarUint(reader);
  if (slotIsIndentation(outputFormat)) settings.indentation = slot;
  else settings.signatureDepth = decodeDepth(slot);

  if (!reader.isExhausted()) {
    settings.entityUuidSeed = readVarUint(reader);
  }

  if (!reader.isExhausted()) {
    settings.targetTick = readVarUint(reader);
  }

  if (!reader.isExhausted()) {
    throw new Error(
      localize("message.error.parser.trailing-non-zero-bits-in-opts-param")
    );
  }

  return settings;
};
