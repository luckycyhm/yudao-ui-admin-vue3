<script lang="ts">
import type { OrderStatus, OrderView } from '@/api/caiyi/member'
import { beijingTime } from '../beijingTime'

export const orderStatusLabels: Record<OrderStatus, string> = {
  CREATED: '待支付',
  PAID: '已支付',
  REFUNDED: '已退款',
  CANCELLED: '已取消',
  SETTLED: '已结清'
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
</script>

<script setup lang="ts">
defineProps<{ order: OrderView }>()
</script>

<template>
  <div>{{ statusText(order.status) }}</div>
  <template v-if="order.status === 'SETTLED'">
    <div>系统自动结清时间（北京）</div>
    <div>{{ beijingTime(order.settledAt) }}</div>
    <div>人工发放的权益均已到期，结清时无占用，订单无支付或退款记录。</div>
  </template>
  <div v-else-if="order.status === 'CANCELLED'">
    本人取消于 {{ beijingTime(order.cancelledAt) }}（北京时间）
  </div>
  <template v-else-if="order.status === 'CREATED'">
    <div v-if="order.cancellationBlock === 'ENTITLEMENT'">已发放权益，会员不能自行取消。</div>
    <div v-else-if="order.cancellationBlock === 'PAYMENT'">有支付或退款记录，会员不能自行取消。</div>
    <div v-else-if="order.canCancel">会员本人可确认取消。</div>
  </template>
</template>
