<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { beijingTime as time } from '../beijingTime'
import {
  contextReason,
  contextReasonGuidance,
  contextReasonGuidanceIn,
  contextReasonLabel,
  formatContextReasons
} from './contextReasons'
import SaleCoverage from './SaleCoverage.vue'

const message = useMessage()
const sources = [
  { key: 'baseinfo', label: '比赛与场地资料（500）' },
  { key: 'source_weather', label: '比赛页天气（500）' },
  { key: 'recent_record', label: '主客近期战绩' },
  { key: 'jz_data', label: '历史交锋' },
  { key: 'leaguerank', label: '赛前积分' },
  { key: 'news_article', label: '新闻' },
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
const sourceRows = (items: any[]) =>
  items.flatMap(source =>
    Array.isArray(source.results)
      ? source.results.map(result => ({ ...result, endpoint: source.endpoint }))
      : [source]
  )
const states: Record<string, string> = {
  WAITING: '等待窗口',
  OPEN: '窗口内',
  CLOSED: '窗口已结束',
  MISSED: '窗口已结束',
  COMPLETED: '采集完成',
  FAILED: '未全部取得',
  PAUSED: '已暂停',
  QUEUED: '等待执行',
  RUNNING: '采集中',
  PUBLISHED: '已保存',
  SUPERSEDED: '已失效',
  RETIRED: '已结束',
  DISABLED: '已停用'
}
const decisions: Record<string, string> = {
  BLOCKED: '受阻',
  DEPENDENCY: '等待同场产出',
  TRACKING: '沿用任务',
  WAITING: '等待后续',
  PUBLISHED: '已发布',
  FAILED: '未取得',
  SYSTEM: '系统计划',
  REMEDIATION: '人工补救',
  MANUAL: '手工计划',
  UNSCHEDULED: '等待重新派发',
  MISSING_PUBLICATION: '尚无有效发布',
  OCCUPANT_FINISHED: '同场任务已结束'
}
const stateLabel = (key: string) => states[key] || key
const decisionLabel = (key: string) => decisions[key] || stateLabel(key)
const detailLabel = (key: string) => contextReason(key)?.label || decisionLabel(key)
const detailGuidance = (key: string) => contextReasonGuidance(key)
const sourceResultLabel = (source: IntelApi.ContextPlanSource) =>
  source.ok
    ? '已保存'
    : source.reason
      ? contextReasonLabel(source.reason, stateLabel(source.reason))
      : stateLabel(source.state || '') || '未取得'
const sourceResultGuide = (source: IntelApi.ContextPlanSource) =>
  contextReasonGuidance(source.reason || source.state)
const pretty = (value: unknown) => JSON.stringify(value, null, 2)

const originTagType = (origin?: string): 'info' | 'primary' | 'warning' => {
  if (origin === 'SYSTEM') return 'info'
  if (origin === 'REMEDIATION') return 'warning'
  return 'primary'
}
const planStateTagType = (row: IntelApi.ContextPlan): 'success' | 'warning' | 'info' | 'danger' => {
  if (row.retiredAt || !row.enabled) return 'info'
  if (row.window.state === 'OPEN') return 'success'
  if (row.window.state === 'WAITING') return 'warning'
  if (row.window.state === 'FAILED') return 'danger'
  return 'info'
}
const decisionTagType = (key?: string): 'success' | 'warning' | 'danger' | 'info' | 'primary' => {
  if (key === 'PUBLISHED' || key === 'COMPLETED') return 'success'
  if (key === 'BLOCKED' || key === 'FAILED') return 'danger'
  if (key === 'QUEUED' || key === 'TRACKING' || key === 'RUNNING') return 'primary'
  if (key === 'WAITING' || key === 'PAUSED' || key === 'DEPENDENCY' || key === 'UNSCHEDULED') return 'warning'
  return 'info'
}

const emptyForm = (): IntelApi.ContextPlanSave => ({
  id: '',
  revision: undefined,
  origin: 'MANUAL',
  fixtureId: '',
  name: '',
  sourceKeys: ['baseinfo', 'lineup', 'lineupnew', 'ai_news'],
  beforeKickoffMinutes: 1440,
  windowMinutes: 60,
  intervalMinutes: 30,
  enabled: true
})
const form = reactive(emptyForm())
const query = shallowRef('')
const loading = shallowRef(false)
const saving = shallowRef(false)
const toggling = shallowRef('')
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
    const data = await IntelApi.getContextPlans(
      currentFixture.value || undefined,
      page.pageNo,
      page.pageSize
    )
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

function clearFixtureFilter() {
  query.value = ''
  currentFixture.value = ''
  page.pageNo = 1
  return load()
}

function showPlans(id: string) {
  query.value = id
  void filterPlans()
  planForm.value?.focus()
}

function resetForm() {
  Object.assign(form, emptyForm())
}

function edit(plan: IntelApi.ContextPlan) {
  const {
    id,
    revision,
    origin,
    fixtureId,
    name,
    beforeKickoffMinutes,
    windowMinutes,
    intervalMinutes,
    enabled
  } = plan
  Object.assign(form, {
    id,
    revision,
    origin,
    fixtureId,
    name,
    beforeKickoffMinutes,
    windowMinutes,
    intervalMinutes,
    enabled,
    sourceKeys: [...plan.sourceKeys]
  })
  planForm.value?.focus()
}

const save = async () => {
  if (!form.fixtureId.trim() || !form.name.trim() || !form.sourceKeys.length) {
    message.error('填写比赛、计划名称并选择来源')
    return
  }
  if (
    ![form.beforeKickoffMinutes, form.windowMinutes, form.intervalMinutes].every(Number.isInteger) ||
    form.windowMinutes < 1 ||
    form.intervalMinutes < 1
  ) {
    message.error('填写整数分钟，持续时间和更新间隔至少为1分钟')
    return
  }
  saving.value = true
  try {
    const plan = await IntelApi.saveContextPlan({
      ...form,
      fixtureId: form.fixtureId.trim(),
      name: form.name.trim()
    })
    edit(plan)
    await load()
    message.success('计划已保存')
  } finally {
    saving.value = false
  }
}

const toggle = async (plan: IntelApi.ContextPlan) => {
  if (toggling.value) return
  const { id, fixtureId, name, sourceKeys, beforeKickoffMinutes, windowMinutes, intervalMinutes } =
    plan
  toggling.value = id
  try {
    await IntelApi.saveContextPlan({
      id,
      revision: plan.revision,
      origin: plan.origin,
      fixtureId,
      name,
      sourceKeys,
      beforeKickoffMinutes,
      windowMinutes,
      intervalMinutes,
      enabled: !plan.enabled
    })
    await load()
  } finally {
    toggling.value = ''
  }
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
        message.warning(
          `${decisionLabel(outcome.state)}：${contextReasonLabel(outcome.reason, decisionLabel(outcome.reason))}${guide ? `。${guide}` : ''}`
        )
      } else {
        message.info(
          `当前没有需要新增的窗口任务${outcome?.state ? `：${decisionLabel(outcome.state)}` : ''}`
        )
      }
    }
    await load()
  } finally {
    dispatching.value = ''
  }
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
  const pageSerial = runsRequest
  const request = ++sourceRequest
  const data = await IntelApi.getContextSource(run.input.match.fixtureId, source.revision)
  if (!runsVisible.value || pageSerial !== runsRequest || request !== sourceRequest) return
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

  <section class="plans-workspace" aria-label="采集计划管理">
    <header class="plans-header">
      <div class="plans-title-area">
        <h3 ref="planForm" tabindex="-1" class="plans-title">采集计划管理</h3>
        <el-tag size="small" type="info" effect="plain">共 {{ page.total }} 条</el-tag>
        <el-tag
          v-if="currentFixture"
          size="small"
          type="primary"
          effect="plain"
          closable
          @close="clearFixtureFilter"
        >
          比赛 {{ currentFixture }}
        </el-tag>
      </div>

      <div class="plans-toolbar">
        <el-form class="plans-filter-form" inline @submit.prevent="filterPlans">
          <el-form-item label="比赛筛选" class="!mb-0">
            <el-input
              v-model="query"
              clearable
              class="!w-200px"
              placeholder="输入比赛编号筛选"
              @clear="clearFixtureFilter"
            />
          </el-form-item>
          <el-form-item class="!mb-0 !mr-0">
            <el-button type="primary" plain :loading="loading" native-type="submit">
              刷新计划
            </el-button>
          </el-form-item>
        </el-form>
      </div>
    </header>

    <!-- Plan Editor Card -->
    <div class="plan-editor-card">
      <div class="plan-editor-head">
        <div class="plan-editor-title">
          <strong>{{ form.id ? '编辑采集计划' : '新建采集计划' }}</strong>
          <el-tag size="small" :type="originTagType(form.origin)" effect="plain">
            {{ decisionLabel(form.origin || 'MANUAL') }}
          </el-tag>
          <span v-if="form.id" class="plan-editor-meta tabular">
            计划 {{ form.id }} · 版本 {{ form.revision ?? '—' }}
          </span>
        </div>
        <el-button v-if="form.id" size="small" link type="primary" @click="resetForm">
          切换为新建计划
        </el-button>
      </div>

      <el-form label-position="top" :model="form" :disabled="saving" class="plan-editor-form">
        <div class="plan-form-grid">
          <el-form-item label="发起方式" class="!mb-0">
            <el-radio-group v-model="form.origin" :disabled="!!form.id">
              <el-radio-button value="MANUAL">手工计划</el-radio-button>
              <el-radio-button value="REMEDIATION">人工补救</el-radio-button>
            </el-radio-group>
          </el-form-item>

          <el-form-item label="比赛编号" class="!mb-0">
            <el-input
              v-model="form.fixtureId"
              :disabled="!!form.id"
              placeholder="如 f500-1234567"
            />
          </el-form-item>

          <el-form-item label="计划名称" class="!mb-0">
            <el-input v-model="form.name" placeholder="如赛前阵容更新" />
          </el-form-item>

          <el-form-item label="启用状态" class="!mb-0">
            <el-switch
              v-model="form.enabled"
              inline-prompt
              active-text="启用"
              inactive-text="停用"
            />
          </el-form-item>
        </div>

        <div class="plan-timing-grid">
          <el-form-item label="开赛前（分钟，负数为赛后）" class="!mb-0">
            <el-input-number v-model="form.beforeKickoffMinutes" :precision="0" class="!w-full" />
          </el-form-item>
          <el-form-item label="窗口持续（分钟）" class="!mb-0">
            <el-input-number
              v-model="form.windowMinutes"
              :min="1"
              :precision="0"
              class="!w-full"
            />
          </el-form-item>
          <el-form-item label="更新间隔（分钟）" class="!mb-0">
            <el-input-number
              v-model="form.intervalMinutes"
              :min="1"
              :precision="0"
              class="!w-full"
            />
          </el-form-item>
        </div>

        <el-form-item class="!mb-0">
          <template #label>
            <div class="source-label-row">
              <span>采集来源</span>
              <span class="source-count-meta">已选 {{ form.sourceKeys.length }} / {{ sources.length }} 项</span>
            </div>
          </template>
          <el-checkbox-group v-model="form.sourceKeys" class="source-checkbox-grid">
            <el-checkbox v-for="source in sources" :key="source.key" :value="source.key">
              {{ source.label }}
            </el-checkbox>
          </el-checkbox-group>
        </el-form-item>
      </el-form>

      <div class="plan-editor-footer">
        <div class="plan-editor-actions">
          <el-button :disabled="saving" @click="resetForm">新建</el-button>
          <el-button
            v-hasPermi="['caiyi:ops:update']"
            type="primary"
            :loading="saving"
            @click="save"
          >
            保存计划
          </el-button>
        </div>
      </div>
    </div>

    <!-- List Error -->
    <el-alert
      v-if="listError"
      type="error"
      show-icon
      :closable="false"
      class="mb-12px"
      title="计划读取失败，请刷新重试"
    >
      <el-button link type="primary" :disabled="loading" @click="load">重新读取</el-button>
    </el-alert>

    <!-- Plans Table -->
    <el-table
      :data="plans"
      v-loading="loading"
      row-key="id"
      stripe
      class="plans-table"
      empty-text="暂无符合条件的采集计划"
    >
      <el-table-column type="expand">
        <template #default="{ row }">
          <div class="plan-expand-panel">
            <div class="expand-head">
              <strong>当前版本分派明细（版本 {{ row.revision }}）</strong>
              <span class="expand-meta">
                共 {{ (row.assignments || []).length }} 项分派 · 已配置 {{ row.sourceKeys.length }} 个来源
              </span>
            </div>
            <el-table
              :data="row.assignments"
              size="small"
              border
              empty-text="当前版本尚未分派"
            >
              <el-table-column label="应采资料" min-width="165">
                <template #default="{ row: a }">
                  <strong>{{ sourceLabel(a.endpoint) }}</strong>
                </template>
              </el-table-column>
              <el-table-column label="应采时间（北京时间）" min-width="170">
                <template #default="{ row: a }">
                  <span class="tabular">{{ time(a.dueAt) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="分派结果与处理" min-width="250">
                <template #default="{ row: a }">
                  <el-tag size="small" :type="decisionTagType(a.decision)">
                    {{ decisionLabel(a.decision) }}
                  </el-tag>
                  <div v-if="a.nextAttemptAt" class="guide mt-2px tabular">
                    {{ a.decision === 'BLOCKED' ? '本窗口内无法再试，最早恢复' : '最早可重试' }}
                    {{ time(a.nextAttemptAt) }}（北京时间）
                  </div>
                  <template v-if="a.detail">
                    <div class="mt-2px">{{ detailLabel(a.detail) }}</div>
                    <div v-if="detailGuidance(a.detail)" class="guide">
                      处理：{{ detailGuidance(a.detail) }}
                    </div>
                  </template>
                </template>
              </el-table-column>
              <el-table-column label="实际任务" min-width="220">
                <template #default="{ row: a }">
                  <span class="tabular">{{ a.taskId || '—' }}</span>
                  <div v-if="a.taskState" class="mt-2px">
                    <el-tag size="small" :type="decisionTagType(a.taskState)" effect="plain">
                      {{ stateLabel(a.taskState) }}
                    </el-tag>
                  </div>
                </template>
              </el-table-column>
              <el-table-column label="更新时间" min-width="170">
                <template #default="{ row: a }">
                  <span class="tabular">{{ time(a.changedAt) }}</span>
                </template>
              </el-table-column>
            </el-table>
          </div>
        </template>
      </el-table-column>

      <el-table-column label="发起方式" width="124">
        <template #default="{ row }">
          <el-tag size="small" :type="originTagType(row.origin)" effect="plain">
            {{ decisionLabel(row.origin) }}
          </el-tag>
          <div class="cell-sub tabular mt-2px">版本 {{ row.revision }}</div>
        </template>
      </el-table-column>

      <el-table-column label="计划与比赛" min-width="190">
        <template #default="{ row }">
          <div class="plan-name-line">{{ row.name }}</div>
          <div class="cell-sub tabular">
            {{ row.fixtureId }} · {{ row.sourceKeys.length }} 个来源
          </div>
        </template>
      </el-table-column>

      <el-table-column label="北京时间窗口" min-width="205">
        <template #default="{ row }">
          <div class="tabular">{{ time(row.window.windowFrom) }}</div>
          <div class="cell-sub tabular">至 {{ time(row.window.windowTo) }}</div>
        </template>
      </el-table-column>

      <!-- @vue-generic {IntelApi.ContextPlan} -->
      <el-table-column label="窗口状态与安排" min-width="190">
        <template #default="{ row }">
          <div class="status-line">
            <el-tag size="small" :type="planStateTagType(row)">
              {{ row.retiredAt ? '已结束' : row.enabled ? stateLabel(row.window.state) : '已停用' }}
            </el-tag>
            <span v-if="!row.retiredAt" class="cell-sub tabular">
              每 {{ row.intervalMinutes }} 分钟
            </span>
          </div>
          <div v-if="row.retiredAt" class="cell-sub tabular mt-2px">
            结束于 {{ time(row.retiredAt) }}
          </div>
          <div v-if="row.window.saleBlock" class="sale-block-box mt-4px">
            <div>{{ contextReasonLabel(row.window.saleBlock, row.window.saleBlock) }}</div>
            <div v-if="contextReasonGuidance(row.window.saleBlock)" class="guide">
              处理：{{ contextReasonGuidance(row.window.saleBlock) }}
            </div>
          </div>
        </template>
      </el-table-column>

      <el-table-column label="最近执行" min-width="165">
        <template #default="{ row }">
          <template v-if="row.latestRun[0]">
            <el-tag size="small" :type="decisionTagType(row.latestRun[0].state)" effect="plain">
              {{ stateLabel(row.latestRun[0].state) }}
            </el-tag>
            <div class="cell-sub tabular mt-2px">{{ time(row.latestRun[0].started_at) }}</div>
          </template>
          <span v-else class="cell-sub">尚无执行记录</span>
        </template>
      </el-table-column>

      <!-- @vue-generic {IntelApi.ContextPlan} -->
      <el-table-column label="操作" min-width="255">
        <template #default="{ row }">
          <div class="row-actions">
            <el-button
              v-if="row.origin !== 'SYSTEM'"
              link
              type="primary"
              size="small"
              @click="edit(row)"
            >
              编辑
            </el-button>
            <el-button link type="primary" size="small" @click="openRuns(row)">
              执行记录
            </el-button>
            <el-button
              v-hasPermi="['caiyi:ops:update']"
              link
              type="primary"
              size="small"
              :loading="dispatching === row.id"
              :disabled="!row.enabled || row.window.state !== 'OPEN'"
              @click="dispatch(row)"
            >
              执行当前窗口
            </el-button>
            <el-button
              v-if="!row.retiredAt"
              v-hasPermi="['caiyi:ops:update']"
              link
              :type="row.enabled ? 'warning' : 'success'"
              size="small"
              :loading="toggling === row.id"
              @click="toggle(row)"
            >
              {{ row.enabled ? '停用' : '启用' }}
            </el-button>
          </div>
        </template>
      </el-table-column>
    </el-table>

    <div v-if="page.total" class="plans-pagination">
      <Pagination
        :total="page.total"
        v-model:page="page.pageNo"
        v-model:limit="page.pageSize"
        @pagination="load"
      />
    </div>
  </section>

  <!-- Dialog 1: Plan Runs -->
  <el-dialog
    v-model="runsVisible"
    :title="(selected?.name || '采集计划') + ' · 执行记录'"
    width="92%"
    class="plans-dialog"
  >
    <div class="runs-context-bar">
      <div class="runs-context-meta tabular">
        <span>计划 <code>{{ selected?.id }}</code></span>
        <span>比赛 <code>{{ selected?.fixtureId }}</code></span>
        <span v-if="selected">版本 {{ selected.revision }}</span>
      </div>
      <el-button v-if="!runsError" size="small" type="primary" plain :loading="runsLoading" @click="loadRuns">
        刷新执行结果
      </el-button>
    </div>

    <el-alert v-if="runsError" type="error" show-icon :closable="false" :title="runsError">
      <el-button link type="primary" @click="loadRuns">重新读取</el-button>
    </el-alert>

    <template v-else>
      <el-table
        :data="runs"
        v-loading="runsLoading"
        row-key="id"
        stripe
        class="mt-10px"
        empty-text="本计划尚无执行记录"
      >
        <!-- @vue-generic {IntelApi.ContextPlanRun} -->
        <el-table-column type="expand">
          <template #default="{ row }">
            <div class="run-expand-panel">
              <div class="run-sub-card">
                <div class="expand-head">
                  <strong>逐来源采集结果</strong>
                  <span class="expand-meta">共 {{ sourceRows(row.result.sources || []).length }} 项</span>
                </div>
                <el-table :data="sourceRows(row.result.sources || [])" size="small" border>
                  <el-table-column label="来源" min-width="165">
                    <template #default="{ row: source }">
                      <strong>{{ source.title || sourceLabel(source.endpoint) }}</strong>
                    </template>
                  </el-table-column>
                  <!-- @vue-generic {IntelApi.ContextPlanSource} -->
                  <el-table-column label="取得结果" min-width="270">
                    <template #default="{ row: source }">
                      <el-tag size="small" :type="source.ok ? 'success' : 'warning'">
                        {{ sourceResultLabel(source) }}
                      </el-tag>
                      <template v-if="!source.ok">
                        <div v-if="source.detail" class="guide mt-2px">{{ source.detail }}</div>
                        <div v-if="sourceResultGuide(source)" class="guide">
                          处理：{{ sourceResultGuide(source) }}
                        </div>
                      </template>
                      <div v-if="source.nextAttemptAt" class="guide mt-2px tabular">
                        最早可重试：{{ time(source.nextAttemptAt) }}（北京时间）
                      </div>
                    </template>
                  </el-table-column>
                  <!-- @vue-generic {IntelApi.ContextPlanSource} -->
                  <el-table-column label="固定原文" width="120">
                    <template #default="{ row: source }">
                      <el-button
                        link
                        type="primary"
                        size="small"
                        :disabled="source.revision == null"
                        @click="openSource(row, source)"
                      >
                        展开原文
                      </el-button>
                    </template>
                  </el-table-column>
                </el-table>
              </div>

              <div class="run-sub-card">
                <div class="expand-head">
                  <strong>来源子任务</strong>
                  <span class="expand-meta">共 {{ (row.sourceTasks || []).length }} 条</span>
                </div>
                <el-table :data="row.sourceTasks" size="small" border empty-text="无关联来源子任务">
                  <el-table-column label="来源任务" prop="id" min-width="230" />
                  <el-table-column label="状态" min-width="105">
                    <template #default="{ row: task }">
                      <el-tag size="small" :type="decisionTagType(task.state)" effect="plain">
                        {{ stateLabel(task.state) }}
                      </el-tag>
                    </template>
                  </el-table-column>
                  <el-table-column label="原件" prop="raw_id" min-width="230" />
                  <el-table-column label="缺口" min-width="210">
                    <template #default="{ row: task }">
                      <template v-if="task.error">
                        <div>{{ formatContextReasons(task.error) }}</div>
                        <div v-if="contextReasonGuidanceIn(task.error)" class="guide">
                          处理：{{ contextReasonGuidanceIn(task.error) }}
                        </div>
                      </template>
                      <span v-else class="cell-sub">—</span>
                    </template>
                  </el-table-column>
                </el-table>
              </div>

              <details class="run-fold">
                <summary class="run-fold-summary">本次固定输入与逐来源结果（JSON）</summary>
                <pre class="original">{{ pretty({ input: row.input, result: row.result }) }}</pre>
              </details>
            </div>
          </template>
        </el-table-column>

        <el-table-column label="开始（北京时间）" min-width="175">
          <template #default="{ row }">
            <span class="tabular">{{ time(row.started_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="结束（北京时间）" min-width="175">
          <template #default="{ row }">
            <span class="tabular">{{ time(row.finished_at) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="120">
          <template #default="{ row }">
            <el-tag size="small" :type="decisionTagType(row.state)">
              {{ stateLabel(row.state) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="具体缺口" min-width="240">
          <template #default="{ row }">
            <template v-if="row.error">
              <div>{{ formatContextReasons(row.error) }}</div>
              <div v-if="contextReasonGuidanceIn(row.error)" class="guide">
                处理：{{ contextReasonGuidanceIn(row.error) }}
              </div>
            </template>
            <span v-else class="cell-sub">—</span>
          </template>
        </el-table-column>
      </el-table>

      <div v-if="runTotal" class="plans-pagination">
        <Pagination
          :total="runTotal"
          v-model:page="runQuery.pageNo"
          v-model:limit="runQuery.pageSize"
          @pagination="loadRuns"
        />
      </div>
    </template>
  </el-dialog>

  <!-- Dialog 2: Fixed Original Source -->
  <el-dialog v-model="originalVisible" title="固定原件" width="85%" class="plans-dialog">
    <pre class="original original-modal">{{ pretty(original) }}</pre>
  </el-dialog>
</template>

<style scoped>
.tabular {
  font-variant-numeric: tabular-nums;
}

.plans-workspace {
  font-variant-numeric: tabular-nums;
}

.plans-header {
  display: flex;
  margin-bottom: 14px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.plans-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.plans-title {
  display: flex;
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--caiyi-ink);
  align-items: center;
  gap: 8px;
}

.plans-title::before {
  display: inline-block;
  width: 3px;
  height: 15px;
  background: var(--el-color-primary);
  border-radius: 999px;
  content: '';
  flex-shrink: 0;
}

.plans-title:focus {
  border-radius: 4px;
  outline: 2px solid var(--el-color-primary);
  outline-offset: 3px;
}

.plans-toolbar {
  display: flex;
  padding: 8px 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.plans-filter-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

/* Plan Editor Card */
.plan-editor-card {
  padding: 16px 18px;
  margin-bottom: 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.plan-editor-head {
  display: flex;
  margin-bottom: 12px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.plan-editor-title {
  display: flex;
  font-size: 14px;
  color: var(--caiyi-ink);
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.plan-editor-meta {
  font-size: 12px;
  color: var(--caiyi-ink-muted);
}

.plan-editor-form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.plan-form-grid {
  display: grid;
  grid-template-columns: auto minmax(180px, 1fr) minmax(200px, 1.3fr) auto;
  gap: 10px 14px;
  align-items: end;
}

.plan-timing-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px 14px;
}

.source-label-row {
  display: flex;
  width: 100%;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
}

.source-count-meta {
  font-size: 12px;
  font-weight: 400;
  color: var(--caiyi-ink-muted);
}

.source-checkbox-grid {
  display: grid;
  width: 100%;
  padding: 12px 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  grid-template-columns: repeat(auto-fill, minmax(210px, 1fr));
  gap: 4px 12px;
}

.source-checkbox-grid :deep(.el-checkbox) {
  height: auto;
  min-height: 28px;
  margin-right: 0;
}

.plan-editor-footer {
  display: flex;
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px dashed var(--el-border-color);
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.plan-editor-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

/* Table & Expand Panels */
.plans-workspace :deep(.el-table) {
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  font-variant-numeric: tabular-nums;
}

.plans-workspace :deep(.el-table th.el-table__cell) {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-surface-muted);
}

.plan-name-line {
  font-weight: 500;
  color: var(--caiyi-ink);
}

.cell-sub,
.expand-meta {
  font-size: 12px;
  line-height: 1.5;
  color: var(--caiyi-ink-muted);
  overflow-wrap: anywhere;
}

.status-line {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.sale-block-box {
  padding: 6px 10px;
  font-size: 12px;
  line-height: 1.45;
  color: var(--caiyi-amber);
  background: var(--caiyi-amber-soft);
  border: 1px solid var(--el-color-warning-light-7);
  border-radius: 8px;
}

.row-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 10px;
}

.plan-expand-panel,
.run-expand-panel {
  display: flex;
  padding: 14px 16px;
  background: var(--caiyi-surface-muted);
  border-top: 1px solid var(--el-border-color-lighter);
  flex-direction: column;
  gap: 10px;
}

.run-sub-card {
  padding: 12px 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.expand-head {
  display: flex;
  margin-bottom: 8px;
  font-size: 13px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
}

.guide {
  font-size: 12px;
  line-height: 1.5;
  color: var(--caiyi-ink-muted);
  overflow-wrap: anywhere;
}

.plans-pagination {
  display: flex;
  margin-top: 12px;
  justify-content: flex-end;
}

/* Runs & Original Dialogs */
.runs-context-bar {
  display: flex;
  padding: 10px 14px;
  font-size: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.runs-context-meta {
  display: flex;
  color: var(--caiyi-ink-secondary);
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 14px;
}

.runs-context-meta code {
  padding: 1px 6px;
  color: var(--caiyi-ink);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.run-fold {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.run-fold-summary {
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 500;
  color: var(--caiyi-ink);
  cursor: pointer;
  user-select: none;
}

.run-fold-summary:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.original {
  max-height: 55vh;
  padding: 12px 14px;
  margin: 0;
  overflow: auto;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  background: var(--caiyi-surface-muted);
  border-top: 1px solid var(--el-border-color-lighter);
  overflow-wrap: anywhere;
}

.original-modal {
  max-height: 68vh;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.mt-2px {
  margin-top: 2px;
}

.mt-4px {
  margin-top: 4px;
}

.mt-10px {
  margin-top: 10px;
}

.mb-12px {
  margin-bottom: 12px;
}

@media (width <= 960px) {
  .plan-form-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width <= 640px) {
  .plan-form-grid,
  .plan-timing-grid {
    grid-template-columns: 1fr;
  }

  .plan-expand-panel,
  .run-expand-panel {
    padding-inline: 10px;
  }
}
</style>

<style>
.plans-dialog {
  max-width: 96vw !important;
}
</style>
