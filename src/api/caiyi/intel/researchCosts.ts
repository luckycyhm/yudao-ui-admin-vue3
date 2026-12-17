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
  unknownCount: number
  settledCount: number
  reconciledCount: number
  billingMismatchCount: number
  unbilledSettledCount?: number
  settledAmount: CostNumber
  billedAmount: CostNumber
  actualAmount: CostNumber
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
}

export interface AnswerCostRow {
  currency: string
  coveredDeliveredAnswers: number
  executionCount: number
  unknownCount: number
  settledCount: number
  reconciledCount: number
  billingMismatchCount: number
  unbilledSettledCount: number
  settledAmount: CostNumber
  billedAmount: CostNumber
  actualAmount: CostNumber
  billingVarianceAmount: CostNumber
  costPerDeliveredAnswer: CostNumber
}

export interface ReadCostRow {
  currency: string
  executionCount: number
  settledCount: number
  unknownCount: number
  settledAmount: CostNumber
  billedAmount: CostNumber
  actualAmount: CostNumber
  billingVarianceAmount: CostNumber
  costPerThousandReads: CostNumber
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

export interface MatchRowCounts {
  executionCount: number
  activeExecutionCount: number
  matchCount: number
  attributedActiveExecutionCount: number
  unattributedActiveExecutionCount: number
  unattributedExecutionCount: number
  platformAttributedActiveExecutionCount: number
  taskAttributedActiveExecutionCount: number
  unknownCount: number
  settledCount: number
  reconciledCount: number
  billingMismatchCount: number
  unbilledSettledCount: number
}

export interface MatchDenominatorRow extends MatchRowCounts {
  day?: string
  month?: string
}

export interface MatchCostRow extends MatchRowCounts {
  day?: string
  month?: string
  path?: string
  currency?: string
  settledAmount: CostNumber
  billedAmount: CostNumber
  actualAmount: CostNumber
  billingVarianceAmount: CostNumber
  costPerMatch: CostNumber
  costState: MatchCostState
  incompleteReason: string | null
  noIncrement: boolean
}

export interface DailySalesApprovalRow {
  day: string
  approvedCount: number | null
  known: boolean
  status: 'KNOWN' | 'UNKNOWN'
  reason: string | null
}

export interface ResearchCostSummary {
  from: string
  through: string
  dayCount: number
  timezone: string
  ledger: {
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
      uncoveredDeliveredAnswers: number
    }
    currencies: AnswerCostRow[]
    gaps: string[]
  }
  perThousandReads: {
    path: string
    reportReads: number
    matchReads: number
    editionReads: number
    sharedReportReads: number
    readSessions: number
    noIncrement: boolean
    currencies: ReadCostRow[]
    gaps: string[]
  }
  perMatch: {
    available: boolean
    noIncrement: boolean
    denominator: {
      matchCount: number
      activeExecutionCount: number
      attributedActiveExecutionCount: number
      unattributedActiveExecutionCount: number
      platformAttributedActiveExecutionCount: number
      taskAttributedActiveExecutionCount: number
      executionCount: number
    }
    currencies: MatchCostRow[]
    dayDenominators: MatchDenominatorRow[]
    monthDenominators: MatchDenominatorRow[]
    byDayCurrencies: MatchCostRow[]
    byMonthCurrencies: MatchCostRow[]
    salesApproval: {
      available: boolean
      readerAvailable: boolean
      readFailed: boolean
      knownDayCount: number
      unknownDayCount: number
      complete: boolean
      days: DailySalesApprovalRow[]
    }
    gaps: string[]
  }
  perPeriod: {
    available: boolean
    periodCount: number
    noIncrement: boolean
  }
  modelActivity: {
    available: boolean
    days: ModelActivityDay[]
    totals: ModelActivityTotals
  }
  gaps: string[]
}

export type ResearchCostState = 'PENDING_BILL' | 'SETTLED'
export type ResearchCostReconciliationState = 'MATCHED' | 'MISMATCH' | 'UNRECONCILED'

export interface ResearchCostDetail {
  executionId: string
  path: string
  provider: string
  state: ResearchCostState
  reconciliationState: ResearchCostReconciliationState
  currency: string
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
