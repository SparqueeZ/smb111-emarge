<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  module: { code: string; couleur: string }
  // Sur un fond déjà coloré (bloc de calendrier, bandeau) : étiquette translucide.
  onColor?: boolean
}>()

const style = computed(() => (props.onColor ? {} : { backgroundColor: props.module.couleur }))
</script>

<template>
  <span class="tag" :class="{ 'on-color': onColor }" :style="style">{{ module.code }}</span>
</template>

<style scoped>
.tag {
  display: inline-block;
  flex: none;
  padding: 0.15em 0.45em;
  border-radius: 5px;
  color: #fff;
  font-weight: 800;
  font-size: 0.8em;
  letter-spacing: 0.03em;
  line-height: 1.35;
}

.on-color {
  background: rgb(255 255 255 / 22%);
}
</style>
