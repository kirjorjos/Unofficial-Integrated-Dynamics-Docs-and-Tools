import { localize } from "lib/i18n/docs";
import type { TransformerSettings } from "lib/transformers/transformerSettings";

export type SettingHelpKey = keyof TransformerSettings;

export interface SettingHelp {
  description: string;
  appliesTo?: string;
}

export const SETTING_HELP: Record<SettingHelpKey, SettingHelp> = {
  initialVariableId: {
    description: localize(
      "docs.transformers.settings.initialVariableId.description"
    ),
  },
  signatureDepth: {
    description: localize(
      "docs.transformers.settings.signatureDepth.description"
    ),
    appliesTo: localize("docs.transformers.settings.signatureDepth.appliesTo"),
  },
  depthLabels: {
    description: localize("docs.transformers.settings.depthLabels.description"),
    appliesTo: localize("docs.transformers.settings.depthLabels.appliesTo"),
  },
  arrowGlyph: {
    description: localize("docs.transformers.settings.arrowGlyph.description"),
    appliesTo: localize("docs.transformers.settings.arrowGlyph.appliesTo"),
  },
  signatureLayout: {
    description: localize(
      "docs.transformers.settings.signatureLayout.description"
    ),
    appliesTo: localize("docs.transformers.settings.signatureLayout.appliesTo"),
  },
  inlinePlacement: {
    description: localize(
      "docs.transformers.settings.inlinePlacement.description"
    ),
    appliesTo: localize("docs.transformers.settings.inlinePlacement.appliesTo"),
  },
  statementLayout: {
    description: localize(
      "docs.transformers.settings.statementLayout.description"
    ),
    appliesTo: localize("docs.transformers.settings.statementLayout.appliesTo"),
  },
  referenceStyle: {
    description: localize(
      "docs.transformers.settings.referenceStyle.description"
    ),
    appliesTo: localize("docs.transformers.settings.referenceStyle.appliesTo"),
  },
  expandedRefForm: {
    description: localize(
      "docs.transformers.settings.expandedRefForm.description"
    ),
    appliesTo: localize("docs.transformers.settings.expandedRefForm.appliesTo"),
  },
  wrap: {
    description: localize("docs.transformers.settings.wrap.description"),
  },
  comments: {
    description: localize("docs.transformers.settings.comments.description"),
    appliesTo: localize("docs.transformers.settings.comments.appliesTo"),
  },
  declarationCards: {
    description: localize(
      "docs.transformers.settings.declarationCards.description"
    ),
  },
  variableWrapper: {
    description: localize(
      "docs.transformers.settings.variableWrapper.description"
    ),
    appliesTo: localize("docs.transformers.settings.variableWrapper.appliesTo"),
  },
  lambdaParamSugar: {
    description: localize(
      "docs.transformers.settings.lambdaParamSugar.description"
    ),
    appliesTo: localize(
      "docs.transformers.settings.lambdaParamSugar.appliesTo"
    ),
  },
  lambdaExpansionSteps: {
    description: localize(
      "docs.transformers.settings.lambdaExpansionSteps.description"
    ),
    appliesTo: localize(
      "docs.transformers.settings.lambdaExpansionSteps.appliesTo"
    ),
  },
  duplicateNames: {
    description: localize(
      "docs.transformers.settings.duplicateNames.description"
    ),
  },
  operatorShadow: {
    description: localize(
      "docs.transformers.settings.operatorShadow.description"
    ),
  },
  hardening: {
    description: localize("docs.transformers.settings.hardening.description"),
    appliesTo: localize("docs.transformers.settings.hardening.appliesTo"),
  },
  hideOperatorWrappers: {
    description: localize(
      "docs.transformers.settings.hideOperatorWrappers.description"
    ),
    appliesTo: localize(
      "docs.transformers.settings.hideOperatorWrappers.appliesTo"
    ),
  },
  resolve: {
    description: localize("docs.transformers.settings.resolve.description"),
    appliesTo: localize("docs.transformers.settings.resolve.appliesTo"),
  },
  preferSourceNames: {
    description: localize(
      "docs.transformers.settings.preferSourceNames.description"
    ),
    appliesTo: localize(
      "docs.transformers.settings.preferSourceNames.appliesTo"
    ),
  },
  materialize: {
    description: localize("docs.transformers.settings.materialize.description"),
    appliesTo: localize("docs.transformers.settings.materialize.appliesTo"),
  },
  labeller: {
    description: localize("docs.transformers.settings.labeller.description"),
    appliesTo: localize("docs.transformers.settings.labeller.appliesTo"),
  },
  outputShape: {
    description: localize("docs.transformers.settings.outputShape.description"),
    appliesTo: localize("docs.transformers.settings.outputShape.appliesTo"),
  },
  layout: {
    description: localize("docs.transformers.settings.layout.description"),
    appliesTo: localize("docs.transformers.settings.layout.appliesTo"),
  },
  indentation: {
    description: localize("docs.transformers.settings.indentation.description"),
    appliesTo: localize("docs.transformers.settings.indentation.appliesTo"),
  },
  cardIds: {
    description: localize("docs.transformers.settings.cardIds.description"),
    appliesTo: localize("docs.transformers.settings.cardIds.appliesTo"),
  },
  missingParts: {
    description: localize(
      "docs.transformers.settings.missingParts.description"
    ),
    appliesTo: localize("docs.transformers.settings.missingParts.appliesTo"),
  },
  conflicts: {
    description: localize("docs.transformers.settings.conflicts.description"),
    appliesTo: localize("docs.transformers.settings.conflicts.appliesTo"),
  },
  entityUuidSeed: {
    description: localize(
      "docs.transformers.settings.entityUuidSeed.description"
    ),
    appliesTo: localize("docs.transformers.settings.entityUuidSeed.appliesTo"),
  },
  targetTick: {
    description: localize("docs.transformers.settings.targetTick.description"),
    appliesTo: localize("docs.transformers.settings.targetTick.appliesTo"),
  },
};

export const settingHelpText = (key: SettingHelpKey): string => {
  const { description, appliesTo } = SETTING_HELP[key];
  return appliesTo ? `${description} ${appliesTo}` : description;
};
