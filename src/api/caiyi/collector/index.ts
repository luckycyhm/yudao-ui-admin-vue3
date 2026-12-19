import request from '@/config/axios'

export interface CollectorStatus {
  health: { status: string }
  published: {
    fixtureCount?: number
    publishedAt?: string | null
    publicationId?: string | null
    sourceLastSuccess?: Record<string, string>
    gapLinks?: Array<{
      scope: string
      reason: string
      fixtureId: string
      taskId: string
      taskState: string
      taskFinishedAt: string
      sourceTimeMin: string
      sourceTimeMax: string
    }>
    scheduleError?: 'SCHEDULE_UNAVAILABLE'
    channelError?: 'CHANNELS_UNAVAILABLE'
    gapError?: 'GAPS_UNAVAILABLE'
  }
}
export const getCollectorStatus = (): Promise<CollectorStatus> =>
  request.get({ url: '/caiyi/collector/status' })
export interface CollectorResources {
  historyFetchTimeoutSeconds: number
  paused: boolean
  listScheduleEnabled: boolean
  scoreScheduleEnabled: boolean
  scoreRefreshDelayMs: number
  scoreAllRefreshDelayMs: number
  scoreRefreshScopes: string[]
  listRefreshIntervalMs: number
  listRefreshUsesDefault: boolean
  nextListRefreshAt: string | null
  workerThreads: number
}
export const getCollectorResources = (): Promise<CollectorResources> =>
  request.get({ url: '/caiyi/collector/resources' })
export const setHistoryFetchTimeout = (timeoutSeconds: number) =>
  request.post({ url: '/caiyi/collector/resources/sp-history', data: { timeoutSeconds } })
export const setListRefreshInterval = (intervalMs: number | null) =>
  request.post({ url: '/caiyi/collector/resources/list-refresh', data: { intervalMs } })
export interface CalculationCapacity {
  limit: number
  inUse: number
  available: number
}
export const getCalculationCapacity = (): Promise<CalculationCapacity> =>
  request.get({ url: '/caiyi/collector/resources/calculation' })
export const setCalculationCapacity = (limit: number) =>
  request.post({ url: '/caiyi/collector/resources/calculation', data: { limit } })
export interface CollectorScoreWindowDates {
  from: string
  through: string
  processedDates: string[]
  unlistedRanges: Array<{ from: string; through: string }>
  uncoveredDates: string[]
  confirmedEmptyDates: string[]
}
export interface CollectorTask {
  id: string
  generation: number
  state: string
  source: string
  checkpoint: string | null
  allowedActions: Array<'PAUSE' | 'RESUME'>
  externalBatch?: { sourcePublishedCount?: number }
  scoreWindowDates?: CollectorScoreWindowDates
  fixture_id: string | null
  market: string | null
  fixtures_count: number | null
  created_at: string
  error: string | null
}
export interface CollectorTaskPage {
  list: CollectorTask[]
  total: number
  sources: string[]
  states: string[]
  markets: string[]
}
export const getCollectorTaskPage = (params: {
  state?: string
  source?: string
  market?: string
  fixtureId?: string
  since?: string
  before?: string
  pageNo: number
  pageSize: number
}): Promise<CollectorTaskPage> => request.get({ url: '/caiyi/collector/tasks/page', params })
export const getCollectorTask = (id: string) =>
  request.get({ url: `/caiyi/collector/tasks/${encodeURIComponent(id)}` })
export interface CollectionOutput {
  kind: string
  kindLabel: string
  id: string
  fixtureId: string | null
  lotteryType: string | null
  originalRawId: string
  rawParserVersion: string
  resultParserVersion: string | null
  capturedAt: string | null
  inputRawRefs: string[]
  directInput: boolean
  retention: 'CURRENT_PROJECTION' | 'SAVED_RECORD'
  payload: Record<string, unknown> & {
    sourceRows?: {
      rawId: string
      sourceRowIndex: number | null
      parserVersion: string
      sourceValues: Record<string, unknown> | null
    }[]
  }
}
export interface CollectionOutputPage {
  list: CollectionOutput[]
  total: number
  pageNo: number
  pageSize: number
  kinds: { value: string; label: string }[]
}
export const getCollectorOutputs = (
  id: string,
  params: { pageNo: number; pageSize: number; kind?: string }
): Promise<CollectionOutputPage> =>
  request.get({ url: `/caiyi/collector/tasks/${encodeURIComponent(id)}/outputs`, params })
export const pauseTask = (id: string) => request.post({ url: `/caiyi/collector/tasks/${id}/pause` })
export const resumeTask = (id: string, data: Pick<CollectorTask, 'checkpoint' | 'generation'>) =>
  request.post({ url: `/caiyi/collector/tasks/${encodeURIComponent(id)}/resume`, data })
export const pauseAll = () => request.post({ url: '/caiyi/collector/pause-all' })
export const resumeAll = () => request.post({ url: '/caiyi/collector/resume-all' })
export interface CollectorRaw {
  id: string
  body_state: string | null
  http_status: number
  source: string
  parser_version: string
  reprocessVersions: string[]
  reprocessFixtureId?: string
  scoreRawRef?: string
}
export const reprocessRaw = (params: {
  rawId: string
  parserVersion: string
  fixtureId?: string
}) => request.post({ url: '/caiyi/collector/reprocess', params })

export interface DerivedMetricSummary {
  id: string
  kind: string
  fixtureId: string
  query: { quoteKind: 'INITIAL' | 'CURRENT'; [key: string]: unknown }
  ruleVersion: string
  sampleCount: number
  asOf: string
  computedAt: string
}
export const getDerivedMetrics = (params: {
  fixtureId?: string
  offset: number
  limit: number
}): Promise<{ list: DerivedMetricSummary[]; total: number }> =>
  request.get({ url: '/caiyi/collector/derived-results', params })
export const getDerivedMetric = (id: string): Promise<Record<string, unknown>> =>
  request.get({ url: `/caiyi/collector/derived-results/${encodeURIComponent(id)}` })

export interface DerivedCacheOperation {
  resultId: string
  cacheKey: string
  operation: 'EVICT' | 'REBUILD'
  state: 'REMOVED' | 'ABSENT' | 'REBUILT'
  removed?: boolean
  matchesStored?: boolean
  valueSha256?: string
  completedAt: string
}
export const changeDerivedCache = (
  id: string,
  action: 'evict' | 'rebuild'
): Promise<DerivedCacheOperation> =>
  request.post({
    url: `/caiyi/collector/derived-results/${encodeURIComponent(id)}/cache/${action}`
  })

export interface ExternalSourceStatus {
  batches: string[]
  scheduleEnabled: boolean
  scheduledBatch: string
  cooldownRemainingSeconds: Record<string, number>
  oddsQuotaEmpty: boolean
  oddsRetryAt: string | null
  oddsRetryEnabled: boolean
  oddsQuota: {
    recordedAt: string
    used: number | null
    remaining: number | null
    lastCost: number | null
  } | null
}
export const getExternalSourceStatus = (): Promise<ExternalSourceStatus> =>
  request.get({ url: '/caiyi/collector/external/status' })
export const enqueueExternalBatch = (batch: string): Promise<{ id: string; state: string }> =>
  request.post({ url: '/caiyi/collector/external/tasks', params: { batch } })
