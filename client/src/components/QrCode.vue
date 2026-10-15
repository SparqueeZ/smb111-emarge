<script setup lang="ts">
import { onMounted, ref, watch } from 'vue'
import QRCode from 'qrcode'

// QR code généré localement dans un canvas : aucun service tiers (DAT §2, condition 7).
const props = withDefaults(defineProps<{ value: string; size?: number }>(), { size: 480 })

const canvas = ref<HTMLCanvasElement>()

async function render() {
  if (!canvas.value || !props.value) return
  await QRCode.toCanvas(canvas.value, props.value, {
    width: props.size,
    margin: 0,
    errorCorrectionLevel: 'M',
    color: { dark: '#16181d', light: '#ffffff' },
  })
}

watch(() => [props.value, props.size], render)
onMounted(render)
</script>

<template>
  <canvas ref="canvas" class="qr" role="img" aria-label="Code QR à scanner pour signer"></canvas>
</template>

<style scoped>
.qr {
  width: 100%;
  height: auto;
  image-rendering: pixelated;
}
</style>
