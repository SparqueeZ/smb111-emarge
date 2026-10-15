// Dates civiles ('2026-10-15') et instants ISO, affichés dans le fuseau du centre de formation.

export const APP_TZ = 'Europe/Paris'

const isoFmt = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TZ,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})
const timeFmt = new Intl.DateTimeFormat('fr-FR', {
  timeZone: APP_TZ,
  hour: '2-digit',
  minute: '2-digit',
})
const dateFmt = new Intl.DateTimeFormat('fr-FR', {
  timeZone: APP_TZ,
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
})
// Les dates civiles sont formatées en UTC à midi : aucun décalage possible.
const civil = (opts: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat('fr-FR', { timeZone: 'UTC', ...opts })
const longFmt = civil({ weekday: 'long', day: 'numeric', month: 'long' })
const weekdayFmt = civil({ weekday: 'long' })
const weekdayShortFmt = civil({ weekday: 'short' })
const dayMonthFmt = civil({ day: 'numeric', month: 'long' })
const monthFmt = civil({ month: 'long' })

const asUtcNoon = (iso: string) => new Date(`${iso}T12:00:00Z`)
const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)

export const todayIso = (now: Date | number = new Date()) => isoFmt.format(now)

export function addDays(iso: string, days: number): string {
  const d = asUtcNoon(iso)
  d.setUTCDate(d.getUTCDate() + days)
  return d.toISOString().slice(0, 10)
}

// 0 = dimanche … 6 = samedi
export const weekday = (iso: string) => asUtcNoon(iso).getUTCDay()
export const dayOfMonth = (iso: string) => asUtcNoon(iso).getUTCDate()
export const mondayOf = (iso: string) => addDays(iso, -((weekday(iso) + 6) % 7))
export const workWeek = (monday: string) => [0, 1, 2, 3, 4].map((i) => addDays(monday, i))

// 'Jeudi 15 octobre'
export const formatLongDate = (iso: string) => capitalize(longFmt.format(asUtcNoon(iso)))
// 'jeudi'
export const formatWeekday = (iso: string) => weekdayFmt.format(asUtcNoon(iso))
// 'jeu. 15'
export const formatDayShort = (iso: string) =>
  `${weekdayShortFmt.format(asUtcNoon(iso))} ${dayOfMonth(iso)}`
// 'jeu.'
export const formatWeekdayShort = (iso: string) => weekdayShortFmt.format(asUtcNoon(iso))
// '15 octobre'
export const formatDayMonth = (iso: string) => dayMonthFmt.format(asUtcNoon(iso))
export const formatMonth = (iso: string) => monthFmt.format(asUtcNoon(iso))
// '15/10/2026'
export const formatCivilDate = (iso: string) => iso.split('-').reverse().join('/')

// 'du 12 au 16 octobre' ou 'du 28 septembre au 2 octobre'
export function formatWeekRange(monday: string): string {
  const friday = addDays(monday, 4)
  return formatMonth(monday) === formatMonth(friday)
    ? `du ${dayOfMonth(monday)} au ${formatDayMonth(friday)}`
    : `du ${formatDayMonth(monday)} au ${formatDayMonth(friday)}`
}

// Instants (horodatages serveur)
export const formatTime = (instant: string | number | Date) => timeFmt.format(new Date(instant))
export const formatDate = (instant: string | number | Date) => dateFmt.format(new Date(instant))

// 'HH:MM' → minutes depuis minuit
export function toMinutes(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(':').map(Number)
  return h * 60 + m
}

// Minutes écoulées depuis minuit, dans le fuseau du centre.
export const nowMinutes = (now: number | Date = Date.now()) => toMinutes(formatTime(now))

export const demiJournee = (debut: string) => (toMinutes(debut) < 13 * 60 ? 'matin' : 'ap.-m.')

// « Aujourd'hui », « Demain, vendredi 16 », « Hier », sinon « Lundi 19 octobre ».
export function relativeDay(iso: string, today: string): string {
  if (iso === today) return "Aujourd'hui"
  if (iso === addDays(today, 1)) return `Demain, ${formatWeekday(iso)} ${dayOfMonth(iso)}`
  if (iso === addDays(today, -1)) return `Hier, ${formatWeekday(iso)} ${dayOfMonth(iso)}`
  return formatLongDate(iso)
}
