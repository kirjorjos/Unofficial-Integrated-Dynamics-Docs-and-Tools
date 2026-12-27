<script setup lang="ts">
import { computed } from "vue";
import RegistryIcon from "./RegistryIcon.vue";
import { localize } from "lib/i18n";
import { localizeRegistryName } from "lib/i18n/registry";
import type { PanelVisual, ValueCell } from "lib/registry/valueVisual";

const props = defineProps<{
  visual: PanelVisual;
}>();

const gridColumns = (count: number): number =>
  Math.max(1, Math.ceil(Math.sqrt(Math.max(1, count))));

const cellTitle = (cell: ValueCell): string => {
  if (cell.kind === "energy") return `${cell.amount} FE`;
  if (cell.kind === "fluid") {
    const name = localizeRegistryName("fluid", cell.id, cell.id);
    return `${name} (${cell.id}) ${cell.amount} mB`;
  }
  const kind = cell.isBlock ? "block" : "item";
  const name = localizeRegistryName(kind, cell.id, cell.id);
  const count = cell.count > 0 ? ` x${cell.count}` : "";
  return `${name} (${cell.id})${count}`;
};

const mainTitle = computed(() => {
  const visual = props.visual;
  if (visual.kind === "item") {
    return cellTitle({
      kind: "item",
      id: visual.id,
      count: visual.count,
      isBlock: visual.isBlock,
    });
  }
  if (visual.kind === "fluid") {
    return cellTitle({
      kind: "fluid",
      id: visual.id,
      amount: visual.amount,
    });
  }
  if (visual.kind === "ingredients") {
    return visual.cells.map(cellTitle).join(", ");
  }
  return [
    `${localize("ui.registry.inputShort")}: ${visual.input.map(cellTitle).join(", ")}`,
    `${localize("ui.registry.outputShort")}: ${visual.output.map(cellTitle).join(", ")}`,
  ].join(" | ");
});

const quantityText = (value: number): string =>
  value > 1 ? String(value) : "";

const itemCountText = (visual: Extract<PanelVisual, { kind: "item" }>) =>
  visual.isBlock ? "" : quantityText(visual.count);

const fluidAmountText = (visual: Extract<PanelVisual, { kind: "fluid" }>) =>
  quantityText(visual.amount);

const cellCountText = (cell: ValueCell): string => {
  if (cell.kind === "item") {
    return cell.isBlock ? "" : quantityText(cell.count);
  }
  if (cell.kind === "fluid") {
    return quantityText(cell.amount);
  }
  return "";
};
</script>

