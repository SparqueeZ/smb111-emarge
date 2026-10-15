<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from 'vue'
import jsQR from 'jsqr'

// Lecture du QR projeté par la caméra arrière. Le décodage se fait localement (jsQR).
// La caméra exige HTTPS (ou localhost) ; sinon l'appareil photo du téléphone ouvre directement le lien.
const emit = defineEmits<{ decode: [value: string]; error: [message: string] }>()

const video = ref<HTMLVideoElement>()
const ready = ref(false)
let stream: MediaStream | undefined
let frame = 0
let lastScan = 0
let done = false
const work = document.createElement('canvas')

function scan(time: number) {
  frame = requestAnimationFrame(scan)
  const v = video.value
  if (!v || done || v.readyState < v.HAVE_ENOUGH_DATA || time - lastScan < 150) return
  lastScan = time
  const w = Math.min(v.videoWidth, 640)
  const h = Math.round((v.videoHeight / v.videoWidth) * w)
  work.width = w
  work.height = h
  const ctx = work.getContext('2d', { willReadFrequently: true })!
  ctx.drawImage(v, 0, 0, w, h)
  const code = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: 'dontInvert' })
  if (code?.data) {
    done = true
    emit('decode', code.data)
  }
}

onMounted(async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    emit('error', 'Caméra indisponible dans ce navigateur (connexion non sécurisée ?).')
    return
  }
  try {
    stream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment' },
      audio: false,
    })
    video.value!.srcObject = stream
    await video.value!.play()
    ready.value = true
    frame = requestAnimationFrame(scan)
  } catch {
    emit('error', "Accès à la caméra refusé. Autorisez-le, ou scannez avec l'appareil photo.")
  }
})

onBeforeUnmount(() => {
  cancelAnimationFrame(frame)
  stream?.getTracks().forEach((t) => t.stop())
})
</script>

<template>
  <div class="viewfinder">
    <video ref="video" muted playsinline :class="{ ready }"></video>
    <span class="corner tl"></span>
    <span class="corner tr"></span>
    <span class="corner bl"></span>
    <span class="corner br"></span>
    <span class="beam" aria-hidden="true"></span>
  </div>
</template>

<style scoped>
.viewfinder {
  position: relative;
  width: min(100%, 340px);
  aspect-ratio: 1;
  margin-inline: auto;
  overflow: hidden;
  border-radius: 18px;
  background: #252831;
}

video {
  width: 100%;
  height: 100%;
  object-fit: cover;
  opacity: 0;
  transition: opacity 0.3s;
}

video.ready {
  opacity: 1;
}

.corner {
  position: absolute;
  width: 20%;
  height: 20%;
  border: 6px solid var(--c-accent);
}

.tl {
  top: 0;
  left: 0;
  border-right: 0;
  border-bottom: 0;
  border-top-left-radius: 18px;
}

.tr {
  top: 0;
  right: 0;
  border-left: 0;
  border-bottom: 0;
  border-top-right-radius: 18px;
}

.bl {
  bottom: 0;
  left: 0;
  border-right: 0;
  border-top: 0;
  border-bottom-left-radius: 18px;
}

.br {
  right: 0;
  bottom: 0;
  border-left: 0;
  border-top: 0;
  border-bottom-right-radius: 18px;
}

.beam {
  position: absolute;
  right: 9%;
  left: 9%;
  top: 50%;
  height: 3px;
  border-radius: 2px;
  background: var(--c-accent);
  box-shadow: 0 0 14px 2px rgb(255 210 63 / 60%);
  animation: sweep 2.4s ease-in-out infinite;
}

@keyframes sweep {
  0%,
  100% {
    transform: translateY(-90px);
  }
  50% {
    transform: translateY(90px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .beam {
    animation: none;
  }
}
</style>
