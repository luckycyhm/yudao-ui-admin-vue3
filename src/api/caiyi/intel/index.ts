import request from '@/config/axios'

export interface ContextPlanSave {
  id?: string
  revision?: number
  origin?: 'MANUAL' | 'REMEDIATION' | 'SYSTEM'
  fixtureId: string
  name: string
  sourceKeys: string[]
  beforeKickoffMinutes: number
  windowMinutes: number
  intervalMinutes: number
  enabled: boolean
}
export interface ContextPlanSource {
  endpoint: string
  ok: boolean
  revision?: number
  rawRef?: string
  runId?: string
  taskId?: string
  publishedAt?: string
  reused?: boolean
  reason?: string
  state?: string
  detail?: string | null
  nextAttemptAt?: string | null
  results?: ContextPlanSource[]
}
export interface ContextPlanRun {
  id: string
  state: string
  generation: number
  started_at?: string
  finished_at?: string
  error?: string
  input: { match: { fixtureId: string }; [key: string]: unknown }
  result: { sources?: ContextPlanSource[]; activeSource?: string; checkpoint?: string }
  sourceTasks: { id: string; source: string; state: string; raw_id?: string; error?: string }[]
}
export interface ContextPlan extends ContextPlanSave {
  id: string
  retiredAt: string | null
  revision: number
  assignments: {
    endpoint: string
    dueAt: string
    decision: string
    detail: string | null
    taskId: string | null
    taskState: string | null
    nextAttemptAt: string | null
    changedAt: string
  }[]
  window: {
    windowFrom: string
    windowTo: string
    state: string
    bindingRevision?: number | null
    saleId?: string | null
    saleBlock?: string | null
    slot?: number
    dueAt?: string
  }
  latestRun: ContextPlanRun[]
}
const plansUrl = '/caiyi/intel/context/plans'
export const getContextPlans = (fixtureId?: string, pageNo = 1, pageSize = 20): Promise<{ list: ContextPlan[]; total: number }> =>
  request.get({ url: plansUrl, params: { fixtureId, pageNo, pageSize } })

export interface SaleKey {
  saleId: string
  number: string
}
export interface SaleCorrection {
  id: number
  action: 'DISABLE' | 'REBIND'
  effectiveAt: string
  appliedAt: string
  evidenceRef: string
  operatorId: number
  previousRevision: number
  targetFixtureId?: string | null
  reason: string
  impact: Record<string, number>
}
export interface SaleRequirement {
  subject: string
  side: string
  scope: string
  state: string
  reason: string | null
  opensAt: string | null
  deadline: string | null
  planId: string | null
  planRevision: number | null
  policyVersion: string
  checkedAt: string
  publicationRevision: number | null
  evidenceRawId: string | null
  publishedAt: string | null
}
export interface SaleAssessment {
  bindingRevision: number
  fixtureId: string | null
  bindingState: string
  assessedAt: string | null
  boundAt: string | null
  effectiveAt: string | null
  supersededAt: string | null
  correctionId: number | null
  requirements: SaleRequirement[]
}
export interface SaleItem extends SaleKey {
  home: string
  away: string
  league: string
  kickoff: string
  sourceSpan: string
  openMarkets: string[]
  drawCoverage: Array<{ market: string; draw: string; prize: string; revision: string | null
    historyCount: number; historyRevision: number | null; historyState: string }>
  saleState: 'ON_SALE' | 'SUSPENDED' | 'NOT_LISTED' | 'UNCONFIRMED'
  sellStatus: string | null
  fixtureId: string | null
  bindingRevision: number | null
  bindingState: string
  evidence: unknown
  assessedAt: string | null
  boundAt: string | null
  effectiveAt: string | null
  supersededAt: string | null
  correction?: SaleCorrection | null
  currentObservation: boolean
  assessments: SaleAssessment[]
  requirements: SaleRequirement[]
}
export interface SaleAuditObservation {
  observationId: string
  observedAt: string
  snapshotId: number
  count: number
  onSale: number
  archiveOnly: boolean
}
export interface SaleAuditMatch {
  saleId: string
  number: string
  home: string
  away: string
  firstSeen: string
  lastSeen: string
  firstOnSale: string | null
  lastOnSale: string | null
}
export interface SaleAuditHistory {
  saleId: string
  number: string
  home: string
  away: string
  matchDate: string
  comparison: 'MATCHED' | 'ONLY_RESULT' | 'CONFLICT' | 'DATE_CANDIDATE'
  snapshotId: number
  observedAt: string
}
export interface SaleOnSaleCheck {
  state: 'ALIGNED' | 'DIFFERENT' | 'NO_OPEN_ROWS' | 'INCOMPLETE'
  observedAt: string
  sourceUpdatedAt: string
  scheduleCount: number
  calculatorCount: number
  matched: number
  scheduleOnly: string[]
  calculatorOnly: string[]
  conflicts: string[]
  unverified: string[]
}
export interface SaleReconciliation {
  matched: string[]
  onlySchedule: string[]
  onlyResults: string[]
  conflicts: string[]
  unverified: string[]
}
export interface SaleAudit {
  state: 'VERIFIED_SNAPSHOT' | 'INCOMPLETE_EVIDENCE' | 'NO_OBSERVATION'
  sourceUpdatedAt: string | null
  totalCount: number | null
  receivedCount: number | null
  dateCount: number | null
  observationCount: number
  versionCount: number
  everSeen: number
  everOnSale: number
  previousObservationId: string | null
  added: string[]
  removed: string[]
  changed: string[]
  latestScheduleAt: string | null
  inLatestSchedule: boolean
  reconciliation: SaleReconciliation
  onSaleCheck: SaleOnSaleCheck | null
  observations: SaleAuditObservation[]
  matches: SaleAuditMatch[]
  history: SaleAuditHistory[]
}
export interface SaleAutoCheck {
  state: 'PASSED' | 'REVIEW_REQUIRED' | 'PENDING'
  reason: string | null
  observedAt: string | null
  total: number | null
}
export interface SaleCoverage {
  businessDate: string
  state: 'OBSERVED' | 'NO_OBSERVATION' | 'OBSERVED_EMPTY'
  paused: boolean
  archiveOnly: boolean
  observationId?: string
  observedAt?: string
  publishedAt?: string | null
  parserVersion?: string | null
  snapshotId?: number
  groupCount?: number | null
  observedCount?: number
  declaredCount?: number | null
  observedOnSale?: number
  boundOnSale?: number
  scope: string
  denominator: number | null
  autoCheck?: SaleAutoCheck | null
  review?: { evidenceRef: string; verdict: string; total: number; comparedAt: string }
  audit: SaleAudit
  list: SaleItem[]
}
export const getSaleCoverage = (businessDate: string, observationId?: string): Promise<SaleCoverage> =>
  request.get({ url: plansUrl + '/sales', params: { businessDate, observationId } })
