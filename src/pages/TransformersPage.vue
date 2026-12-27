<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from "vue";
import {
  ASTToCodeLine,
  ASTToCompressed,
  ASTToCondensed,
  ASTToExpanded,
  ASTToExpandedWithSignatureOptions,
  CodeLineToAST,
  MLToAST,
  CompressedToAST,
  CondensedToAST,
  ExpandedToAST,
  decodeSettingsOpts,
  encodeSettingsOpts,
  DEFAULT_TRANSFORMER_SETTINGS,
  type TransformerSettings,
} from "lib";
import type {
  ExpandedSignatureOptions,
  ExpandedToASTOptions,
} from "lib/transformers/Expanded";
import type { ExpandedDisplayOptions } from "lib/transformers/Expanded";
import { ParsedSignature } from "lib/HelperClasses/ParsedSignature";
import { globalMap } from "lib/HelperClasses/TypeMap";
import FoldableExpandedOutput from "../components/FoldableExpandedOutput.vue";
import LogicProgrammerVisualOutput from "../components/LogicProgrammerVisualOutput.vue";
import TransformerInputDocs from "../components/TransformerInputDocs.vue";
import Tile from "../components/Tile.vue";
import TileGrid from "../components/TileGrid.vue";
import { FULL_TILE_SPAN } from "pages-lib/tileLayout";
import { settingHelpText } from "lib/transformers/settingHelp";
import { MAX_INDENTATION } from "lib/transformers/transformerSettings";
import {
  inputDocExampleInput,
  type InputDocExample,
} from "lib/transformers/inputDocs";
import { detectInputFormat } from "lib/transformers/detectFormat";
import type { TransformerFormatKey } from "lib/transformers/detectFormat";
import type { InputStateSection } from "lib/transformers/Compressed";
import {
  computeCodeLineOverlay,
  computeCondensedOverlay,
  computeExpandedOverlay,
  computeSnbtOverlay,
  discoverSignatureRestoreModes,
  stripAutoCurryVarNames,
} from "lib/transformers/inputState";
import { ASTToSnbt, snbtInputToAST } from "lib/transformers/snbtFormat";
import { astToGiveCommands } from "lib/transformers/astGiveCommands";
import { inputToGiveCommands } from "lib/transformers/giveCommands";
import { compressWithInputState } from "lib/transformers/Compressed";
import { getStringCodecForLocale } from "lib/transformers/stringCodec";
import { decodeTransformerUrlCode } from "lib/transformers/decodeUrlState";
import {
  buildInternalBugIssueUrl,
  INTERNAL_BUG_REPORT_HINT,
  isInternalBugMessage,
  setLastInternalBugDetail,
} from "lib/issueReporter";
import { InternalParseError } from "lib/transformers/parseErrors";
import { getActiveLocale, localize } from "lib/i18n";

type FormatKey = TransformerFormatKey;
type OutputFormatKey = Exclude<FormatKey, "compressed" | "ml"> | "visual";

const inputText = ref("");
const outputText = ref("");
const outputFormat = ref<OutputFormatKey>("condensed");
const displayedOutputFormat = ref<OutputFormatKey>("condensed");
const inputDirty = ref(false);
const safeToOverwriteInput = ref(true);
const status = ref("");
const outputError = ref("");
const lineNumberOffset = ref(0);
const inputEditor = ref<HTMLTextAreaElement | null>(null);
const expandedOutputViewer = ref<InstanceType<
  typeof FoldableExpandedOutput
> | null>(null);
const currentAst = ref<any>(null);
const settingsPanelOpen = ref(false);
const visualStepIds = ref<string[]>([]);
const outputWarnings = ref<string[]>([]);
let restoringState = false;
let loadingExample = false;

const settings = ref<TransformerSettings>({
  ...DEFAULT_TRANSFORMER_SETTINGS,
});

const initialVariableId = computed(() => settings.value.initialVariableId);
const currentStringCodec = () => getStringCodecForLocale(getActiveLocale());

type FormatFormatter = {
  label: string;
  toAST: (value: string, opts?: ExpandedToASTOptions) => TypeAST.AST;
  fromAST: (ast: TypeAST.AST) => string;
};

const canonicalFormatters: Record<FormatKey, FormatFormatter> = {
  condensed: {
    label: localize("ui.transformers.formats.condensed"),
    toAST: (value, opts) =>
      CondensedToAST(value, undefined, initialVariableId.value, false, true, {
        operatorShadow: opts?.operatorShadow,
        warnings: opts?.warnings,
      }),
    fromAST: (ast) => ASTToCondensed(ast, true, initialVariableId.value),
  },
  expanded: {
    label: localize("ui.transformers.formats.expanded"),
    toAST: (value, opts) => ExpandedToAST(value, initialVariableId.value, opts),
    fromAST: (ast) => ASTToExpanded(ast),
  },
  codeline: {
    label: localize("ui.transformers.formats.codeline"),
    toAST: (value, opts) =>
      CodeLineToAST(value, undefined, initialVariableId.value, false, true, {
        operatorShadow: opts?.operatorShadow,
        warnings: opts?.warnings,
      }),
    fromAST: (ast) => ASTToCodeLine(ast, true, initialVariableId.value),
  },
  compressed: {
    label: localize("ui.transformers.formats.compressed"),
    toAST: (value) => CompressedToAST(value, currentStringCodec()),
    fromAST: (ast) => ASTToCompressed(ast, currentStringCodec()),
  },
  snbt: {
    label: localize("ui.transformers.formats.snbt"),
    toAST: (value) =>
      snbtInputToAST(value, {
        missingParts: settings.value.missingParts,
        conflicts: settings.value.conflicts,
      }),
    fromAST: (ast) => ASTToSnbt(ast),
  },
  ml: {
    label: localize("ui.transformers.formats.ml"),
    toAST: (value) => MLToAST(value, initialVariableId.value),
    fromAST: (ast) => ASTToCondensed(ast, true, initialVariableId.value),
  },
};

