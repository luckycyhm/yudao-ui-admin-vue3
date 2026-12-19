<script lang="ts">
import * as MemberApi from '@/api/caiyi/member'
import { beijingTime } from '../beijingTime'
import { statusText } from './OrderStatusSummary.vue'

export const canPreviewRefund = (order: MemberApi.OrderView) =>
  !!(order.payOrderId && order.entitlementId && ['PAID', 'REFUNDED'].includes(order.status))

const refundStates = { WAITING: '处理中', SUCCESS: '已确认', FAILURE: '退款失败' }
export const refundStatusText = (value: MemberApi.RefundState | null) =>
  value ? refundStates[value] : '未申请'
</script>

<script setup lang="ts">
const emit = defineEmits<{ changed: [] }>()
const visible = ref(false)
const loading = ref(false)
const submitting = ref(false)
const selected = ref(0)
const review = shallowRef<MemberApi.RefundPreview>()
const reason = ref('')
const confirmed = ref(false)
const notice = ref('')
const failure = ref('')
const complete = computed(() => review.value?.refundAction === 'COMPLETE')
const reconcile = computed(() => review.value?.refundAction === 'RECONCILE')
const actionable = computed(() => review.value?.refundAction === 'REQUEST' || reconcile.value)
const pendingCount = computed(() => review.value?.orders.filter((row) => row.status === 'PAID').length)
const processing = computed(() => review.value?.orders.some((o) => o.refundOrderStatus === 'WAITING'))
const valid = computed(() => actionable.value && !loading.value && !submitting.value && confirmed.value &&
  reason.value.trim().length > 0 && reason.value.trim().length <= 128)
let sequence = 0

// 操作由服务端指定。金额与回执只用于核对，预览不完整或互相矛盾时不允许提交。
function matchesRefundAction(preview: MemberApi.RefundPreview) {
  const { orders, refundAction, entitlementStatus, unconfirmedAmount } = preview
  const ended = entitlementStatus === 'REFUNDED'
  const amounts = [preview.totalAmount, preview.confirmedAmount, unconfirmedAmount]
  if (!entitlementStatus || !amounts.every((value) => typeof value === 'string' && /^\d+\.\d{2}$/.test(value))) return false
  if (!orders.every((row) => {
    if (row.refundOrderStatus === 'SUCCESS') {
      return !!row.payRefundId && row.refundState === 'FULL' && (row.status === 'PAID' || row.status === 'REFUNDED')
    }
    return row.status === 'PAID' && (row.refundOrderStatus === null ||
      row.refundOrderStatus === 'WAITING' || row.refundOrderStatus === 'FAILURE')
  })) return false
  const allConfirmed = orders.every((row) => row.refundOrderStatus === 'SUCCESS')
  if (refundAction === 'REQUEST') {
    return !ended && !allConfirmed && unconfirmedAmount !== '0.00'
  }
  if (!allConfirmed || unconfirmedAmount !== '0.00' || preview.confirmedAmount !== preview.totalAmount) return false
  const pending = orders.some((row) => row.status === 'PAID')
  if (refundAction === 'RECONCILE') return !ended && pending
  return refundAction === 'COMPLETE' && ended && !pending
}

async function readPreview() {
  const ticket = ++sequence
  loading.value = true
  failure.value = ''
  confirmed.value = false
  review.value = undefined
  try {
    const next = await MemberApi.getRefundPreview(selected.value)
    if (ticket !== sequence) return
    if (!next.previewVersion?.trim() || next.orderId !== selected.value ||
      !next.orders?.some((row) => row.orderId === selected.value) || !matchesRefundAction(next)) {
      failure.value = '退款操作与订单、权益或渠道明细不匹配，请重新读取。'
      return
    }
    review.value = next
  } catch (err: any) {
    if (ticket !== sequence) return
    const status = err.response?.status
    if (status === 403) failure.value = '你没有退款权限。'
    else if (status === 409) failure.value = err.response.data?.message || '无法核对整组退款条件，请检查支付和权益状态。'
    else failure.value = '未能读取退款范围，请重新读取。'
  } finally {
    if (ticket === sequence) loading.value = false
  }
}

function open(orderId: number) {
  if (submitting.value) return
  selected.value = orderId
  reason.value = ''
  notice.value = ''
  visible.value = true
  readPreview()
}
defineExpose({ open })