export const reconcileSales = (businessDate: string) =>
  request.post({ url: plansUrl + '/reconcile', params: { businessDate } })
export const reviewSales = (data: {
  businessDate: string
  observationId: string
  asOf: string
  evidenceRef: string
  total: number
  items: SaleKey[]
}) => request.post({ url: plansUrl + '/sales/review', data })
export interface SaleCorrectionInput {
  saleId: string
  observationId: string
  baseRevision: number
  action: 'DISABLE' | 'REBIND'
  targetFixtureId?: string
  effectiveAt: string
  evidenceRef: string
  reason: string
}
export interface SaleCorrectionResult {
  bindingRevision: number
  fixtureId: string | null
  reason: string
  correctionId: number
  impact: Record<string, number>
}
export const correctSale = (data: SaleCorrectionInput): Promise<SaleCorrectionResult> =>
  request.post({ url: plansUrl + '/sales/correct', data })

export interface NewsGrant {
  revision: number
  title: string
  decisionId: number
  recordedAt: string | null
  expiresAt: string | null
  deadline: string | null
  canApprove: boolean
  authorized: boolean
}
export const reviewableNews = (fixtureId: string): Promise<{fixtureId: string; list: NewsGrant[]}> =>
  request.get({ url: plansUrl + '/news-review', params: { fixtureId } })
export const setNewsGrant = (data: {
  fixtureId: string
  revision: number
  expectedDecision: number
  expiresAt: string | null
  reason: string
}) => request.post({ url: plansUrl + '/news-review', data })
export const saveContextPlan = (data: ContextPlanSave): Promise<ContextPlan> =>
  request.post({ url: '/caiyi/intel/context/plans/save', data })
export interface ContextPlanDispatchResult {
  state?: string
  observedAt?: string
  queued: string[]
  plans: { planId?: string; state: string; reason?: string }[]
}
export const dispatchContextPlan = (id: string): Promise<ContextPlanDispatchResult> =>
  request.post({ url: '/caiyi/intel/context/plans/dispatch', params: { id } })
export const getContextPlanRuns = (params: { id: string; pageNo: number; pageSize: number }): Promise<{ list: ContextPlanRun[]; total: number }> =>
  request.get({ url: '/caiyi/intel/context/plans/runs', params })

