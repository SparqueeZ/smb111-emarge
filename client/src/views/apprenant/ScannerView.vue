<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft } from 'lucide-vue-next'
import { seancesApi } from '@/api'
import QrScanner from '@/components/QrScanner.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import { useAsync } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import { useAuthStore } from '@/stores/auth'
import { todayIso } from '@/utils/dates'
import { canScan } from '@/utils/seanceState'

// Étape 1 sur 2 : lecture du QR projeté. Le QR contient l'URL /signer?t=…,
// donc l'appareil photo du téléphone fonctionne aussi sans passer par cet écran.
const router = useRouter()
const auth = useAuthStore()
const now = useNow()

const seances = useAsync(() => seancesApi.list({ date: todayIso() }))
onMounted(() => seances.run())
const ouverte = computed(() => (seances.data.value ?? []).find((s) => canScan(s, now.value)))

const cameraError = ref<string | null>(null)
const manual = ref('')
const manualError = ref<string | null>(null)

// Accepte l'URL complète du QR ou le jeton seul.
function extractToken(raw: string): string | null {
  const value = raw.trim()
  try {
    const url = new URL(value)
    return url.searchParams.get('t')
  } catch {
    return /^[\w-]+\.\d+\.[\w-]+$/.test(value) ? value : null
  }
}

function onDecode(raw: string) {
  const token = extractToken(raw)
  if (token) router.replace({ path: '/signer', query: { t: token } })
  else cameraError.value = "Ce QR code n'est pas un code Émarge."
}

function submitManual() {
  const token = extractToken(manual.value)
  if (token) router.replace({ path: '/signer', query: { t: token } })
  else manualError.value = 'Lien ou code non reconnu.'
}
</script>

<template>
  <div class="scanner">
    <header class="bar">
      <RouterLink to="/apprenant" class="back"
        ><ChevronLeft aria-hidden="true" /> Annuler</RouterLink
      >
      <span class="step">Étape 1 sur 2</span>
    </header>

    <main class="center">
      <h1>Visez le code projeté</h1>
      <QrScanner @decode="onDecode" @error="cameraError = $event" />
      <p class="help">
        Le code change toutes les 30 secondes. La signature s'ouvre dès qu'il est reconnu.
      </p>
      <p v-if="cameraError" class="notice notice-warning">{{ cameraError }}</p>

      <form
        v-if="cameraError || auth.user?.authMode === 'dev'"
        class="manual"
        @submit.prevent="submitManual"
      >
        <label class="field">
          <span>Ou collez le lien du code</span>
          <input v-model="manual" class="input" placeholder="https://…/signer?t=…" />
        </label>
        <p v-if="manualError" class="field-error">{{ manualError }}</p>
        <button type="submit" class="btn btn-primary" :disabled="!manual">Continuer</button>
      </form>
    </main>

    <footer v-if="ouverte" class="current">
      <ModuleTag :module="ouverte.module" />
      <div>
        <strong>{{ ouverte.module.intitule }}</strong>
        <span>Émargement ouvert jusqu'à {{ ouverte.fin }}</span>
      </div>
      <span class="room room-light">{{ ouverte.salle }}</span>
    </footer>
  </div>
</template>

<style scoped>
.scanner {
  display: flex;
  flex-direction: column;
  min-height: 100dvh;
  padding: 1.5rem 1.25rem calc(1.25rem + env(safe-area-inset-bottom));
  background: var(--c-sidebar);
  color: #fff;
}

.bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-weight: 700;
  font-size: 1.1rem;
  text-decoration: none;
}

.step {
  color: #b5b9c2;
}

.center {
  display: grid;
  align-content: center;
  gap: 1.5rem;
  flex: 1;
  width: min(100%, 420px);
  margin: 0 auto;
  padding: 2rem 0;
  text-align: center;
}

.center h1 {
  font-size: 2rem;
}

.help {
  color: #d9dbe0;
  font-size: 1.05rem;
}

.manual {
  display: grid;
  gap: 0.75rem;
  text-align: left;
}

.manual .input {
  border-color: #3a3e48;
  background: #252831;
  color: #fff;
}

.current {
  display: grid;
  grid-template-columns: auto 1fr auto;
  align-items: center;
  gap: 1rem;
  width: min(100%, 560px);
  margin: 0 auto;
  padding: 1.1rem 1.25rem;
  border-radius: var(--radius-lg);
  background: #252831;
}

.current div {
  display: grid;
}

.current div span {
  color: #b5b9c2;
}
</style>
