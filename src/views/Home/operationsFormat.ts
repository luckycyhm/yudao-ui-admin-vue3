import type { ModelCall, OperationsDashboard } from '@/api/caiyi/intel/operations'

export const MAX_RANGE_DAYS = 31
export const PAGE_SIZE_OPTIONS = [10, 20, 30, 50] as const
export const AUTOMATION_INTERVAL_OPTIONS = [15, 30, 60, 120, 240] as const

export function accountStateMeta(state: OperationsDashboard['account']['state']): {
  label: string
  type: TagType
  emptyText: string
} {
  switch (state) {
    case 'AVAILABLE':
      return { label: '余额正常', type: 'success', emptyText: '暂无余额记录' }
    case 'NO_BALANCE':
      return { label: '无可用余额', type: 'danger', emptyText: '当前账户无可用余额' }
    case 'UNAVAILABLE':
      return { label: '未取到', type: 'warning', emptyText: '官方余额暂未取到' }
    case 'NOT_CONFIGURED':
      return { label: '未配置', type: 'info', emptyText: '未配置官方余额查询' }
  }
}

export function tariffMeta(
  tariff: ModelCall['tariff']
): { label: string; type: TagType } | null {
  if (tariff === 'PEAK') return { label: '峰时', type: 'warning' }
  if (tariff === 'OFF_PEAK') return { label: '谷时', type: 'success' }
  return null
}

export function beijingToday(): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date())
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || ''
  return `${pick('year')}-${pick('month')}-${pick('day')}`
}

export function shiftBeijingDay(isoDay: string, deltaDays: number): string {
  const [year, month, day] = isoDay.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + deltaDays)).toISOString().slice(0, 10)
}

