import request from '@/config/axios'

export const getPackagePage = (params: any) =>
  request.get({ url: '/caiyi/member/package/page', params })
export const savePackage = (data: any) => request.post({ url: '/caiyi/member/package/save', data })

export const grantEntitlement = (data: any) =>
  request.post({ url: '/caiyi/member/entitlement/grant', data })
export const getEntitlementPage = (params: any) =>
  request.get({ url: '/caiyi/member/entitlement/page', params })
export const getOrderPage = (params: { pageNo: number; pageSize: number; memberId?: number; id?: number }): Promise<{ list: OrderView[]; total: number }> =>
  request.get({ url: '/caiyi/member/order/page', params })
export const refundOrder = (data: { orderId: number; reason: string }) =>
  request.post({ url: '/caiyi/member/order/refund', data })

export interface EntitlementView {
  id: number
  memberId: number
  packageId: number
  orderId: number | null
  /** 订单号：权益关联的软件订单可读标识（orderId 为裸主键）。 */
  orderNo: string | null
  packageName: string
  planCode: string
  quotaTotal: number
  quotaUsed: number
  grantedAt: string
  expireAt: string | null
  status: string
  effectiveState: string
  revision: number
  note: string
  /** 归属会员维度：管理端须能识别权益属于谁、什么等级。 */
  memberNickname: string | null
  memberLevelId: number | null
  memberLevelName: string | null
  memberExperience: number | null
}
export interface MemberView {
  id: number
  nickname: string
  status: number
  accountType: 'MEMBER'
  levelId: number | null
  levelName: string | null
  experience: number | null
}
export interface OrderView {
  id: number
  orderNo: string
  memberId: number
  packageId: number
  packageName: string
  packageVersion: number | null
  packageSnapshot: { durationDays: number; quotaTotal: number } | null
  status: string
  amount: string
  currency: string | null
  channel: string | null
  note: string
  createdAt: string
  paidAt: string | null
  payOrderId: number | null
  payState: string | null
  payOrderNo: string | null
  channelOrderNo: string | null
  channelUserId: string | null
  refundState: string | null
  payRefundId: number | null
  refundOrderStatus: string | null
  entitlementId: number | null
  canPreparePayment: boolean
}
export const getMemberPage = (params: { pageNo: number; pageSize: number; search: string }) =>
  request.get({ url: '/caiyi/member/user/page', params })
export const getMemberDetail = (id: number) =>
  request.get({ url: '/caiyi/member/user/detail', params: { id } })
export const getEntitlementDetail = (id: number) =>
  request.get({ url: '/caiyi/member/entitlement/detail', params: { id } })
export const adjustEntitlement = (data: {
  id: number
  quotaTotal: number
  grantedAt: string
  expireAt: string | null
  status: string
  note: string
  revision: number
}) => request.post({ url: '/caiyi/member/entitlement/adjust', data })

export const getPackageDetail = (id: number) =>
  request.get({ url: '/caiyi/member/package/detail', params: { id } })
export const previewPackage = (id: number, version: number) =>
  request.get({ url: '/caiyi/member/package/preview', params: { id, version } })
export const changePackage = (data: {
  id: number
  version: number
  action: 'PUBLISH' | 'DISABLE' | 'ARCHIVE'
  reason: string
}) => request.post({ url: '/caiyi/member/package/state', data })
