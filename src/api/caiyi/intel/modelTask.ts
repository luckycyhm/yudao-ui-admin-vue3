import request from '@/config/axios'

export interface ModelRequestSummary {
  requests: number
  completed: number
  pending: number
  failed: number
  repeatedFailures: number
  recovered: number
}

export interface ModelTask {
  id: string
  reportId: string
  ownerId: string
  fixtureId: string
  kind: string
  state: string
  reportVersion: number | null
  currentReportVersion: number
  businessRequestId: string
  retryOf: string | null
  reusedFromTaskId: string | null
  scope: string
  sourceCheckId: string | null
  error: string | null
  provider: string | null
  responseStatus: string | null
  billingSource: string | null
  model: string | null
  billingRuleVersion: string | null
  entitlementId: number | null
  baseVersion: number | null
  attemptNo: number
  providerCallStartedAt: string | null
  createdAt: string
  startedAt: string | null
  finishedAt: string | null
  elapsedMs: number | null
}

export interface ModelTaskDetail extends ModelTask {
  question: string | null
  input: unknown
  request: unknown
  modelResponse: unknown
  result: unknown
  attempts: ModelTask[]
  canRetry: boolean
  canResolve?: boolean
}

export interface ResolveModelTaskInput {
  reference: string
  reason: string
  attemptNo: number
}

export const getModelTaskPage = (params: {
  pageNo: number
  pageSize: number
  state?: string
  kind?: string
  reportId?: string
}): Promise<{ list: ModelTask[]; total: number; requestSummary: ModelRequestSummary }> =>
  request.get({ url: '/caiyi/intel/model/tasks/page', params })

export const getModelTask = (id: string): Promise<ModelTaskDetail> =>
  request.get({ url: '/caiyi/intel/model/tasks/detail', params: { id } })

export const retryModelTask = (data: {
  taskId: string
  reason: string
}): Promise<{ id: string; task: { id: string; state: string } }> =>
  request.post({ url: '/caiyi/intel/model/tasks/retry', data })

export const resolveModelTask = (
  id: string,
  data: ResolveModelTaskInput
): Promise<ModelTaskDetail> =>
  request.post({ url: '/caiyi/intel/model/tasks/detail/resolve', params: { id }, data })
