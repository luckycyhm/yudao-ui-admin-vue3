<script setup lang="ts">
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
  <section aria-label="模型用量与费用" :aria-busy="loading">
    <header>
      <h3>全站模型用量</h3>
      <span v-if="readAt">上次读取 {{ readAt }}（北京时间）</span>
      <el-button :loading="loading" @click="refresh(true)">刷新状态</el-button>
    </header>
    <p v-if="failed" class="warn" role="alert">
      刷新失败。{{ model ? '以下是上次读取的记录，当前可用次数和费用尚未确认。' : '暂时无法核对配置和用量，请重试。' }}
    </p>
    <template v-if="model">
      <div class="identity">
        <b>{{ model.modelRef }}</b>
        <span :class="{ warn: !model.configured }">{{ model.configured ? '配置可读取' : '配置未就绪，无法发起新调用' }}</span>
        <span v-if="daily">{{ daily.day }} · 北京时间</span>
        <strong :class="{ warn: paused || !daily || failed }" role="status">
          {{ failed ? '历史记录' : budget }}
        </strong>
      </div>
      <p v-if="!daily" role="alert" class="warn">无法读取当日上限或用量，请检查调用上限配置与统计表。新调用可能被拦截。</p>
      <template v-else>
        <dl>
          <div>
            <dt>外发次数</dt>
            <dd>{{ count(daily.started) }}<small v-if="daily.limit > 0"> / {{ count(daily.limit) }}</small></dd>
            <span>另复用 {{ count(daily.reused) }} 次，不占上限</span>
          </div>
          <div>
            <dt>收到响应</dt>
            <dd>{{ count(daily.responses) }}<small> 次</small></dd>
            <span :class="{ warn: daily.httpErrors || daily.transportFailures }">非 200 响应 {{ daily.httpErrors }} 次 · 传输失败 {{ daily.transportFailures }} 次</span>
          </div>
          <div>
            <dt>用量回执（Token）</dt>
            <dd>{{ daily.tokens === null ? '未回报' : count(daily.tokens) }}</dd>
            <span>有用量回执 {{ count(daily.tokenReports) }} 次</span>
          </div>
          <div>
            <dt>回报费用合计</dt>
            <dd>{{ daily.reportedCost ?? '未回报' }}</dd>
            <span>有费用回执 {{ count(daily.costReports) }} 次<span v-if="daily.costReports < daily.started"> · 部分费用未知</span></span>
          </div>
        </dl>
        <p v-if="outstanding > 0" class="warn">{{ count(outstanding) }} 次已占用，仍在执行或未确认结果。请先核对任务记录再决定是否重试。</p>
        <p>外发按发起日计数，失败也占次数。费用仅汇总已回报的原值，未回报部分金额未知，不含订阅费。请以账单为准。</p>
      </template>
      <details>
        <summary>查看服务入口与调用限制</summary>
        <p>{{ model.endpoint }}</p>
        <p>在系统参数中查找“情报模型每日调用上限”。−1 表示不限，0 暂停新调用，正整数按北京时间每日生效。</p>
      </details>
    </template>
  </section>
  <ModelTasks v-if="canReadTasks" ref="tasks" @recovery-submitted="refresh()" />
  <p v-else>当前账号可查看汇总，任务明细需要运营查询权限。</p>
</template>

<style scoped>
section { color: var(--el-text-color-primary); margin: 2px 0 20px; }
header, .identity { display: flex; align-items: center; gap: 10px 18px; flex-wrap: wrap; }
header { margin-bottom: 14px; }
h3 { font-size: 18px; margin: 0; }
header .el-button, .identity strong { margin-left: auto; }
header span, section p, dl span, details { font-size: 13px; color: var(--el-text-color-regular); }
.identity { padding: 12px 16px; background: var(--el-fill-color-light); overflow-wrap: anywhere; }
dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(215px, 100%), 1fr)); margin: 0; border: 1px solid var(--el-border-color-light); }
dl div { min-width: 0; padding: 14px 16px; }
dt { font-weight: 500; }
dd { margin: 8px 0 6px; font-size: 23px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
small { font-size: 14px; font-weight: 400; }
p { line-height: 1.6; overflow-wrap: anywhere; }
.warn { color: #a53617; }
summary { width: fit-content; cursor: pointer; color: var(--el-color-primary-dark-2); }
</style>
