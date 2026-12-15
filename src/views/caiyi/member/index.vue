<template>
  <ContentWrap class="caiyi-member-page">
    <header class="page-header">
      <div class="page-title-area">
        <h2 class="page-title">会员、套餐与订单</h2>
        <span class="page-subtitle">套餐版本发布、会员软件权益支持、订单查询与整组退款核对</span>
      </div>
    </header>

    <el-tabs v-model="activeTab" class="workspace-tabs">
      <el-tab-pane label="套餐配置" name="package"><PackageManagement /></el-tab-pane>

      <el-tab-pane label="用户与权益" name="grant"><MemberSupportPanel /></el-tab-pane>

      <el-tab-pane label="订单" name="order">
        <div class="filter-toolbar">
          <el-form inline class="query-form" @submit.prevent="searchOrders">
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
            <el-form-item>
              <el-button type="primary" native-type="submit">查询订单</el-button>
            </el-form-item>
          </el-form>
        </div>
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

<style scoped>
.caiyi-member-page {
  font-variant-numeric: tabular-nums;
}
.page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 12px;
}
.page-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
}
.page-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.page-subtitle {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.workspace-tabs :deep(.el-tabs__header) {
  margin-bottom: 14px;
}
.filter-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  padding: 10px 14px;
  margin-bottom: 12px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}
.query-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}
.query-form :deep(.el-form-item) {
  margin-right: 0;
  margin-bottom: 0;
}
</style>
