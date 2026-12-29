<script setup lang="ts">
import { computed, ref, watch } from "vue";
import DisplayPanelView from "../../components/DisplayPanelView.vue";
import DisplayPanelViewHolder from "../../components/DisplayPanelViewHolder.vue";
import ReaderGuiView from "../../components/ReaderGuiView.vue";
import Tile from "../../components/Tile.vue";
import TileGrid from "../../components/TileGrid.vue";
import { FULL_TILE_SPAN } from "pages-lib/tileLayout";
import { getTypeColor } from "pages-lib/visualTransformer";
import { getCompactValueTextForAst } from "pages-lib/visualTransformerLogic";
import type { ReaderClass } from "lib/IntegratedDynamicsClasses/readers/readerRegistry";
import { localize } from "lib/i18n";
import { getAspectStrings } from "lib/i18n/aspects";
import { resolveReaderSimulatedValue } from "lib/IntegratedDynamicsClasses/readers/readerSimulatedValueResolver";
import { isMachineRecipeOperatorAspect } from "lib/IntegratedDynamicsClasses/readers/machineRecipeHandlers";
import { getPanelVisualFromAst } from "lib/registry/valueVisual";
import {
  getAspectSettingsEntries,
  getReaderAspect,
  getReaderAspectDefaultValue,
  getReaderAspectKey,
  getReaderAspectOperatorDisplayText,
  getReaderClassByName,
  isSimulatedValueParseError,
  parseSimulatedValueText,
} from "lib/IntegratedDynamicsClasses/readers/readerRegistry";

const props = defineProps<{
  readerKey: string;
  aspectKey: string;
}>();

const getReaderTitle = (shortName: string): string =>
  localize(`ui.readers.titles.${shortName}`);

const SETTING_INDENT = "\u00A0\u00A0";

const PART_ID_PARAM = "partId";
const VARIABLE_ID_PARAM = "varId";