async function submit() {
  const current = review.value
  if (!current || !valid.value) return
  submitting.value = true
  notice.value = ''
  const input = {
    orderId: current.orderId,
    previewVersion: current.previewVersion,
    reason: reason.value.trim()
  }
  try {
    if (current.refundAction === 'RECONCILE') {
      await MemberApi.reconcileRefund(input)
      notice.value = '补记请求已提交，未向渠道发起新退款。请核对下方订单和权益状态。'
    } else if (current.refundAction === 'REQUEST') {
      await MemberApi.refundOrder(input)
      notice.value = '申请已提交。请按下方各笔支付的最新退款状态核对结果。'
    }
    reason.value = ''
  } catch (err: any) {
    if (err.response?.status === 403) notice.value = '你没有退款权限。'
    else if (err.response?.status === 409) {
      notice.value = '本次提交未通过核对。请查看最新订单和权益，重新确认范围。'
    } else {
      notice.value = current.refundAction === 'RECONCILE'
        ? '暂时无法确认补记结果。请先核对订单和权益，无需再次向渠道退款。'
        : '未能确认整组结果，部分订单可能已经受理。请先核对各笔状态。'
    }
  } finally {
    emit('changed')
    await readPreview()
    submitting.value = false
  }
}
</script>

<template>
  <el-dialog
    v-model="visible" title="核对整组退款" width="min(820px, 94vw)" top="5vh" append-to-body
    :close-on-click-modal="false" :close-on-press-escape="!submitting" :show-close="!submitting"
    destroy-on-close
  >
    <div class="refund-sheet" :aria-busy="loading || submitting">
      <el-alert v-if="notice" :title="notice" type="info" show-icon :closable="false" role="status" />
      <p v-if="loading" class="loading-note" role="status">正在核对订单、退款与权益…</p>
      <el-alert v-else-if="failure" type="error" show-icon :closable="false" :title="failure" role="alert" />
      <template v-else-if="review">
        <div class="dialog-context-card summary">
          <b>会员 {{ review.memberId }} · {{ review.memberNickname || '未设置昵称' }}</b>
          <span>权益 {{ review.entitlementId }} · 第 {{ review.entitlementRevision }} 版 · {{ statusText(review.entitlementStatus) }}</span>
          <span>已用 {{ review.quotaUsed }} / {{ review.quotaTotal }} 次</span>
          <span>到期时间（北京）{{ beijingTime(review.expireAt) }}</span>
        </div>
        <div class="totals-grid">
          <div class="total-card">
            <span class="total-label">实付合计 · {{ review.orders.length }} 笔</span>
            <strong class="total-value">{{ review.totalAmount }} {{ review.currency }}</strong>
          </div>
          <div class="total-card">
            <span class="total-label">渠道已确认退款</span>
            <strong class="total-value">{{ review.confirmedAmount }} {{ review.currency }}</strong>
          </div>
          <div class="total-card" :class="{ 'is-attention': review.refundAction === 'REQUEST' }">
            <span class="total-label">渠道未确认退款</span>
            <strong class="total-value">{{ review.unconfirmedAmount }} {{ review.currency }}</strong>
          </div>
        </div>
        <p v-if="complete" class="status-banner is-complete" role="status">整组退款已完成，全部软件订单已退款，权益已终止。</p>
        <p v-else-if="reconcile" class="status-banner is-attention">
          渠道已全额退款，仍有 {{ pendingCount }} 笔软件订单待补记。补记不会再次向渠道申请退款。补记后，权益终止，剩余次数失效。
        </p>
        <p v-else class="status-banner is-attention">整组退款覆盖该权益的全部实付订单，已确认的款项不会重复申请。未确认金额包含处理中款项。全部确认后，权益终止，剩余次数失效。</p>
        <div class="orders" tabindex="0" role="region" aria-label="整组退款明细">
          <table>
            <thead><tr><th>订单与套餐</th><th>支付单与渠道</th><th>实付金额</th><th>渠道退款状态</th></tr></thead>
            <tbody>
              <tr v-for="row in review.orders" :key="row.orderId">
                <td>
                  <b>#{{ row.orderId }} {{ row.operation === 'RENEW' ? '续期' : '首购' }} · {{ row.packageName }}</b>
                  <span v-if="row.orderId === selected" class="selected">所选订单</span>
                  <small>{{ row.orderNo }}</small>
                </td>
                <td>
                  {{ row.payOrderId }} · {{ row.channel || '未记录' }}
                  <small v-if="reconcile && row.status === 'PAID'" class="attention">软件订单待补记</small>
                  <small v-else>软件订单{{ statusText(row.status) }}</small>
                </td>
                <td>{{ row.amount }} {{ row.currency }}</td>
                <td>{{ refundStatusText(row.refundOrderStatus) }}<small v-if="row.payRefundId">退款单 {{ row.payRefundId }}</small></td>
              </tr>
            </tbody>
          </table>
        </div>
        <div v-if="actionable" class="action-box">
          <p v-if="processing" class="processing-note">已有退款在处理中，请先刷新结果。继续提交会沿用原退款单核对渠道状态。</p>
          <label class="field-label" for="refund-reason">{{ reconcile ? '补记原因' : '退款原因' }}</label>
          <el-input v-model="reason" id="refund-reason" maxlength="128" show-word-limit type="textarea"
            :rows="2" :placeholder="reconcile ? '请说明补记原因，勿填写联系方式或支付凭证' : '请说明本次退款原因，勿填写联系方式或支付凭证'"
            :disabled="submitting" />
          <el-checkbox v-model="confirmed" :disabled="submitting" class="ack">
            <template v-if="reconcile">
              已核对 {{ review.orders.length }} 笔渠道退款，合计 {{ review.confirmedAmount }} {{ review.currency }}，确认补记 {{ pendingCount }} 笔软件订单并终止权益
            </template>
            <template v-else>
              已核对全部 {{ review.orders.length }} 笔订单和未确认金额 {{ review.unconfirmedAmount }} {{ review.currency }}，同意整组全额退款
            </template>
          </el-checkbox>
        </div>
      </template>
    </div>
    <template #footer>
      <el-button :disabled="submitting" @click="visible = false">{{ actionable ? '取消' : '关闭' }}</el-button>
      <el-button :disabled="loading || submitting" @click="readPreview">{{ failure ? '重新读取' : '刷新结果' }}</el-button>
      <el-button v-if="actionable" class="confirm-refund" type="danger" :loading="submitting" :disabled="!valid" @click="submit">
        {{ reconcile ? '确认补记退款' : processing ? '核对并继续原退款' : '提交整组退款' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.refund-sheet {
  display: grid;
  max-height: 68vh;
  overflow-y: auto;
  line-height: 1.55;
  color: var(--el-text-color-primary);
  gap: 14px;
  font-variant-numeric: tabular-nums;
}

.refund-sheet > * {
  min-width: 0;
  margin: 0;
}

.loading-note {
  padding: 12px 14px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.dialog-context-card {
  padding: 12px 16px;
  font-size: 13px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.summary {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 6px 18px;
  overflow-wrap: anywhere;
}

.totals-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
}

.total-card {
  display: flex;
  min-width: 0;
  padding: 12px 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
  flex-direction: column;
  gap: 4px;
}

.total-card.is-attention {
  background: var(--caiyi-accent-soft);
  border-color: var(--caiyi-accent-border);
}

.total-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.total-value {
  display: block;
  font-size: 19px;
  font-weight: 700;
  line-height: 1.3;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.total-card.is-attention .total-value {
  color: var(--caiyi-accent);
}

.status-banner {
  padding: 10px 14px;
  font-size: 13px;
  line-height: 1.55;
  border-radius: 10px;
}

.status-banner.is-complete {
  color: var(--caiyi-emerald);
  background: var(--caiyi-emerald-soft);
  border: 1px solid var(--el-color-success-light-7);
}

.status-banner.is-attention {
  color: var(--caiyi-amber);
  background: var(--caiyi-amber-soft);
  border: 1px solid var(--el-color-warning-light-7);
}

.attention {
  font-weight: 500;
  color: var(--caiyi-amber);
}

.confirm-refund:not(:disabled) {
  --el-button-bg-color: var(--caiyi-accent);
  --el-button-border-color: var(--caiyi-accent);
  --el-button-hover-bg-color: var(--caiyi-accent-pressed);
  --el-button-hover-border-color: var(--caiyi-accent-pressed);
}

.orders {
  max-height: 32vh;
  overflow: auto;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

table {
  width: 100%;
  font-size: 13px;
  text-align: left;
  border-collapse: collapse;
}

td,
th {
  padding: 10px 12px;
  vertical-align: top;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

tbody tr:last-child td {
  border-bottom: 0;
}

th {
  position: sticky;
  top: 0;
  font-size: 12px;
  font-weight: 600;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-surface-muted);
}

td:first-child {
  max-width: 310px;
  overflow-wrap: anywhere;
}

td:not(:first-child) {
  white-space: nowrap;
}

small {
  display: block;
  margin-top: 2px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.selected {
  display: inline-block;
  padding: 1px 7px;
  margin-left: 6px;
  font-size: 11px;
  font-weight: 600;
  line-height: 18px;
  color: var(--caiyi-accent);
  background: var(--caiyi-accent-soft);
  border: 1px solid var(--caiyi-accent-border);
  border-radius: 6px;
}

.action-box {
  display: flex;
  padding: 14px 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-direction: column;
  gap: 8px;
}

.processing-note {
  margin: 0;
  font-size: 12px;
  color: var(--caiyi-amber);
}

.field-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.ack {
  height: auto;
  white-space: normal;
}

.ack :deep(.el-checkbox__label) {
  line-height: 1.6;
  color: var(--el-text-color-primary);
  white-space: normal;
}

@media (width <= 580px) {
  .summary {
    grid-template-columns: 1fr;
  }

  .totals-grid {
    grid-template-columns: 1fr;
  }

  .total-value {
    font-size: 16px;
  }
}
</style>