<template>
  <div class="panel-visual" :title="mainTitle">
    <template v-if="props.visual.kind === 'item'">
      <div class="panel-visual-item">
        <RegistryIcon
          :kind="props.visual.isBlock ? 'block' : 'item'"
          :id="props.visual.id"
          :alt="mainTitle"
        />
      </div>
      <span
        v-if="itemCountText(props.visual) !== ''"
        class="panel-visual-count panel-visual-count-item"
      >
        {{ itemCountText(props.visual) }}
      </span>
    </template>

    <template v-else-if="props.visual.kind === 'fluid'">
      <div class="panel-visual-fluid">
        <RegistryIcon kind="fluid" :id="props.visual.id" :alt="mainTitle" />
      </div>
      <span
        v-if="fluidAmountText(props.visual) !== ''"
        class="panel-visual-count panel-visual-count-fluid"
      >
        {{ fluidAmountText(props.visual) }}
      </span>
    </template>

    <template v-else-if="props.visual.kind === 'ingredients'">
      <div
        class="panel-visual-grid panel-visual-grid-full"
        :style="{
          gridTemplateColumns: `repeat(${gridColumns(props.visual.cells.length)}, 1fr)`,
        }"
      >
        <div
          v-for="(cell, index) in props.visual.cells"
          :key="index"
          class="panel-visual-cell"
          :title="cellTitle(cell)"
        >
          <template v-if="cell.kind === 'energy'">
            <span class="panel-visual-energy">{{ cell.amount }}</span>
          </template>
          <template v-else>
            <RegistryIcon
              :kind="cell.kind === 'item' && cell.isBlock ? 'block' : cell.kind"
              :id="cell.id"
              :alt="cellTitle(cell)"
            />
            <span
              v-if="cellCountText(cell) !== ''"
              class="panel-visual-cell-count"
            >
              {{ cellCountText(cell) }}
            </span>
          </template>
        </div>
      </div>
    </template>

    <template v-else>
      <div class="panel-visual-recipe">
        <div class="panel-visual-recipe-side">
          <div class="panel-visual-recipe-label">
            {{ localize("ui.registry.inputShort") }}
          </div>
          <div
            class="panel-visual-grid panel-visual-grid-recipe"
            :style="{
              gridTemplateColumns: `repeat(${gridColumns(props.visual.input.length)}, 1fr)`,
            }"
          >
            <div
              v-for="(cell, index) in props.visual.input"
              :key="index"
              class="panel-visual-cell"
              :title="cellTitle(cell)"
            >
              <template v-if="cell.kind === 'energy'">
                <span class="panel-visual-energy">{{ cell.amount }}</span>
              </template>
              <template v-else>
                <RegistryIcon
                  :kind="
                    cell.kind === 'item' && cell.isBlock ? 'block' : cell.kind
                  "
                  :id="cell.id"
                  :alt="cellTitle(cell)"
                />
                <span
                  v-if="cellCountText(cell) !== ''"
                  class="panel-visual-cell-count"
                >
                  {{ cellCountText(cell) }}
                </span>
              </template>
            </div>
          </div>
        </div>
        <div class="panel-visual-recipe-side">
          <div class="panel-visual-recipe-label">
            {{ localize("ui.registry.outputShort") }}
          </div>
          <div
            class="panel-visual-grid panel-visual-grid-recipe"
            :style="{
              gridTemplateColumns: `repeat(${gridColumns(props.visual.output.length)}, 1fr)`,
            }"
          >
            <div
              v-for="(cell, index) in props.visual.output"
              :key="index"
              class="panel-visual-cell"
              :title="cellTitle(cell)"
            >
              <template v-if="cell.kind === 'energy'">
                <span class="panel-visual-energy">{{ cell.amount }}</span>
              </template>
              <template v-else>
                <RegistryIcon
                  :kind="
                    cell.kind === 'item' && cell.isBlock ? 'block' : cell.kind
                  "
                  :id="cell.id"
                  :alt="cellTitle(cell)"
                />
                <span
                  v-if="cellCountText(cell) !== ''"
                  class="panel-visual-cell-count"
                >
                  {{ cellCountText(cell) }}
                </span>
              </template>
            </div>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.panel-visual {
  position: relative;
  width: 100%;
  height: 100%;
  display: flex;
  align-items: center;
  justify-content: center;
  image-rendering: pixelated;
  overflow: hidden;
}

.panel-visual-item {
  width: 100%;
  height: 100%;
  padding: 14px;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
}

.panel-visual-fluid {
  width: 100%;
  height: 100%;
}

.panel-visual-fluid :deep(.registry-icon) {
  object-fit: cover;
}

.panel-visual-count {
  position: absolute;
  right: 2px;
  bottom: 4px;
  font-family: "Minecraft", "Tinos", "SymbolsFallback";
  font-size: 20px;
  line-height: 1;
  color: rgb(200, 200, 200);
  text-shadow: 2px 2px 0 #3f3f3f;
  pointer-events: none;
}

.panel-visual-count-fluid {
  bottom: 2px;
}

.panel-visual-grid {
  display: grid;
  width: 100%;
  height: 100%;
  gap: 0;
}

.panel-visual-grid-full {
  padding: 0;
  box-sizing: border-box;
}

.panel-visual-cell {
  position: relative;
  min-width: 0;
  min-height: 0;
  display: flex;
  align-items: center;
  justify-content: center;
}

.panel-visual-cell :deep(.registry-icon) {
  padding: 0;
  box-sizing: border-box;
}

.panel-visual-cell-count {
  position: absolute;
  right: 2px;
  bottom: 2px;
  font-family: "Minecraft", "Tinos", "SymbolsFallback";
  font-size: 11px;
  line-height: 1;
  color: rgb(200, 200, 200);
  text-shadow: 1px 1px 0 #3f3f3f;
  pointer-events: none;
}

.panel-visual-energy {
  font-family: "Minecraft", "Tinos", "SymbolsFallback";
  font-size: 12px;
  color: rgb(200, 200, 200);
}

.panel-visual-recipe {
  display: flex;
  width: 100%;
  height: 100%;
  gap: 2px;
}

.panel-visual-recipe-side {
  flex: 1 1 50%;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: stretch;
}

.panel-visual-recipe-label {
  flex: 0 0 auto;
  font-family: "Minecraft", "Tinos", "SymbolsFallback";
  font-size: 12px;
  line-height: 1.2;
  color: #ffffff;
  text-align: center;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.panel-visual-grid-recipe {
  flex: 1 1 auto;
  min-height: 0;
  padding: 0;
  box-sizing: border-box;
}
</style>
