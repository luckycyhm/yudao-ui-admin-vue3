import request from '@/config/axios'

const baseUrl = '/caiyi/intel/publishing'

export type MatchPhase = 'PREMATCH' | 'REVIEW'
export type MatchAccess = 'OPEN' | 'SUMMARY'

export interface DailyEditorialMove {
  salesIdentityId: string
  newPosition: number
  reason: string
}

export interface DailyPreviewInput {
  businessDate: string
  editorialMoves: DailyEditorialMove[]
}

export interface DailyPublishInput extends DailyPreviewInput {
  baseRevision: number
  signature: string
  reason: string
}

export interface DailyWithdrawInput {
  businessDate: string
  baseRevision: number
  reason: string
}

export interface DailyEvidence {
  evidenceId: string
  sourceGroupId: string
  factKey: string
  claim: string
  sourceRef: string
  knownAt: string
}

export interface DailyDisagreement {
  measure: string
  judgments: {
    sourceGroupId: string
    stance: string
    basis: string | null
    condition: string | null
    knownAt: string
  }[]
}

export interface DailySubstantiveChange {
  kind: string
  changedJudgment: string
  detail: string
  knownAt: string
}

export interface DailyCheckpoint {
  at: string
  description: string
}

export interface DailyDisposition {
  salesIdentityId: string
  matchId: string | null
  disposition: 'SELECTED' | 'OBSERVE' | 'REJECTED'
  reason: string
  rank: number
  fixedVersion: { reportId: string; revision: number; contentHash: string } | null
  editorial: { headline: string; watchReason: string; outlook: string } | null
  supportingEvidence: DailyEvidence[]
  counterEvidence: DailyEvidence[]
  disagreements: DailyDisagreement[]
  substantiveChanges: DailySubstantiveChange[]
  nextCheckpoint: DailyCheckpoint | null
  rankingBases: string[]
  editorReason: string | null
}

export interface DailyItem {
  rank: number
  fixtureId: string
  reportId: string
  reportVersion: number
  latestVersion: number
  competition: string
  number: string
  home: string
  away: string
  kickoff: string
  trackingAt: string | null
  headline: string
  watchReason: string
  outlook: string
  counterEvidence: string[]
  nextCheckpoint: DailyCheckpoint | null
  change: string | null
}

export interface DailyEditorialChange {
  salesIdentityId: string
  fromRank: number
  toRank: number
  reason: string
}

export interface DailySalesState {
  saleId: string
  number: string
  saleState: string
  officialState: string | null
  bindingState: string
  bindingRevision: number | null
  fixtureId: string | null
  supersededAt: string | null
  kickoff: string | null
}

export interface DailySalesProof {
  businessDate?: string
  observationId?: string | null
  snapshotId?: string | null
  observedAt?: string | null
  publishedAt?: string | null
  parserVersion?: string | null
  groupCount?: number | null
  observedCount?: number | null
  declaredCount?: number | null
  scope?: string | null
  state?: string | null
  paused?: boolean
  denominator?: number | null
  observedOnSale?: number | null
  boundOnSale?: number | null
  inventoryCount?: number | null
  review?: {
    id?: number | null
    total?: number | null
    evidenceRef?: string | null
    verdict?: string | null
    comparedAt?: string | null
  } | null
  salesStates?: DailySalesState[]
}

export interface DailyPreview {
  state: string
  businessDate: string
  baseRevision: number
  withdrawn?: boolean
  publishable: boolean
  signature: string | null
  cutoff: string
  nextUpdateAt: string | null
  reason: string | null
  observations: string[]
  items: DailyItem[]
  dispositions: DailyDisposition[]
  editorialChanges: DailyEditorialChange[]
  salesProof: DailySalesProof
}

export interface DailyEditionResult {
  state: string
  businessDate: string
  editionId?: string | null
  revision?: number | null
  currentRevision?: number | null
  cutoff?: string | null
  updatedAt?: string | null
  nextUpdateAt?: string | null
  reason?: string | null
  observations?: string[]
  items?: DailyItem[]
  previousReviewDate?: string | null
}

export const previewDaily = (data: DailyPreviewInput): Promise<DailyPreview> =>
  request.post({ url: baseUrl + '/daily/preview', data })
export const publishDaily = (data: DailyPublishInput): Promise<DailyEditionResult> =>
  request.post({ url: baseUrl + '/daily/publish', data })
export const withdrawDaily = (data: DailyWithdrawInput): Promise<DailyEditionResult> =>
  request.post({ url: baseUrl + '/daily/withdraw', data })

export interface MatchPreviewInput {
  fixtureId: string
  phase: MatchPhase
  access: MatchAccess
  correction: boolean
}

export interface MatchPublishInput extends MatchPreviewInput {
  baseRevision: number
  signature: string
  reason: string
  correction: boolean
}

export interface MatchWithdrawInput {
  fixtureId: string
  baseRevision: number
  reason: string
}

export interface MatchPreviewItem {
  claim: string
  evidence: string[]
  counterEvidence: string[]
  limitations: string[]
}

export interface MatchLineup {
  side: 'HOME' | 'AWAY'
  status: 'CONFIRMED' | 'EXPECTED'
  at: string
  starters: string[]
  bench: string[]
}

export interface MatchPreview {
  state: 'READY' | 'OBSERVING' | 'BLOCKED'
  reason: string | null
  fixtureId: string
  baseRevision: number
  withdrawn: boolean
  publishable: boolean
  signature: string | null
  cutoff: string
  title: string | null
  summary: string | null
  change: string | null
  items: MatchPreviewItem[]
  lineups: MatchLineup[]
  correction: boolean
  reportId?: string | null
  version?: number | null
  latestVersion?: number | null
  publishedAt?: string | null
  phase: MatchPhase
  access: MatchAccess
}

export interface MatchPublishResult {
  reportId: string
  version: number
  state: string
}

export const previewMatch = (data: MatchPreviewInput): Promise<MatchPreview> =>
  request.post({ url: baseUrl + '/match/preview', data })
export const publishMatch = (data: MatchPublishInput): Promise<MatchPublishResult> =>
  request.post({ url: baseUrl + '/match/publish', data })
export const withdrawMatch = (data: MatchWithdrawInput): Promise<MatchPublishResult> =>
  request.post({ url: baseUrl + '/match/withdraw', data })
