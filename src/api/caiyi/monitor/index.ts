import request from '@/config/axios'

export interface ChannelHealth {
  source: string
  status: 'HEALTHY' | 'DEGRADED' | 'FAILING' | 'STALE' | 'NOT_COLLECTED'
  totalRuns: number
  totalFailed: number
  recentRuns: number
  recentSuccess: number
  recentFailed: number
  recentPartial: number
  successRate: number | null
  lastRunAt: string | null
  lastSuccessAt: string | null
  lastPublishedAt: string | null
  lastFailedAt: string | null
  lastErrorCode: string | null
  lastErrorSeverity: string | null
  lastErrorMessage: string | null
}

export interface MonitorOverview {
  generatedAt: string
  channelRows: ChannelHealth[]
  schedule: ExpectationCheck
  database: { reachable: boolean; canonicalTables?: number; error?: string }
  channels: {
    totalChannels: number
    failedRuns: number
    byStatus: Record<string, number>
    failing: string[]
  }
  gate: {
    outcomeCounts?: Record<string, number>
    rules?: { ruleId: string; mode: string; trippedAt: string | null }[]
    openQuarantine?: number
    error?: string
  }
}

export interface FieldCoverage {
  entityType: string
  attribute: string
  rows: number
  entities: number
  sources: number
  avgConfidence: number | null
  lastWrittenAt: string | null
}

export interface TableFieldStat {
  table: string
  field: string
  total: number
  filled: number
  fillRate: number | null
}

export interface MonitorFields {
  canonicalCoverage: FieldCoverage[]
  canonicalOutcomes: { attribute: string; outcome: string; count: number }[]
  canonicalBySource: { source: string; rows: number; entities: number; attributes: number }[]
  tableFieldStats: TableFieldStat[]
  quoteCurrentByMarket: { market: string; count: number }[]
}

interface ErrorFacts {
  id: string | number
  source: string | null
  market: string | null
  errorCode: string
  severity: 'INFO' | 'WARN' | 'ERROR' | 'CRITICAL'
  title: string
  remediation: string
  message: string | null
  at: string | null
}

export type ErrorEntry = ErrorFacts & (
  | { kind: 'INGEST_RUN'; fixtureId: string | null; rawId: string | null }
  | { kind: 'CANONICAL_GATE'; entityType: string | null; entityId: string | null; attribute: string | null }
)

export interface MonitorErrors {
  runErrorCodeCounts: Record<string, number>
  recentRunErrors: ErrorEntry[]
  recentGateErrors: ErrorEntry[]
}

export interface ErrorCodeDef {
  code: string
  severity: string
  title: string
  remediation: string
}

export interface ExpectationCheck {
  check: string
  status: 'PASS' | 'WARN' | 'FAIL' | 'SKIPPED'
  detail: string
  observations?: Array<{
    channel: string
    intervalMs: number
    successAgeMs: number | null
    /** 失败与部分完成的合计，partial30m 为其中的部分完成次数。 */
    failed30m: number
    partial30m: number
  }>
}

export interface MonitorScan extends MonitorFields, MonitorErrors {
  generatedAt: string
  database: MonitorOverview['database']
  gate: MonitorOverview['gate']
  channelSummary: MonitorOverview['channels']
  channels: ChannelHealth[]
  expectations: ExpectationCheck[]
}

export const getMonitorOverview = (): Promise<MonitorOverview> =>
  request.get({ url: '/caiyi/monitor/overview' })
export const getMonitorFields = (): Promise<MonitorFields> =>
  request.get({ url: '/caiyi/monitor/fields' })
export const getMonitorErrors = (limit = 50): Promise<MonitorErrors> =>
  request.get({ url: '/caiyi/monitor/errors', params: { limit } })
export const getErrorCodes = (): Promise<ErrorCodeDef[]> =>
  request.get({ url: '/caiyi/monitor/error-codes' })
export const getMonitorScan = (): Promise<MonitorScan> =>
  request.get({ url: '/caiyi/monitor/scan' })
