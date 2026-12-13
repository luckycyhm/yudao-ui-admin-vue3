const clock = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Asia/Shanghai',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  second: '2-digit',
  hourCycle: 'h23'
})

/** 运营记录按同一时区核对，时间戳须带时区或用毫秒数。 */
export function beijingTime(value?: string | number | null) {
  if (value == null || value === '') return '—'
  const date = new Date(value)
  return Number.isFinite(date.getTime()) ? clock.format(date) : '—'
}
