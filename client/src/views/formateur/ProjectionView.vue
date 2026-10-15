<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import { Copy, Maximize, WifiOff } from 'lucide-vue-next'
import { seancesApi } from '@/api'
import type { FeuilleEmargements, Qr } from '@/api/types'
import QrCode from '@/components/QrCode.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import { errorMessage } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import { usePolling } from '@/composables/usePolling'
import { useAuthStore } from '@/stores/auth'
import { useToastStore } from '@/stores/toasts'
import { formatTime } from '@/utils/dates'
import { groupeLabel, shortName } from '@/utils/labels'

// US06 / US07 : QR renouvelé toutes les 30 s, signataires en direct (rafraîchi toutes les 4 s).
const route = useRoute()
const router = useRouter()
const auth = useAuthStore()
const toasts = useToastStore()
const now = useNow()
const id = String(route.params.id)

// --- Liste en direct ---
const feuille = ref<FeuilleEmargements | null>(null)
const loadError = ref<string | null>(null)

async function refreshList() {
  try {
    feuille.value = await seancesApi.emargements(id)
    loadError.value = null
    if (feuille.value.seance.statut === 'cloturee') router.replace(`/seances/${id}/feuille`)
  } catch (err) {
    loadError.value = errorMessage(err)
  }
}
usePolling(refreshList, 4000)

const seance = computed(() => feuille.value?.seance)
const signed = computed(() =>
  (feuille.value?.emargements ?? [])
    .filter((e) => e.horodatage && (e.statut === 'present' || e.statut === 'en_retard'))
    .sort((a, b) => Date.parse(b.horodatage!) - Date.parse(a.horodatage!)),
)
const VISIBLE = 8
const remaining = computed(() => (seance.value ? seance.value.inscrits - signed.value.length : 0))

// --- QR code : redemandé 2 s avant son expiration, pour n'afficher qu'un code valide ---
const qr = ref<Qr | null>(null)
const offline = ref(false)
let qrTimer: ReturnType<typeof setTimeout> | undefined
const REFRESH_MARGIN = 2000

async function refreshQr() {
  clearTimeout(qrTimer)
  try {
    qr.value = await seancesApi.qr(id)
    offline.value = false
    qrTimer = setTimeout(
      refreshQr,
      Math.max(1000, Date.parse(qr.value.expireLe) - Date.now() - REFRESH_MARGIN),
    )
  } catch {
    // UC-03 : en cas de perte de réseau, le code affiché expire et se renouvelle à la reconnexion.
    offline.value = true
    qrTimer = setTimeout(refreshQr, 3000)
  }
}

const qrValid = computed(() => qr.value && Date.parse(qr.value.expireLe) > now.value)
const nextIn = computed(() =>
  qr.value
    ? Math.max(0, Math.ceil((Date.parse(qr.value.expireLe) - REFRESH_MARGIN - now.value) / 1000))
    : 0,
)
const progress = computed(() =>
  qr.value ? nextIn.value / (qr.value.dureeSecondes - REFRESH_MARGIN / 1000) : 0,
)
const qrUrl = computed(() =>
  qr.value ? `${window.location.origin}/signer?t=${qr.value.token}` : '',
)

const opening = ref(false)
async function ouvrir() {
  opening.value = true
  try {
    await seancesApi.ouvrir(id)
    await Promise.all([refreshList(), refreshQr()])
  } catch (err) {
    toasts.error(errorMessage(err))
  } finally {
    opening.value = false
  }
}

onMounted(async () => {
  await refreshList()
  if (seance.value?.statut === 'ouverte') await refreshQr()
})
onBeforeUnmount(() => clearTimeout(qrTimer))

function fullscreen() {
  if (document.fullscreenElement) document.exitFullscreen()
  else document.documentElement.requestFullscreen?.()
}

async function copyLink() {
  await navigator.clipboard?.writeText(qrUrl.value)
  toasts.info('Lien copié : ouvrez-le dans une session « apprenant » (valable 30 s).')
}
</script>

