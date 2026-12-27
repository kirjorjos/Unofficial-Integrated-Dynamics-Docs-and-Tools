<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from "vue";
import {
  acquireRegistryAsset,
  missingRegistryUrl,
  registryRevision,
  registrySource,
} from "lib/registry/registryContent";
import type { RegistryAssetLease } from "lib/registry/registryContent";
import type { RegistryKind } from "lib/registry/types";

const props = withDefaults(
  defineProps<{
    kind: RegistryKind;
    id: string;
    alt?: string;
    bright?: boolean;
  }>(),
  { alt: "", bright: false }
);

const url = ref(missingRegistryUrl());
const flipVertical = computed(() => props.kind !== "fluid");
let lease: RegistryAssetLease | null = null;
let generation = 0;

const release = () => {
  if (lease) {
    lease.release();
    lease = null;
  }
};

const load = async () => {
  const current = ++generation;
  release();
  url.value = missingRegistryUrl();
  const acquired = await acquireRegistryAsset(props.kind, props.id);
  if (current !== generation) {
    acquired.release();
    return;
  }
  lease = acquired;
  url.value = acquired.url;
};

watch(
  () => [
    props.kind,
    props.id,
    registryRevision.value,
    registrySource.value.kind,
  ],
  () => {
    void load();
  },
  { immediate: true }
);

onBeforeUnmount(() => {
  generation++;
  release();
});
</script>

<template>
  <img
    class="registry-icon"
    :class="{
      'registry-icon-flipped': flipVertical,
      'registry-icon-bright': props.bright,
    }"
    :src="url"
    :alt="props.alt || props.id"
    :title="props.alt || props.id"
    draggable="false"
  />
</template>

<style scoped>
.registry-icon {
  width: 100%;
  height: 100%;
  display: block;
  object-fit: contain;
  image-rendering: pixelated;
  pointer-events: auto;
}

.registry-icon-flipped {
  transform: scaleY(-1);
}

.registry-icon-bright {
  filter: brightness(2.5);
}
</style>
