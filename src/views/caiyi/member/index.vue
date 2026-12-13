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
          <el-form-item label="订单状态">
            <el-select v-model="orderQuery.status" clearable placeholder="全部状态" class="!w-140px">
              <el-option v-for="(label, status) in orderStatusLabels" :key="status" :label="label" :value="status" />
            </el-select>
          </el-form-item>
          <el-form-item><el-button type="primary" native-type="submit">查询订单</el-button></el-form-item>
        </el-form>
        <el-table v-loading="orderLoading" :data="orders" :stripe="true">
          <el-table-column label="订单 ID" prop="id" width="95" />
          <el-table-column label="订单号" prop="orderNo" min-width="200" />
          <el-table-column label="会员ID" prop="memberId" width="110" />
          <el-table-column label="套餐" prop="packageName" min-width="140" />
          <el-table-column label="原订单金额" prop="amount" width="110" /><el-table-column
            label="条款依据"
            min-width="180"
            ><template #default="{ row }">{{
              row.packageVersion && row.packageSnapshot
                ? `第${row.packageVersion}版：${row.packageSnapshot.durationDays}天 / ${row.packageSnapshot.quotaTotal}次`
                : '创建时完整条款未留存'
            }}</template></el-table-column
          >
          <el-table-column label="订单状态" min-width="245">
            <template #default="{ row }"><OrderStatusSummary :order="row" /></template>
          </el-table-column>
          <el-table-column label="收款渠道" width="110">
            <template #default="{ row }">{{ collectionChannel(row) }}</template>
          </el-table-column>
          <el-table-column label="退款状态" width="115">
            <template #default="{ row }">{{ refundStatusText(row.refundOrderStatus) }}</template>
          </el-table-column>
          <el-table-column label="退款申请" min-width="230">
            <template #default="{ row }"><RefundRequestSummary :request="row.refundRequest" /></template>
          </el-table-column>
          <el-table-column label="创建时间（北京时间）" width="188">
            <template #default="{ row }">{{
              beijingTime(row.createdAt)
            }}</template>
          </el-table-column>
          <el-table-column label="操作" fixed="right" width="130">
            <template #default="{ row }">
              <el-button v-if="canPreviewRefund(row)" v-hasPermi="['caiyi:member:refund']"
                link type="primary" @click="refundDialog?.open(row.id)">核对整组退款</el-button>
              <span v-else-if="row.status === 'SETTLED' || row.status === 'PAYMENT_CLOSED'">未支付，无需退款</span>
              <span v-else>—</span>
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
  <RefundGroupDialog ref="refundDialog" @changed="getOrders" />
</template>

<script setup lang="ts">
import * as MemberApi from '@/api/caiyi/member'
import RefundGroupDialog, { canPreviewRefund, refundStatusText } from './RefundGroupDialog.vue'
import OrderStatusSummary, { collectionChannel, orderStatusLabels } from './OrderStatusSummary.vue'
import { beijingTime } from '../beijingTime'
import MemberSupportPanel from './MemberSupportPanel.vue'
import PackageManagement from './PackageManagement.vue'
import RefundRequestSummary from './RefundRequestSummary.vue'

defineOptions({ name: 'CaiyiMember' })
const activeTab = ref('package')

const orders = shallowRef<MemberApi.OrderView[]>([])
const orderTotal = ref(0)
const orderQuery = reactive<MemberApi.OrderPageQuery>({
  pageNo: 1,
  pageSize: 10
})
const orderLoading = ref(false)
const refundDialog = ref<InstanceType<typeof RefundGroupDialog>>()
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
