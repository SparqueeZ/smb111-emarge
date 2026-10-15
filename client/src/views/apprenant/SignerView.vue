<script setup lang="ts">
import { computed, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Check, ChevronLeft, ScanLine, Timer } from 'lucide-vue-next'
import { ApiError, emargementsApi, seancesApi } from '@/api'
import type { ScanResult, Seance } from '@/api/types'
import SignaturePad from '@/components/SignaturePad.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import { errorMessage } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import { useAuthStore } from '@/stores/auth'
import { fullName } from '@/utils/labels'

// UC-01 en deux temps (brief 12.1) : le code est vérifié au scan, puis l'apprenant signe
// avec un ticket valable 2 minutes. L'heure retenue est celle du scan, côté serveur.
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const now = useNow()

type State = 'checking' | 'sign' | 'expired' | 'error'
const state = ref<State>('checking')
const scan = ref<ScanResult | null>(null)
const errorText = ref('')
const alreadySigned = ref(false)
// Pour l'écran « code expiré » : la séance visée, si on peut la retrouver.
const expiredSeance = ref<Seance | null>(null)
const expiredReason = ref<'qr' | 'ticket'>('qr')

const pad = ref<InstanceType<typeof SignaturePad>>()
const padEmpty = ref(true)
const submitting = ref(false)
const submitError = ref<string | null>(null)

const token = computed(() => (typeof route.query.t === 'string' ? route.query.t : ''))

async function showExpired(reason: 'qr' | 'ticket', seanceId?: string) {
  expiredReason.value = reason
  state.value = 'expired'
  if (seanceId) expiredSeance.value = await seancesApi.get(seanceId).catch(() => null)
}

onMounted(async () => {
  if (!token.value) {
    state.value = 'error'
    errorText.value = 'Aucun code à vérifier. Scannez le code projeté.'
    return
  }
  try {
    scan.value = await emargementsApi.scanner(token.value)
    ticketWindow.value = Math.max(1, Date.parse(scan.value.expireLe) - Date.now())
    state.value = 'sign'
  } catch (err) {
    if (err instanceof ApiError && err.status === 410) {
      await showExpired('qr', token.value.split('.')[0])
      return
    }
    state.value = 'error'
    errorText.value = errorMessage(err)
    alreadySigned.value = err instanceof ApiError && err.code === 'deja_signe'
  }
})

// Temps restant pour signer (durée de validité du ticket, mesurée à sa réception)
const ticketWindow = ref(1)
const remainingMs = computed(() => (scan.value ? Date.parse(scan.value.expireLe) - now.value : 0))
const remainingLabel = computed(() => {
  const s = Math.max(0, Math.ceil(remainingMs.value / 1000))
  return `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, '0')} s`
})
const progress = computed(() => Math.max(0, Math.min(1, remainingMs.value / ticketWindow.value)))

