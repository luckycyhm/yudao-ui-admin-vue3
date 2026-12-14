<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { beijingTime as time } from '../beijingTime'
import { contextReason, contextReasonGuidance, contextReasonGuidanceIn, contextReasonLabel, formatContextReasons } from './contextReasons'
import SaleCoverage from './SaleCoverage.vue'
import NewsRefresh from './NewsRefresh.vue'

const message = useMessage()
const sources = [
  { key: 'baseinfo', label: '比赛与场地资料（500）' },
  { key: 'source_weather', label: '比赛页天气（500）' },
  { key: 'recent_record', label: '主客近期战绩' },
  { key: 'jz_data', label: '历史交锋' },
  { key: 'leaguerank', label: '赛前积分' },
  { key: 'news_article', label: '已授权新闻' },
  { key: 'lineup', label: '阵容与伤停（500）' },
  { key: 'lineupnew', label: '确认与参考阵容（500新版）' },
  { key: 'timeline', label: '比分、事件与统计（500）' },
  { key: 'ai_news', label: '观点与推荐' },
  { key: 'football_data', label: '外部比赛与裁判资料' },
  { key: 'weather', label: '球场天气预报' },
  { key: 'venue_article', label: '已关联的球场官网报道' },
  { key: 'fotmob', label: 'FotMob 伤停、近况与统计' },
  { key: 'saikutiyu_technique', label: '赛酷技术统计' },
  { key: 'venue_elevation', label: '球场地形海拔' }
]
const sourceLabel = (key: string) => sources.find(s => s.key === key)?.label || key
const sourceRows = (items: any[]) => items.flatMap(source => Array.isArray(source.results) ? source.results.map(result => ({ ...result, endpoint: source.endpoint })) : [source])
const states: Record<string, string> = {
  WAITING: '等待窗口', OPEN: '窗口内', CLOSED: '窗口已结束', MISSED: '窗口已结束', COMPLETED: '采集完成',
  FAILED: '未全部取得', PAUSED: '已暂停', QUEUED: '等待执行', RUNNING: '采集中', PUBLISHED: '已保存',
  SUPERSEDED: '已失效', RETIRED: '已结束', DISABLED: '已停用'
}
const decisions: Record<string, string> = {
  BLOCKED: '受阻', DEPENDENCY: '等待同场产出', TRACKING: '沿用任务', WAITING: '等待后续',
  PUBLISHED: '已发布', FAILED: '未取得', NEWS_APPROVAL_REQUIRED: '需要先授权报道',
  SYSTEM: '系统计划', REMEDIATION: '人工补救', MANUAL: '手工计划',
  UNSCHEDULED: '等待重新派发', MISSING_PUBLICATION: '尚无有效发布', OCCUPANT_FINISHED: '同场任务已结束'
}
const stateLabel = (key: string) => states[key] || key
const decisionLabel = (key: string) => decisions[key] || stateLabel(key)
const detailLabel = (key: string) => contextReason(key)?.label || decisionLabel(key)
const detailGuidance = (key: string) => contextReasonGuidance(key)
const sourceResultLabel = (source: IntelApi.ContextPlanSource) => source.ok
  ? '已保存'
  : source.reason ? contextReasonLabel(source.reason, stateLabel(source.reason)) : stateLabel(source.state || '') || '未取得'
const sourceResultGuide = (source: IntelApi.ContextPlanSource) =>
  contextReasonGuidance(source.reason || source.state)
