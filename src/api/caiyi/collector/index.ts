import request from '@/config/axios'

export const getCollectorStatus = () => request.get({ url: '/caiyi/collector/status' })
export interface CollectorResources {
  historyFetchTimeoutSeconds: number
  paused: boolean
  listScheduleEnabled: boolean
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
export const getCollectorTaskPage = (params: {
  state?: string
  source?: string
  market?: string
  fixtureId?: string
  since?: string
  before?: string
  pageNo: number
  pageSize: number
}) => request.get({ url: '/caiyi/collector/tasks/page', params })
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
  payload: unknown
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
export const resumeTask = (id: string, data?: { checkpoint: string; generation: number }) =>
  request.post({ url: `/caiyi/collector/tasks/${encodeURIComponent(id)}/resume`, data })
export const pauseAll = () => request.post({ url: '/caiyi/collector/pause-all' })
export const resumeAll = () => request.post({ url: '/caiyi/collector/resume-all' })
export const reprocessRaw = (rawId: string, parserVersion?: string) =>
  request.post({ url: '/caiyi/collector/reprocess', params: { rawId, parserVersion } })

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
}
export const getExternalSourceStatus = (): Promise<ExternalSourceStatus> =>
  request.get({ url: '/caiyi/collector/external/status' })
export const enqueueExternalBatch = (batch: string): Promise<{ id: string; state: string }> =>
  request.post({ url: '/caiyi/collector/external/tasks', params: { batch } })
