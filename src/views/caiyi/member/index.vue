<template>
  <ContentWrap class="caiyi-member-page">
    <header class="page-header">
      <div class="page-title-area">
        <h2 class="page-title">会员、套餐与订单</h2>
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
  margin-bottom: 14px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}

.page-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}

.workspace-tabs :deep(.el-tabs__header) {
  margin-bottom: 14px;
}

.filter-toolbar {
  display: flex;
  padding: 12px 16px;
  margin-bottom: 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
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
