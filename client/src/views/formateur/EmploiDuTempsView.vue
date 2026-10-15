<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRouter } from 'vue-router'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { seancesApi } from '@/api'
import type { Seance } from '@/api/types'
import WeekCalendar from '@/components/WeekCalendar.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatePill from '@/components/ui/StatePill.vue'
import { useAsync } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import { addDays, formatWeekRange, mondayOf, todayIso, workWeek } from '@/utils/dates'
import { staffState } from '@/utils/seanceState'

// US05 : séances du formateur sur une semaine.
const router = useRouter()
const now = useNow()
const thisMonday = mondayOf(todayIso())
const monday = ref(thisMonday)
const days = computed(() => workWeek(monday.value))

const seances = useAsync(() => seancesApi.list({ du: monday.value, au: addDays(monday.value, 4) }))
watch(monday, () => seances.run(), { immediate: true })

const items = computed(() => (seances.data.value ?? []).filter((s) => s.statut !== 'annulee'))
const subtitle = computed(() => {
  const n = items.value.length
  const groups = [...new Set(items.value.map((s) => s.groupe.libelle))].sort()
  if (!n) return 'Aucune séance cette semaine'
  const g =
    groups.length > 1
      ? `groupes ${groups.slice(0, -1).join(', ')} et ${groups.at(-1)}`
      : `groupe ${groups[0]}`
  return `${n} séance${n > 1 ? 's' : ''}, ${g}`
})

function openSeance(s: Seance) {
  if (s.statut === 'cloturee') router.push(`/seances/${s.id}/feuille`)
  else if (s.statut === 'ouverte' && now.value > Date.parse(s.finAt))
    router.push(`/formateur/seances/${s.id}/cloture`)
  else if (s.statut === 'ouverte') router.push(`/formateur/seances/${s.id}/projection`)
  else router.push('/formateur')
}
</script>

<template>
  <header class="page-head">
    <div>
      <h1>Semaine {{ formatWeekRange(monday) }}</h1>
      <p class="muted sub">{{ subtitle }}</p>
    </div>
    <div class="week-nav">
      <button
        type="button"
        class="btn btn-ghost btn-icon"
        aria-label="Semaine précédente"
        @click="monday = addDays(monday, -7)"
      >
        <ChevronLeft />
      </button>
      <button
        type="button"
        class="btn btn-ghost"
        :disabled="monday === thisMonday"
        @click="monday = thisMonday"
      >
        Cette semaine
      </button>
      <button
        type="button"
        class="btn btn-ghost btn-icon"
        aria-label="Semaine suivante"
        @click="monday = addDays(monday, 7)"
      >
        <ChevronRight />
      </button>
    </div>
  </header>

  <p v-if="seances.error.value" class="notice notice-error">{{ seances.error.value }}</p>

  <WeekCalendar :days="days" :items="items" :now="now" @select="openSeance">
    <template #block="{ item }">
      <span class="b-time"
        ><ModuleTag :module="item.module" on-color />
        <span class="nowrap">{{ item.debut }} – {{ item.fin }}</span></span
      >
      <strong class="b-title">{{ item.module.intitule }}</strong>
      <span class="b-sub"
        >Groupe {{ item.groupe.libelle }}
        <span class="room room-light">{{ item.salle }}</span></span
      >
      <StatePill class="b-state" :state="staffState(item, now)" on-color />
    </template>
  </WeekCalendar>
</template>

<style scoped>
.page-head {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  align-items: flex-start;
  gap: 1rem;
  margin-bottom: 1.75rem;
}

.sub {
  margin-top: 0.4rem;
  font-size: 1.15rem;
}

.week-nav {
  display: flex;
  gap: 0.5rem;
}

.b-time {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  font-weight: 800;
}

.b-title {
  font-size: 1.1rem;
  line-height: 1.2;
}

.b-sub {
  display: flex;
  align-items: center;
  gap: 0.5rem;
  opacity: 0.92;
}

.b-state {
  align-self: flex-start;
  margin-top: auto;
}
</style>