const formatters: Record<FormatKey, FormatFormatter> = {
  condensed: {
    label: localize("ui.transformers.formats.condensed"),
    toAST: canonicalFormatters.condensed.toAST,
    fromAST: (ast) =>
      ASTToCondensed(ast, true, initialVariableId.value, false, {
        joinStatements:
          settings.value.statementLayout === "newline" ? "\n" : ";",
        refStyle: settings.value.referenceStyle,
        targetTick: settings.value.targetTick,
      }),
  },
  expanded: {
    label: localize("ui.transformers.formats.expanded"),
    toAST: canonicalFormatters.expanded.toAST,
    fromAST: (ast) =>
      ASTToExpandedWithSignatureOptions(
        ast,
        "Condensed",
        settingsToSigOpts(settings.value),
        settings.value.preferSourceNames,
        undefined,
        settingsToDisplayOpts(settings.value)
      ),
  },
  codeline: {
    label: localize("ui.transformers.formats.codeline"),
    toAST: canonicalFormatters.codeline.toAST,
    fromAST: (ast) =>
      ASTToCodeLine(ast, true, initialVariableId.value, {
        joinStatements:
          settings.value.statementLayout === "newline" ? "\n" : ";",
        refStyle: settings.value.referenceStyle,
      }),
  },
  compressed: canonicalFormatters.compressed,
  snbt: {
    label: localize("ui.transformers.formats.snbt"),
    toAST: canonicalFormatters.snbt.toAST,
    fromAST: (ast) =>
      detectInputFormat(inputText.value) === "snbt"
        ? inputToGiveCommands(inputText.value, snbtGiveOptions()).text
        : astToGiveCommands(ast, snbtGiveOptions()).text,
  },
  ml: canonicalFormatters.ml,
};

const snbtGiveOptions = () => ({
  materialize: settings.value.materialize,
  outputShape: settings.value.outputShape,
  layout: settings.value.layout,
  indentation: settings.value.indentation,
  cardIds: settings.value.cardIds,
  missingParts: settings.value.missingParts,
  conflicts: settings.value.conflicts,
  startVariableId: settings.value.initialVariableId,
  entityUuidSeed: settings.value.entityUuidSeed,
  targetTick: settings.value.targetTick,
});

const settingsToSigOpts = (
  s: TransformerSettings
): ExpandedSignatureOptions | null => ({
  depth: s.signatureDepth === -1 ? null : s.signatureDepth,
  labels: s.depthLabels,
  arrow: s.arrowGlyph,
  hideOperatorWrappers: s.hideOperatorWrappers,
  resolveAnys: s.hardening === "full",
});

const settingsToDisplayOpts = (
  s: TransformerSettings
): ExpandedDisplayOptions => ({
  signatureLayout: s.signatureLayout,
  inlinePlacement: s.inlinePlacement,
  expandedRefForm: s.expandedRefForm,
  variableWrapper: s.variableWrapper,
  lambdaParamSugar: s.lambdaParamSugar,
  lambdaExpansionSteps: s.lambdaExpansionSteps,
  comments: s.comments,
  joinStatements: s.statementLayout === "newline" ? "\n" : ";",
  refStyle: s.referenceStyle,
  resolve: s.resolve,
});

const outputFormatters: Record<
  OutputFormatKey,
  {
    label: string;
    fromAST: (ast: TypeAST.AST) => string;
  }
> = {
  condensed: formatters.condensed,
  expanded: formatters.expanded,
  codeline: formatters.codeline,
  snbt: formatters.snbt,
  visual: {
    label: localize("ui.transformers.formats.visual"),
    fromAST: (ast) =>
      ast.type === "NetworkCards"
        ? ASTToExpanded(ast)
        : ASTToCondensed(ast, true, initialVariableId.value),
  },
};

const formatOptions = Object.entries(outputFormatters).map(
  ([value, formatter]) => ({
    value: value as OutputFormatKey,
    label: formatter.label,
  })
);

const inputLineNumbers = computed(() => {
  const lineCount = Math.max(1, inputText.value.split("\n").length);
  return Array.from({ length: lineCount }, (_, index) => index + 1).join("\n");
});

const detectedInputFormat = computed<FormatKey | null>(() => {
  const raw = inputText.value;
  if (!raw.trim()) return null;
  return detectInputFormat(raw);
});

const canTransform = computed(() => inputText.value.trim().length > 0);
const canCopyOutput = computed(
  () =>
    !outputError.value &&
    (displayedOutputFormat.value === "visual"
      ? currentAst.value !== null
      : outputText.value.trim().length > 0)
);

const discoverVisualSteps = computed(
  () => displayedOutputFormat.value === "visual" && currentAst.value !== null
);

const onVisualSteps = (ids: string[]): void => {
  if (
    ids.length === visualStepIds.value.length &&
    ids.every((id, index) => id === visualStepIds.value[index])
  ) {
    return;
  }
  visualStepIds.value = ids;
};

watch(discoverVisualSteps, (active) => {
  if (!active) visualStepIds.value = [];
});
const syncLineNumberOffsetFromTextarea = (): void => {
  lineNumberOffset.value = inputEditor.value?.scrollTop ?? 0;
};

const syncLineNumberScroll = (event: Event): void => {
  lineNumberOffset.value = (event.target as HTMLTextAreaElement).scrollTop;
};

const renderOutput = (format: OutputFormatKey, ast: TypeAST.AST): string => {
  return outputFormatters[format].fromAST(ast);
};

const buildStateUrl = (
  code: string | null,
  format: OutputFormatKey | null = outputFormat.value
): string => {
  const url = new URL(window.location.href);

  if (code) {
    url.searchParams.set("code", code);
  } else {
    url.searchParams.delete("code");
  }

  if (format) {
    url.searchParams.set("output", format);
  } else {
    url.searchParams.delete("output");
  }

  const opts = encodeSettingsOpts(settings.value, outputFormat.value);
  if (opts !== null) {
    url.searchParams.set("opts", opts);
  } else {
    url.searchParams.delete("opts");
  }

  if (settings.value.initialVariableId !== 0) {
    url.searchParams.set("varId", String(settings.value.initialVariableId));
  } else {
    url.searchParams.delete("varId");
  }

  return url.toString();
};

