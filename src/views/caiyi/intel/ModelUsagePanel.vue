<script setup lang="ts">
import MetricTrack from '../MetricTrack.vue'
import { getModel, type ModelStatus } from '@/api/caiyi/intel'
import { beijingTime } from '../beijingTime'
import ModelTasks from './ModelTasks.vue'

defineProps<{ canReadTasks: boolean }>()
const tasks = ref<InstanceType<typeof ModelTasks>>()
const model = shallowRef<ModelStatus>()
const loading = ref(false)
const failed = ref(false)
const readAt = ref('')
const daily = computed(() => model.value?.dailyUsage.available ? model.value.dailyUsage : undefined)
const outstanding = computed(() => {
  const day = daily.value
  return day ? day.started - day.responses - day.transportFailures : 0
})
const paused = computed(() => {
  const day = daily.value
  return day && day.limit >= 0 && day.limit <= day.started
})
const budget = computed(() => {
  const day = daily.value
  if (!day) return '用量不可用'
  if (day.limit === -1) return '未设每日上限'
  if (day.limit === 0) return '新调用已暂停'
  if (day.started >= day.limit) return '已达当日上限'
  return `还可发起 ${count(day.limit - day.started)} 次`
})
const count = (n: number) => n.toLocaleString('zh-CN')

let latestRead = 0
async function refresh(withTasks = false) {
  const read = ++latestRead
  loading.value = true
  try {
    const snapshot = await getModel()
    if (read !== latestRead) return
    model.value = snapshot
    readAt.value = beijingTime(Date.now())
    failed.value = false
  } catch {
    if (read === latestRead) failed.value = true
  } finally {
    if (read === latestRead) loading.value = false
  }
  if (withTasks && read === latestRead) await tasks.value?.refresh()
}

onMounted(() => refresh())
</script>

<template>
  <section class="model-usage" aria-label="模型用量与任务" :aria-busy="loading">
    <header class="usage-header">
      <div class="usage-heading">
        <h3>全站模型用量</h3>
        <span v-if="readAt" class="usage-time">上次读取 {{ readAt }}（北京时间）</span>
      </div>
      <el-button :loading="loading" @click="refresh(true)">刷新状态</el-button>
    </header>
    <el-alert
      v-if="failed"
      type="error"
      :closable="false"
      class="mb-12px"
      :title="`刷新失败。${model ? '以下是上次读取的记录，当前可用次数和用量尚未确认。' : '暂时无法核对配置和用量，请重试。'}`"
    />
    <template v-if="model">
      <div class="identity">
        <div class="identity-main">
          <code class="model-ref">{{ model.modelRef }}</code>
          <el-tag size="small" :type="model.configured ? 'success' : 'danger'">
            {{ model.configured ? '配置可读取' : '配置未就绪，无法发起新调用' }}
          </el-tag>
          <span v-if="daily" class="identity-day">{{ daily.day }} · 北京时间</span>
        </div>
        <strong class="identity-budget" :class="{ warn: paused || !daily || failed }" role="status">
          {{ failed ? '历史记录' : budget }}
        </strong>
      </div>
      <el-alert
        v-if="!daily"
        type="warning"
        :closable="false"
        class="mt-10px"
        title="无法读取当日上限或用量，请检查调用上限配置与统计表。新调用可能被拦截。"
      />
      <template v-else>
        <dl class="usage-metrics">
          <div class="metric-card">
            <dt>外发次数</dt>
            <dd>
              {{ count(daily.started) }}<small v-if="daily.limit > 0"> / {{ count(daily.limit) }}</small>
            </dd>
            <MetricTrack :value="daily.started" :total="daily.limit" />
            <span>另复用 {{ count(daily.reused) }} 次，不占上限</span>
          </div>
          <div class="metric-card">
            <dt>收到响应</dt>
            <dd>{{ count(daily.responses) }}<small> 次</small></dd>
            <MetricTrack :value="daily.responses" :total="daily.started" />
            <span :class="{ warn: daily.httpErrors || daily.transportFailures }">
              非 200 响应 {{ daily.httpErrors }} 次 · 传输失败 {{ daily.transportFailures }} 次
            </span>
          </div>
          <div class="metric-card">
            <dt>用量回执（Token）</dt>
            <dd>{{ daily.tokens === null ? '未回报' : count(daily.tokens) }}</dd>
            <span>有用量回执 {{ count(daily.tokenReports) }} / 响应 {{ count(daily.responses) }} 次</span>
            <MetricTrack :value="daily.tokenReports" :total="daily.responses" />
          </div>
        </dl>
        <el-alert
          v-if="outstanding > 0"
          type="warning"
          :closable="false"
          class="mt-10px"
          :title="`${count(outstanding)} 次已发起、结果未确认。请先核对任务记录再决定是否重试。`"
        />
        <p class="usage-note">
          外发按发起日计数，失败也占次数。用量回执仅统计供应方明确返回的 Token，未回报部分保持未知，不按零计；费用按研究费用台账核对。
        </p>
      </template>
      <details class="usage-details">
        <summary>查看服务入口与调用限制</summary>
        <div class="details-body">
          <p><code>{{ model.endpoint }}</code></p>
          <p>在系统参数中查找“情报模型每日调用上限”。−1 表示不限，0 暂停新调用，正整数按北京时间每日生效。</p>
        </div>
      </details>
    </template>
  </section>
  <ModelTasks v-if="canReadTasks" ref="tasks" @recovery-submitted="refresh()" />
  <el-alert
    v-else
    type="info"
    :closable="false"
    title="当前账号可查看汇总，任务明细需要运营查询权限。"
  />