const pretty = (value: unknown) => JSON.stringify(value, null, 2)
const emptyForm = (): IntelApi.ContextPlanSave => ({ id: '', revision: undefined, origin: 'MANUAL', fixtureId: '', name: '', sourceKeys: ['baseinfo', 'lineup', 'lineupnew', 'ai_news'], beforeKickoffMinutes: 1440, windowMinutes: 60, intervalMinutes: 30, enabled: true })
const form = reactive(emptyForm())
const query = shallowRef('')
const loading = shallowRef(false)
const saving = shallowRef(false)
const plans = shallowRef<IntelApi.ContextPlan[]>([])
const page = reactive({ pageNo: 1, pageSize: 20, total: 0 })
const currentFixture = ref('')
const planForm = ref<HTMLElement>()
const listError = ref(false)
let latest = 0
const load = async () => {
  const request = ++latest
  loading.value = true
  listError.value = false
  plans.value = []
  try {
    const data = await IntelApi.getContextPlans(currentFixture.value || undefined, page.pageNo, page.pageSize)
    if (request !== latest) return
    page.total = data.total
    plans.value = data.list
  } catch {
    if (request === latest) listError.value = true
  } finally {
    if (request === latest) loading.value = false
  }
}
function filterPlans() {
  currentFixture.value = query.value.trim()
  page.pageNo = 1
  return load()
}
function showPlans(id: string) {
  query.value = id
  void filterPlans()
  planForm.value?.focus()
}
function edit(plan: IntelApi.ContextPlan) {
  const { id, revision, origin, fixtureId, name, beforeKickoffMinutes, windowMinutes, intervalMinutes, enabled } = plan
  Object.assign(form, { id, revision, origin, fixtureId, name, beforeKickoffMinutes, windowMinutes,
    intervalMinutes, enabled, sourceKeys: [...plan.sourceKeys] })
}
const save = async () => {
  if (!form.fixtureId.trim() || !form.name.trim() || !form.sourceKeys.length) { message.error('填写比赛、计划名称并选择来源'); return }
  if (![form.beforeKickoffMinutes, form.windowMinutes, form.intervalMinutes].every(Number.isInteger) || form.windowMinutes < 1 || form.intervalMinutes < 1) { message.error('填写整数分钟，持续时间和更新间隔至少为1分钟'); return }
  saving.value = true
  try { const plan = await IntelApi.saveContextPlan({ ...form, fixtureId: form.fixtureId.trim(), name: form.name.trim() }); edit(plan); await load(); message.success('计划已保存') } finally { saving.value = false }
}
const toggle = async (plan: IntelApi.ContextPlan) => {
  const { id, fixtureId, name, sourceKeys, beforeKickoffMinutes, windowMinutes, intervalMinutes } = plan
  await IntelApi.saveContextPlan({
    id, revision: plan.revision, origin: plan.origin, fixtureId, name, sourceKeys, beforeKickoffMinutes, windowMinutes, intervalMinutes, enabled: !plan.enabled
  })
  await load()
}
const dispatching = shallowRef('')
const dispatch = async (plan: IntelApi.ContextPlan) => {
  dispatching.value = plan.id
  try {
    const result = await IntelApi.dispatchContextPlan(plan.id)
    if (result.queued.length) message.success('已加入采集队列')
    else if (result.state === 'PAUSED') message.warning('采集已暂停，当前未派发')
    else {
      const outcome = result.plans?.find(item => item.planId === plan.id) || result.plans?.[0]
      if (outcome?.reason) {
        const guide = contextReasonGuidance(outcome.reason)
        message.warning(`${decisionLabel(outcome.state)}：${contextReasonLabel(outcome.reason, decisionLabel(outcome.reason))}${guide ? `。${guide}` : ''}`)
      } else message.info(`当前没有需要新增的窗口任务${outcome?.state ? `：${decisionLabel(outcome.state)}` : ''}`)
    }
    await load()
  } finally { dispatching.value = '' }
}
const selected = shallowRef<IntelApi.ContextPlan>()
const runs = shallowRef<IntelApi.ContextPlanRun[]>([])
const runsVisible = shallowRef(false)
const runsLoading = shallowRef(false)
const runTotal = shallowRef(0)
const runQuery = reactive({ pageNo: 1, pageSize: 10 })
const runsError = shallowRef('')
const original = shallowRef<unknown>()
const originalVisible = shallowRef(false)
let runsRequest = 0
let sourceRequest = 0
const loadRuns = async () => {
  const id = selected.value?.id
  if (!id || !runsVisible.value) return
  const request = ++runsRequest
  const current = () => request === runsRequest && runsVisible.value && selected.value?.id === id
  runsLoading.value = true
  runsError.value = ''
  runs.value = []
  runTotal.value = 0
  original.value = undefined
  originalVisible.value = false
  try {
    const result = await IntelApi.getContextPlanRuns({ id, ...runQuery })
    if (!current()) return
    if (result.list.some(run => run.input.planId !== id)) throw new Error('执行记录不属于当前计划')
    runs.value = result.list
    runTotal.value = result.total
  } catch {
    if (current()) runsError.value = '本计划的执行记录读取失败，请重新读取。'
  } finally {
    if (current()) runsLoading.value = false
  }
}
const openRuns = (plan: IntelApi.ContextPlan) => {
  selected.value = plan
  runQuery.pageNo = 1
  runsVisible.value = true
  return loadRuns()
}
const openSource = async (run: IntelApi.ContextPlanRun, source: IntelApi.ContextPlanSource) => {
  if (source.revision == null || run.input.planId !== selected.value?.id) return
  const page = runsRequest
  const request = ++sourceRequest
  const data = await IntelApi.getContextSource(run.input.match.fixtureId, source.revision)
  if (!runsVisible.value || page !== runsRequest || request !== sourceRequest) return
  if (data.fixtureId !== run.input.match.fixtureId || data.revision !== source.revision) {
    return message.error('原文与这次执行记录的比赛或版本不一致，请重新读取。')
  }
  original.value = data
  originalVisible.value = true
}
onMounted(load)
</script>