const updateUrlState = (
  code: string | null,
  format: OutputFormatKey | null = outputFormat.value
): void => {
  window.history.replaceState({}, "", buildStateUrl(code, format));
};

const SIGNATURE_ARROW_VALUES: ExpandedSignatureOptions["arrow"][] = ["->", "→"];

const signatureCandidateOpts = (): (ExpandedSignatureOptions | null)[] => {
  const depths: ExpandedSignatureOptions["depth"][] = [null, 0, 1, 2, 3];
  const opts: (ExpandedSignatureOptions | null)[] = [null]; // baseline: full canonical
  for (const labels of [false, true]) {
    for (const arrow of SIGNATURE_ARROW_VALUES) {
      for (const depth of depths) {
        for (const hideOperatorWrappers of [false, true]) {
          opts.push({ depth, labels, arrow, hideOperatorWrappers });
        }
      }
    }
  }
  return opts;
};

const signatureCandidates = signatureCandidateOpts();

const pickExpandedSignatureRender = (
  rawInput: string,
  strippedAst: TypeAST.AST,
  ast: TypeAST.AST
): {
  canonicalInput: string;
  sigOpts: ExpandedSignatureOptions | undefined;
  modes: { name: string; opts: ExpandedSignatureOptions }[] | undefined;
} => {
  let bestCanonical = ASTToExpandedWithSignatureOptions(
    strippedAst,
    "Condensed",
    null,
    true
  );
  let bestSigOpts: ExpandedSignatureOptions | undefined;
  let bestLen = Infinity;

  for (const sigOpts of signatureCandidates) {
    const canonicalInput = ASTToExpandedWithSignatureOptions(
      strippedAst,
      "Condensed",
      sigOpts,
      true
    );
    const result = computeExpandedOverlay(
      rawInput,
      canonicalInput,
      sigOpts ?? undefined
    );
    if (result.mode !== 0) continue;
    const len = compressWithInputState(
      ast,
      "expanded",
      {
        format: "expanded",
        mode: "overlay",
        overlay: result.overlay,
      },
      currentStringCodec()
    ).length;
    if (len < bestLen) {
      bestLen = len;
      bestCanonical = canonicalInput;
      bestSigOpts = sigOpts ?? undefined;
    }
  }

  const winOpts = bestSigOpts ?? {
    depth: null,
    labels: false,
    arrow: "→",
    hideOperatorWrappers: false,
  };
  const modes = discoverSignatureRestoreModes(rawInput, strippedAst, winOpts);
  let adoptedModes: typeof modes | undefined;
  if (modes.length > 0) {
    const modesMap = new Map(modes.map((m) => [m.name, m.opts]));
    const canonicalInput = ASTToExpandedWithSignatureOptions(
      strippedAst,
      "Condensed",
      winOpts,
      true,
      modesMap
    );
    const result = computeExpandedOverlay(rawInput, canonicalInput, winOpts);
    if (result.mode === 0) {
      const overlay = { ...result.overlay, modes };
      const len = compressWithInputState(
        ast,
        "expanded",
        {
          format: "expanded",
          mode: "overlay",
          overlay,
        },
        currentStringCodec()
      ).length;
      if (len < bestLen) {
        bestLen = len;
        bestCanonical = canonicalInput;
        bestSigOpts = winOpts;
        adoptedModes = modes;
      }
    }
  }
  return {
    canonicalInput: bestCanonical,
    sigOpts: bestSigOpts,
    modes: adoptedModes,
  };
};

const buildInputStateSection = (
  rawInput: string,
  sourceFormat: FormatKey,
  ast: TypeAST.AST,
  outputKey: OutputFormatKey
): InputStateSection | null => {
  if (!rawInput.trim()) return null;
  if (sourceFormat === "compressed") return null;
  if (sourceFormat === "ml") {
    return { format: "ml", mode: "raw", rawText: rawInput };
  }

  const canonicalInput = canonicalFormatters[sourceFormat].fromAST(
    stripAutoCurryVarNames(CompressedToAST(ASTToCompressed(ast)))
  );
  if (canonicalInput === rawInput && sourceFormat === outputKey) {
    return null;
  }

  if (sourceFormat === "condensed") {
    const overlay = computeCondensedOverlay(rawInput, canonicalInput);
    if (overlay.mode === 0) {
      return { format: "condensed", mode: "overlay", overlay };
    }
    return { format: "condensed", mode: "raw", rawText: rawInput };
  }

  if (sourceFormat === "codeline") {
    const overlay = computeCodeLineOverlay(rawInput, canonicalInput);
    if (overlay.mode === 0) {
      return { format: "codeline", mode: "overlay", overlay };
    }
    return { format: "codeline", mode: "raw", rawText: rawInput };
  }

  if (sourceFormat === "expanded") {
    const strippedAst = stripAutoCurryVarNames(
      CompressedToAST(ASTToCompressed(ast))
    );
    const {
      canonicalInput: tunedCanonical,
      sigOpts,
      modes,
    } = pickExpandedSignatureRender(rawInput, strippedAst, ast);
    const overlay = computeExpandedOverlay(rawInput, tunedCanonical, sigOpts);
    if (overlay.mode === 0) {
      const withModes =
        modes && modes.length > 0
          ? { ...overlay.overlay, modes }
          : overlay.overlay;
      return { format: "expanded", mode: "overlay", overlay: withModes };
    }
    return { format: "expanded", mode: "raw", rawText: rawInput };
  }

  if (sourceFormat === "snbt") {
    const overlay = computeSnbtOverlay(rawInput, canonicalInput);
    if (overlay.mode === 0) {
      return { format: "snbt", mode: "overlay", overlay };
    }
    return { format: "snbt", mode: "raw", rawText: rawInput };
  }

  return null;
};

