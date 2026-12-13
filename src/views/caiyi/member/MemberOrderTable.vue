<script setup lang="ts">
import * as MemberApi from '@/api/caiyi/member'
import { beijingTime } from '../beijingTime'
import OrderStatusSummary, { collectionChannel, orderStateLabel } from './OrderStatusSummary.vue'
import RefundGroupDialog, { canPreviewRefund, refundStatusText } from './RefundGroupDialog.vue'
import RefundRequestSummary from './RefundRequestSummary.vue'

const props = defineProps<{ filters: MemberApi.OrderFilters; refreshMember?: boolean }>()
const emit = defineEmits<{ changed: [] }>()
const pageNo = ref(1)
const pageSize = ref(10)
const rows = shallowRef<MemberApi.OrderView[]>([])
const total = ref(0)
const loading = ref(false)
const failed = ref(false)
const detail = shallowRef<MemberApi.OrderView>()
const refund = ref<InstanceType<typeof RefundGroupDialog>>()
let sequence = 0

async function load() {
  const request = ++sequence
  loading.value = true
  failed.value = false
  detail.value = undefined
  rows.value = []
  try {
    const params = { ...props.filters, pageNo: pageNo.value, pageSize: pageSize.value }
    const result = await MemberApi.getOrderPage(params)
    if (request !== sequence) return
    rows.value = result.list
    total.value = result.total
  } catch {
    if (request === sequence) {
      failed.value = true
      total.value = 0
    }
  } finally {
    if (request === sequence) loading.value = false
  }
}

watch(() => props.filters, () => {
  pageNo.value = 1
  total.value = 0
  void load()
}, { immediate: true })

function updated() {
  // 会员详情会连同权益重新读取，独立订单页只刷新本页。
  if (props.refreshMember) emit('changed')
  else void load()
}

function entitlement(order: MemberApi.OrderView) {
  if (order.entitlementId) return '权益 #' + order.entitlementId
  if (order.status === 'SETTLED') return '人工权益已结清'
  if (order.cancellationBlock === 'ENTITLEMENT') return '已关联权益'
  if (order.operation === 'RENEW') return '未生效续期'
  if (order.status === 'PAYMENT_CLOSED' || order.status === 'CANCELLED') return '未发放权益'
  return '无支付开通记录'
}
</script>

