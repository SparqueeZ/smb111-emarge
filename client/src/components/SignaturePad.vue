<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import SignaturePadLib from 'signature_pad'

// Pavé de signature au doigt ou à la souris. Export PNG (décision D7), réduit à 600 px de large.
withDefaults(defineProps<{ name?: string; hint?: string; height?: number }>(), {
  name: '',
  hint: 'Signez au-dessus de la ligne, avec le doigt',
  height: 320,
})
const emit = defineEmits<{ change: [empty: boolean] }>()

const canvas = ref<HTMLCanvasElement>()
const empty = ref(true)
let pad: SignaturePadLib | undefined
let observer: ResizeObserver | undefined

const MAX_EXPORT_WIDTH = 600

// Le canvas suit la taille affichée et la densité de l'écran ; le tracé est conservé au redimensionnement.
function resize() {
  const el = canvas.value
  if (!el || !pad) return
  const ratio = Math.max(window.devicePixelRatio || 1, 1)
  const data = pad.toData()
  el.width = el.offsetWidth * ratio
  el.height = el.offsetHeight * ratio
  el.getContext('2d')?.scale(ratio, ratio)
  pad.clear()
  pad.fromData(data)
}

function update() {
  empty.value = pad?.isEmpty() ?? true
  emit('change', empty.value)
}

function clear() {
  pad?.clear()
  update()
}

// Cadre du tracé : le PNG est rogné aux pixels dessinés (plus de marge vide sur la feuille).
function inkBounds(source: HTMLCanvasElement) {
  const { width, height } = source
  const alpha = source.getContext('2d')!.getImageData(0, 0, width, height).data
  let minX = width
  let minY = height
  let maxX = -1
  let maxY = -1
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (alpha[(y * width + x) * 4 + 3]! > 0) {
        if (x < minX) minX = x
        if (x > maxX) maxX = x
        if (y < minY) minY = y
        if (y > maxY) maxY = y
      }
    }
  }
  if (maxX < 0) return { x: 0, y: 0, w: width, h: height }
  const pad = Math.round(Math.min(width, height) * 0.04)
  const x = Math.max(0, minX - pad)
  const y = Math.max(0, minY - pad)
  return { x, y, w: Math.min(width, maxX + pad + 1) - x, h: Math.min(height, maxY + pad + 1) - y }
}

function toPng(): string {
  const source = canvas.value!
  const b = inkBounds(source)
  const scale = Math.min(1, MAX_EXPORT_WIDTH / b.w)
  const out = document.createElement('canvas')
  out.width = Math.max(1, Math.round(b.w * scale))
  out.height = Math.max(1, Math.round(b.h * scale))
  out.getContext('2d')!.drawImage(source, b.x, b.y, b.w, b.h, 0, 0, out.width, out.height)
  return out.toDataURL('image/png')
}

onMounted(() => {
  pad = new SignaturePadLib(canvas.value!, {
    penColor: '#16181d',
    minWidth: 1.2,
    maxWidth: 3,
    backgroundColor: 'rgba(0,0,0,0)',
  })
  pad.addEventListener('endStroke', update)
  observer = new ResizeObserver(resize)
  observer.observe(canvas.value!)
  resize()
})

onBeforeUnmount(() => {
  observer?.disconnect()
  pad?.off()
})

defineExpose({ clear, toPng, isEmpty: () => empty.value })
</script>

<template>
  <div class="pad">
    <div class="pad-header">
      <span class="pad-name">{{ name }}</span>
      <button type="button" class="link" :disabled="empty" @click="clear">Effacer</button>
    </div>
    <div class="pad-area" :style="{ height: `${height}px` }">
      <canvas ref="canvas" aria-label="Zone de signature" role="img"></canvas>
      <div class="baseline" aria-hidden="true"></div>
    </div>
    <p class="pad-hint">{{ hint }}</p>
  </div>
</template>

<style scoped>
.pad {
  display: grid;
  gap: 0.25rem;
  padding: 1.25rem 1.5rem 1.5rem;
  border-radius: var(--radius-lg);
  background: var(--c-surface);
  box-shadow: var(--shadow-card);
}

.pad-header {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  gap: 1rem;
}

.pad-name {
  font-weight: 700;
  font-size: 1.1rem;
}

.pad-area {
  position: relative;
}

canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  touch-action: none;
  cursor: crosshair;
  z-index: 1;
}

.baseline {
  position: absolute;
  right: 0;
  bottom: 18%;
  left: 0;
  border-bottom: 2px dashed var(--c-border-strong);
}

.pad-hint {
  color: var(--c-muted);
}
</style>