const buildUrlCode = (): string | null => {
  if (!currentAst.value) return null;
  const rawInput = inputText.value;
  const sourceFormat = detectInputFormat(rawInput);
  const inputState = buildInputStateSection(
    rawInput,
    sourceFormat,
    currentAst.value as TypeAST.AST,
    outputFormat.value
  );
  return inputState
    ? compressWithInputState(
        currentAst.value as TypeAST.AST,
        outputFormat.value,
        inputState,
        currentStringCodec()
      )
    : ASTToCompressed(currentAst.value as TypeAST.AST, currentStringCodec());
};

const outputErrorMessage = (error: unknown): string => {
  if (error instanceof InternalParseError) {
    setLastInternalBugDetail(error.detail);
  }
  return error instanceof Error ? error.message : String(error);
};

const outputErrorHref = computed<string | undefined>(() =>
  isInternalBugMessage(outputError.value)
    ? buildInternalBugIssueUrl({ reproUrl: reproUrl.value })
    : undefined
);

const reproUrl = computed<string | undefined>(() => {
  if (!currentAst.value || !inputText.value.trim()) return undefined;
  try {
    const code = buildUrlCode();
    if (!code) return undefined;
    return buildStateUrl(code);
  } catch {
    return undefined;
  }
});

const updateOutputFromAst = (
  ast: TypeAST.AST,
  format: OutputFormatKey = outputFormat.value
): boolean => {
  try {
    outputError.value = "";
    outputText.value = renderOutput(format, ast);
    return true;
  } catch (error) {
    outputText.value = "";
    outputError.value = outputErrorMessage(error);
    status.value = "";
    return false;
  }
};

watch(inputText, async () => {
  if (restoringState) return;
  safeToOverwriteInput.value = loadingExample;
  loadingExample = false;
  inputDirty.value = true;
  await nextTick();
  syncLineNumberOffsetFromTextarea();
});

watch(outputFormat, () => {
  if (inputDirty.value || !currentAst.value || outputError.value) return;
  if (!updateOutputFromAst(currentAst.value, outputFormat.value)) return;
  inputDirty.value = false;
  displayedOutputFormat.value = outputFormat.value;
  updateUrlState(buildUrlCode());
});

watch(
  settings,
  () => {
    const normalized = Number.isFinite(settings.value.initialVariableId)
      ? Math.max(0, Math.trunc(settings.value.initialVariableId))
      : 0;
    if (normalized !== settings.value.initialVariableId) {
      settings.value.initialVariableId = normalized;
      return;
    }

    const tick = Number.isFinite(settings.value.targetTick)
      ? Math.max(0, Math.trunc(settings.value.targetTick))
      : 0;
    if (tick !== settings.value.targetTick) {
      settings.value.targetTick = tick;
      return;
    }

    if (!inputDirty.value && currentAst.value && inputText.value.trim()) {
      transform();
      return;
    }
    if (!inputDirty.value) {
      updateUrlState(buildUrlCode());
    }
  },
  { deep: true }
);

const transform = (skipUrlUpdate: boolean = false): void => {
  try {
    globalMap.clear();
    ParsedSignature.resetTypeIDCounter();
    const rawInput = inputText.value; // untrimmed (no-trim rule)
    const sourceFormat = detectInputFormat(rawInput);
    const dupWarnings: string[] = [];
    let ast: TypeAST.AST;
    if (sourceFormat === "snbt") {
      outputWarnings.value = inputToGiveCommands(rawInput, {
        missingParts: settings.value.missingParts,
        conflicts: settings.value.conflicts,
        startVariableId: initialVariableId.value,
      }).warnings;
      ast = snbtInputToAST(rawInput, {
        missingParts: settings.value.missingParts,
        conflicts: settings.value.conflicts,
      });
    } else {
      outputWarnings.value = [];
      ast = canonicalFormatters[sourceFormat].toAST(rawInput, {
        allowDuplicateNames: settings.value.duplicateNames === "allow",
        warnings: dupWarnings,
        declarationCards: settings.value.declarationCards,
        operatorShadow: settings.value.operatorShadow,
      });
      if (outputFormat.value === "snbt") {
        outputWarnings.value = astToGiveCommands(
          ast,
          snbtGiveOptions()
        ).warnings;
      }
    }
    currentAst.value = ast;
    if (!updateOutputFromAst(ast, outputFormat.value)) return;
    inputDirty.value = false;
    displayedOutputFormat.value = outputFormat.value;
    const dupNote = dupWarnings.length > 0 ? ` ${dupWarnings.join(" ")}` : "";
    status.value =
      localize(
        "ui.common.status.detected",
        formatters[sourceFormat].label,
        outputFormatters[outputFormat.value].label
      ) + dupNote;
    if (skipUrlUpdate) return;
    const inputState = buildInputStateSection(
      rawInput,
      sourceFormat,
      ast,
      outputFormat.value
    );
    const code = inputState
      ? compressWithInputState(
          ast,
          outputFormat.value,
          inputState,
          currentStringCodec()
        )
      : ASTToCompressed(ast, currentStringCodec());
    updateUrlState(code);
  } catch (error) {
    outputText.value = "";
    outputError.value = outputErrorMessage(error);
    status.value = "";
    if (!skipUrlUpdate) {
      updateUrlState(null);
    }
  }
};

const copyOutput = async (): Promise<void> => {
  if (!canCopyOutput.value) return;

  const textToCopy =
    displayedOutputFormat.value === "expanded"
      ? (expandedOutputViewer.value?.getCopyText() ?? outputText.value)
      : displayedOutputFormat.value === "visual" && currentAst.value
        ? currentAst.value.type === "NetworkCards"
          ? ASTToExpanded(currentAst.value)
          : ASTToCondensed(currentAst.value, true, initialVariableId.value)
        : outputText.value;

  await navigator.clipboard.writeText(textToCopy);
  status.value = localize("ui.common.status.copiedOutput");
};

