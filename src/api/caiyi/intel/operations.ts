import request from '@/config/axios'

export interface ModelUsage {
  calls: number
  responses: number
  httpErrors: number
  transportFailures: number
  reused: number
  tokenReports: number
  totalTokens: number | null
  inputTokens: number | null
  outputTokens: number | null
}

export interface ModelCall {
  executionId: string
  dispatchedAt: string
  model: string | null
  kind: 'GENERATE' | 'ASK' | 'PREMATCH' | 'REVIEW' | null
  outcome: 'SUCCESS' | 'HTTP_ERROR' | 'TRANSPORT_ERROR' | 'UNCONFIRMED'
  httpStatus: number | null
  durationMs: number | null
  inputTokens: number | null
  outputTokens: number | null
  totalTokens: number | null
  provider: string
  estimatedAmount: string | null
  tariff: 'PEAK' | 'OFF_PEAK' | null
  cacheHitTokens: number | null
  cacheMissTokens: number | null
  reportedAmount: string | null
  billingSource: string | null
  allowance: string | null
  listCost: string | null
  historical: boolean
  currency: string | null
  billedAmount: string | null
  billingState: 'PENDING_BILL' | 'SETTLED' | 'MATCHED' | 'MISMATCH'
}

export interface OperationsDashboard {
  from: string
  through: string
  generatedAt: string
  publishingEnabled: boolean
  automaticPublishing: boolean
  model: string
  configured: boolean
  dailyLimit: number | null
  todayCalls: number | null
  automation: GenerationSettings
  account: {
    state: 'AVAILABLE' | 'NO_BALANCE' | 'UNAVAILABLE' | 'NOT_CONFIGURED'
    balances: { currency: string; total: string; granted: string; toppedUp: string }[]
  }
  allowance: string | null
  listCost: string | null
  unattributedResponses: number
  publications: { prematch: number; reviews: number; editions: number }
  usage: ModelUsage
  daily: (ModelUsage & { day: string })[]
  pendingBills: number
  bills: {
    currency: string
    calls: number
    amount: string | null
    estimatedAmount: string | null
    reconciled: number
    billedAmount: string | null
    mismatches: number
  }[]
  total: number
  list: ModelCall[]
}

export const getOperationsDashboard = (params: {
  from: string
  through: string
  pageNo: number
  pageSize: number
}): Promise<OperationsDashboard> => request.get({ url: '/caiyi/intel/model/operations', params })

export interface GenerationSettings {
  enabled: boolean
  intervalMinutes: number
  revision: number
  lastStartedAt: string | null
  nextWindowAt: string | null
}

export const setGenerationSettings = (
  data: Pick<GenerationSettings, 'enabled' | 'intervalMinutes' | 'revision'>
): Promise<GenerationSettings> => request.put({ url: '/caiyi/intel/model/automation', data })
