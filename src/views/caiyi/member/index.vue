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
        <MemberOrderTable v-if="applied" :filters="applied" />
      </el-tab-pane>
    </el-tabs>
  </ContentWrap>
</template>

<script setup lang="ts">
import type { OrderFilters } from '@/api/caiyi/member'
import { orderStatusLabels } from './OrderStatusSummary.vue'
import MemberOrderTable from './MemberOrderTable.vue'
import MemberSupportPanel from './MemberSupportPanel.vue'
import PackageManagement from './PackageManagement.vue'

defineOptions({ name: 'CaiyiMember' })
const activeTab = ref('package')

const orderQuery = reactive<OrderFilters>({})
const applied = shallowRef<OrderFilters>()
function searchOrders() {
  applied.value = { ...orderQuery }
}

watch(activeTab, (tab) => {
  if (tab === 'order') searchOrders()
})
</script>
