/** Dias são textos AAAA-MM-DD, no fuso de São Paulo. */
const TZ = 'America/Sao_Paulo'
const fmt = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' })
const hour = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
export const dayOf = (d: Date | string) => fmt.format(new Date(d))
export const today = () => dayOf(new Date())
export const timeOf = (iso: string) => hour.format(new Date(iso))
export const hourOf = (iso: string) => Number(timeOf(iso).slice(0, 2))
const utc = (day: string) => new Date(day + 'T00:00:00Z')
export const addDays = (day: string, n: number) => new Date(utc(day).getTime() + n * 864e5).toISOString().slice(0, 10)
export const diffDays = (a: string, b: string) => Math.round((utc(b).getTime() - utc(a).getTime()) / 864e5)
/** 0 = segunda ... 6 = domingo */
export const weekday = (day: string) => (utc(day).getUTCDay() + 6) % 7
export const monday = (day: string) => addDays(day, -weekday(day))
export const monthOf = (day: string) => day.slice(0, 7)
export const monthStart = (m: string) => m + '-01'
export const addMonths = (m: string, n: number) => {
  const [y, mo] = m.split('-').map(Number)
  return new Date(Date.UTC(y!, mo! - 1 + n, 1)).toISOString().slice(0, 7)
}
export const monthEnd = (m: string) => addDays(monthStart(addMonths(m, 1)), -1)
export const daysBetween = (a: string, b: string) => Array.from({ length: Math.max(0, diffDays(a, b) + 1) }, (_, i) => addDays(a, i))
export const isDay = (s: unknown): s is string => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(utc(s).getTime()) && utc(s).toISOString().slice(0, 10) === s
export const br = (day: string) => day.slice(8) + '/' + day.slice(5, 7)
const MON = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez']
export const DOW = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom']
export const longDay = (day: string) => Number(day.slice(8)) + ' ' + MON[Number(day.slice(5, 7)) - 1]
export const monthName = (m: string) => MON[Number(m.slice(5, 7)) - 1] + ' ' + m.slice(0, 4)
/** Meio-dia em São Paulo: usado quando só se sabe o dia. */
export const noon = (day: string) => new Date(day + 'T15:00:00Z').toISOString()
