import request from '@/config/axios'

export interface PackageRow {
  id: number
  code: string
  name: string
  price: string
  durationDays: number
  quotaTotal: number
  status: string
  archived: boolean
  version: number
  publishedVersion: number | null
}

export const getPackagePage = (params: {
  pageNo: number
  pageSize: number
}): Promise<{ list: PackageRow[]; total: number }> =>
  request.get({ url: '/caiyi/member/package/page', params })
export const savePackage = (data: any) => request.post({ url: '/caiyi/member/package/save', data })

export const grantEntitlement = (data: any) =>
  request.post({ url: '/caiyi/member/entitlement/grant', data })
export const getEntitlementPage = (params: any) =>
  request.get({ url: '/caiyi/member/entitlement/page', params })
export type OrderStatus = 'CREATED' | 'PAID' | 'REFUNDED' | 'CANCELLED' | 'SETTLED' | 'PAYMENT_CLOSED'
export interface OrderPageQuery {
  pageNo: number
  pageSize: number
  memberId?: number
  id?: number
  status?: OrderStatus
}
export type OrderFilters = Omit<OrderPageQuery, 'pageNo' | 'pageSize'>
export const getOrderPage = (params: OrderPageQuery): Promise<{ list: OrderView[]; total: number }> =>
  request.get({ url: '/caiyi/member/order/page', params })
export type RefundState = 'WAITING' | 'SUCCESS' | 'FAILURE'
export interface RefundPreview {
  orderId: number
  memberId: number
  memberNickname: string | null
  entitlementId: number
  entitlementRevision: number
  entitlementStatus: string
  quotaTotal: number
  quotaUsed: number
  expireAt: string | null
  currency: string | null
  totalAmount: string
  confirmedAmount: string
  unconfirmedAmount: string
  refundAction: 'REQUEST' | 'RECONCILE' | 'COMPLETE'
  previewVersion: string
  orders: {
    orderId: number
    orderNo: string
    operation: 'PURCHASE' | 'RENEW'
    packageName: string
    amount: string
    currency: string | null
    payOrderId: number
    channel: string | null
    status: string
    payState: string
    refundState: string | null
    payRefundId: number | null
    refundOrderStatus: RefundState | null
  }[]
}

export const getRefundPreview = (orderId: number): Promise<RefundPreview> =>
  request.get({ url: '/caiyi/member/order/refund-preview', params: { orderId } })
type FullRefundInput = Pick<RefundPreview, 'orderId' | 'previewVersion'> & { reason: string }
export const refundOrder = (data: FullRefundInput): Promise<OrderView> =>
  request.post({ url: '/caiyi/member/order/refund', data })
export const reconcileRefund = (data: FullRefundInput): Promise<OrderView> =>
  request.post({ url: '/caiyi/member/order/refund-reconcile', data })

export interface EntitlementView {
  id: number
  memberId: number
  packageId: number
  orderId: number | null
  /** 订单号：权益关联的软件订单可读标识（orderId 为裸主键）。 */
  orderNo: string | null
  orderStatus: OrderStatus | null
  settlementLocked: boolean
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
  operation: 'PURCHASE' | 'RENEW'
  renewalEntitlementId: number | null
  packageVersion: number | null
  packageSnapshot: { durationDays: number; quotaTotal: number } | null
  status: OrderStatus
  canCancel: boolean
  cancellationBlock?: 'PAYMENT' | 'ENTITLEMENT'
  cancelledAt: string | null
  settledAt: string | null
  paymentClosedAt: string | null
  amount: string
  currency: string | null
  channel: string | null
  note: string
  createdAt: string
  paidAt: string | null
  payOrderId: number | null
  payState: 'UNLINKED' | 'UNKNOWN' | 'WAITING' | 'SUCCESS' | 'REFUND' | 'CLOSED'
  payOrderNo: string | null
  channelOrderNo: string | null
  channelUserId: string | null
  refundState: 'NONE' | 'PARTIAL' | 'FULL' | null
  refundRequest?: { operationId: number; operatorId: number; reason: string; requestedAt: string }
  payRefundId: number | null
  refundOrderStatus: RefundState | null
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