const settingEnabled = (setting: string): boolean => {
  const fmt = outputFormat.value;
  switch (setting) {
    case "varId":
    case "wrap":
    case "duplicateNames":
      return true;
    case "statementLayout":
      return fmt === "codeline" || fmt === "condensed";
    case "materialize":
    case "outputShape":
    case "layout":
    case "indentation":
    case "cardIds":
    case "missingParts":
    case "conflicts":
    case "entityUuidSeed":
      return fmt === "snbt";
    case "referenceStyle":
      return fmt === "codeline" || fmt === "condensed" || fmt === "expanded";
    case "signatureDepth":
    case "depthLabels":
    case "arrowGlyph":
    case "signatureLayout":
    case "inlinePlacement":
    case "expandedRefForm":
    case "comments":
    case "variableWrapper":
    case "lambdaParamSugar":
    case "lambdaExpansionSteps":
    case "hardening":
    case "hideOperatorWrappers":
    case "resolve":
    case "preferSourceNames":
      return fmt === "expanded";
    default:
      return true;
  }
};

const loadExample = (example: InputDocExample): void => {
  if (!safeToOverwriteInput.value) {
    const confirmed = window.confirm(
      localize("ui.common.confirm.replaceInput")
    );
    if (!confirmed) return;
  }
  loadingExample = true;
  if (example.output) {
    outputFormat.value = example.output;
  }
  inputText.value = inputDocExampleInput(example);
  transform();
};

onMounted(async () => {
  const url = new URL(window.location.href);
  const code = url.searchParams.get("code");
  const output = url.searchParams.get("output");

  const opts = url.searchParams.get("opts");
  if (opts !== null) {
    settings.value = decodeSettingsOpts(opts, output ?? undefined);
  }

  const varId = url.searchParams.get("varId");
  if (varId !== null) {
    const parsed = Number.parseInt(varId, 10);
    settings.value.initialVariableId =
      Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
  }

  if (
    output &&
    Object.prototype.hasOwnProperty.call(outputFormatters, output) &&
    output !== "compressed"
  ) {
    outputFormat.value = output as OutputFormatKey;
  }

  if (!code) return;

  const { ast, input } = decodeTransformerUrlCode(code, outputFormat.value, {
    initialVariableId: initialVariableId.value,
    codec: currentStringCodec(),
  });
  currentAst.value = ast;

  if (input !== null) {
    restoringState = true;
    inputText.value = input;
    await nextTick(); // let the (guarded) inputText watcher flush while restoring
    restoringState = false;
    transform(true);
    status.value = localize("ui.common.status.loadedState");
    return;
  }

  if (updateOutputFromAst(ast, outputFormat.value)) {
    inputDirty.value = false;
    displayedOutputFormat.value = outputFormat.value;
    status.value = localize("ui.common.status.loadedOutput");
  }
});
</script>

