<script lang="ts">
import type { OrderStatus, OrderView } from '@/api/caiyi/member'
import { beijingTime } from '../beijingTime'

export const orderStatusLabels: Record<OrderStatus, string> = {
  CREATED: '待支付',
  PAID: '已支付',
  REFUNDED: '已退款',
  CANCELLED: '已取消',
  SETTLED: '已结清',
  PAYMENT_CLOSED: '支付已关闭'
}
const labels: Record<string, string> = {
  ...orderStatusLabels,
  CLOSED: '已关闭',
  ACTIVE: '生效中',
  NOT_STARTED: '未生效',
  SUSPENDED: '已停用',
  EXPIRED: '已过期'
}
export const statusText = (value: string) => labels[value] ?? value

export const orderStateLabel = (order: OrderView) =>
  order.status === 'CREATED' && order.payState === 'CLOSED' ? '关单待核实' : statusText(order.status)

// 有支付记录但尚未核清时，不能凭空渠道认定未收款。
export function collectionChannel(order: OrderView) {
  if (order.channel && order.channel !== 'NONE') return order.channel === 'mock' ? '模拟支付' : order.channel
  if (order.paidAt || order.status === 'PAID' || order.status === 'REFUNDED') return '未记录'
  if (order.status === 'CREATED' && (order.payOrderId || order.cancellationBlock === 'PAYMENT')) {
    return order.payState === 'WAITING' ? '等待付款' : '收款待核实'
  }
  return '未收款'
}
</script>

<script setup lang="ts">
defineProps<{ order: OrderView }>()
</script>

<template>
  <div class="order-status-summary">
    <el-tag size="small" :type="order.status === 'PAID' ? 'success' : order.status === 'CREATED' ? 'warning' : order.status === 'REFUNDED' ? 'danger' : 'info'">
      {{ orderStateLabel(order) }}
    </el-tag>
    <div v-if="order.status === 'SETTLED'" class="status-detail">
      <div>系统自动结清时间（北京）：{{ beijingTime(order.settledAt) }}</div>
      <div>人工发放的权益均已到期，结清时无占用，订单无支付或退款记录。</div>
    </div>
    <div v-else-if="order.status === 'PAYMENT_CLOSED'" class="status-detail">
      <div>核实关单时间（北京）：{{ beijingTime(order.paymentClosedAt) }}</div>
      <div>未收款，未发放或续期权益，本单不再阻挡注销。</div>
    </div>
    <div v-else-if="order.status === 'CANCELLED'" class="status-detail">
      本人取消于 {{ beijingTime(order.cancelledAt) }}（北京时间）
    </div>
    <div v-else-if="order.status === 'CREATED'" class="status-detail">
      <div v-if="order.payState === 'CLOSED'">请核对关单回执和资金、权益记录。核实前不释放此订单。</div>
      <div v-else-if="order.cancellationBlock === 'ENTITLEMENT'">已发放权益，会员不能自行取消。</div>
      <div v-else-if="order.cancellationBlock === 'PAYMENT'">有支付或退款记录，会员不能自行取消。</div>
      <div v-else-if="order.canCancel">会员本人可确认取消。</div>
    </div>
  </div>
</template>

<style scoped>
.order-status-summary {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 6px;
}
.status-detail {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
}
</style>
