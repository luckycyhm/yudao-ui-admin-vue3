<script setup lang="ts">
import * as MemberApi from '@/api/caiyi/member'
import { useAppStore } from '@/store/modules/app'
import { beijingTime } from '../beijingTime'
import OrderStatusSummary, { collectionChannel, orderStateLabel } from './OrderStatusSummary.vue'
import RefundGroupDialog, { canPreviewRefund, refundStatusText } from './RefundGroupDialog.vue'
import RefundRequestSummary from './RefundRequestSummary.vue'

const appStore = useAppStore()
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
  <el-table v-loading="loading" :data="rows" border stripe row-key="id" class="member-orders">
    <el-table-column label="订单 / 会员" min-width="176">
      <template #default="{ row }">
        <div class="cell-primary"><strong>#{{ row.id }}</strong> · 会员 {{ row.memberId }}</div>
        <small>{{ beijingTime(row.createdAt) }}</small>
      </template>
    </el-table-column>
    <el-table-column label="下单套餐" min-width="156">
      <template #default="{ row }">
        <div class="cell-primary">{{ row.packageName }}</div>
        <small>{{ row.operation === 'RENEW' ? '续期' : '新购' }} · 第 {{ row.packageVersion }} 版</small>
      </template>
    </el-table-column>
    <el-table-column label="原订单金额" min-width="112" align="right">
      <template #default="{ row }">
        <div class="cell-amount">{{ row.amount }}</div>
        <small>{{ row.currency }}</small>
      </template>
    </el-table-column>
    <!-- @vue-generic {MemberApi.OrderView} -->
    <el-table-column label="订单状态" min-width="148">
      <template #default="{ row }">
        <el-tag
          size="small"
          :type="row.status === 'PAID' ? 'success' : row.status === 'CREATED' ? 'warning' : row.status === 'REFUNDED' ? 'danger' : 'info'"
        >
          {{ orderStateLabel(row) }}
        </el-tag>
        <small v-if="row.paymentClosedAt || row.settledAt || row.cancelledAt">
          {{ beijingTime(row.paymentClosedAt || row.settledAt || row.cancelledAt) }}
        </small>
      </template>
    </el-table-column>
    <!-- @vue-generic {MemberApi.OrderView} -->
    <el-table-column label="收款渠道" min-width="142">
      <template #default="{ row }">
        <div class="cell-primary">{{ collectionChannel(row) }}</div>
        <small>{{ row.payOrderId ? '站内支付单 #' + row.payOrderId : '未关联支付单' }}</small>
      </template>
    </el-table-column>
    <!-- @vue-generic {MemberApi.OrderView} -->
    <el-table-column label="权益 / 退款" min-width="150">
      <template #default="{ row }">
        <div class="cell-primary">{{ entitlement(row) }}</div>
        <small v-if="row.payRefundId || row.refundOrderStatus">退款 · {{ refundStatusText(row.refundOrderStatus) }}</small>
        <small v-else-if="['SETTLED', 'PAYMENT_CLOSED', 'CANCELLED'].includes(row.status)">未支付，无需退款</small>
        <small v-else>无退款申请</small>
      </template>
    </el-table-column>
    <!-- @vue-generic {MemberApi.OrderView} -->
    <el-table-column label="操作" width="132" :fixed="appStore.getMobile ? false : 'right'">
      <template #default="{ row }">
        <div class="row-actions">
          <el-button link type="primary" :aria-label="'查看订单 ' + row.id + ' 详情'" @click="detail = row">查看详情</el-button>
          <el-button
            v-if="canPreviewRefund(row)"
            v-hasPermi="['caiyi:member:refund']"
            link
            type="primary"
            @click="refund?.open(row.id)"
          >
            核对整组退款
          </el-button>
        </div>
      </template>
    </el-table-column>
    <template #empty>
      <div class="table-empty-box">
        <span v-if="failed" role="alert">订单读取失败。<el-button link type="primary" @click="load">重试</el-button></span>
        <span v-else>{{ loading ? '正在读取订单' : '没有符合条件的订单' }}</span>
      </div>
    </template>
  </el-table>
  <div class="table-footer-bar">
    <small class="order-zone">时间均为北京时间 · 共 {{ total }} 笔订单</small>
    <Pagination :total="total" v-model:page="pageNo" v-model:limit="pageSize" @pagination="load" />
  </div>
  <el-dialog
:model-value="!!detail" width="min(740px, 94vw)" :title="'订单详情 #' + detail?.id"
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
.cell-primary {
  color: var(--el-text-color-primary);
  line-height: 1.45;
}
.cell-amount {
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.member-orders small {
  display: block;
  margin-top: 2px;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.45;
}
.row-actions {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}
.row-actions .el-button {
  margin-left: 0;
}
.table-empty-box {
  padding: 16px 8px;
  color: var(--el-text-color-secondary);
}
.table-footer-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-top: 10px;
}
.order-zone {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}
</style>
