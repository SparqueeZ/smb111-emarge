<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { ChevronLeft, ChevronRight } from 'lucide-vue-next'
import { seancesApi } from '@/api'
import type { Seance } from '@/api/types'
import WeekCalendar from '@/components/WeekCalendar.vue'
import ModuleTag from '@/components/ui/ModuleTag.vue'
import StatePill from '@/components/ui/StatePill.vue'
import { useAsync } from '@/composables/useAsync'
import { useNow } from '@/composables/useNow'
import {
  addDays,
  dayOfMonth,
  formatLongDate,
  formatWeekdayShort,
  formatWeekRange,
  mondayOf,
  todayIso,
  weekday,
  workWeek,
} from '@/utils/dates'
import { fullName } from '@/utils/labels'
import { learnerState } from '@/utils/seanceState'

const now = useNow()
const today = todayIso(now.value)
// Le week-end, on affiche la semaine suivante.
const initialMonday =
  weekday(today) === 0 || weekday(today) === 6 ? mondayOf(addDays(today, 2)) : mondayOf(today)

const monday = ref(initialMonday)
const days = computed(() => workWeek(monday.value))
const selected = ref(days.value.includes(today) ? today : days.value[0]!)

const seances = useAsync(() => seancesApi.list({ du: monday.value, au: addDays(monday.value, 4) }))
watch(monday, () => seances.run(), { immediate: true })

function shiftWeek(delta: number) {
  monday.value = addDays(monday.value, 7 * delta)
  selected.value = days.value.includes(today) ? today : days.value[0]!
}

const ofDay = computed(() => (seances.data.value ?? []).filter((s) => s.date === selected.value))
const hasSeances = (d: string) => (seances.data.value ?? []).some((s) => s.date === d)
</script>

<template>
  <header class="head">
    <div>
      <h1>Emploi du temps</h1>
      <p class="muted">Semaine {{ formatWeekRange(monday) }}</p>
    </div>
    <div class="nav">
      <button
        type="button"
        class="btn btn-icon"
        aria-label="Semaine précédente"
        @click="shiftWeek(-1)"
      >
        <ChevronLeft />
      </button>
      <button
        type="button"
        class="btn btn-icon"
        aria-label="Semaine suivante"
        @click="shiftWeek(1)"
      >
        <ChevronRight />
      </button>
    </div>
  </header>

  <div class="days" role="tablist" aria-label="Jours de la semaine">
    <button
      v-for="d in days"
      :key="d"
      type="button"
      role="tab"
      class="day"
      :class="{ active: d === selected }"
      :aria-selected="d === selected"
      @click="selected = d"
    >
      <span>{{ formatWeekdayShort(d) }}</span>
      <strong>{{ dayOfMonth(d) }}</strong>
      <i v-if="d === today" class="dot" aria-label="aujourd'hui"></i>
      <i v-else-if="hasSeances(d)" class="dot dot-muted" aria-hidden="true"></i>
    </button>
  </div>

  <div class="day-title">
    <strong
      >{{ formatLongDate(selected)
      }}<template v-if="selected === today">, aujourd'hui</template></strong
    >
    <span class="muted">{{ ofDay.length }} séance{{ ofDay.length > 1 ? 's' : '' }}</span>
  </div>

  <p v-if="seances.error.value" class="notice notice-error">{{ seances.error.value }}</p>

  <WeekCalendar
    :days="[selected]"
    :items="ofDay"
    :now="now"
    :show-header="false"
    show-now-label
    :hour-height="78"
    class="timeline"
  >
    <template #block="{ item }: { item: Seance }">
      <div class="b-top">
        <span class="b-time"
          ><ModuleTag :module="item.module" on-color />
          <span class="nowrap">{{ item.debut }} – {{ item.fin }}</span></span
        >
        <span class="room room-light">{{ item.salle }}</span>
      </div>
      <strong class="b-title">{{ item.module.intitule }}</strong>
      <span class="b-sub">avec {{ fullName(item.formateur) }}</span>
      <StatePill class="b-state" :state="learnerState(item, now)" on-color />
    </template>
  </WeekCalendar>
</template>

<style scoped>
.head {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
}

.head h1 {
  font-size: 2rem;
}

.nav {
  display: flex;
}

.days {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 0.5rem;
  margin: 1.25rem 0 1rem;
}

.day {
  position: relative;
  display: grid;
  justify-items: center;
  padding: 0.6rem 0 0.75rem;
  border: 1.5px solid var(--c-border);
  border-radius: var(--radius-md);
  background: var(--c-surface);
}

.day span {
  color: var(--c-muted);
}

.day strong {
  font-size: 1.5rem;
  line-height: 1.1;
}

.day.active {
  border-color: var(--c-ink);
  background: var(--c-ink);
  color: #fff;
}

.day.active span {
  color: #d9dbe0;
}

.dot {
  position: absolute;
  bottom: 0.3rem;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--c-accent);
}

.dot-muted {
  background: var(--c-border-strong);
}

.day-title {
  display: flex;
  justify-content: space-between;
  align-items: baseline;
  margin-bottom: 0.5rem;
  font-size: 1.1rem;
}

.timeline {
  background: transparent;
  box-shadow: none;
}

.b-top {
  display: flex;
  justify-content: space-between;
  align-items: flex-start;
  gap: 0.5rem;
}

.b-time {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 0.4rem;
  font-weight: 800;
  font-size: 1.05rem;
}

.b-title {
  font-size: 1.25rem;
  line-height: 1.2;
}

.b-sub {
  opacity: 0.9;
}

.b-state {
  align-self: flex-start;
  margin-top: auto;
}
</style>
