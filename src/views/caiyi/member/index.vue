<template>
  <ContentWrap>
    <el-tabs v-model="activeTab">
      <el-tab-pane label="套餐配置" name="package"><PackageManagement /></el-tab-pane>

      <el-tab-pane label="用户与权益" name="grant"><MemberSupportPanel /></el-tab-pane>

      <el-tab-pane label="订单" name="order">
        <el-form inline @submit.prevent="searchOrders">
          <el-form-item label="订单 ID">
            <el-input-number v-model="orderQuery.id" :min="1" :controls="false" placeholder="输入订单 ID" />
          </el-form-item>
          <el-form-item label="会员 ID">
            <el-input-number v-model="orderQuery.memberId" :min="1" :controls="false" placeholder="输入会员 ID" />
          </el-form-item>
          <el-form-item><el-button type="primary" native-type="submit">查询订单</el-button></el-form-item>
        </el-form>
        <el-table v-loading="orderLoading" :data="orders" :stripe="true">
          <el-table-column label="订单 ID" prop="id" width="95" />
          <el-table-column label="订单号" prop="orderNo" min-width="200" />
          <el-table-column label="会员ID" prop="memberId" width="110" />
          <el-table-column label="套餐" prop="packageName" min-width="140" />
          <el-table-column label="金额" prop="amount" width="100" /><el-table-column
            label="条款依据"
            min-width="180"
            ><template #default="{ row }">{{
              row.packageVersion && row.packageSnapshot
                ? `第${row.packageVersion}版：${row.packageSnapshot.durationDays}天 / ${row.packageSnapshot.quotaTotal}次`
                : '创建时完整条款未留存'
            }}</template></el-table-column
          >
          <el-table-column label="状态" prop="status" width="110" />
          <el-table-column label="渠道" prop="channel" width="100" />
          <el-table-column label="支付退款状态" prop="refundOrderStatus" width="130" />
          <el-table-column label="退款申请" min-width="230">
            <template #default="{ row }"><RefundRequestSummary :request="row.refundRequest" /></template>
          </el-table-column>
          <el-table-column label="创建时间" width="180">
            <template #default="{ row }">{{
              row.createdAt ? row.createdAt.slice(0, 16).replace('T', ' ') : '-'
            }}</template>
          </el-table-column>
          <el-table-column label="操作" width="140">
            <template #default="{ row }">
              <el-button v-if="canRequestRefund(row)" v-hasPermi="['caiyi:member:refund']" link type="danger"
                :disabled="refundSubmitting" @click="requestRefund(row)">申请全额退款</el-button>
            </template>
          </el-table-column>
        </el-table>
        <Pagination
          :total="orderTotal"
          v-model:page="orderQuery.pageNo"
          v-model:limit="orderQuery.pageSize"
          @pagination="getOrders"
        />
      </el-tab-pane>
    </el-tabs>
  </ContentWrap>
</template>

<script setup lang="ts">
import * as MemberApi from '@/api/caiyi/member'
import { ElMessageBox } from 'element-plus'
import MemberSupportPanel from './MemberSupportPanel.vue'
import PackageManagement from './PackageManagement.vue'
import RefundRequestSummary from './RefundRequestSummary.vue'

defineOptions({ name: 'CaiyiMember' })
const activeTab = ref('package')

const orders = shallowRef<MemberApi.OrderView[]>([])
const orderTotal = ref(0)
const orderQuery = reactive<{ pageNo: number; pageSize: number; id?: number; memberId?: number }>({
  pageNo: 1,
  pageSize: 10
})
const orderLoading = ref(false)
const refundSubmitting = ref(false)
const message = useMessage()
const canRequestRefund = (order: { id: number; status: string; payOrderId?: number; entitlementId?: number; payRefundId?: number }) =>
  Number.isSafeInteger(order.id) && order.status === 'PAID' && !!order.payOrderId &&
  !!order.entitlementId && !order.payRefundId

async function requestRefund(order: { id: number; orderNo: string; amount: string; currency?: string }) {
  if (refundSubmitting.value) return
  refundSubmitting.value = true
  try {
    let reason: string
    try {
      const result = await ElMessageBox.prompt(
        `订单 ${order.orderNo} · 原金额 ${order.amount} ${order.currency ?? ''}`,
        '申请全额退款',
        {
          confirmButtonText: '提交退款申请',
          cancelButtonText: '取消',
          inputPlaceholder: '填写退款理由',
          inputValidator: (value) => {
            const text = value?.trim() ?? ''
            return (text.length > 0 && text.length <= 128) || '请输入 1–128 个字符的退款理由'
          }
        }
      )
      if (typeof result !== 'object' || result === null || typeof result.value !== 'string') return
      reason = result.value.trim()
    } catch {
      return
    }
    await MemberApi.refundOrder({ orderId: order.id, reason })
    message.success('退款申请已提交，请查看支付退款状态')
    await getOrders()
  } finally {
    refundSubmitting.value = false
  }
}
const getOrders = async () => {
  orderLoading.value = true
  try {
    const data = await MemberApi.getOrderPage(orderQuery)
    orders.value = data.list
    orderTotal.value = data.total
  } finally {
    orderLoading.value = false
  }
}
const searchOrders = () => {
  orderQuery.pageNo = 1
  return getOrders()
}

watch(activeTab, (tab) => {
  if (tab === 'order') void getOrders()
})
onMounted(async () => {
  await getOrders()
})
</script>
