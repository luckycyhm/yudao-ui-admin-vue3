import request from '@/config/axios'

export type CostNumber = number | string | null

export interface LedgerRow {
  currency?: string
  path?: string
  provider?: string
  month?: string
  day?: string
  periodKey?: string
  executionCount: number
  businessRequestCount?: number
  unlinkedExecutionCount?: number
  repeatedAttemptExecutionCount?: number
  reusedExecutionCount?: number
  reservedCount: number
  unknownCount: number
  settledCount: number
  releasedCount: number
  reconciledCount: number
  billingMismatchCount: number
  unbilledSettledCount?: number
  reservedAmount: CostNumber
  unknownAmount: CostNumber
  settledAmount: CostNumber
  releasedAmount: CostNumber
  billedAmount: CostNumber
  billingVarianceAmount: CostNumber
}

export interface AttemptDistinction {
  executionCount: number
  linkedExecutionCount: number
  unlinkedExecutionCount: number
  businessRequestCount: number
  repeatedAttemptExecutionCount: number
  repeatedBusinessRequestCount: number
  reusedExecutionCount: number
  averageExecutionsPerLinkedBusinessRequest: CostNumber
  basis: string
}

export interface AnswerCostRow {
  currency: string
  coveredDeliveredAnswers: number
  executionCount: number
  reservedCount: number
  unknownCount: number
  settledCount: number
  releasedCount: number
  reconciledCount: number
  billingMismatchCount: number
  reservedAmount: CostNumber
  unknownAmount: CostNumber
  settledAmount: CostNumber
  releasedAmount: CostNumber
  billedAmount: CostNumber
  billingVarianceAmount: CostNumber
  costPerDeliveredAnswer: CostNumber
  basis: string
}

export interface ReadCostRow {
  currency: string
  executionCount: number
  settledCount: number
  unknownCount: number
  reservedCount: number
  settledAmount: CostNumber
  unknownAmount: CostNumber
  reservedAmount: CostNumber
  billedAmount: CostNumber
  billingVarianceAmount: CostNumber
  costPerThousandReads: CostNumber
  basis: string
  noIncrement: boolean
}

export interface ModelActivityDay {
  day: string
  startedCalls: number
  reusedResponses: number
  httpResponses: number
  httpErrors: number
  transportFailures: number
  tokenReports: number
  totalTokens: number | null
}

export interface ModelActivityTotals {
  startedCalls: number
  reusedResponses: number
  httpResponses: number
  httpErrors: number
  transportFailures: number
  tokenReports: number
  totalTokens: number | null
}

export type MatchCostState = 'COMPLETE' | 'INCOMPLETE' | 'NO_MATCH' | 'NO_INCREMENT'

export interface MatchCostRow {
  day?: string
  month?: string
  path?: string
  currency?: string
  executionCount: number
  activeExecutionCount: number
  matchCount: number
  attributedActiveExecutionCount: number
  unattributedActiveExecutionCount: number
  unattributedExecutionCount: number
  platformAttributedActiveExecutionCount: number
  taskAttributedActiveExecutionCount: number
  reservedCount: number
  unknownCount: number
  settledCount: number
  releasedCount: number
  reconciledCount: number
  billingMismatchCount: number
  unbilledSettledCount: number
  reservedAmount: CostNumber
  unknownAmount: CostNumber
  settledAmount: CostNumber
  releasedAmount: CostNumber
  billedAmount: CostNumber
  billingVarianceAmount: CostNumber
  costPerMatch: CostNumber
  costState: MatchCostState
  incompleteReason: string | null
  noIncrement: boolean
  basis?: string
}

export interface DailySalesApprovalRow {
  day: string
  approvedCount: number | null
  known: boolean
  status: 'KNOWN' | 'UNKNOWN'
  source: string | null
  reason: string | null
}

export interface ResearchCostSummary {
  from: string
  through: string
  dayCount: number
  timezone: string
  ledger: {
    source: string
    executionLink: string
    stateMeaning: Record<string, string>
    totalsByCurrency: LedgerRow[]
    byPathProvider: LedgerRow[]
    byMonth: LedgerRow[]
    byDay: LedgerRow[]
    byPeriod: LedgerRow[]
    attemptDistinction: AttemptDistinction
  }
  personalAnswerCost: {
    denominator: {
      deliveredAnswers: number
      reusedDeliveredAnswers: number
      ledgerLinkedAnswers: number
      releasedOnlyAnswers: number
      uncoveredDeliveredAnswers: number
      source: string
      basis: string
    }
    currencies: AnswerCostRow[]
    gaps: string[]
  }
  perThousandReads: {
    path: string
    source: string
    reportReads: number
    matchReads: number
    editionReads: number
    sharedReportReads: number
    readSessions: number
    coverageNote: string
    noIncrement: boolean
    currencies: ReadCostRow[]
    gaps: string[]
  }
  perMatch: {
    available: boolean
    source: string
    noIncrement: boolean
    denominator: {
      matchCount: number
      activeExecutionCount: number
      attributedActiveExecutionCount: number
      unattributedActiveExecutionCount: number
      platformAttributedActiveExecutionCount: number
      taskAttributedActiveExecutionCount: number
      executionCount: number
      releasedCount: number
      basis: string
    }
    currencies: MatchCostRow[]
    dayDenominators: MatchCostRow[]
    monthDenominators: MatchCostRow[]
    byDayCurrencies: MatchCostRow[]
    byMonthCurrencies: MatchCostRow[]
    salesApproval: {
      available: boolean
      readerAvailable: boolean
      readFailed: boolean
      source: string
      knownDayCount: number
      unknownDayCount: number
      complete: boolean
      note: string
      days: DailySalesApprovalRow[]
    }
    attribution: Record<string, string>
    gaps: string[]
  }
  perPeriod: {
    available: boolean
    periodCount: number
    source: string
    noIncrement: boolean
    note: string
  }
  modelActivity: {
    source: string
    available: boolean
    note: string
    days: ModelActivityDay[]
    totals: ModelActivityTotals
  }
  notes: string[]
  gaps: string[]
}