async function submit() {
  if (!scan.value || !pad.value || padEmpty.value) return
  if (remainingMs.value <= 0) {
    await showExpired('ticket', scan.value.seance.id)
    return
  }
  submitting.value = true
  submitError.value = null
  try {
    const result = await emargementsApi.signer(scan.value.ticket, pad.value.toPng())
    await router.replace(`/apprenant/confirmation/${result.seance.id}`)
  } catch (err) {
    if (err instanceof ApiError && err.status === 410) {
      await showExpired('ticket', scan.value.seance.id)
    } else {
      submitError.value = errorMessage(err)
    }
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <!-- Vérification du code -->
  <div v-if="state === 'checking'" class="page center">
    <p class="muted">Vérification du code…</p>
  </div>

  <!-- Étape 2 sur 2 : signature -->
  <div v-else-if="state === 'sign' && scan" class="page">
    <header class="bar">
      <RouterLink to="/apprenant" class="back"
        ><ChevronLeft aria-hidden="true" /> Annuler</RouterLink
      >
      <span class="muted">Étape 2 sur 2</span>
    </header>

    <h1>Signez la feuille</h1>
    <p class="subject">
      <ModuleTag :module="scan.seance.module" />
      <strong>{{ scan.seance.module.intitule }}</strong>
      <span class="room">{{ scan.seance.salle }}</span>
    </p>

    <div class="timer">
      <span class="ok"><Check aria-hidden="true" /> Code reconnu</span>
      <span class="muted">
        Encore <strong class="tabular">{{ remainingLabel }}</strong>
      </span>
    </div>
    <div class="progress" aria-hidden="true">
      <span :style="{ width: `${progress * 100}%` }"></span>
    </div>

    <SignaturePad
      ref="pad"
      :name="auth.user ? fullName(auth.user) : ''"
      @change="padEmpty = $event"
    />

    <div class="footer">
      <p class="muted small">
        L'heure retenue est celle du serveur. Si vous annulez, rien n'est enregistré.
      </p>
      <p v-if="submitError" class="notice notice-error">{{ submitError }}</p>
      <button
        type="button"
        class="btn btn-lg btn-block"
        :class="padEmpty ? 'btn-pending' : 'btn-primary'"
        :disabled="padEmpty || submitting"
        @click="submit"
      >
        {{ submitting ? 'Enregistrement…' : 'Valider ma signature' }}
      </button>
    </div>
  </div>

  <!-- Code expiré (maquette 6) -->
  <div v-else-if="state === 'expired'" class="page">
    <header class="bar">
      <RouterLink to="/apprenant" class="back"
        ><ChevronLeft aria-hidden="true" /> Aujourd'hui</RouterLink
      >
    </header>
    <div class="message">
      <span class="icon-box"><Timer aria-hidden="true" /></span>
      <h1>
        {{ expiredReason === 'qr' ? 'Ce code a expiré' : 'Le délai pour signer est dépassé' }}
      </h1>
      <p class="lead">
        Le code projeté change toutes les 30 secondes. Scannez celui qui est affiché maintenant au
        tableau.
      </p>
      <p class="muted">
        Rien n'a été enregistré.
        <template v-if="expiredSeance">
          Vous pouvez encore signer jusqu'à {{ expiredSeance.fin }}, fin de la séance.
        </template>
      </p>
    </div>
    <div class="footer">
      <RouterLink to="/apprenant/scanner" class="btn btn-primary btn-lg btn-block">
        <ScanLine aria-hidden="true" /> Scanner à nouveau
      </RouterLink>
      <RouterLink to="/apprenant" class="link later">Plus tard</RouterLink>
    </div>
  </div>

  <!-- Refus (non inscrit, déjà signé, code invalide…) -->
  <div v-else class="page">
    <header class="bar">
      <RouterLink to="/apprenant" class="back"
        ><ChevronLeft aria-hidden="true" /> Aujourd'hui</RouterLink
      >
    </header>
    <div class="message">
      <h1>{{ alreadySigned ? 'Déjà signé' : 'Signature impossible' }}</h1>
      <p class="lead">{{ errorText }}</p>
    </div>
    <div class="footer">
      <RouterLink
        v-if="alreadySigned && token"
        :to="`/apprenant/confirmation/${token.split('.')[0]}`"
        class="btn btn-primary btn-lg btn-block"
      >
        Voir mon justificatif
      </RouterLink>
      <RouterLink v-else to="/apprenant/scanner" class="btn btn-primary btn-lg btn-block">
        <ScanLine aria-hidden="true" /> Scanner à nouveau
      </RouterLink>
    </div>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 1rem;
  max-width: 560px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 1.5rem 1.25rem calc(1.5rem + env(safe-area-inset-bottom));
}

.center {
  justify-content: center;
  align-items: center;
}

.bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 0.5rem;
}

.back {
  display: inline-flex;
  align-items: center;
  gap: 0.25rem;
  font-weight: 700;
  font-size: 1.1rem;
  text-decoration: none;
}

h1 {
  font-size: 2.1rem;
}

.subject {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.5rem;
  font-size: 1.1rem;
}

.timer {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-top: 0.5rem;
}

.ok {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  font-weight: 700;
}

.ok svg {
  color: var(--c-present);
}

.progress {
  height: 5px;
  overflow: hidden;
  border-radius: 3px;
  background: var(--c-border);
}

.progress span {
  display: block;
  height: 100%;
  background: var(--c-ink);
  transition: width 1s linear;
}

.footer {
  display: grid;
  gap: 0.85rem;
  margin-top: auto;
}

.small {
  font-size: 0.95rem;
}

.message {
  display: grid;
  gap: 1rem;
  margin-top: 2.5rem;
}

.icon-box {
  display: grid;
  place-items: center;
  width: 4.5rem;
  height: 4.5rem;
  border-radius: var(--radius-lg);
  background: var(--c-accent);
}

.icon-box svg {
  width: 2.2rem;
  height: 2.2rem;
}

.lead {
  font-size: 1.2rem;
}

.later {
  justify-self: center;
}
</style>