<template>
  <el-table v-loading="loading" :data="rows" stripe row-key="id" class="member-orders">
    <el-table-column label="订单 / 会员" min-width="171">
      <template #default="{ row }">
        <strong>#{{ row.id }}</strong> · 会员 {{ row.memberId }}
        <small>{{ beijingTime(row.createdAt) }}</small>
      </template>
    </el-table-column>
    <el-table-column label="下单套餐" min-width="148">
      <template #default="{ row }">
        {{ row.packageName }}
        <small>{{ row.operation === 'RENEW' ? '续期' : '新购' }} · 第 {{ row.packageVersion }} 版</small>
      </template>
    </el-table-column>
    <el-table-column label="原订单金额" min-width="103" align="right">
      <template #default="{ row }">
        {{ row.amount }}<small>{{ row.currency }}</small>
      </template>
    </el-table-column>
    <el-table-column label="订单状态" min-width="135">
      <template #default="{ row }">
        <strong>{{ orderStateLabel(row) }}</strong>
        <small v-if="row.paymentClosedAt || row.settledAt || row.cancelledAt">
          {{ beijingTime(row.paymentClosedAt || row.settledAt || row.cancelledAt) }}
        </small>
      </template>
    </el-table-column>
    <el-table-column label="收款渠道" min-width="134">
      <template #default="{ row }">
        {{ collectionChannel(row) }}
        <small>{{ row.payOrderId ? '站内支付单 #' + row.payOrderId : '未关联支付单' }}</small>
      </template>
    </el-table-column>
    <el-table-column label="权益 / 退款" min-width="138">
      <template #default="{ row }">
        {{ entitlement(row) }}
        <small v-if="row.payRefundId || row.refundOrderStatus">退款 · {{ refundStatusText(row.refundOrderStatus) }}</small>
        <small v-else-if="['SETTLED', 'PAYMENT_CLOSED', 'CANCELLED'].includes(row.status)">未支付，无需退款</small>
        <small v-else>无退款申请</small>
      </template>
    </el-table-column>
    <el-table-column label="操作" width="120">
      <template #default="{ row }">
        <el-button link type="primary" :aria-label="'查看订单 ' + row.id + ' 详情'" @click="detail = row">查看详情</el-button>
        <div v-if="canPreviewRefund(row)">
          <el-button v-hasPermi="['caiyi:member:refund']" link type="primary"
            @click="refund?.open(row.id)">核对整组退款</el-button>
        </div>
      </template>
    </el-table-column>
    <template #empty>
      <span v-if="failed" role="alert">订单读取失败。<el-button link type="primary" @click="load">重试</el-button></span>
      <span v-else>{{ loading ? '正在读取订单' : '没有符合条件的订单' }}</span>
    </template>
  </el-table>
  <small class="order-zone">时间均为北京时间</small>
  <Pagination :total="total" v-model:page="pageNo" v-model:limit="pageSize" @pagination="load" />
  <el-dialog :model-value="!!detail" width="min(740px, 94vw)" :title="'订单详情 #' + detail?.id"
    append-to-body destroy-on-close @update:model-value="detail = undefined">
    <el-descriptions v-if="detail" :column="1" border label-width="140" class="order-facts">
      <el-descriptions-item label="订单号">{{ detail.orderNo }} · 会员 {{ detail.memberId }}</el-descriptions-item>
      <el-descriptions-item label="下单时间（北京）">{{ beijingTime(detail.createdAt) }}</el-descriptions-item>
      <el-descriptions-item label="下单条款">
        {{ detail.packageName }} · 第 {{ detail.packageVersion }} 版
        <template v-if="detail.packageSnapshot">
          · {{ detail.packageSnapshot.durationDays }} 天 / {{ detail.packageSnapshot.quotaTotal }} 次
        </template>
        · {{ detail.amount }} {{ detail.currency }}
      </el-descriptions-item>
      <el-descriptions-item label="订单状态"><OrderStatusSummary :order="detail" /></el-descriptions-item>
      <el-descriptions-item label="关联权益">{{ entitlement(detail) }}</el-descriptions-item>
      <el-descriptions-item label="站内支付单">
        {{ detail.payOrderId ? '#' + detail.payOrderId : '尚未关联' }}
        <span v-if="detail.payOrderNo"> · {{ detail.payOrderNo }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="收款渠道">
        {{ collectionChannel(detail) }}
        <span v-if="detail.paidAt"> · 支付于 {{ beijingTime(detail.paidAt) }}（北京）</span>
      </el-descriptions-item>
      <el-descriptions-item label="渠道交易号">{{ detail.channelOrderNo || '—' }}</el-descriptions-item>
      <el-descriptions-item label="退款状态">
        {{ refundStatusText(detail.refundOrderStatus) }}
        <span v-if="detail.payRefundId"> · 退款单 #{{ detail.payRefundId }}</span>
      </el-descriptions-item>
      <el-descriptions-item label="退款申请"><RefundRequestSummary :request="detail.refundRequest" /></el-descriptions-item>
      <el-descriptions-item label="订单备注">{{ detail.note || '—' }}</el-descriptions-item>
    </el-descriptions>
  </el-dialog>
  <RefundGroupDialog ref="refund" @changed="updated" />
</template>

<style scoped>
.member-orders, .order-facts {
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.member-orders small, .order-zone {
  display: block;
  color: var(--el-text-color-regular);
  font-size: 13px;
  line-height: 1.6;
}
.order-zone { margin-top: 8px; }
</style>