export type ResearchCostState = 'RESERVED' | 'PENDING_BILL' | 'SETTLED' | 'RELEASED'
export type ResearchCostReconciliationState = 'MATCHED' | 'MISMATCH' | 'UNRECONCILED'

export interface ResearchCostDetail {
  executionId: string
  path: string
  provider: string
  state: ResearchCostState
  reconciliationState: ResearchCostReconciliationState
  currency: string
  reservedAmount: string
  settledAmount: string | null
  billedAmount: string | null
  dispatchedAt: string | null
  reconciledAt: string | null
}

export interface ResearchCostReconcileInput {
  executionId: string
  billedAmount: string
  currency: string
  billReference: string
}

export const getResearchCosts = (params: {
  from: string
  through: string
}): Promise<ResearchCostSummary> =>
  request.get({ url: '/caiyi/intel/costs', params })

export const getResearchCostDetail = (executionId: string): Promise<ResearchCostDetail> =>
  request.get({ url: '/caiyi/intel/costs/detail', params: { executionId } })

export const reconcileResearchCost = (
  data: ResearchCostReconcileInput
): Promise<ResearchCostDetail> => request.post({ url: '/caiyi/intel/costs/reconcile', data })

export type ResearchSide = 'HOME' | 'AWAY'
export type ResearchQuestion =
  | 'INJURY'
  | 'SUSPENSION'
  | 'LINEUP'
  | 'TEAM_NEWS'
  | 'SCHEDULE_CHANGE'
  | 'VENUE_WEATHER'
  | 'TRANSFER_ELIGIBILITY'
  | 'OFFICIAL_ANNOUNCEMENT'

export type ResearchAdoptionReason = 'OFFICIAL_ANNOUNCEMENT' | 'NOT_ADOPTED'

export interface ResearchOutcomeSummary {
  question: ResearchQuestion
  currency: string | null
  executions: number
  beforeFacts: number
  afterFacts: number
  addedFacts: number
  evidenceGroups: number
  falsePositives: number
  pendingVerification: number
  elapsedMillis: number
  costKnownCount: number
  costPendingCount: number
  costAmount: CostNumber
}

export interface ResearchOutcome {
  executionId: string
  subjectKey?: string
  question?: ResearchQuestion | null
  beforeFacts: number
  afterFacts: number
  addedFacts: number
  evidenceGroups: number
  falsePositives: number
  pendingVerification: number
  adoptionReason: ResearchAdoptionReason | null
  elapsedMillis: number
  costAmount: CostNumber
  currency: string | null
  costPending: boolean
  cutoffAt?: string | null
  finishedAt?: string | null
}

export interface ResearchPlan {
  outcome?: string
  publicTerms?: string[]
  inSiteRefs?: string[]
  siteConflict?: boolean
  rejections?: unknown[]
  stopReason?: string | null
}

export interface ResearchVerification {
  outcome?: string
  accepted?: unknown[]
  rejected?: unknown[]
  contradictions?: unknown[]
  stopReason?: string | null
}

export interface ResearchRunResult {
  executionId: string
  fixtureId: string
  side: ResearchSide
  question: ResearchQuestion
  subjectKey?: string
  state: string
  reason?: string | null
  discoveryReason?: string | null
  dispatchState?: string | null
  resultReason?: string | null
  verificationOutcome?: string | null
  lineupState?: string | null
  finishedAt?: string | null
  plan?: ResearchPlan
  outcome?: ResearchOutcome
  verification?: ResearchVerification
}

export interface ResearchRunRequest {
  fixtureId: string
  side: ResearchSide
  question: ResearchQuestion
  executionId: string
  reason: string
}

export interface PendingResearchDispatch {
  executionId: string
  question: ResearchQuestion
  resultReason?: string | null
  reservedAt?: string | null
}

export type ResearchReviewDecision = 'ADOPTED' | 'FALSE_POSITIVE' | 'NOT_ADOPTED'
export type ResearchReviewStatus = 'PENDING' | ResearchReviewDecision

export interface ResearchReview {
  executionId: string
  fixtureId: string
  side: ResearchSide
  subjectKey: string
  question: ResearchQuestion
  frozenAt: string | null
  cutoffAt: string
  originalDomain: string | null
  locatorDigest: string | null
  sourceGroup: string | null
  publishedAt: string | null
  availableAt: string | null
  status: ResearchReviewStatus
  announcementId: string | null
  reason: string | null
  operatorId: number | null
  reviewedAt: string | null
}

export interface ResearchReviewRequest {
  executionId: string
  decision: ResearchReviewDecision
  announcementId?: string
  reason: string
}

export const getResearchOutcomeSummary = (): Promise<ResearchOutcomeSummary[]> =>
  request.get({ url: '/caiyi/intel/context/plans/research/summary' })

export const runControlledResearch = (data: ResearchRunRequest): Promise<ResearchRunResult> =>
  request.post({ url: '/caiyi/intel/context/plans/research', data })

export const getPendingResearchDispatches = (): Promise<PendingResearchDispatch[]> =>
  request.get({ url: '/caiyi/intel/context/plans/research/pending' })

export const getResearchReviews = (): Promise<ResearchReview[]> =>
  request.get({ url: '/caiyi/intel/context/plans/research/reviews' })

export const reviewResearchClue = (data: ResearchReviewRequest): Promise<ResearchReview> =>
  request.post({ url: '/caiyi/intel/context/plans/research/review', data })