<template>
  <SaleCoverage @plans="showPlans" @reconciled="load" />
  <h3 ref="planForm" tabindex="-1">采集计划</h3>
  <el-form inline label-width="auto" :model="form">
    <el-form-item label="发起方式">
      <el-radio-group v-model="form.origin" :disabled="!!form.id">
        <el-radio-button value="MANUAL">手工计划</el-radio-button>
        <el-radio-button value="REMEDIATION">人工补救</el-radio-button>
      </el-radio-group>
    </el-form-item>
    <el-form-item label="比赛编号"><el-input v-model="form.fixtureId" :disabled="!!form.id" /></el-form-item>
    <el-form-item label="计划名称"><el-input v-model="form.name" placeholder="如赛前阵容更新" /></el-form-item>
    <el-form-item label="开赛前（分钟）"><el-input-number v-model="form.beforeKickoffMinutes" :precision="0" /></el-form-item>
    <el-form-item label="窗口持续（分钟）"><el-input-number v-model="form.windowMinutes" :min="1" :precision="0" /></el-form-item>
    <el-form-item label="更新间隔（分钟）"><el-input-number v-model="form.intervalMinutes" :min="1" :precision="0" /></el-form-item>
    <el-form-item label="启用"><el-switch v-model="form.enabled" /></el-form-item>
    <el-form-item label="来源"><el-checkbox-group v-model="form.sourceKeys"><el-checkbox v-for="source in sources" :key="source.key" :value="source.key">{{ source.label }}</el-checkbox></el-checkbox-group></el-form-item>
    <el-form-item><el-button v-hasPermi="['caiyi:ops:update']" type="primary" :loading="saving" @click="save">保存计划</el-button><el-button @click="Object.assign(form, emptyForm())">新建</el-button></el-form-item>
  </el-form>
  <p class="hint">窗口随有效开赛时间调整；开赛前分钟数为负数时表示赛后。天气沿提供方允许的更新频率复用原件，实际覆盖在每次采集结果中查看。</p>
  <el-form inline @submit.prevent="filterPlans">
    <el-form-item label="比赛筛选"><el-input v-model="query" clearable /></el-form-item>
    <el-form-item><el-button :loading="loading" native-type="submit">刷新计划</el-button></el-form-item>
  </el-form>
  <NewsRefresh v-if="currentFixture" v-hasPermi="['caiyi:entity:update']" :key="currentFixture" :fixture-id="currentFixture" />
  <el-alert v-if="listError" type="error" title="计划读取失败，请刷新重试" :closable="false" />
  <el-table :data="plans" v-loading="loading" row-key="id">
    <el-table-column type="expand">
      <template #default="{row}">
        <el-table :data="row.assignments" empty-text="当前版本尚未分派">
          <el-table-column label="应采资料" min-width="150"><template #default="{row: a}">{{ sourceLabel(a.endpoint) }}</template></el-table-column>
          <el-table-column label="应采时间" min-width="170"><template #default="{row: a}">{{ time(a.dueAt) }}</template></el-table-column>
          <el-table-column label="分派结果" min-width="230"><template #default="{row: a}">
            <div>{{ decisionLabel(a.decision) }}</div>
            <div v-if="a.nextAttemptAt" class="guide">
              {{ a.decision === 'BLOCKED' ? '本窗口内无法再试，最早恢复' : '最早可重试' }} {{ time(a.nextAttemptAt) }}（北京时间）
            </div>
            <template v-if="a.detail">
              <div>{{ detailLabel(a.detail) }}</div>
              <div v-if="detailGuidance(a.detail)" class="guide">处理：{{ detailGuidance(a.detail) }}</div>
            </template>
          </template></el-table-column>
          <el-table-column label="实际任务" min-width="220"><template #default="{row: a}">{{ a.taskId || '—' }}<div v-if="a.taskState">{{ stateLabel(a.taskState) }}</div></template></el-table-column>
          <el-table-column label="更新时间" min-width="170"><template #default="{row: a}">{{ time(a.changedAt) }}</template></el-table-column>
        </el-table>
      </template>
    </el-table-column>
    <el-table-column label="发起方式" width="112"><template #default="{row}">{{ decisionLabel(row.origin) }}<div>版本 {{ row.revision }}</div></template></el-table-column>
    <el-table-column label="计划" min-width="170"><template #default="{ row }">{{ row.name }}<div>{{ row.fixtureId }}</div></template></el-table-column>
    <el-table-column label="北京时间窗口" min-width="215"><template #default="{ row }">{{ time(row.window.windowFrom) }}<div>至 {{ time(row.window.windowTo) }}</div></template></el-table-column>
    <el-table-column label="安排" min-width="160"><template #default="{ row }">
      <div>{{ row.retiredAt ? '已结束' : row.enabled ? stateLabel(row.window.state) : '已停用' }}</div>
      <div v-if="row.retiredAt">{{ time(row.retiredAt) }}</div>
      <div v-else>每 {{ row.intervalMinutes }} 分钟</div>
      <template v-if="row.window.saleBlock">
        <div>{{ contextReasonLabel(row.window.saleBlock, row.window.saleBlock) }}</div>
        <div v-if="contextReasonGuidance(row.window.saleBlock)" class="guide">处理：{{ contextReasonGuidance(row.window.saleBlock) }}</div>
      </template>
    </template></el-table-column>
    <el-table-column label="最近执行" min-width="160"><template #default="{ row }">{{ row.latestRun[0] ? stateLabel(row.latestRun[0].state) : '尚无执行记录' }}<div>{{ time(row.latestRun[0]?.started_at) }}</div></template></el-table-column>
    <el-table-column label="操作" min-width="265"><template #default="{ row }">
      <el-button v-if="row.origin !== 'SYSTEM'" link @click="edit(row)">编辑</el-button><el-button link @click="openRuns(row)">执行记录</el-button>
      <el-button link v-hasPermi="['caiyi:ops:update']" :loading="dispatching === row.id" :disabled="!row.enabled || row.window.state !== 'OPEN'" @click="dispatch(row)">执行当前窗口</el-button>
      <el-button link v-if="!row.retiredAt" v-hasPermi="['caiyi:ops:update']" @click="toggle(row)">{{ row.enabled ? '停用' : '启用' }}</el-button>
    </template></el-table-column>
  </el-table>
  <Pagination v-if="page.total" :total="page.total" v-model:page="page.pageNo" v-model:limit="page.pageSize" @pagination="load" />
  <el-dialog v-model="runsVisible" :title="selected?.name + ' · 执行记录'" width="92%">
    <p class="hint">计划 {{ selected?.id }} · 比赛 {{ selected?.fixtureId }}</p>
    <el-alert v-if="runsError" type="error" :closable="false" :title="runsError">
      <el-button link type="primary" @click="loadRuns">重新读取</el-button>
    </el-alert>
    <el-button v-else :loading="runsLoading" @click="loadRuns">刷新执行结果</el-button>
    <el-table v-if="!runsError" :data="runs" v-loading="runsLoading" row-key="id" class="mt-10px">
      <el-table-column type="expand"><template #default="{ row }">
        <el-table :data="sourceRows(row.result.sources || [])">
          <el-table-column label="来源" min-width="160"><template #default="{ row: source }">{{ source.title || sourceLabel(source.endpoint) }}</template></el-table-column>
          <el-table-column label="取得结果" min-width="260"><template #default="{ row: source }">
            <div>{{ sourceResultLabel(source) }}</div>
            <template v-if="!source.ok">
              <div v-if="source.detail" class="guide">{{ source.detail }}</div>
              <div v-if="sourceResultGuide(source)" class="guide">处理：{{ sourceResultGuide(source) }}</div>
            </template>
            <div v-if="source.nextAttemptAt" class="guide">最早可重试：{{ time(source.nextAttemptAt) }}（北京时间）</div>
          </template></el-table-column>
          <el-table-column label="固定原文" width="130"><template #default="{ row: source }"><el-button link :disabled="source.revision == null" @click="openSource(row, source)">展开原文</el-button></template></el-table-column>
        </el-table>
        <el-table :data="row.sourceTasks">
          <el-table-column label="来源任务" prop="id" min-width="240" />
          <el-table-column label="状态" min-width="100"><template #default="{ row: task }">{{ stateLabel(task.state) }}</template></el-table-column>
          <el-table-column label="原件" prop="raw_id" min-width="240" />
          <el-table-column label="缺口" min-width="200"><template #default="{ row: task }">
            <template v-if="task.error">
              <div>{{ formatContextReasons(task.error) }}</div>
              <div v-if="contextReasonGuidanceIn(task.error)" class="guide">处理：{{ contextReasonGuidanceIn(task.error) }}</div>
            </template>
            <span v-else>—</span>
          </template></el-table-column>
        </el-table>
        <details><summary>本次固定输入与逐来源结果</summary><pre class="original">{{ pretty({ input: row.input, result: row.result }) }}</pre></details>
      </template></el-table-column>
      <el-table-column label="开始（北京时间）" min-width="180"><template #default="{ row }">{{ time(row.started_at) }}</template></el-table-column>
      <el-table-column label="结束（北京时间）" min-width="180"><template #default="{ row }">{{ time(row.finished_at) }}</template></el-table-column>
      <el-table-column label="状态"><template #default="{ row }">{{ stateLabel(row.state) }}</template></el-table-column>
      <el-table-column label="具体缺口" min-width="240"><template #default="{ row }">
        <template v-if="row.error">
          <div>{{ formatContextReasons(row.error) }}</div>
          <div v-if="contextReasonGuidanceIn(row.error)" class="guide">处理：{{ contextReasonGuidanceIn(row.error) }}</div>
        </template>
        <span v-else>—</span>
      </template></el-table-column>
    </el-table>
    <Pagination v-if="runTotal" :total="runTotal" v-model:page="runQuery.pageNo" v-model:limit="runQuery.pageSize" @pagination="loadRuns" />
  </el-dialog>
  <el-dialog v-model="originalVisible" title="固定原件" width="85%"><pre class="original">{{ pretty(original) }}</pre></el-dialog>
</template>

<style scoped>
.hint { overflow-wrap: anywhere; color: var(--el-text-color-secondary); margin: 0 0 16px; }
.guide { overflow-wrap: anywhere; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.5; }
.original { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 65vh; overflow: auto; }
</style>
