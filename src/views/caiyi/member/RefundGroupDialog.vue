<script lang="ts">
import * as MemberApi from '@/api/caiyi/member'
import { beijingTime } from '../beijingTime'

export const canPreviewRefund = (order: MemberApi.OrderView) =>
  !!(order.payOrderId && order.entitlementId && ['PAID', 'REFUNDED'].includes(order.status))

const orderStatuses: Record<string, string> = {
  CREATED: '待支付', PAID: '已支付', REFUNDED: '已退款', CANCELLED: '已取消', CLOSED: '已关闭',
  ACTIVE: '生效中', NOT_STARTED: '未生效', SUSPENDED: '已停用', EXPIRED: '已过期'
}
export const orderStatusText = (value: string) => orderStatuses[value] ?? value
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
const complete = computed(() => review.value?.unconfirmedAmount === '0.00')
const actionable = computed(() => !!review.value && !complete.value)
const processing = computed(() => review.value?.orders.some((o) => o.refundOrderStatus === 'WAITING'))
const valid = computed(() => actionable.value && confirmed.value &&
  reason.value.trim().length > 0 && reason.value.trim().length <= 128)
let sequence = 0

async function readPreview() {
  const ticket = ++sequence
  loading.value = true
  failure.value = ''
  confirmed.value = false
  review.value = undefined
  try {
    const next = await MemberApi.getRefundPreview(selected.value)
    if (ticket !== sequence) return
    if (!next.previewVersion || next.orderId !== selected.value ||
      !next.orders?.some((row) => row.orderId === selected.value)) {
      failure.value = '订单与退款明细不匹配，请重新读取。'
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
  if (!current || submitting.value || !valid.value) return
  submitting.value = true
  notice.value = ''
  try {
    await MemberApi.refundOrder({
      orderId: current.orderId,
      previewVersion: current.previewVersion,
      reason: reason.value.trim()
    })
    reason.value = ''
    notice.value = '申请已提交。请按下方各笔支付的最新退款状态核对结果。'
  } catch (err: any) {
    notice.value = err.response?.status === 409
      ? '本次提交未通过核对。请查看最新订单和权益，重新确认范围。'
      : '未能确认整组结果，部分订单可能已经受理。请先核对各笔状态。'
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
      <el-alert v-if="notice" :title="notice" type="info" :closable="false" role="status" />
      <p v-if="loading" role="status">正在核对订单、退款与权益…</p>
      <p v-else-if="failure" role="alert" class="attention">{{ failure }}</p>
      <template v-else-if="review">
        <div class="summary">
          <b>会员 {{ review.memberId }} · {{ review.memberNickname || '未设置昵称' }}</b>
          <span>权益 {{ review.entitlementId }} · 第 {{ review.entitlementRevision }} 版 · {{ orderStatusText(review.entitlementStatus) }}</span>
          <span>已用 {{ review.quotaUsed }} / {{ review.quotaTotal }} 次</span>
          <span>到期时间（北京）{{ beijingTime(review.expireAt) }}</span>
        </div>
        <div class="totals">
          <div>实付合计 · {{ review.orders.length }} 笔<strong>{{ review.totalAmount }} {{ review.currency }}</strong></div>
          <div>已确认退款<strong>{{ review.confirmedAmount }} {{ review.currency }}</strong></div>
          <div :class="{ attention: !complete }">未确认退款<strong>{{ review.unconfirmedAmount }} {{ review.currency }}</strong></div>
        </div>
        <p v-if="complete" role="status">整组款项已全部确认退款，无需再次申请。</p>
        <p v-else class="attention">退款覆盖同一权益下的全部实付订单。未确认金额包含处理中款项。全部确认后，权益终止，剩余次数失效。</p>
        <div class="orders" tabindex="0" role="region" aria-label="整组退款明细">
          <table>
            <thead><tr><th>订单与套餐</th><th>支付单与渠道</th><th>实付金额</th><th>退款状态</th></tr></thead>
            <tbody>
              <tr v-for="row in review.orders" :key="row.orderId">
                <td>
                  <b>#{{ row.orderId }} {{ row.operation === 'RENEW' ? '续期' : '首购' }} · {{ row.packageName }}</b>
                  <span v-if="row.orderId === selected" class="selected">所选订单</span>
                  <small>{{ row.orderNo }}</small>
                </td>
                <td>{{ row.payOrderId }} · {{ row.channel || '未记录' }}<small>{{ orderStatusText(row.status) }}</small></td>
                <td>{{ row.amount }} {{ row.currency }}</td>
                <td>{{ refundStatusText(row.refundOrderStatus) }}<small v-if="row.payRefundId">退款单 {{ row.payRefundId }}</small></td>
              </tr>
            </tbody>
          </table>
        </div>
        <template v-if="actionable">
          <p v-if="processing">已有退款在处理中，请先刷新结果。继续提交会沿用原退款单核对渠道状态。</p>
          <label for="refund-reason">退款原因</label>
          <el-input v-model="reason" id="refund-reason" maxlength="128" show-word-limit type="textarea"
            :rows="2" placeholder="请说明本次退款原因，勿填写联系方式或支付凭证" :disabled="submitting" />
          <el-checkbox v-model="confirmed" :disabled="submitting" class="ack">
            已核对全部 {{ review.orders.length }} 笔订单和未确认金额 {{ review.unconfirmedAmount }} {{ review.currency }}，同意整组全额退款
          </el-checkbox>
        </template>
      </template>
    </div>
    <template #footer>
      <el-button :disabled="submitting" @click="visible = false">{{ actionable ? '取消' : '关闭' }}</el-button>
      <el-button :disabled="loading || submitting" @click="readPreview">{{ failure ? '重新读取' : '刷新结果' }}</el-button>
      <el-button v-if="actionable" class="confirm-refund" type="danger" :loading="submitting" :disabled="!valid" @click="submit">
        {{ processing ? '核对并继续原退款' : '提交整组退款' }}
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.refund-sheet { display: grid; gap: 12px; max-height: 68vh; overflow-y: auto; color: var(--el-text-color-primary); line-height: 1.55; }
.refund-sheet > * { min-width: 0; margin: 0; }
.summary { display: grid; grid-template-columns: 1fr 1fr; gap: 5px 18px; overflow-wrap: anywhere; }
.totals { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; padding: 14px; background: var(--el-fill-color-light); border-radius: 6px; }
strong { display: block; margin-top: 4px; font-size: 19px; }
.attention { color: #ae351c; }
.confirm-refund:not(:disabled) { --el-button-bg-color: #b52c23; --el-button-border-color: #b52c23; --el-button-hover-bg-color: #962119; }
.orders { max-height: 32vh; overflow: auto; }
table { width: 100%; border-collapse: collapse; text-align: left; }
td, th { padding: 9px; border-bottom: 1px solid var(--el-border-color-lighter); vertical-align: top; }
th { position: sticky; top: 0; background: var(--el-fill-color-light); }
td:first-child { max-width: 310px; overflow-wrap: anywhere; }
td:not(:first-child) { white-space: nowrap; }
small { display: block; margin-top: 2px; font-size: 13px; color: var(--el-text-color-regular); }
.selected { margin-left: 6px; font-size: 12px; color: var(--el-color-primary-dark-2); }
.ack { height: auto; white-space: normal; }
.ack :deep(.el-checkbox__label) { color: var(--el-text-color-primary); white-space: normal; line-height: 1.6; }
@media (max-width: 580px) {
  .summary { grid-template-columns: 1fr; }
  .totals { padding: 9px; }
  strong { font-size: 15px; }
}
</style>