const readIdParam = (key: string): number => {
  const raw = new URL(window.location.href).searchParams.get(key);
  if (raw === null) return 0;
  const parsed = Number.parseInt(raw, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const writeIdParam = (key: string, value: number): void => {
  const url = new URL(window.location.href);
  if (value === 0) {
    url.searchParams.delete(key);
  } else {
    url.searchParams.set(key, String(value));
  }
  window.history.replaceState({}, "", url.toString());
};

const normalizeId = (value: string): number => {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : 0;
};

const readerClass = computed<ReaderClass | undefined>(() =>
  getReaderClassByName(props.readerKey)
);

const resolvedAspectKey = computed(() => {
  if (!readerClass.value) return undefined;
  return getReaderAspectKey(readerClass.value, props.aspectKey);
});

const aspect = computed(() => {
  if (!readerClass.value || !resolvedAspectKey.value) return undefined;
  return getReaderAspect(readerClass.value, resolvedAspectKey.value);
});

const aspectStrings = computed(() => {
  if (!readerClass.value || !resolvedAspectKey.value) return undefined;
  return getAspectStrings(readerClass.value.shortName, resolvedAspectKey.value);
});

const outputType = computed(() => aspect.value?.outputType ?? "Any");

const typeColor = computed(() => getTypeColor(outputType.value));

const isOperatorAspect = computed(
  () => !!aspect.value?.signature && aspect.value.signature.length > 0
);

const allowsTargetSimulation = computed(
  () =>
    readerClass.value?.typeName === "MachineReader" &&
    !!resolvedAspectKey.value &&
    isMachineRecipeOperatorAspect(resolvedAspectKey.value)
);

const isFixedOperatorAspect = computed(
  () => isOperatorAspect.value && !allowsTargetSimulation.value
);

const operatorSignature = computed(() =>
  isOperatorAspect.value ? aspect.value!.signature!.join(" -> ") : ""
);

const defaultText = computed(() =>
  readerClass.value && resolvedAspectKey.value
    ? getReaderAspectDefaultValue(readerClass.value, resolvedAspectKey.value)
    : ""
);

const valueText = ref("");

const partId = ref(readIdParam(PART_ID_PARAM));
const variableId = ref(readIdParam(VARIABLE_ID_PARAM));

const updatePartId = (event: Event): void => {
  partId.value = normalizeId((event.target as HTMLInputElement).value);
  writeIdParam(PART_ID_PARAM, partId.value);
};

const updateVariableId = (event: Event): void => {
  variableId.value = normalizeId((event.target as HTMLInputElement).value);
  writeIdParam(VARIABLE_ID_PARAM, variableId.value);
};

const idFields = computed(() => [
  {
    key: PART_ID_PARAM,
    label: "Part ID",
    value: partId.value,
    update: updatePartId,
  },
  {
    key: VARIABLE_ID_PARAM,
    label: "Variable ID",
    value: variableId.value,
    update: updateVariableId,
  },
]);

const usesTargetBlockInput = computed(
  () => isOperatorAspect.value && allowsTargetSimulation.value
);

watch(
  [readerClass, resolvedAspectKey],
  () => {
    valueText.value = usesTargetBlockInput.value ? "" : defaultText.value;
  },
  { immediate: true }
);

const parseResult = computed(() => parseSimulatedValueText(valueText.value));

const typeError = computed<string | undefined>(() => {
  if (
    isFixedOperatorAspect.value ||
    !readerClass.value ||
    !resolvedAspectKey.value
  )
    return undefined;
  const parse = parseResult.value;
  if (isSimulatedValueParseError(parse)) return parse.message;
  if (!parse.ast) return undefined;
  const resolved = resolveReaderSimulatedValue(
    readerClass.value,
    resolvedAspectKey.value,
    parse.ast
  );
  return resolved.ok ? undefined : resolved.error;
});

const resolvedValueAst = computed<TypeAST.AST | undefined>(() => {
  if (
    isFixedOperatorAspect.value ||
    !readerClass.value ||
    !resolvedAspectKey.value
  )
    return undefined;
  const parse = parseResult.value;
  if (!parse.ok || !parse.ast) return undefined;
  const resolved = resolveReaderSimulatedValue(
    readerClass.value,
    resolvedAspectKey.value,
    parse.ast
  );
  return resolved.ok ? resolved.value : undefined;
});

const effectiveText = computed(() => {
  if (resolvedValueAst.value) {
    return getCompactValueTextForAst(resolvedValueAst.value);
  }
  return valueText.value.trim() || defaultText.value;
});

const displayPanelText = computed(() => {
  if (
    usesTargetBlockInput.value &&
    readerClass.value &&
    resolvedAspectKey.value
  ) {
    const operatorName = resolvedValueAst.value
      ? getCompactValueTextForAst(resolvedValueAst.value)
      : undefined;
    const operatorText = getReaderAspectOperatorDisplayText(
      readerClass.value,
      resolvedAspectKey.value,
      operatorName
    );
    if (operatorText) return operatorText;
  }
  return effectiveText.value;
});

const panelVisual = computed(() =>
  getPanelVisualFromAst(resolvedValueAst.value)
);

const readerValues = computed<Record<string, string> | undefined>(() => {
  if (isFixedOperatorAspect.value || !resolvedAspectKey.value) return undefined;
  return { [resolvedAspectKey.value]: effectiveText.value };
});

const readerTitle = computed(() => {
  if (!readerClass.value) return "";
  return getReaderTitle(readerClass.value.shortName);
});

const settingsEntries = computed(() =>
  readerClass.value && resolvedAspectKey.value
    ? getAspectSettingsEntries(readerClass.value, resolvedAspectKey.value)
    : []
);

const hasSettings = computed(() => settingsEntries.value.length > 0);
</script>

<template>
  <article class="doc-page reader-aspect-doc-page">
    <TileGrid v-slot="{ resetLayout }">
      <Tile id="title" :span="FULL_TILE_SPAN" :default-col="0" :default-row="0">
        <div class="tile-title-block">
          <div class="tile-title-text">
            <h2>{{ aspectStrings?.fullDisplayName ?? aspectKey }}</h2>
            <p v-if="readerClass" class="reader-aspect-subtitle">
              {{ readerTitle }} · {{ aspectStrings?.displayName ?? aspectKey }}
            </p>
          </div>
          <div class="tile-actions">
            <button type="button" class="tile-reset" @click="resetLayout">
              {{ localize("ui.common.resetLayout") }}
            </button>
          </div>
        </div>
      </Tile>

      <Tile id="info" :span="FULL_TILE_SPAN" :default-col="0" :default-row="1">
        <section class="reader-aspect-info-box">
          <div class="reader-aspect-info-top">
            <div class="reader-aspect-info-line">
              <span class="reader-aspect-info-label">{{
                localize("ui.aspect.displayName")
              }}</span>
              <span>{{ aspectStrings?.fullDisplayName ?? aspectKey }}</span>
            </div>
            <div class="reader-aspect-info-line">
              <span class="reader-aspect-info-label">{{
                localize("ui.aspect.outputType")
              }}</span>
              <span :style="{ color: typeColor }">{{ outputType }}</span>
            </div>
            <div class="reader-aspect-info-line">
              <span class="reader-aspect-info-label">{{
                localize("ui.aspect.defaultValue")
              }}</span>
              <span>{{ defaultText || "—" }}</span>
            </div>
            <p
              v-if="aspectStrings?.tooltipInfo"
              class="reader-aspect-description"
            >
              {{ aspectStrings.tooltipInfo }}
            </p>
          </div>

          <div v-if="hasSettings" class="reader-aspect-settings-box">
            <h3>{{ localize("ui.common.settings") }}</h3>
            <div
              v-for="entry in settingsEntries"
              :key="entry.key"
              class="reader-aspect-setting"
            >
              <div class="reader-aspect-setting-name">
                {{ entry.displayName }}
              </div>
              <div class="reader-aspect-setting-value">
                {{ SETTING_INDENT }}{{ entry.value }}
              </div>
              <div
                v-if="entry.description"
                class="reader-aspect-setting-description"
              >
                {{ SETTING_INDENT }}{{ entry.description }}
              </div>
            </div>
          </div>
        </section>
      </Tile>

      <Tile id="input" :span="FULL_TILE_SPAN" :default-col="0" :default-row="2">
        <section class="reader-aspect-input-box">
          <div class="reader-aspect-input-fields">
            <div v-if="isOperatorAspect" class="reader-aspect-operator-fields">
              <div class="reader-aspect-input-type">
                {{ localize("ui.common.signature") }}
              </div>
              <div class="reader-aspect-operator-signature">
                {{ operatorSignature }}
              </div>
              <div
                v-if="!allowsTargetSimulation"
                class="reader-aspect-operator-blob"
              >
                {{
                  localize(
                    "ui.aspect.noOverriddenValue",
                    aspectStrings?.fullDisplayName
                  )
                }}
              </div>
              <div v-else class="reader-aspect-value-field">
                <div
                  class="reader-aspect-input-type"
                  :style="{ color: typeColor }"
                >
                  {{ localize("ui.aspect.simulatedValue") }}
                </div>
                <input
                  v-model="valueText"
                  class="reader-aspect-value-input"
                  type="text"
                  :aria-label="
                    localize('ui.aspect.simulatedValueAria', outputType)
                  "
                  :placeholder="defaultText"
                />
              </div>
            </div>
            <div v-else class="reader-aspect-value-field">
              <div
                class="reader-aspect-input-type"
                :style="{ color: typeColor }"
              >
                {{ localize("ui.aspect.simulatedValue") }}
              </div>
              <input
                v-model="valueText"
                class="reader-aspect-value-input"
                type="text"
                :aria-label="
                  localize('ui.aspect.simulatedValueAria', outputType)
                "
                :placeholder="defaultText"
              />
            </div>

            <label
              v-for="field in idFields"
              :key="field.key"
              class="reader-aspect-id-field"
            >
              <span class="reader-aspect-input-type">{{ field.label }}</span>
              <input
                class="reader-aspect-id-input"
                type="number"
                min="0"
                step="1"
                :value="field.value"
                @input="field.update"
              />
            </label>
          </div>
        </section>
      </Tile>

      <Tile id="view" :span="FULL_TILE_SPAN" :default-col="0" :default-row="3">
        <section class="reader-aspect-reader-view">
          <ReaderGuiView
            v-if="readerClass && resolvedAspectKey"
            :reader="readerClass"
            :focused-aspect="resolvedAspectKey"
            :values="readerValues"
            :type-error="typeError"
            :part-id="partId"
            :variable-id="variableId"
          />
        </section>
      </Tile>

      <Tile id="displayPanel" :span="1" :default-col="0" :default-row="4">
        <section class="reader-aspect-display-panel">
          <DisplayPanelViewHolder>
            <DisplayPanelView
              :text="displayPanelText"
              :type-name="outputType"
              :type-error="typeError"
              :visual="panelVisual"
            />
          </DisplayPanelViewHolder>
        </section>
      </Tile>
    </TileGrid>
  </article>
</template>

<style scoped>
.reader-aspect-doc-page {
  max-width: 1240px;
}

.reader-aspect-subtitle {
  margin-bottom: 1.5rem;
  color: #4a6974;
}

.reader-aspect-info-box {
  display: grid;
  gap: 0.75rem;
  padding: 0.9rem 1rem;
  border: 1px solid #abd0d9;
  border-radius: 0.65rem;
  background: linear-gradient(180deg, #eef9fb 0%, #dcedf2 100%);
}

.reader-aspect-info-top {
  display: grid;
  gap: 0.35rem;
}

.reader-aspect-info-line {
  display: flex;
  gap: 0.5rem;
}

.reader-aspect-info-label {
  font-weight: 600;
  color: #2b505d;
  min-width: 8.5rem;
}

.reader-aspect-description {
  margin: 0.35rem 0 0;
  color: #153946;
  overflow-wrap: anywhere;
}

.reader-aspect-settings-box {
  margin-top: 0.35rem;
  padding-top: 0.6rem;
  border-top: 1px solid #abd0d9;
}

.reader-aspect-settings-box h3 {
  margin: 0 0 0.4rem;
  font-size: 0.95rem;
  color: #224855;
}

.reader-aspect-setting {
  display: grid;
  gap: 0.1rem;
  margin-top: 0.4rem;
}

.reader-aspect-setting-name {
  font-weight: 600;
  color: #2b505d;
}

.reader-aspect-setting-value,
.reader-aspect-setting-description {
  color: #153946;
}

.reader-aspect-input-box {
  display: grid;
  gap: 0.5rem;
  margin-top: 1.5rem;
}

.reader-aspect-input-type {
  font-weight: 600;
  color: #224855;
}

.reader-aspect-value-input,
.reader-aspect-id-input {
  font: inherit;
  padding: 0.5rem 0.65rem;
  border: 1px solid #9cc9d3;
  border-radius: 0.5rem;
  background: rgba(248, 253, 254, 0.82);
  color: #18303a;
  width: 100%;
  max-width: 24rem;
}

.reader-aspect-value-input::placeholder {
  color: #8aa7b0;
}

.reader-aspect-input-fields {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 0.5rem 1rem;
}

.reader-aspect-value-field,
.reader-aspect-operator-fields {
  display: grid;
  gap: 0.5rem;
  flex: 1 1 20rem;
  min-width: 0;
}

.reader-aspect-operator-fields {
  flex-basis: 100%;
}

.reader-aspect-id-field {
  display: grid;
  gap: 0.35rem;
}

.reader-aspect-id-input {
  width: 8rem;
}

.reader-aspect-operator-signature {
  font-family:
    "JetBrains Mono", "IBM Plex Mono", "Fira Code", ui-monospace,
    SFMono-Regular, "SF Mono", Consolas, "Liberation Mono", monospace;
  color: #18303a;
}

.reader-aspect-operator-blob {
  padding: 0.5rem 0.65rem;
  border: 1px solid #e0c0a0;
  border-radius: 0.5rem;
  background: rgba(255, 243, 230, 0.8);
  color: #7a4a1e;
  font-size: 0.95rem;
  max-width: 24rem;
}

.reader-aspect-reader-view {
  margin-top: 1.5rem;
  display: inline-flex;
  padding: 8px 8px 8px 48px;
}

.reader-aspect-display-panel {
  margin-top: 1.5rem;
  width: calc((195px * 2) + 48px + 8px);
  padding-left: 48px;
  padding-right: 8px;
}
</style>
