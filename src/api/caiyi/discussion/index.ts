import request from '@/config/axios'

export interface DiscussionVO {
  id: string
  fixtureId: string
  ownerId: string
  author: string
  body: string
  state: string
  revision: number
  reason: string
  updatedAt: string
  createdAt: string
}

export const getDiscussionPage = (params: any) => {
  return request.get({ url: '/caiyi/discussion/page', params })
}

export const getDiscussionSummary = () => {
  return request.get({ url: '/caiyi/discussion/summary' })
}

export interface DiscussionRevision {
  revision: number
  snapshot: { body: string; state: string }
  operation: string
  actorId: string | null
  actorType: string
  reason: string
  createdAt: string
  ref: string
}
export const moderateDiscussion = (data: {
  id: string
  action: 'HIDE' | 'RESTORE'
  reason: string
}) => request.post({ url: '/caiyi/discussion/moderate', data })
export const discussionHistory = (id: string): Promise<DiscussionRevision[]> =>
  request.get({ url: '/caiyi/discussion/history', params: { id } })

export interface FeedbackVO {
  correctionId: number | null
  id: string
  ownerId: string
  body: string
  category: string | null
  attachment: { name: string; url: string } | null
  reportId: string | null
  reportVersion: number | null
  fixtureId: string | null
  state: 'PENDING' | 'PROCESSING' | 'RESOLVED'
  reply: string
  revision: number
  createdAt: string
  updatedAt: string
}
export interface FeedbackDetail extends FeedbackVO {
  history: {
    revision: number
    snapshot: FeedbackVO
    operation: string
    actorType: string
    createdAt: string
    ref: string
  }[]
}
export const feedbackPage = (params: {
  pageNo: number
  pageSize: number
  id?: string
  state?: FeedbackVO['state']
}): Promise<{ list: FeedbackVO[]; total: number }> =>
  request.get({ url: '/caiyi/discussion/feedback/page', params })
export const feedbackDetail = (id: string): Promise<FeedbackDetail> =>
  request.get({ url: '/caiyi/discussion/feedback/detail', params: { id } })
export const handleFeedback = (data: {
  expectedRevision: number
  correctionId?: number
  id: string
  state: 'PROCESSING' | 'RESOLVED'
  reply: string
}): Promise<FeedbackDetail> => request.post({ url: '/caiyi/discussion/feedback/handle', data })
