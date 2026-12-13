import request from '@/config/axios'

export interface ReaderRetention {
  firstReadFrom: string
  firstReadThrough: string
  eligible: number
  returned: number
}

export interface ConversionSummary {
  fromDate: string
  asOf: string
  channel: string | null
  reads: number
  clicks: number
  registrations: number
  logins: number
  usesAfterClick: number
  uses: number
  identifiedMembers: number
  returningMembers: number
  nextDayRetention: ReaderRetention
  seventhDayRetention: ReaderRetention
  sitePaidOrders: number
  siteRenewalOrders: number
}

export const getConversionSummary = (params: {
  days: 1 | 7 | 30
  channel?: string
}): Promise<ConversionSummary> =>
  request.get({ url: '/caiyi/ops/conversion-summary', params })

export type CalculationRecordKind = 'CALCULATION' | 'OPTIMIZATION' | 'REDUCTION'
export interface CalculationRecord {
  kind: CalculationRecordKind
  id: string
  ownerId: string
  ruleVersion: string | null
  optimizationVersion: string | null
  comparisonVersion: string | null
  optimizationVersionSource: string | null
  comparisonVersionSource: string | null
  solverVersion: string | null
  state: string | null
  resultState: string | null
  error: string | null
  mode: string | null
  calculationId: string | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  executionCapacity: number | null
  elapsedMs: number | null
  timingScope: 'ENGINE_CALL' | 'SOLVER_TASK'
  ruleVersionSource: string
  payload?: unknown
  input?: unknown
  progress?: unknown
  originalCalculation?: unknown
}
export interface SavedVersionGroup {
  records: number
  first_record: string | null
  last_record: string | null
}
export interface CalculationRules {
  currentCalculationRule: string
  calculationBinding: string
  currentOptimizationRule: string
  optimizationBinding: string
  currentServerOptimizationRule: string
  serverOptimizationBinding: string
  currentComparisonRule: string
  comparisonBinding: string
  currentReductionRule: string
  reductionBinding: string
  calculationVersions: {
    rule_version: string
    records: number
    first_record: string
    last_record: string
  }[]
  optimizationVersions: (SavedVersionGroup & { optimization_version: string | null })[]
  comparisonVersions: (SavedVersionGroup & { comparison_version: string | null })[]
  reductionVersions: (SavedVersionGroup & { solver_version: string | null })[]
  schemeVersions: (SavedVersionGroup & { rule_version: string | null })[]
  schemeRevisionVersions: (SavedVersionGroup & { rule_version: string | null })[]
}
export const getCalculationRules = (): Promise<CalculationRules> =>
  request.get({ url: '/caiyi/ops/calculation-rules' })
export interface PublishedCalculationRule {
  version: string
  status: 'PUBLISHED' | 'RETIRED'
  effectiveAt: string
}
export const getPublishedCalculationRules = (): Promise<PublishedCalculationRule[]> =>
  request.get({ url: '/caiyi/calculation-rules' })
export interface CalculationRuleReceipt {
  version: string
  previousVersion: string
}
export const publishCalculationRule = (data: { version: string; rule: string }): Promise<CalculationRuleReceipt> =>
  request.post({ url: '/caiyi/calculation-rules/publish', data })
export const getCalculationRecords = (params: {
  kind: CalculationRecordKind
  pageNo: number
  pageSize: number
  ownerId?: string
}): Promise<{ list: CalculationRecord[]; total: number }> =>
  request.get({ url: '/caiyi/ops/calculation-records', params })
export const getCalculationRecord = (
  kind: CalculationRecordKind,
  id: string
): Promise<CalculationRecord> =>
  request.get({ url: '/caiyi/ops/calculation-records/detail', params: { kind, id } })

export interface OpsVO {
  id: number
  type: string
  title: string
  body: string
  linkUrl: string
  status: string
  sort: number
  startAt: string
  endAt: string
  publishedAt: string
  updatedAt: string
  version: number
  draftVersion: number
  publishedVersion: number | null
  publicEnabled: boolean
}

export const getOpsPage = (params: any) => {
  return request.get({ url: '/caiyi/ops/page', params })
}

export const saveOps = (data: any) => {
  return request.post({ url: '/caiyi/ops/save', data })
}

export const publishOps = (id: number, reason: string, version: number, revision: number) => {
  return request.post({ url: '/caiyi/ops/publish', params: { id, reason, version, revision } })
}

export const disableOps = (id: number, reason: string, version: number) => {
  return request.post({ url: '/caiyi/ops/disable', params: { id, reason, version } })
}

export const deleteOps = (id: number, reason: string, version: number) => {
  return request.delete({ url: '/caiyi/ops/delete', params: { id, reason, version } })
}

export const previewOps = (id: number, version?: number) => {
  return request.get({ url: '/caiyi/ops/preview', params: { id, version } })
}

export interface OpsRevision {
  version: number
  snapshot: {
    title: string
    body: string
    status: string
    public_enabled: boolean
    published_version: number | null
  }
  operation: string
  operator: string
  reason: string
  createdAt: string
  ref: string
}
export const opsHistory = (id: number): Promise<OpsRevision[]> =>
  request.get({ url: '/caiyi/ops/history', params: { id } })

export interface OpsTarget {
  path: string
  label: string
  tool: boolean
}
export const opsTargets = (): Promise<OpsTarget[]> => request.get({ url: '/caiyi/ops/targets' })
