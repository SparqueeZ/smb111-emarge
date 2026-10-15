<script
  setup
  lang="ts"
  generic="
    T extends { id: string; date: string; debut: string; fin: string; module: { couleur: string } }
  "
>
import { computed } from 'vue'
import {
  dayOfMonth,
  formatMonth,
  formatTime,
  formatWeekday,
  nowMinutes,
  todayIso,
  toMinutes,
} from '@/utils/dates'

// Grille horaire d'une semaine (ou d'un seul jour sur mobile).
// Le contenu des blocs est fourni par le slot `block`.
const props = withDefaults(
  defineProps<{
    days: string[]
    items: T[]
    now: number
    hourHeight?: number
    showHeader?: boolean
    showNowLabel?: boolean
    draft?: { date: string; debut: string; fin: string } | null
    selectable?: boolean
  }>(),
  { hourHeight: 72, showHeader: true, showNowLabel: false, draft: null, selectable: false },
)

const emit = defineEmits<{ select: [item: T]; slot: [date: string, minutes: number] }>()
defineSlots<{ block(props: { item: T }): unknown; draft(): unknown }>()

const today = computed(() => todayIso(props.now))
const visible = computed(() => props.items.filter((i) => props.days.includes(i.date)))

// Plage horaire : 8 h – 18 h, élargie si une séance en sort.
const range = computed(() => {
  let start = 8 * 60
  let end = 18 * 60
  for (const i of visible.value) {
    start = Math.min(start, Math.floor(toMinutes(i.debut) / 60) * 60)
    end = Math.max(end, Math.ceil(toMinutes(i.fin) / 60) * 60)
  }
  return { start, end }
})
const hours = computed(() => {
  const list: number[] = []
  for (let m = range.value.start; m <= range.value.end; m += 60) list.push(m)
  return list
})
const bodyHeight = computed(() => ((range.value.end - range.value.start) / 60) * props.hourHeight)
const y = (minutes: number) => ((minutes - range.value.start) / 60) * props.hourHeight

function blockStyle(item: { debut: string; fin: string; module?: { couleur: string } }) {
  const top = y(toMinutes(item.debut))
  return {
    top: `${top + 3}px`,
    height: `${Math.max(28, y(toMinutes(item.fin)) - top - 6)}px`,
    ...(item.module && { backgroundColor: item.module.couleur }),
  }
}

const nowTop = computed(() => {
  const m = nowMinutes(props.now)
  return m >= range.value.start && m <= range.value.end ? y(m) : null
})

function onColumnClick(event: MouseEvent, date: string) {
  if (!props.selectable || (event.target as HTMLElement).closest('.block')) return
  const rect = (event.currentTarget as HTMLElement).getBoundingClientRect()
  const minutes = range.value.start + ((event.clientY - rect.top) / props.hourHeight) * 60
  emit('slot', date, Math.floor(minutes / 30) * 30)
}

const label = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:00`
</script>

<template>
  <div class="calendar" :style="{ '--cols': days.length }">
    <div v-if="showHeader" class="cal-header">
      <div></div>
      <div v-for="d in days" :key="d" class="day-head" :class="{ today: d === today }">
        <span class="day-num">{{ dayOfMonth(d) }}</span>
        <span class="day-name">
          <strong>{{ formatWeekday(d) }}</strong>
          <small>{{ d === today ? "aujourd'hui" : formatMonth(d) }}</small>
        </span>
      </div>
    </div>

    <div class="cal-body" :style="{ height: `${bodyHeight}px` }">
      <div class="hours">
        <span v-for="h in hours" :key="h" class="hour" :style="{ top: `${y(h)}px` }">
          {{ label(h) }}
        </span>
      </div>
      <div
        v-for="d in days"
        :key="d"
        class="day-col"
        :class="{ today: d === today && days.length > 1, selectable }"
        @click="onColumnClick($event, d)"
      >
        <span v-for="h in hours" :key="h" class="line" :style="{ top: `${y(h)}px` }"></span>

        <button
          v-for="item in visible.filter((i) => i.date === d)"
          :key="item.id"
          type="button"
          class="block"
          :style="blockStyle(item)"
          @click="emit('select', item)"
        >
          <slot name="block" :item="item" />
        </button>

        <div v-if="draft && draft.date === d" class="block draft" :style="blockStyle(draft)">
          <slot name="draft" />
        </div>

        <div v-if="d === today && nowTop !== null" class="now" :style="{ top: `${nowTop}px` }">
          <span v-if="showNowLabel" class="now-label">{{ formatTime(now) }}</span>
          <span v-else class="now-dot"></span>
        </div>
      </div>
    </div>
  </div>
</template>

<style scoped>
.calendar {
  --time-col: 64px;
  overflow: hidden;
  border-radius: var(--radius-lg);
  background: var(--c-surface);
  box-shadow: var(--shadow-card);
}

.cal-header {
  display: grid;
  grid-template-columns: var(--time-col) repeat(var(--cols), minmax(0, 1fr));
  border-bottom: 1px solid var(--c-border);
}

.day-head {
  display: flex;
  align-items: center;
  gap: 0.75rem;
  padding: 1rem;
  border-left: 1px solid var(--c-border);
}

.day-num {
  display: grid;
  place-items: center;
  min-width: 2.4rem;
  height: 2.4rem;
  border-radius: 50%;
  font-size: 1.6rem;
  font-weight: 800;
}

.day-head.today .day-num {
  background: var(--c-accent);
}

.day-name {
  display: grid;
  line-height: 1.2;
}

.day-name strong {
  text-transform: capitalize;
}

.day-name small {
  color: var(--c-muted);
  font-size: 0.9rem;
}

.cal-body {
  position: relative;
  display: grid;
  grid-template-columns: var(--time-col) repeat(var(--cols), minmax(0, 1fr));
  margin: 0.75rem 0;
}

.hours {
  position: relative;
}

.hour {
  position: absolute;
  right: 0.75rem;
  transform: translateY(-50%);
  color: var(--c-muted);
  font-size: 0.9rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
}

.day-col {
  position: relative;
  border-left: 1px solid var(--c-border);
}

.day-col.today {
  background: #fffbea;
}

.day-col.selectable {
  cursor: copy;
}

.line {
  position: absolute;
  right: 0;
  left: 0;
  border-top: 1px solid var(--c-border);
}

.block {
  position: absolute;
  right: 6px;
  left: 6px;
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
  overflow: hidden;
  padding: 0.6rem 0.75rem;
  border: 0;
  border-radius: 10px;
  color: #fff;
  text-align: left;
  cursor: pointer;
}

.block:hover {
  filter: brightness(1.06);
}

.block.draft {
  border: 2px dashed var(--c-ink);
  background: var(--c-accent-soft);
  color: var(--c-ink);
  cursor: default;
}

.now {
  position: absolute;
  right: 0;
  left: 0;
  z-index: 2;
  height: 0;
  border-top: 3px solid var(--c-accent);
  pointer-events: none;
}

.now-dot {
  position: absolute;
  top: -9px;
  left: -8px;
  width: 15px;
  height: 15px;
  border: 2px solid var(--c-ink);
  border-radius: 50%;
  background: var(--c-accent);
}

.now-label {
  position: absolute;
  top: -13px;
  left: calc(-1 * var(--time-col) + 4px);
  padding: 0.05rem 0.35rem;
  border: 1.5px solid var(--c-late);
  border-radius: 5px;
  background: var(--c-accent);
  font-size: 0.85rem;
  font-weight: 800;
  font-variant-numeric: tabular-nums;
}
</style>
