<script setup lang="ts">
import type { OrderView } from '@/api/caiyi/member'

defineProps<{ request: OrderView['refundRequest'] }>()
</script>

<template>
  <div v-if="request" class="refund-request-card">
    <div class="refund-request-meta">
      <span>申请管理员 {{ request.operatorId }}</span>
      <span>审计记录 {{ request.operationId }}</span>
      <span>{{ request.requestedAt }}</span>
    </div>
    <div class="refund-request-reason">{{ request.reason }}</div>
  </div>
  <span v-else class="refund-request-empty">暂无申请记录</span>
</template>

<style scoped>
.refund-request-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  font-size: 13px;
  line-height: 1.5;
}
.refund-request-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.refund-request-reason {
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}
.refund-request-empty {
  color: var(--el-text-color-secondary);
}
</style>