export interface ReportCheckRun {
  id: number
  jobId: number
  handler: string
  parameter: string | null
  executeIndex: number
  status: number
  result: string | null
  elapsedMs: number | null
  startedAt: string | null
  finishedAt: string | null
}
export interface ReportNotice {
  id: string
  ownerId: string
  reportId: string
  reportVersion: number
  checkId: string | null
  eventKind: 'EVIDENCE_CHANGE' | 'REPORT_VERSION' | 'FACT_CORRECTION' | 'REPORT_WITHDRAWN'
  sourceTaskId: string | null
  eventId: string
  fixtureId: string
  changes: number | null
  createdAt: string
  readAt: string | null
  channel: 'IN_APP'
  check?: unknown
  correction?: unknown
  input?: unknown
  report?: unknown
  generation?: unknown
}
export interface ReportCheckJobs {
  jobs: {
    id: number
    name: string
    status: number
    handler: string
    parameter: string | null
    cron: string
  }[]
  subscriptions: {
    reportId: string
    ownerId: string
    enabled: boolean
    checkedAt: string | null
    error: string | null
  }[]
}
export const getReportCheckJobs = (): Promise<ReportCheckJobs> =>
  request.get({ url: '/caiyi/intel/notifications/jobs' })
export const getReportCheckRuns = (params: {
  pageNo: number
  pageSize: number
  state?: number
}): Promise<{ list: ReportCheckRun[]; total: number }> =>
  request.get({ url: '/caiyi/intel/notifications/runs/page', params })
export const getReportNotices = (params: {
  pageNo: number
  pageSize: number
  ownerId?: string
  reportId?: string
  eventKind?: ReportNotice['eventKind']
}): Promise<{ list: ReportNotice[]; total: number }> =>
  request.get({ url: '/caiyi/intel/notifications/page', params })
export const getReportNotice = (id: string): Promise<ReportNotice> =>
  request.get({ url: '/caiyi/intel/notifications/detail', params: { id } })
export const retryReportCheck = (data: {
  logId: number
  reason: string
}): Promise<{
  jobId: number
  sourceLogId: number
  lastLogIdBefore: number
  accepted: boolean
  requestedAt: string
}> => request.post({ url: '/caiyi/intel/notifications/retry', data })

export const getVenuePage = (params: any) => request.get({ url: '/caiyi/intel/venue/page', params })
export const saveVenue = (data: any) => request.post({ url: '/caiyi/intel/venue/save', data })
export const collectContext = (fixtureId: string) =>
  request.post({ url: '/caiyi/intel/context/collect', params: { fixtureId }, timeout: 170000 })
export const getContext = (fixtureId: string, revision?: number) =>
  request.get({ url: '/caiyi/intel/context', params: { fixtureId, revision } })
export interface ContextRevision {
  revision: number
  kind: string
  hasOriginal?: boolean
  sourceTitle?: string
  collectedAt: string
}
export interface SourceEvidence {
  id: string
  revision: string
  sourceSpan: string
  label: string
  value: unknown
  confirmationState?: string
  sourceContext?: {
    side?: string
    isCurrent?: number | string
    declaredTeamId?: number | string
    declaredGameId?: number | string
  }
}
export interface SourcePlayer {
  entityType: string
  mappingSource: string
  sourcePlayerId: string
  sourceName: string
  entityRef: string
}
export interface LineupPlayers {
  fixtureId: string
  revision: number
  endpoint: string
  playerAssociations?: SourcePlayer[]
}
export interface ContextSource {
  fixtureId: string
  revision: number
  document: { id: string; revision: string; title?: string; sourceKey?: string; collectedAt?: string; publishedAt?: string; canonicalUrl?: string; url?: string }
  digestVerified: boolean
  normalizedEvidence?: SourceEvidence[]
  playerAssociations?: SourcePlayer[]
  entityAssociations?: {
    evidenceId: string
    evidenceRevision: string
    entityRef: string
    side: 'home' | 'away'
  }[]
  body: unknown
}
export const getContextSource = (fixtureId: string, revision: number) =>
  request.get<ContextSource>({ url: '/caiyi/intel/context/source', params: { fixtureId, revision }, timeout: 70000 })
export interface FactLocator { fixtureId: string; revision: number; documentId: string; sourceSpan: string }
export interface FactConfirmationInput extends Omit<FactLocator, 'fixtureId'> {
  previousPlayerId: string
  confirmedPlayerId: string
}
export interface FactRevision {
  id: number
  version: number
  previous_value: unknown
  corrected_value: unknown
  reason: string
  confirmation: {
    confirmationState: 'CONFIRMED_LINEUP'
    previousPlayerId: string
    confirmedPlayerId: string
    playerName: string
    side: 'home' | 'away'
    shirtNumber: string
    substitute: boolean
    previousSourceUpdatedAt: string | null
    source: {
      fixtureId: string
      contextRevision: number
      documentId: string
      sourceSpan: string
      sourceKey: string
      publishedAt: string | null
      collectedAt: string | null
    }
  } | null
}
export interface FactReport { reportId: string; version: number; current: boolean }

export const factHistory = (params: FactLocator & { pageNo?: number }) =>
  request.get<FactRevision[]>({ url: '/caiyi/intel/context/corrections', params })
