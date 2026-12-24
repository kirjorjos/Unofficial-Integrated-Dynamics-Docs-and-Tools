<script setup lang="ts">
import { computed } from "vue";
import { localize } from "lib/i18n";
import VisualTransformerStep from "./VisualTransformerStep.vue";
import DelayGuiView from "./DelayGuiView.vue";
import LabellerGuiView from "./LabellerGuiView.vue";
import LogicProgrammerView from "./LogicProgrammerView.vue";
import MaterializerGuiView from "./MaterializerGuiView.vue";
import ReaderGuiView from "./ReaderGuiView.vue";
import {
  generateVisualSteps,
  getCompactValueTextForAst,
  getCumulativeStepError,
  getDelayHistoryText,
  getDelayResultCard,
  getMaterializerResultCard,
  getProxyPartIdForStep,
  getProxyResultCard,
  getReaderPartIdForStep,
} from "pages-lib/visualTransformerLogic";
import { getReaderClassByTypeName } from "lib/IntegratedDynamicsClasses/readers/readerRegistry";

const props = defineProps<{
  ast: globalThis.TypeAST.AST;
  startVariableId?: number;
  showStepNumbers?: boolean;
  showStepTitles?: boolean;
  operatorPreviewMode?: "value" | "pattern";
  forceShowOutputCard?: boolean;
  labeller?: boolean;
  targetTick?: number;
}>();

const startId = props.startVariableId ?? 0;

const steps = computed(() =>
  generateVisualSteps(props.ast, startId, props.operatorPreviewMode, {
    labeller: props.labeller,
    targetTick: props.targetTick,
  })
);

const getReaderViewReader = (step: (typeof steps.value)[number]) => {
  if (step.node?.type === "Reader") {
    return getReaderClassByTypeName(step.node.value.reader);
  }
  return undefined;
};

const getReaderViewValues = (
  step: (typeof steps.value)[number]
): Record<string, string> | undefined => {
  if (step.node?.type === "Reader") {
    return {
      [step.node.value.aspect]: getCompactValueTextForAst(step.node),
    };
  }
  return undefined;
};

const hasLabellerAfter = (index: number): boolean =>
  steps.value[index + 1]?.kind === "labeller";
</script>

<template>
  <section class="logic-programmer-sequence">
    <VisualTransformerStep
      v-for="(step, index) in steps"
      :key="step.id"
      :step="step"
      :index="index"
      :all-steps="steps"
      :show-step-numbers="props.showStepNumbers"
      :show-step-titles="props.showStepTitles"
      :force-show-output-card="props.forceShowOutputCard"
      :display-panel-error="
        step.typeError ?? getCumulativeStepError(steps, step.variableId)
      "
    >
      <LabellerGuiView
        v-if="step.kind === 'labeller'"
        :card="step.inputs[0]"
        :label="step.output"
      />
      <ReaderGuiView
        v-else-if="step.sourceType === 'Reader'"
        :reader="getReaderViewReader(step)!"
        :focused-aspect="
          step.node?.type === 'Reader' ? step.node.value.aspect : undefined
        "
        :values="getReaderViewValues(step)"
        :type-error="step.typeError"
        :part-id="getReaderPartIdForStep(steps, index, startId)"
        :variable-id="step.variableId"
      />
      <DelayGuiView
        v-else-if="step.sourceType === 'Delay'"
        :input-card="step.inputs[0]"
        :result-card="
          getDelayResultCard(step, { unnamed: hasLabellerAfter(index) })
        "
        :value-text="getDelayHistoryText(step)"
        :tick="step.delayTick"
        :interval="step.delayInterval"
        :capacity="step.delayCapacity"
        :frozen="step.delayFrozen"
        :error="step.delayError"
      />
      <MaterializerGuiView
        v-else-if="step.sourceType === 'Proxy'"
        :title="localize('ui.common.visual.proxy')"
        :top-card="step.inputs[0]"
        :result-card="
          getProxyResultCard(step, {
            unnamed: hasLabellerAfter(index),
            partId: getProxyPartIdForStep(steps, index, startId),
          })
        "
      />
      <MaterializerGuiView
        v-else-if="step.sourceType === 'Materialize'"
        :top-card="step.inputs[0]"
        :result-card="
          getMaterializerResultCard(step, { unnamed: hasLabellerAfter(index) })
        "
      />
      <LogicProgrammerView
        v-else
        :step="step"
        :force-show-output-card="props.forceShowOutputCard"
      />
    </VisualTransformerStep>
  </section>
</template>