</template>

<style scoped>
.model-usage {
  margin: 0 0 20px;
  color: var(--caiyi-ink-secondary);
  font-variant-numeric: tabular-nums;
}

.usage-header {
  display: flex;
  margin-bottom: 12px;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  flex-wrap: wrap;
}

.usage-heading {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px 12px;
}

.usage-heading h3 {
  display: flex;
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--caiyi-ink);
  align-items: center;
  gap: 8px;
}

.usage-heading h3::before {
  display: inline-block;
  width: 3px;
  height: 15px;
  background: var(--el-color-primary);
  border-radius: 999px;
  content: '';
  flex-shrink: 0;
}

.usage-time {
  font-size: 12.5px;
  color: var(--caiyi-ink-muted);
}

.identity {
  display: flex;
  padding: 12px 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  flex-wrap: wrap;
  overflow-wrap: anywhere;
}

.identity-main {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 10px;
}

.model-ref {
  padding: 2px 8px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
  font-weight: 600;
  color: var(--caiyi-ink);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.identity-day {
  font-size: 12.5px;
  color: var(--caiyi-ink-muted);
}

.identity-budget {
  font-size: 14px;
  font-weight: 600;
  color: var(--caiyi-emerald);
}

.usage-metrics {
  display: grid;
  margin: 12px 0 0;
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
  gap: 12px;
}

.metric-card {
  min-width: 0;
  padding: 14px 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  font-variant-numeric: tabular-nums;
}

.metric-card dt {
  font-size: 12.5px;
  font-weight: 500;
  color: var(--caiyi-ink-muted);
}

.metric-card dd {
  margin: 6px 0 4px;
  font-size: 22px;
  font-weight: 700;
  color: var(--caiyi-ink);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.metric-card small {
  font-size: 13px;
  font-weight: 400;
  color: var(--caiyi-ink-muted);
}

.metric-card span {
  display: block;
  font-size: 12px;
  line-height: 1.5;
  color: var(--caiyi-ink-muted);
}

.usage-note {
  margin: 10px 0 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--caiyi-ink-muted);
  overflow-wrap: anywhere;
}

.usage-details {
  margin-top: 10px;
  overflow: hidden;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.usage-details summary {
  padding: 9px 14px;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-color-primary);
  cursor: pointer;
  user-select: none;
}

.usage-details summary:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.details-body {
  padding: 10px 14px 12px;
  background: var(--el-bg-color);
  border-top: 1px solid var(--el-border-color-lighter);
}

.details-body p {
  margin: 0;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--caiyi-ink-secondary);
  overflow-wrap: anywhere;
}

.details-body p + p {
  margin-top: 6px;
}

.details-body code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  color: var(--caiyi-ink);
}

.warn {
  color: var(--caiyi-amber);
}

.mt-10px {
  margin-top: 10px;
}

.mb-12px {
  margin-bottom: 12px;
}

@media (width <= 768px) {
  .identity,
  .metric-card {
    padding: 12px;
  }
}
</style>