<template>
  <article class="doc-page">
    <LogicProgrammerVisualOutput
      v-if="discoverVisualSteps"
      :ast="currentAst"
      :start-variable-id="initialVariableId"
      operator-preview-mode="pattern"
      :labeller="settings.labeller"
      :target-tick="settings.targetTick"
      discovery-only
      @steps="onVisualSteps"
    />

    <TileGrid v-slot="{ resetLayout }">
      <Tile id="title" :span="FULL_TILE_SPAN">
        <div class="tile-title-block">
          <div class="tile-title-text">
            <h2>{{ localize("ui.transformers.title") }}</h2>
            <p>
              {{ localize("ui.transformers.subtitle") }}
            </p>
          </div>
          <div class="tile-actions">
            <button type="button" class="tile-reset" @click="resetLayout">
              {{ localize("ui.common.resetLayout") }}
            </button>
          </div>
        </div>
      </Tile>

      <Tile id="docs" :span="2">
        <TransformerInputDocs @load-example="loadExample" />
      </Tile>

      <Tile id="input" :span="2">
        <label class="field">
          <span>{{ localize("ui.transformers.input") }}</span>
          <span v-if="detectedInputFormat" class="format-hint">
            {{
              localize(
                "ui.common.detected",
                formatters[detectedInputFormat].label
              )
            }}
          </span>
          <div class="editor-shell input-editor-shell">
            <div class="line-number-column" aria-hidden="true">
              <pre
                class="line-numbers"
                v-text="inputLineNumbers"
                :style="{ transform: `translateY(-${lineNumberOffset}px)` }"
              />
            </div>
            <textarea
              ref="inputEditor"
              v-model="inputText"
              class="editor input-editor"
              :wrap="settings.wrap ? 'soft' : 'off'"
              spellcheck="false"
              :aria-label="localize('ui.transformers.inputAria')"
              @scroll="syncLineNumberScroll"
            />
          </div>
        </label>
      </Tile>

      <Tile id="settings" :span="1">
        <details class="settings-panel" :open="settingsPanelOpen">
          <summary
            class="settings-summary"
            @click.prevent="settingsPanelOpen = !settingsPanelOpen"
          >
            {{ localize("ui.common.settings") }}
          </summary>
          <div class="settings-body">
            <div class="settings-row">
              <label
                class="settings-label"
                for="setting-varid"
                :data-help="settingHelpText('initialVariableId')"
              >
                {{ localize("ui.transformers.settings.initialVariableId.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-varid"
                v-model.number="settings.initialVariableId"
                class="select"
                type="number"
                min="0"
                step="1"
                :aria-label="
                  localize('ui.transformers.settings.initialVariableId.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('materialize') }"
            >
              <label
                class="settings-label"
                for="setting-materialize"
                :data-help="settingHelpText('materialize')"
              >
                {{ localize("ui.transformers.settings.materialize.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-materialize"
                v-model="settings.materialize"
                type="checkbox"
                :disabled="!settingEnabled('materialize')"
                :aria-label="
                  localize('ui.transformers.settings.materialize.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('labeller') }"
            >
              <label
                class="settings-label"
                for="setting-labeller"
                :data-help="settingHelpText('labeller')"
              >
                {{ localize("ui.transformers.settings.labeller.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-labeller"
                v-model="settings.labeller"
                type="checkbox"
                :disabled="!settingEnabled('labeller')"
                :aria-label="localize('ui.transformers.settings.labeller.aria')"
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('targetTick') }"
            >
              <label
                class="settings-label"
                for="setting-target-tick"
                :data-help="settingHelpText('targetTick')"
              >
                {{ localize("ui.transformers.settings.targetTick.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-target-tick"
                v-model.number="settings.targetTick"
                class="select"
                type="number"
                min="0"
                step="1"
                :disabled="!settingEnabled('targetTick')"
                :aria-label="
                  localize('ui.transformers.settings.targetTick.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('outputShape') }"
            >
              <label
                class="settings-label"
                for="setting-output-shape"
                :data-help="settingHelpText('outputShape')"
              >
                {{ localize("ui.transformers.settings.outputShape.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-output-shape"
                v-model="settings.outputShape"
                class="select"
                :disabled="!settingEnabled('outputShape')"
                :aria-label="
                  localize('ui.transformers.settings.outputShape.aria')
                "
              >
                <option value="cards">
                  {{ localize("ui.transformers.settings.outputShape.cards") }}
                </option>
                <option value="varstore">
                  {{
                    localize("ui.transformers.settings.outputShape.varstore")
                  }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('layout') }"
            >
              <label
                class="settings-label"
                for="setting-layout"
                :data-help="settingHelpText('layout')"
              >
                {{ localize("ui.transformers.settings.layout.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-layout"
                v-model="settings.layout"
                class="select"
                :disabled="!settingEnabled('layout')"
                :aria-label="localize('ui.transformers.settings.layout.aria')"
              >
                <option value="minimize">
                  {{ localize("ui.transformers.settings.layout.minimize") }}
                </option>
                <option value="readable">
                  {{ localize("ui.transformers.settings.layout.readable") }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{
                disabled:
                  !settingEnabled('indentation') ||
                  settings.layout !== 'readable',
              }"
            >
              <label
                class="settings-label"
                for="setting-indentation"
                :data-help="settingHelpText('indentation')"
              >
                {{ localize("ui.transformers.settings.indentation.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-indentation"
                v-model.number="settings.indentation"
                class="select"
                type="number"
                min="0"
                :max="MAX_INDENTATION"
                step="1"
                :disabled="
                  !settingEnabled('indentation') ||
                  settings.layout !== 'readable'
                "
                :aria-label="
                  localize('ui.transformers.settings.indentation.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('entityUuidSeed') }"
            >
              <label
                class="settings-label"
                for="setting-entity-uuid-seed"
                :data-help="settingHelpText('entityUuidSeed')"
              >
                {{ localize("ui.transformers.settings.entityUuidSeed.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-entity-uuid-seed"
                v-model.number="settings.entityUuidSeed"
                class="select"
                type="number"
                min="0"
                step="1"
                :disabled="!settingEnabled('entityUuidSeed')"
                :aria-label="
                  localize('ui.transformers.settings.entityUuidSeed.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('cardIds') }"
            >
              <label
                class="settings-label"
                for="setting-card-ids"
                :data-help="settingHelpText('cardIds')"
              >
                {{ localize("ui.transformers.settings.cardIds.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-card-ids"
                v-model="settings.cardIds"
                class="select"
                :disabled="!settingEnabled('cardIds')"
                :aria-label="localize('ui.transformers.settings.cardIds.aria')"
              >
                <option value="remap">
                  {{ localize("ui.transformers.settings.cardIds.remap") }}
                </option>
                <option value="preserve">
                  {{ localize("ui.transformers.settings.cardIds.preserve") }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('missingParts') }"
            >
              <label
                class="settings-label"
                for="setting-missing-parts"
                :data-help="settingHelpText('missingParts')"
              >
                {{ localize("ui.transformers.settings.missingParts.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-missing-parts"
                v-model="settings.missingParts"
                class="select"
                :disabled="!settingEnabled('missingParts')"
                :aria-label="
                  localize('ui.transformers.settings.missingParts.aria')
                "
              >
                <option value="error">
                  {{ localize("ui.common.options.error") }}
                </option>
                <option value="warn">
                  {{ localize("ui.common.options.warn") }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('conflicts') }"
            >
              <label
                class="settings-label"
                for="setting-conflicts"
                :data-help="settingHelpText('conflicts')"
              >
                {{ localize("ui.transformers.settings.conflicts.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-conflicts"
                v-model="settings.conflicts"
                class="select"
                :disabled="!settingEnabled('conflicts')"
                :aria-label="
                  localize('ui.transformers.settings.conflicts.aria')
                "
              >
                <option value="error">
                  {{ localize("ui.common.options.error") }}
                </option>
                <option value="warn">
                  {{ localize("ui.transformers.settings.conflicts.warn") }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('signatureDepth') }"
            >
              <label
                class="settings-label"
                for="setting-depth"
                :data-help="settingHelpText('signatureDepth')"
              >
                {{ localize("ui.transformers.settings.signatureDepth.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-depth"
                v-model.number="settings.signatureDepth"
                class="select"
                type="number"
                min="-1"
                step="1"
                :disabled="!settingEnabled('signatureDepth')"
                :aria-label="
                  localize('ui.transformers.settings.signatureDepth.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('depthLabels') }"
            >
              <label
                class="settings-label"
                for="setting-labels"
                :data-help="settingHelpText('depthLabels')"
              >
                {{ localize("ui.transformers.settings.depthLabels.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-labels"
                v-model="settings.depthLabels"
                type="checkbox"
                :disabled="!settingEnabled('depthLabels')"
                :aria-label="
                  localize('ui.transformers.settings.depthLabels.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('arrowGlyph') }"
            >
              <label
                class="settings-label"
                for="setting-arrow"
                :data-help="settingHelpText('arrowGlyph')"
              >
                {{ localize("ui.transformers.settings.arrowGlyph.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-arrow"
                v-model="settings.arrowGlyph"
                class="select"
                :disabled="!settingEnabled('arrowGlyph')"
                :aria-label="
                  localize('ui.transformers.settings.arrowGlyph.aria')
                "
              >
                <option value="→">
                  {{ localize("ui.transformers.settings.arrowGlyph.unicode") }}
                </option>
                <option value="->">
                  {{ localize("ui.transformers.settings.arrowGlyph.ascii") }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('signatureLayout') }"
            >
              <label
                class="settings-label"
                for="setting-siglayout"
                :data-help="settingHelpText('signatureLayout')"
              >
                {{ localize("ui.transformers.settings.signatureLayout.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-siglayout"
                v-model="settings.signatureLayout"
                class="select"
                :disabled="!settingEnabled('signatureLayout')"
                :aria-label="
                  localize('ui.transformers.settings.signatureLayout.aria')
                "
              >
                <option value="own-line">
                  {{
                    localize("ui.transformers.settings.signatureLayout.ownLine")
                  }}
                </option>
                <option value="inline">
                  {{
                    localize("ui.transformers.settings.signatureLayout.inline")
                  }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{
                disabled:
                  !settingEnabled('inlinePlacement') ||
                  settings.signatureLayout !== 'inline',
              }"
            >
              <label
                class="settings-label"
                for="setting-inline-placement"
                :data-help="settingHelpText('inlinePlacement')"
              >
                {{ localize("ui.transformers.settings.inlinePlacement.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-inline-placement"
                v-model="settings.inlinePlacement"
                class="select"
                :disabled="
                  !settingEnabled('inlinePlacement') ||
                  settings.signatureLayout !== 'inline'
                "
                :aria-label="
                  localize('ui.transformers.settings.inlinePlacement.aria')
                "
              >
                <option value="after">
                  {{
                    localize("ui.transformers.settings.inlinePlacement.after")
                  }}
                </option>
                <option value="before">
                  {{
                    localize("ui.transformers.settings.inlinePlacement.before")
                  }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('statementLayout') }"
            >
              <label
                class="settings-label"
                for="setting-statement-layout"
                :data-help="settingHelpText('statementLayout')"
              >
                {{ localize("ui.transformers.settings.statementLayout.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-statement-layout"
                v-model="settings.statementLayout"
                class="select"
                :disabled="!settingEnabled('statementLayout')"
                :aria-label="
                  localize('ui.transformers.settings.statementLayout.aria')
                "
              >
                <option value="same-line">
                  {{
                    localize(
                      "ui.transformers.settings.statementLayout.sameLine"
                    )
                  }}
                </option>
                <option value="newline">
                  {{
                    localize("ui.transformers.settings.statementLayout.newline")
                  }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('referenceStyle') }"
            >
              <label
                class="settings-label"
                for="setting-ref-style"
                :data-help="settingHelpText('referenceStyle')"
              >
                {{ localize("ui.transformers.settings.referenceStyle.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-ref-style"
                v-model="settings.referenceStyle"
                class="select"
                :disabled="!settingEnabled('referenceStyle')"
                :aria-label="
                  localize('ui.transformers.settings.referenceStyle.aria')
                "
              >
                <option value="varId">
                  {{ localize("ui.common.options.varId") }}
                </option>
                <option value="refs">
                  {{ localize("ui.transformers.settings.referenceStyle.refs") }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('expandedRefForm') }"
            >
              <label
                class="settings-label"
                for="setting-expanded-ref-form"
                :data-help="settingHelpText('expandedRefForm')"
              >
                {{ localize("ui.transformers.settings.expandedRefForm.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-expanded-ref-form"
                v-model="settings.expandedRefForm"
                class="select"
                :disabled="!settingEnabled('expandedRefForm')"
                :aria-label="
                  localize('ui.transformers.settings.expandedRefForm.aria')
                "
              >
                <option value="varId">
                  {{ localize("ui.common.options.varId") }}
                </option>
                <option value="name">
                  {{
                    localize("ui.transformers.settings.expandedRefForm.name")
                  }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('wrap') }"
            >
              <label
                class="settings-label"
                for="setting-wrap"
                :data-help="settingHelpText('wrap')"
              >
                {{ localize("ui.transformers.settings.wrap.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-wrap"
                v-model="settings.wrap"
                class="select"
                :aria-label="localize('ui.transformers.settings.wrap.aria')"
              >
                <option :value="false">
                  {{ localize("ui.transformers.settings.wrap.scroll") }}
                </option>
                <option :value="true">
                  {{ localize("ui.transformers.settings.wrap.wrap") }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('comments') }"
            >
              <label
                class="settings-label"
                for="setting-comments"
                :data-help="settingHelpText('comments')"
              >
                {{ localize("ui.transformers.settings.comments.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-comments"
                v-model="settings.comments"
                type="checkbox"
                :disabled="!settingEnabled('comments')"
                :aria-label="localize('ui.transformers.settings.comments.aria')"
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('variableWrapper') }"
            >
              <label
                class="settings-label"
                for="setting-variable-wrapper"
                :data-help="settingHelpText('variableWrapper')"
              >
                {{ localize("ui.transformers.settings.variableWrapper.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-variable-wrapper"
                v-model="settings.variableWrapper"
                type="checkbox"
                :disabled="!settingEnabled('variableWrapper')"
                :aria-label="
                  localize('ui.transformers.settings.variableWrapper.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('lambdaParamSugar') }"
            >
              <label
                class="settings-label"
                for="setting-lambda-sugar"
                :data-help="settingHelpText('lambdaParamSugar')"
              >
                {{ localize("ui.transformers.settings.lambdaParamSugar.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-lambda-sugar"
                v-model="settings.lambdaParamSugar"
                type="checkbox"
                :disabled="!settingEnabled('lambdaParamSugar')"
                :aria-label="
                  localize('ui.transformers.settings.lambdaParamSugar.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('lambdaExpansionSteps') }"
            >
              <label
                class="settings-label"
                for="setting-lambda-steps"
                :data-help="settingHelpText('lambdaExpansionSteps')"
              >
                {{
                  localize(
                    "ui.transformers.settings.lambdaExpansionSteps.label"
                  )
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-lambda-steps"
                v-model="settings.lambdaExpansionSteps"
                type="checkbox"
                :disabled="!settingEnabled('lambdaExpansionSteps')"
                :aria-label="
                  localize('ui.transformers.settings.lambdaExpansionSteps.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('duplicateNames') }"
            >
              <label
                class="settings-label"
                for="setting-dup-names"
                :data-help="settingHelpText('duplicateNames')"
              >
                {{ localize("ui.transformers.settings.duplicateNames.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-dup-names"
                v-model="settings.duplicateNames"
                class="select"
                :aria-label="
                  localize('ui.transformers.settings.duplicateNames.aria')
                "
              >
                <option value="error">
                  {{ localize("ui.common.options.hardError") }}
                </option>
                <option value="allow">
                  {{
                    localize("ui.transformers.settings.duplicateNames.allow")
                  }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('operatorShadow') }"
            >
              <label
                class="settings-label"
                for="setting-operator-shadow"
                :data-help="settingHelpText('operatorShadow')"
              >
                {{ localize("ui.transformers.settings.operatorShadow.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-operator-shadow"
                v-model="settings.operatorShadow"
                class="select"
                :disabled="!settingEnabled('operatorShadow')"
                :aria-label="
                  localize('ui.transformers.settings.operatorShadow.aria')
                "
              >
                <option value="error">
                  {{ localize("ui.common.options.hardError") }}
                </option>
                <option value="warn">
                  {{
                    localize(
                      "ui.transformers.settings.operatorShadow.warnRename"
                    )
                  }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('hardening') }"
            >
              <label
                class="settings-label"
                for="setting-hardening"
                :data-help="settingHelpText('hardening')"
              >
                {{ localize("ui.transformers.settings.hardening.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <select
                id="setting-hardening"
                v-model="settings.hardening"
                class="select"
                :disabled="!settingEnabled('hardening')"
                :aria-label="
                  localize('ui.transformers.settings.hardening.aria')
                "
              >
                <option value="inGame">
                  {{ localize("ui.transformers.settings.hardening.inGame") }}
                </option>
                <option value="full">
                  {{ localize("ui.transformers.settings.hardening.full") }}
                </option>
              </select>
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('hideOperatorWrappers') }"
            >
              <label
                class="settings-label"
                for="setting-hide-op-wrappers"
                :data-help="settingHelpText('hideOperatorWrappers')"
              >
                {{
                  localize(
                    "ui.transformers.settings.hideOperatorWrappers.label"
                  )
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-hide-op-wrappers"
                v-model="settings.hideOperatorWrappers"
                type="checkbox"
                :disabled="!settingEnabled('hideOperatorWrappers')"
                :aria-label="
                  localize('ui.transformers.settings.hideOperatorWrappers.aria')
                "
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('resolve') }"
            >
              <label
                class="settings-label"
                for="setting-resolve"
                :data-help="settingHelpText('resolve')"
              >
                {{ localize("ui.transformers.settings.resolve.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-resolve"
                v-model="settings.resolve"
                type="checkbox"
                :disabled="!settingEnabled('resolve')"
                :aria-label="localize('ui.transformers.settings.resolve.aria')"
              />
            </div>

            <div
              class="settings-row"
              :class="{ disabled: !settingEnabled('preferSourceNames') }"
            >
              <label
                class="settings-label"
                for="setting-source-names"
                :data-help="settingHelpText('preferSourceNames')"
              >
                {{ localize("ui.transformers.settings.preferSourceNames.label")
                }}<sup class="settings-help-mark" aria-hidden="true">?</sup>
              </label>
              <input
                id="setting-source-names"
                v-model="settings.preferSourceNames"
                type="checkbox"
                :disabled="!settingEnabled('preferSourceNames')"
                :aria-label="
                  localize('ui.transformers.settings.preferSourceNames.aria')
                "
              />
            </div>
          </div>
        </details>
      </Tile>

      <Tile id="format" :span="1">
        <div class="transformer-actions">
          <label class="field">
            <span>{{ localize("ui.transformers.outputFormat") }}</span>
            <select
              v-model="outputFormat"
              class="select"
              :aria-label="localize('ui.transformers.outputFormat')"
            >
              <option
                v-for="option in formatOptions"
                :key="option.value"
                :value="option.value"
              >
                {{ option.label }}
              </option>
            </select>
          </label>

          <button :disabled="!canTransform" type="button" @click="transform()">
            {{ localize("ui.transformers.transform") }}
          </button>
        </div>
      </Tile>

      <Tile id="output" :span="2">
        <label class="field">
          <span>{{ outputFormatters[displayedOutputFormat].label }}</span>
          <div v-if="outputError" class="output-error">
            <span v-text="outputError" />
            <a
              v-if="outputErrorHref"
              class="output-error-report"
              :href="outputErrorHref"
              target="_blank"
              rel="noopener noreferrer"
              >{{ INTERNAL_BUG_REPORT_HINT }}</a
            >
          </div>
          <FoldableExpandedOutput
            v-else-if="displayedOutputFormat === 'expanded'"
            ref="expandedOutputViewer"
            :text="outputText"
            :class="{ 'scroll-mode': !settings.wrap }"
          />
          <textarea
            v-else-if="displayedOutputFormat !== 'visual'"
            :value="outputText"
            class="editor"
            :wrap="settings.wrap ? 'soft' : 'off'"
            spellcheck="false"
            :aria-label="outputFormatters[displayedOutputFormat].label"
            readonly
          />
        </label>

        <div class="tile-actions">
          <button :disabled="!canCopyOutput" type="button" @click="copyOutput">
            {{ localize("ui.common.copyOutput") }}
          </button>
        </div>

        <p v-if="status" class="status">{{ status }}</p>

        <ul v-if="outputWarnings.length > 0" class="status warnings">
          <li v-for="(warning, index) in outputWarnings" :key="index">
            {{ warning }}
          </li>
        </ul>
      </Tile>

      <Tile
        v-for="stepId in visualStepIds"
        :key="stepId"
        :id="`step-${stepId}`"
        :span="2"
      >
        <LogicProgrammerVisualOutput
          v-if="currentAst"
          :ast="currentAst"
          :start-variable-id="initialVariableId"
          :show-step-numbers="true"
          :show-step-titles="true"
          :render-step-id="stepId"
          operator-preview-mode="pattern"
          :labeller="settings.labeller"
          :target-tick="settings.targetTick"
          force-show-output-card
          :repro-url="reproUrl"
        />
      </Tile>
    </TileGrid>
  </article>
</template>