<template>
  <div v-if="seance" class="projection" :style="{ '--module': seance.module.couleur }">
    <header class="head">
      <div>
        <h1><ModuleTag :module="seance.module" on-color /> {{ seance.module.intitule }}</h1>
        <p>
          <strong>{{ seance.debut }} – {{ seance.fin }}</strong
          >, {{ groupeLabel(seance) }}
        </p>
      </div>
      <span class="room room-light room-huge">{{ seance.salle }}</span>
    </header>

    <main class="body">
      <section class="left">
        <h2>Scannez pour signer</h2>

        <template v-if="seance.statut === 'ouverte'">
          <div class="qr-box" :class="{ stale: !qrValid }">
            <QrCode v-if="qr" :value="qrUrl" :size="520" />
            <p v-if="!qrValid" class="qr-overlay">
              <WifiOff aria-hidden="true" /> Connexion perdue. Un nouveau code s'affichera au retour
              du réseau.
            </p>
          </div>
          <div class="countdown">
            <span>Nouveau code dans</span>
            <strong class="tabular">{{ nextIn }} s</strong>
          </div>
          <div class="progress" aria-hidden="true">
            <span :style="{ width: `${Math.min(1, progress) * 100}%` }"></span>
          </div>
          <button
            v-if="auth.user?.authMode === 'dev' && qr"
            type="button"
            class="link dev-link"
            @click="copyLink"
          >
            <Copy aria-hidden="true" /> Copier le lien de signature (démo)
          </button>
        </template>

        <div v-else-if="seance.statut === 'planifiee'" class="not-open">
          <p class="muted">L'émargement n'est pas encore ouvert.</p>
          <button type="button" class="btn btn-primary btn-lg" :disabled="opening" @click="ouvrir">
            Ouvrir l'émargement
          </button>
        </div>
        <p v-if="offline && qrValid" class="muted small">Reconnexion en cours…</p>
      </section>

      <section class="right">
        <p class="count">
          <strong class="tabular">{{ signed.length }}</strong>
          <span>sur {{ seance.inscrits }} signés</span>
        </p>
        <p class="muted still">
          <template v-if="remaining > 0">
            Encore {{ remaining }} inscrit{{ remaining > 1 ? 's' : '' }} à signer.
          </template>
          <template v-else>Tout le monde a signé.</template>
        </p>
        <p v-if="loadError" class="notice notice-error">{{ loadError }}</p>

        <TransitionGroup tag="ol" name="signer" class="signers">
          <li v-for="e in signed.slice(0, VISIBLE)" :key="e.utilisateur.id" class="signer">
            <span class="tabular muted">{{ formatTime(e.horodatage!) }}</span>
            <strong>{{ shortName(e.utilisateur) }}</strong>
            <span v-if="e.statut === 'en_retard'" class="late">en retard</span>
          </li>
        </TransitionGroup>
        <p v-if="signed.length > VISIBLE" class="muted more">
          et {{ signed.length - VISIBLE }} signature{{ signed.length - VISIBLE > 1 ? 's' : '' }}
          plus tôt
        </p>

        <div class="actions">
          <button
            type="button"
            class="btn btn-ghost btn-icon"
            aria-label="Plein écran"
            @click="fullscreen"
          >
            <Maximize />
          </button>
          <RouterLink to="/formateur" class="btn btn-outline">Quitter la projection</RouterLink>
          <RouterLink
            v-if="seance.statut === 'ouverte'"
            :to="`/formateur/seances/${seance.id}/cloture`"
            class="btn btn-primary"
          >
            Clôturer et signer
          </RouterLink>
        </div>
      </section>
    </main>
  </div>

  <div v-else class="loading">
    <p v-if="loadError" class="notice notice-error">{{ loadError }}</p>
    <p v-else class="muted">Chargement…</p>
    <RouterLink to="/formateur" class="btn btn-outline">Retour</RouterLink>
  </div>
</template>

<style scoped>
.projection {
  display: grid;
  grid-template-rows: auto 1fr;
  min-height: 100dvh;
  background: var(--c-surface);
}

