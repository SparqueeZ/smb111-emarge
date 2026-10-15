<script setup lang="ts">
import { onMounted } from 'vue'
import { useRoute } from 'vue-router'
import { Check } from 'lucide-vue-next'
import { seancesApi } from '@/api'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatusLabel from '@/components/ui/StatusLabel.vue'
import { useAsync } from '@/composables/useAsync'
import { formatDayShort, formatMonth, formatTime } from '@/utils/dates'
import { fullName } from '@/utils/labels'

// Justificatif affiché après signature (maquette 5), avec l'empreinte abrégée (brief 12.13).
const route = useRoute()
const result = useAsync(() => seancesApi.monEmargement(String(route.params.id)))
onMounted(() => result.run())

const signed = (statut?: string) => statut === 'present' || statut === 'en_retard'
</script>

<template>
  <div class="page">
    <p v-if="result.error.value" class="notice notice-error">{{ result.error.value }}</p>

    <template v-if="result.data.value">
      <template v-if="signed(result.data.value.emargement?.statut)">
        <span class="check"><Check aria-hidden="true" /></span>
        <h1>Signature enregistrée</h1>
        <p class="lead">Votre présence est enregistrée. Vous pouvez fermer l'appli.</p>
      </template>
      <template v-else>
        <h1>Pas de signature</h1>
        <p class="lead">Aucune signature n'est enregistrée pour cette séance.</p>
      </template>

      <article class="ticket card">
        <div class="t-head">
          <ModuleTag :module="result.data.value.seance.module" />
          <span class="room">{{ result.data.value.seance.salle }}</span>
        </div>
        <h2>{{ result.data.value.seance.module.intitule }}</h2>
        <dl class="facts">
          <div>
            <dt>Statut</dt>
            <dd>
              <StatusLabel
                v-if="result.data.value.emargement"
                :statut="result.data.value.emargement.statut"
              />
              <span v-else>—</span>
            </dd>
          </div>
          <div>
            <dt>Heure du serveur</dt>
            <dd class="tabular">
              {{
                result.data.value.emargement?.horodatage
                  ? formatTime(result.data.value.emargement.horodatage)
                  : '—'
              }}
            </dd>
          </div>
          <div>
            <dt>Date</dt>
            <dd>
              {{ formatDayShort(result.data.value.seance.date) }}
              {{ formatMonth(result.data.value.seance.date) }}
            </dd>
          </div>
          <div>
            <dt>Animée par</dt>
            <dd>{{ fullName(result.data.value.seance.formateur) }}</dd>
          </div>
        </dl>
        <div class="perforation" aria-hidden="true"></div>
        <div class="t-foot">
          <img
            v-if="result.data.value.emargement?.signature"
            :src="result.data.value.emargement.signature"
            alt="Votre signature"
            class="sig"
          />
          <span v-else></span>
          <div v-if="result.data.value.emargement?.empreinteCourte" class="print">
            <span class="muted">Empreinte</span>
            <strong class="mono">{{ result.data.value.emargement.empreinteCourte }}</strong>
          </div>
        </div>
      </article>
      <p class="muted small">
        L'empreinte figure aussi sur la feuille d'émargement. Elle prouve que votre signature n'a
        pas été modifiée.
      </p>
    </template>

    <RouterLink to="/apprenant" class="btn btn-outline btn-lg btn-block back">
      Retour à aujourd'hui
    </RouterLink>
  </div>
</template>

<style scoped>
.page {
  display: flex;
  flex-direction: column;
  gap: 1.1rem;
  max-width: 560px;
  min-height: 100dvh;
  margin: 0 auto;
  padding: 3rem 1.25rem calc(1.5rem + env(safe-area-inset-bottom));
}

.check {
  display: grid;
  place-items: center;
  width: 4.5rem;
  height: 4.5rem;
  border-radius: 50%;
  background: var(--c-present);
  color: #fff;
}

.check svg {
  width: 2.2rem;
  height: 2.2rem;
  stroke-width: 3;
}

h1 {
  font-size: 2.2rem;
}

.lead {
  color: var(--c-muted);
  font-size: 1.15rem;
}

.ticket {
  position: relative;
  margin-top: 0.5rem;
  padding: 1.5rem 1.5rem 1.25rem;
}

.t-head {
  display: flex;
  justify-content: space-between;
  align-items: center;
}

.ticket h2 {
  margin-top: 0.4rem;
}

.facts {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 1rem;
  margin: 1.25rem 0 0;
}

.facts dt {
  color: var(--c-muted);
}

.facts dd {
  margin: 0.1rem 0 0;
  font-weight: 700;
  font-size: 1.2rem;
}

.perforation {
  position: relative;
  margin: 1.25rem -1.5rem;
  border-top: 2px dashed var(--c-border);
}

.perforation::before,
.perforation::after {
  content: '';
  position: absolute;
  top: -14px;
  width: 26px;
  height: 26px;
  border-radius: 50%;
  background: var(--c-bg);
}

.perforation::before {
  left: -13px;
}

.perforation::after {
  right: -13px;
}

.t-foot {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 1rem;
}

.sig {
  max-width: 55%;
  max-height: 70px;
}

.print {
  display: grid;
  justify-items: end;
}

.print strong {
  font-size: 1.2rem;
  letter-spacing: 0.04em;
}

.small {
  font-size: 0.95rem;
}

.back {
  margin-top: auto;
}
</style>
