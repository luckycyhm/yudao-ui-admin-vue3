<script setup lang="ts">
import * as MemberApi from '@/api/caiyi/member'
const props = defineProps<{ id: number }>()
const detail = ref<any>()
const loading = ref(false)
const load = async () => {
  loading.value = true
  try {
    detail.value = await MemberApi.getEntitlementDetail(props.id)
  } finally {
    loading.value = false
  }
}
watch(() => props.id, load, { immediate: true })
const time = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '长期'
const operation: Record<string, string> = {
  GRANT: '发放',
  ADJUST: '支持调整',
  OBSERVE: '首次调整前的既有状态'
}
</script>
<template>
  <div v-loading="loading" class="entitlement-history">
    <el-empty
      v-if="detail && !detail.history.length"
      description="尚无支持调整记录；既有发放人和时间保留在原权益中"
    />
    <section v-for="entry in detail?.history ?? []" :key="entry.revision" class="history-entry">
      <div class="history-entry-head">
        <div class="history-entry-title">
          <h4>{{ operation[entry.operation] ?? entry.operation }}</h4>
          <el-tag size="small" effect="plain">修订 {{ entry.revision }}</el-tag>
        </div>
        <span class="history-entry-meta">操作人 {{ entry.actorId }} · {{ time(entry.createdAt) }}（北京时间）</span>
      </div>
      <p v-if="entry.reason" class="history-entry-reason">{{ entry.reason }}</p>
      <el-table
        :data="[
          ...(entry.beforeSnapshot ? [{ side: '操作前', ...entry.beforeSnapshot }] : []),
          { side: '保存结果', ...entry.snapshot }
        ]"
        size="small"
        border
      >
        <el-table-column prop="side" label="片段" width="90" />
        <el-table-column prop="member_id" label="会员" width="85" />
        <el-table-column prop="package_id" label="套餐" width="70" />
        <el-table-column prop="order_id" label="软件订单" width="90" />
        <el-table-column label="已用/总额" width="100">
          <template #default="{ row }">{{ row.quota_used }}/{{ row.quota_total }}</template>
        </el-table-column>
        <el-table-column prop="status" label="支持状态" width="110" />
        <el-table-column label="开始 / 到期" min-width="180">
          <template #default="{ row }">{{ time(row.granted_at) }} / {{ time(row.expire_at) }}</template>
        </el-table-column>
      </el-table>
    </section>
  </div>
</template>

<style scoped>
.entitlement-history {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-variant-numeric: tabular-nums;
}

.history-entry {
  min-width: 0;
  padding: 14px 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
  overflow-wrap: anywhere;
}

.history-entry-head {
  display: flex;
  margin-bottom: 8px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
}

.history-entry-title {
  display: flex;
  align-items: center;
  gap: 8px;
}

.history-entry-title h4 {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.history-entry-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.history-entry-reason {
  margin: 0 0 10px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
}
</style>