.head {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 1.5rem;
  padding: 1.5rem 3rem;
  background: var(--module);
  color: #fff;
}

.head h1 {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  font-size: clamp(1.8rem, 1rem + 2vw, 3rem);
}

.head p {
  margin-top: 0.25rem;
  font-size: 1.4rem;
}

.room-huge {
  padding: 0.2em 0.5em;
  font-size: clamp(2rem, 1rem + 2.5vw, 3.5rem);
  border-radius: 12px;
}

.body {
  display: grid;
  grid-template-columns: minmax(340px, 0.75fr) 1fr;
}

.left {
  display: grid;
  align-content: start;
  gap: 1.25rem;
  padding: 2.5rem 3rem;
}

.left h2 {
  font-size: clamp(2rem, 1.2rem + 2vw, 3.2rem);
  font-weight: 800;
}

.qr-box {
  position: relative;
  width: min(100%, 62vh);
  margin: 1rem auto 0;
}

.qr-box.stale :deep(canvas) {
  filter: blur(10px);
  opacity: 0.3;
}

.qr-overlay {
  position: absolute;
  inset: 0;
  display: grid;
  place-content: center;
  justify-items: center;
  gap: 0.75rem;
  padding: 2rem;
  font-weight: 700;
  font-size: 1.3rem;
  text-align: center;
}

.qr-overlay svg {
  width: 2.5rem;
  height: 2.5rem;
}

.countdown {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-top: 1rem;
  font-size: 1.4rem;
}

.countdown strong {
  font-size: 2.6rem;
}

.progress {
  height: 10px;
  overflow: hidden;
  border-radius: 5px;
  background: var(--c-border);
}

.progress span {
  display: block;
  height: 100%;
  background: var(--c-ink);
  transition: width 1s linear;
}

.dev-link {
  display: inline-flex;
  align-items: center;
  gap: 0.4rem;
  justify-self: start;
  color: var(--c-muted);
  font-weight: 600;
}

.dev-link svg {
  width: 1rem;
}

.not-open {
  display: grid;
  justify-items: start;
  gap: 1rem;
}

.right {
  display: flex;
  flex-direction: column;
  padding: 2rem 3rem 2.5rem;
  background: var(--c-bg);
}

.count {
  display: flex;
  align-items: baseline;
  gap: 1rem;
}

.count strong {
  font-size: clamp(5rem, 3rem + 6vw, 10rem);
  font-weight: 800;
  line-height: 0.9;
}

.count span {
  font-size: clamp(1.8rem, 1rem + 2vw, 3rem);
  font-weight: 700;
}

.still {
  margin: 1rem 0 1.5rem;
  font-size: 1.5rem;
}

.signers {
  display: grid;
  gap: 0.5rem;
  margin: 0;
  padding: 0;
  list-style: none;
}

.signer {
  display: grid;
  grid-template-columns: 6rem 1fr auto;
  align-items: baseline;
  padding: 0.75rem 1.5rem;
  border-radius: var(--radius-md);
  background: var(--c-surface);
  font-size: 1.6rem;
}

.signer:first-child strong {
  font-size: 1.15em;
}

.late {
  color: var(--c-late);
  font-weight: 700;
  font-size: 1.2rem;
}

.more {
  margin-top: 0.75rem;
  padding-left: 1.5rem;
  font-size: 1.3rem;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
  margin-top: auto;
  padding-top: 2rem;
}

.signer-enter-active {
  transition: all 0.4s ease;
}

.signer-enter-from {
  opacity: 0;
  transform: translateY(-12px);
  background: var(--c-accent-soft);
}

.loading {
  display: grid;
  justify-items: start;
  gap: 1rem;
  padding: 3rem;
}

.small {
  font-size: 0.95rem;
}

@media (max-width: 900px) {
  .body {
    grid-template-columns: 1fr;
  }

  .head,
  .left,
  .right {
    padding-inline: 1.25rem;
  }
}
</style>