export const factReports = (params: FactLocator & { pageNo: number }) =>
  request.get<{ list: FactReport[]; total: number }>({ url: '/caiyi/intel/context/affected-reports', params })
export type FactEdit =
  | { correctedValue: unknown; confirmation?: never }
  | { confirmation: FactConfirmationInput; correctedValue?: never }
export const correctFact = (data: FactLocator & { expectedVersion: number; reason: string } & FactEdit) =>
  request.post<FactRevision>({ url: '/caiyi/intel/context/corrections', data, timeout: 140000 })

export type ModelDailyUsage = { available: false } | {
  available: true
  day: string
  limit: number
  started: number
  reused: number
  responses: number
  httpErrors: number
  transportFailures: number
  tokenReports: number
  tokens: number | null
}

export interface ModelStatus {
  provider: string
  model: string
  modelRef: string
  endpoint: string
  configured: boolean
  dailyUsage: ModelDailyUsage
}

export const getModel = (): Promise<ModelStatus> => request.get({ url: '/caiyi/intel/model' })
export const getFactPage = (params: any) => request.get({ url: '/caiyi/intel/fact/page', params })

export interface ReportCorrection {
  id: number
  reportId: string
  reportVersion: number
  questionId?: string | null
  originalClaims: { path: string; text: string }[]
  citationIds: string[]
  explanation: string
  operatorId: string
  createdAt: string
  ref: string
}
export interface ManagedReport {
  id: string
  ownerId: string
  fixtureId: string
  version: number
  title: string | null
}
export interface ManagedReportDetail extends ManagedReport {
  currentVersion: number
  versions: number[]
  payload: Record<string, any>
  corrections: ReportCorrection[]
  questions: {
    businessRequestId: string
    question: string
    answer: string
    scope: string
    citations: string[]
    corrections: ReportCorrection[]
  }[]
}
export const getReports = (params: {
  pageNo: number
  pageSize: number
  id?: string
  fixtureId?: string
}): Promise<{ list: ManagedReport[]; total: number }> =>
  request.get({ url: '/caiyi/intel/reports', params })
export const getReport = (id: string, version: number): Promise<ManagedReportDetail> =>
  request.get({ url: '/caiyi/intel/reports/detail', params: { id, version } })
export const correctReport = (data: {
  reportId: string
  version: number
  paths: string[]
  explanation: string
  questionId?: string
}): Promise<ReportCorrection> => request.post({ url: '/caiyi/intel/reports/correct', data })

export interface PublicationLink {
  token: string
  reportId: string
  reportVersion: number
  title: string
  summary: string
  path: string
  url: string
  imagePath: string
  state: 'ACTIVE' | 'HIDDEN' | 'EXPIRED' | 'REVOKED'
  expiresAt: string | null
  revokedAt: string | null
}
export interface ReportPublication {
  id: string
  reportId: string
  reportVersion: number
  ownerId: string
  state: 'PUBLISHED' | 'HIDDEN'
  revision: number
  reason: string
  snapshot: { title: string; summary: string; fixtureId: string; reportVersion: number }
  imageFileId: number
  imageObjectKey: string
  imageHash: string
  links: PublicationLink[]
  history: {
    revision: number
    snapshot: { state: string; public_snapshot: { title: string; summary: string } }
    operation: string
    actorId: string
    actorType: string
    reason: string
    createdAt: string
    ref: string
  }[]
}
export const getPublications = (params: {
  pageNo: number
  pageSize: number
}): Promise<{ list: ReportPublication[]; total: number }> =>
  request.get({ url: '/caiyi/intel/publications', params })
export const getPublication = (id: string): Promise<ReportPublication> =>
  request.get({ url: '/caiyi/intel/publications/detail', params: { id } })
export const moderatePublication = (data: {
  id: string
  action: 'HIDE' | 'RESTORE'
  reason: string
}): Promise<ReportPublication> => request.post({ url: '/caiyi/intel/publications/moderate', data })

export const bindFixtureVenue = (data: {fixtureId:string;entityId:string;reason:string;rawRef?:string}) =>
  request.post({url:'/caiyi/intel/context/venue',data})
export const collectVenueWeather = (fixtureId:string) =>
  request.post({url:'/caiyi/intel/weather/collect',params:{fixtureId}})
export const bindVenueArticle = (data: {fixtureId:string;url:string;reason:string;rawRef?:string}) =>
  request.post({url:'/caiyi/intel/context/venue-article',data})

export interface FootballArticleBinding {
  fixtureId: string
  url: string
  lineupRevision: number
  sourcePlayerId: string
  alias: string
  reason: string
  originalRevision?: number
}
export const bindFootballArticle = (data: FootballArticleBinding) =>
  request.post<{ ok: boolean; revision: number; playerAssociations: SourcePlayer[] }>({
    url: '/caiyi/intel/context/news-article', data, timeout: 70000
  })