export function rangeDaySpan(from: string, through: string): number {
  return (
    Math.round((Date.parse(`${through}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) +
    1
  )
}

export function validateBeijingRange(range: [string, string] | null): string {
  if (!range || range.length !== 2 || !range[0] || !range[1]) {
    return '请选择完整的起止日期（北京时间）'
  }
  const [from, through] = range
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(through)) {
    return '日期格式应为 YYYY-MM-DD'
  }
  if (through < from) {
    return '结束日期不能早于开始日期'
  }
  if (rangeDaySpan(from, through) > MAX_RANGE_DAYS) {
    return `查询区间含首尾最多 ${MAX_RANGE_DAYS} 天`
  }
  return ''
}

export function formatInt(value: number | null | undefined, unknownText = '未知'): string {
  if (value == null || !Number.isFinite(value)) return unknownText
  return value.toLocaleString('zh-CN')
}

interface ParsedDecimal {
  negative: boolean
  intPart: string
  fracPart: string
  isZero: boolean
}

function parseDecimalString(raw: string): ParsedDecimal | null {
  const match = raw.match(/^([+-])?(?:(\d+)(?:\.(\d*))?|\.(\d+))(?:[eE]([+-]?\d+))?$/)
  if (!match) return null
  const negative = match[1] === '-'
  const intDigits = match[2] ?? '0'
  const fracDigits = match[3] ?? match[4] ?? ''
  const exp = match[5] ? Number.parseInt(match[5], 10) : 0
  if (!Number.isSafeInteger(exp)) return null

  const combined = intDigits + fracDigits
  const decimalPos = intDigits.length + exp

  let intPart: string
  let fracPart: string
  if (decimalPos <= 0) {
    intPart = '0'
    fracPart = '0'.repeat(-decimalPos) + combined
  } else if (decimalPos >= combined.length) {
    intPart = combined + '0'.repeat(decimalPos - combined.length)
    fracPart = ''
  } else {
    intPart = combined.slice(0, decimalPos)
    fracPart = combined.slice(decimalPos)
  }

  intPart = intPart.replace(/^0+(?=\d)/, '') || '0'
  const isZero = intPart === '0' && /^0*$/.test(fracPart)
  return { negative: negative && !isZero, intPart, fracPart, isZero }
}

function roundDecimal(intPart: string, fracPart: string, maxDecimals: number): {
  intPart: string
  fracPart: string
} {
  if (fracPart.length <= maxDecimals) {
    return { intPart, fracPart }
  }
  const kept = fracPart.slice(0, maxDecimals)
  const nextDigit = fracPart.charCodeAt(maxDecimals) - 48
  if (nextDigit < 5) {
    return { intPart, fracPart: kept }
  }
  const digits = (intPart + kept).split('').map((ch) => ch.charCodeAt(0) - 48)
  let carry = 1
  for (let i = digits.length - 1; i >= 0 && carry > 0; i--) {
    const sum = digits[i] + carry
    if (sum >= 10) {
      digits[i] = sum - 10
      carry = 1
    } else {
      digits[i] = sum
      carry = 0
    }
  }
  if (carry > 0) digits.unshift(1)
  const joined = digits.join('')
  if (maxDecimals === 0) {
    return { intPart: joined, fracPart: '' }
  }
  const splitAt = joined.length - maxDecimals
  return {
    intPart: joined.slice(0, splitAt) || '0',
    fracPart: joined.slice(splitAt)
  }
}

function withCommas(intPart: string): string {
  return intPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
}

const MAX_DECIMAL_PLACES = 12

function formatDecimalAmount(
  value: string | number | null | undefined,
  options: {
    currency?: string | null
    unknownText?: string
    minDecimals: number
    maxDecimals: number
  }
): string {
  const { currency, unknownText = '—', minDecimals, maxDecimals } = options
  if (value == null) return unknownText
  const raw = typeof value === 'string' ? value.trim() : String(value)
  if (!raw) return unknownText

  const parsed = parseDecimalString(raw)
  if (!parsed) {
    return currency ? `${currency} ${raw}` : raw
  }

  if (parsed.isZero) {
    const zeroStr = minDecimals > 0 ? `0.${'0'.repeat(minDecimals)}` : '0'
    return currency ? `${currency} ${zeroStr}` : zeroStr
  }

  const rounded = roundDecimal(parsed.intPart, parsed.fracPart, maxDecimals)
  const trimmedFrac = rounded.fracPart.replace(/0+$/, '')

  // 非零极小额绝不舍入为 0
  if (rounded.intPart === '0' && trimmedFrac === '') {
    const floorText = `< 0.${'0'.repeat(Math.max(0, maxDecimals - 1))}1`
    const signedFloor = parsed.negative ? `-${floorText}` : floorText
    return currency ? `${currency} ${signedFloor}` : signedFloor
  }

  const finalFrac =
    trimmedFrac.length < minDecimals ? trimmedFrac.padEnd(minDecimals, '0') : trimmedFrac
  const sign = parsed.negative ? '-' : ''
  const body = finalFrac ? `${withCommas(rounded.intPart)}.${finalFrac}` : withCommas(rounded.intPart)
  const text = `${sign}${body}`
  return currency ? `${currency} ${text}` : text
}

/** 概览金额：常规金额保留至少 2 位小数去多余尾零，小额完整保留至多 12 位且绝不舍为 0。 */
export function formatAmount(
  value: string | number | null | undefined,
  currency?: string | null,
  unknownText = '—'
): string {
  if (value == null) return unknownText
  const raw = typeof value === 'string' ? value.trim() : String(value)
  if (!raw) return unknownText
  const parsed = parseDecimalString(raw)
  const isTiny = Boolean(parsed && !parsed.isZero && parsed.intPart === '0' && /^0{2,}/.test(parsed.fracPart))
  return formatDecimalAmount(raw, {
    currency,
    unknownText,
    minDecimals: isTiny ? 0 : 2,
    maxDecimals: isTiny ? MAX_DECIMAL_PLACES : 6
  })
}

/** 明细金额：保留至多 12 位小数并去除尾零，非零极小额绝不舍为 0。 */
export function formatDetailAmount(
  value: string | number | null | undefined,
  currency?: string | null,
  unknownText = '—'
): string {
  return formatDecimalAmount(value, {
    currency,
    unknownText,
    minDecimals: 0,
    maxDecimals: MAX_DECIMAL_PLACES
  })
}

export function formatDuration(ms: number | null | undefined): string {
  if (ms == null || !Number.isFinite(ms)) return '—'
  if (ms < 1000) return `${Math.round(ms)} ms`
  return `${(ms / 1000).toFixed(2)} s`
}

export function formatDailyLimit(limit: number | null | undefined): string {
  if (limit == null) return '未知'
  if (limit === -1) return '不限'
  if (limit === 0) return '已暂停'
  return `${formatInt(limit)} 次`
}

export function kindLabel(kind: ModelCall['kind']): string {
  if (kind === 'GENERATE') return '报告生成'
  if (kind === 'ASK') return '问答'
  if (kind === 'PREMATCH') return '赛前摘要'
  if (kind === 'REVIEW') return '复盘摘要'
  return '—'
}

export type TagType = 'success' | 'warning' | 'danger' | 'primary' | 'info'

export function outcomeMeta(outcome: ModelCall['outcome']): { label: string; type: TagType } {
  switch (outcome) {
    case 'SUCCESS':
      return { label: 'HTTP 成功', type: 'success' }
    case 'HTTP_ERROR':
      return { label: 'HTTP 异常', type: 'danger' }
    case 'TRANSPORT_ERROR':
      return { label: '传输失败', type: 'danger' }
    case 'UNCONFIRMED':
      return { label: '未确认', type: 'warning' }
  }
}

export function billingStateMeta(state: ModelCall['billingState']): {
  label: string
  type: TagType
} {
  switch (state) {
    case 'MATCHED':
      return { label: '已对账', type: 'success' }
    case 'SETTLED':
      return { label: '已结算', type: 'primary' }
    case 'PENDING_BILL':
      return { label: '待核账单', type: 'warning' }
    case 'MISMATCH':
      return { label: '对账差异', type: 'danger' }
  }
}
