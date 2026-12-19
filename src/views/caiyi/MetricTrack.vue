<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  total: number
  value: number | null | undefined
  pending?: number
  failed?: number
  tone?: 'emerald' | 'cobalt'
}>()

// 只有状态互斥、合计与分母一致时才展示分段，避免把重试等重叠指标重复计入。
const parts = computed(() => {
  const { value, total, pending, failed, tone = 'cobalt' } = props
  if (!Number.isFinite(total) || total <= 0 || value == null) return []
  if (pending == null && failed == null) {
    return Number.isFinite(value) && value >= 0 && value <= total
      ? [{ count: value, color: tone }]
      : []
  }
  if (
    pending == null ||
    failed == null ||
    Math.min(value, pending, failed) < 0 ||
    value + pending + failed !== total
  )
    return []
  return [
    { count: value, color: 'emerald' },
    { count: pending, color: 'amber' },
    { count: failed, color: 'accent' }
  ].filter((part) => part.count > 0)
})
</script>

<template>
  <i v-if="parts.length" class="metric-track" aria-hidden="true">
    <i
      v-for="part in parts"
      :key="part.color"
      :style="{
        width: (part.count / total) * 100 + '%',
        backgroundColor: 'var(--caiyi-' + part.color + ')'
      }"
    ></i>
  </i>
</template>

<style scoped>
.metric-track {
  display: flex;
  width: 100%;
  height: 5px;
  margin: 7px 0;
  overflow: hidden;
  background: var(--el-border-color-lighter);
  border-radius: 4px;
}
.metric-track > i + i {
  box-shadow: inset 2px 0 var(--el-bg-color);
}
</style>
