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
  <div v-loading="loading">
    <el-empty
      v-if="detail && !detail.history.length"
      description="尚无支持调整记录；既有发放人和时间保留在原权益中"
    />
    <div v-for="entry in detail?.history ?? []" :key="entry.revision" class="mb-16px history-entry">
      <h4>{{ operation[entry.operation] ?? entry.operation }} · 修订 {{ entry.revision }}</h4>
      <p>操作人 {{ entry.actorId }} · {{ time(entry.createdAt) }}（北京时间）</p>
      <p>{{ entry.reason }}</p>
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
        <el-table-column label="已用/总额" width="100"
          ><template #default="{ row }"
            >{{ row.quota_used }}/{{ row.quota_total }}</template
          ></el-table-column
        >
        <el-table-column prop="status" label="支持状态" width="110" />
        <el-table-column label="开始 / 到期" min-width="180"
          ><template #default="{ row }"
            >{{ time(row.granted_at) }} / {{ time(row.expire_at) }}</template
          ></el-table-column
        >
      </el-table>
    </div>
  </div>
</template>

<style scoped>
.history-entry { min-width: 0; overflow-wrap: anywhere; }
</style>
