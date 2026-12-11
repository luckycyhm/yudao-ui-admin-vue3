<script setup lang="ts">
defineProps<{
  request?: { operationId: number; operatorId: number; reason: string; requestedAt: string } | null
}>()
</script>

<template>
  <div v-if="request">
    <div>申请管理员 {{ request.operatorId }} · 审计记录 {{ request.operationId }}</div>
    <div>{{ request.requestedAt }}</div>
    <div>{{ request.reason }}</div>
  </div>
  <span v-else>暂无申请记录</span>
</template>
