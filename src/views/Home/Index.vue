<script setup lang="ts">
import type { Ref } from 'vue'
import { useMediaQuery } from '@vueuse/core'
import { ElMessageBox } from 'element-plus'
import { feedbackPage } from '@/api/caiyi/discussion'
import {
  getOperationsDashboard,
  setGenerationSettings,
  type OperationsDashboard
} from '@/api/caiyi/intel/operations'
import { getMonitorOverview } from '@/api/caiyi/monitor'
import { usePermissionStore } from '@/store/modules/permission'
import { useUserStore } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { pathResolve } from '@/utils/routerHelper'
import { createRouteLocation } from '@/utils/routeParams'
import { beijingTime } from '@/views/caiyi/beijingTime'
import LlmTrendChart from './LlmTrendChart.vue'
import {
  AUTOMATION_INTERVAL_OPTIONS,
  PAGE_SIZE_OPTIONS,
  accountStateMeta,
  beijingToday,
  billingStateMeta,
  formatAmount,
  formatDailyLimit,
  formatDetailAmount,
  formatDuration,
  formatInt,
  kindLabel,
  outcomeMeta,
  shiftBeijingDay,
  tariffMeta,
  validateBeijingRange
} from './operationsFormat'

defineOptions({ name: 'Index' })

const message = useMessage()
const userStore = useUserStore()
const permissionStore = usePermissionStore()
const shortcuts = computed(() => {
  const root = permissionStore.addRouters.find((route) => route.path === '/caiyi')
  if (!root || root.meta?.hidden || !userStore.getIsSetUser) return []
  return (root.children || [])
    .filter(({ meta, component }) => component && !meta?.hidden && !meta?.link && !meta?.iframeSrc)
    .map(({ path, meta, name }) => ({
      name,
      title: meta?.title,
      to: createRouteLocation(pathResolve(root.path, path), meta, name)
    }))
})

const canReadOperations = computed(() => checkPermi(['caiyi:ops:query']))
const canUpdateOperations = computed(() => checkPermi(['caiyi:ops:update']))
const canOpenIntel = computed(() => shortcuts.value.some((item) => item.name === 'CaiyiIntel'))
const canReadFeedback = computed(
  () =>
    checkPermi(['caiyi:ops:query']) &&
    shortcuts.value.some((item) => item.name === 'CaiyiDiscussion')
)
const canReadMonitor = computed(
  () =>
    checkPermi(['caiyi:monitor:query']) &&
    shortcuts.value.some((item) => item.name === 'CaiyiMonitor')
)

const hasAttentionSources = computed(
  () => canReadOperations.value || canReadFeedback.value || canReadMonitor.value
)

const isNarrow = useMediaQuery('(max-width: 768px)')

const active = shallowRef(true)
onActivated(() => (active.value = true))
onDeactivated(() => (active.value = false))

interface Summary {
  count: number
  time: string
}

function useSummary(allowed: Ref<boolean>, read: () => Promise<Summary>) {
  const status = shallowRef<'loading' | 'ready' | 'error'>('loading')
  const result = shallowRef<Summary>()
  const refresh = shallowRef(0)
  watch(
    [() => userStore.getUser.id, allowed, active, refresh],
    async ([userId, permitted, visible], _, onCleanup) => {
      result.value = undefined
      if (!userId || !permitted || !visible) return
      let current = true
      onCleanup(() => (current = false))
      status.value = 'loading'
      try {
        const data = await read()
        if (!current) return
        if (!Number.isSafeInteger(data.count) || data.count < 0) {
          status.value = 'error'
          return
        }
        result.value = data
        status.value = 'ready'
      } catch {
        if (current) status.value = 'error'
      }
    },
    { immediate: true }
  )
  return reactive({ status, result, reload: () => refresh.value++ })
}

const feedback = useSummary(canReadFeedback, async () => {
  const { total } = await feedbackPage({ pageNo: 1, pageSize: 1, state: 'PENDING' })
  return { count: total, time: beijingTime(Date.now()) }
})
const monitor = useSummary(canReadMonitor, async () => {
  const { channelRows, generatedAt } = await getMonitorOverview()
  const count = channelRows.filter(
    ({ status }) => status === 'FAILING' || status === 'DEGRADED'
  ).length
  return { count, time: beijingTime(generatedAt) }
})

const RANGE_PRESETS = [
  { label: '近 7 天', days: 7 },
  { label: '近 14 天', days: 14 },
  { label: '近 30 天', days: 30 }
] as const

const makePresetRange = (days: number): [string, string] => {
  const today = beijingToday()
  return [shiftBeijingDay(today, -(days - 1)), today]
}

const dateRange = ref<[string, string]>(makePresetRange(7))
const activeRange = shallowRef<[string, string]>([...dateRange.value])
const rangeError = shallowRef('')
const pageNo = ref(1)
const pageSize = ref<number>(10)
const opsRefreshSeq = shallowRef(0)
const opsStatus = shallowRef<'loading' | 'ready' | 'error'>('loading')
const dashboard = shallowRef<OperationsDashboard>()

const activePresetDays = computed(() => {
  const [from, through] = activeRange.value
  const today = beijingToday()
  if (through !== today) return null
  const matched = RANGE_PRESETS.find((item) => shiftBeijingDay(today, -(item.days - 1)) === from)
  return matched ? matched.days : null
})

function applyPreset(days: number) {
  const next = makePresetRange(days)
  dateRange.value = next
  rangeError.value = ''
  pageNo.value = 1
  activeRange.value = next
}

function handleRangeChange(value: [string, string] | null) {
  const err = validateBeijingRange(value)
  rangeError.value = err
  if (err || !value) return
  pageNo.value = 1
  activeRange.value = [value[0], value[1]]
}

function handlePageSizeChange(nextSize: number) {
  pageSize.value = Math.min(50, Math.max(1, nextSize))
  pageNo.value = 1
}

const automationDraft = reactive({
  enabled: false,
  intervalMinutes: 60
})
const draftBaseRevision = shallowRef<number | null>(null)
const automationConfirming = ref(false)
const automationSaving = ref(false)
const automationError = shallowRef('')
const automationConflict = shallowRef(false)

const automationBusy = computed(() => automationConfirming.value || automationSaving.value)

const automationDirty = computed(() => {
  const saved = dashboard.value?.automation
  if (!saved) return false
  return (
    automationDraft.enabled !== saved.enabled ||
    automationDraft.intervalMinutes !== saved.intervalMinutes
  )
})

const intervalOptions = computed(() => {
  const set = new Set<number>(AUTOMATION_INTERVAL_OPTIONS)
  const savedInterval = dashboard.value?.automation.intervalMinutes
  if (savedInterval && Number.isFinite(savedInterval)) set.add(savedInterval)
  return [...set].sort((a, b) => a - b)
})

function syncAutomationDraft(force = false) {
  const saved = dashboard.value?.automation
  if (!saved) return
  if (force || (!automationDirty.value && !automationBusy.value)) {
    automationDraft.enabled = saved.enabled
    automationDraft.intervalMinutes = saved.intervalMinutes
    draftBaseRevision.value = saved.revision
  }
}

function resetAutomationDraft() {
  automationError.value = ''
  automationConflict.value = false
  syncAutomationDraft(true)
}

let forceSyncAutomationDraft = false

function reloadOperations(resetDraft = false) {
  const err = validateBeijingRange(dateRange.value)
  rangeError.value = err
  if (err) return
  if (resetDraft) {
    forceSyncAutomationDraft = true
    automationError.value = ''
    automationConflict.value = false
  }
  opsRefreshSeq.value += 1
}

async function saveAutomationSettings() {
  const current = dashboard.value
  if (!current || !canUpdateOperations.value || automationBusy.value || !automationDirty.value) {
    return
  }

  const saveUserId = userStore.getUser.id
  const targetEnabled = automationDraft.enabled
  const targetInterval = automationDraft.intervalMinutes
  const targetRevision = draftBaseRevision.value ?? current.automation.revision
  const enabling = !current.automation.enabled && targetEnabled

  if (enabling) {
    automationConfirming.value = true
    try {
      await ElMessageBox.confirm(
        `启用后将在每日 18:00–次日 09:00（北京时间），仅在存在合格待处理赛前新稿或复盘摘要时调用模型；所选 ${targetInterval} 分钟为两次调用的最短间隔（并非每隔 ${targetInterval} 分钟必调），调用将产生 DeepSeek API 费用。确认启用？`,
        '确认启用夜间生成',
        {
          confirmButtonText: '确认启用',
          cancelButtonText: '取消',
          type: 'warning'
        }
      )
    } catch {
      return
    } finally {
      automationConfirming.value = false
    }
    if (userStore.getUser.id !== saveUserId || !dashboard.value) return
  }

  automationSaving.value = true
  automationError.value = ''
  automationConflict.value = false
  try {
    const updated = await setGenerationSettings({
      enabled: targetEnabled,
      intervalMinutes: targetInterval,
      revision: targetRevision
    })
    if (userStore.getUser.id !== saveUserId) return
    if (dashboard.value) {
      const latestAutomation =
        dashboard.value.automation.revision > updated.revision
          ? dashboard.value.automation
          : updated
      dashboard.value = { ...dashboard.value, automation: latestAutomation }
      automationDraft.enabled = latestAutomation.enabled
      automationDraft.intervalMinutes = latestAutomation.intervalMinutes
      draftBaseRevision.value = latestAutomation.revision
    }
    message.success('夜间生成设置已更新')
  } catch (err: any) {
    if (userStore.getUser.id !== saveUserId) return
    const status = err?.response?.status ?? err?.status
    const msg = String(err?.response?.data?.msg || err?.message || '')
    const isConflict = status === 409 || /conflict|revision|version|冲突|版本/i.test(msg)
    automationConflict.value = isConflict
    automationError.value = isConflict
      ? '设置已被更新（版本冲突），请刷新最新配置后再保存'
      : msg || '夜间生成设置保存失败，请重试'
  } finally {
    automationSaving.value = false
  }
}

function reloadAll() {
  if (canReadOperations.value) reloadOperations()
  if (canReadFeedback.value) feedback.reload()
  if (canReadMonitor.value) monitor.reload()
}

const anyLoading = computed(
  () =>
    (canReadOperations.value && opsStatus.value === 'loading') ||
    (canReadFeedback.value && feedback.status === 'loading') ||
    (canReadMonitor.value && monitor.status === 'loading')
)

watch(
  [
    () => userStore.getUser.id,
    canReadOperations,
    active,
    activeRange,
    pageNo,
    pageSize,
    opsRefreshSeq
  ],
  async ([userId, permitted, visible, [from, through], currentPage, currentSize], _, onCleanup) => {
    if (!userId || !permitted) {
      dashboard.value = undefined
      draftBaseRevision.value = null
      automationError.value = ''
      automationConflict.value = false
      forceSyncAutomationDraft = false
      return
    }
    if (!visible) return
    let current = true
    onCleanup(() => (current = false))
    opsStatus.value = 'loading'
    try {
      const data = await getOperationsDashboard({
        from,
        through,
        pageNo: currentPage,
        pageSize: Math.min(50, Math.max(1, currentSize))
      })
      if (!current) return
      const existingAutomation = dashboard.value?.automation
      const latestAutomation =
        existingAutomation && existingAutomation.revision > data.automation.revision
          ? existingAutomation
          : data.automation
      const hadNoData = !existingAutomation
      dashboard.value = { ...data, automation: latestAutomation }
      opsStatus.value = 'ready'
      const shouldForceSync = forceSyncAutomationDraft || hadNoData
      forceSyncAutomationDraft = false
      if (shouldForceSync) {
        syncAutomationDraft(true)
        automationConflict.value = false
      } else {
        syncAutomationDraft(false)
      }
    } catch {
      if (current) opsStatus.value = 'error'
    }
  },
  { immediate: true }
)

const quotaPercent = computed(() => {
  const d = dashboard.value
  if (!d || d.todayCalls == null || d.dailyLimit == null || d.dailyLimit <= 0) return null
  return Math.min(100, Math.round((d.todayCalls / d.dailyLimit) * 100))
})

const quotaStatus = computed<'success' | 'warning' | 'exception'>(() => {
  const d = dashboard.value
  if (!d || d.dailyLimit == null || d.dailyLimit <= 0 || d.todayCalls == null) return 'success'
  if (d.todayCalls >= d.dailyLimit) return 'exception'
  if (d.todayCalls / d.dailyLimit >= 0.8) return 'warning'
  return 'success'
})

const quotaTag = computed<{
  label: string
  type: 'success' | 'warning' | 'danger' | 'info'
} | null>(() => {
  const d = dashboard.value
  if (!d) return null
  if (d.dailyLimit === 0) return { label: '已暂停', type: 'danger' }
  if (
    d.dailyLimit != null &&
    d.dailyLimit > 0 &&
    d.todayCalls != null &&
    d.todayCalls >= d.dailyLimit
  ) {
    return { label: '已达上限', type: 'danger' }
  }
  return null
})

const accountMeta = computed(() =>
  dashboard.value ? accountStateMeta(dashboard.value.account.state) : null
)

const hasHistoricalGoCost = computed(() => {
  const d = dashboard.value
  return Boolean(d && (d.allowance !== null || d.listCost !== null))
})

const showDetailGoColumn = computed(() =>
  Boolean(dashboard.value?.list.some((row) => row.allowance !== null || row.listCost !== null))
)

const opsAlerts = computed<{ key: string; tone: 'warning' | 'danger'; text: string }[]>(() => {
  const d = dashboard.value
  if (!d) return []
  const items: { key: string; tone: 'warning' | 'danger'; text: string }[] = []
  if (!d.configured) {
    items.push({ key: 'config', tone: 'danger', text: '模型未配置' })
  }
  if (quotaTag.value) {
    items.push({ key: 'quota', tone: 'danger', text: `今日外发${quotaTag.value.label}` })
  }
  const mismatchCount = d.bills.reduce((sum, bill) => sum + (bill.mismatches || 0), 0)
  if (mismatchCount > 0) {
    items.push({ key: 'mismatch', tone: 'danger', text: `账单差异 ${formatInt(mismatchCount)} 笔` })
  }
  if (d.account.state === 'NO_BALANCE') {
    items.push({ key: 'balance', tone: 'danger', text: '官方余额无可用余额' })
  } else if (d.account.state === 'UNAVAILABLE') {
    items.push({ key: 'balance', tone: 'warning', text: '官方余额暂未取到' })
  }
  if (d.pendingBills > 0) {
    items.push({
      key: 'pending',
      tone: 'warning',
      text: `待核账单 ${formatInt(d.pendingBills)} 笔`
    })
  }
  return items
})
</script>

<template>
  <div class="workplace">
    <header class="workplace-header">
      <div class="workplace-heading">
        <h1>运营看板</h1>
        <p v-if="dashboard?.generatedAt" class="workplace-meta">
          更新于 {{ beijingTime(dashboard.generatedAt) }}（北京时间）
        </p>
      </div>
      <div v-if="canReadOperations || canReadFeedback || canReadMonitor" class="workplace-controls">
        <template v-if="canReadOperations">
          <div class="preset-group" role="group" aria-label="快捷日期范围">
            <button
              v-for="preset in RANGE_PRESETS"
              :key="preset.days"
              type="button"
              class="preset-btn"
              :class="{ 'is-active': activePresetDays === preset.days }"
              :aria-pressed="activePresetDays === preset.days"
              @click="applyPreset(preset.days)"
            >
              {{ preset.label }}
            </button>
          </div>
          <el-date-picker
            v-model="dateRange"
            type="daterange"
            size="default"
            value-format="YYYY-MM-DD"
            :clearable="false"
            range-separator="至"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            class="range-picker"
            @change="handleRangeChange"
          />
        </template>
        <el-button :loading="anyLoading" @click="reloadAll">刷新</el-button>
      </div>
    </header>

    <el-alert v-if="rangeError" type="warning" :title="rangeError" show-icon :closable="false" />

    <template v-if="canReadOperations">
      <el-alert
        v-if="opsStatus === 'error' && !dashboard"
        type="error"
        title="运营看板读取失败，请重试"
        show-icon
        :closable="false"
      >
        <template #default>
          <el-button type="primary" link @click="reloadOperations()">重新读取</el-button>
        </template>
      </el-alert>
      <el-alert
        v-else-if="opsStatus === 'error' && dashboard"
        type="warning"
        title="最新数据刷新失败，当前展示上次读取结果"
        show-icon
        :closable="false"
      >
        <template #default>
          <el-button type="primary" link @click="reloadOperations()">重新刷新</el-button>
        </template>
      </el-alert>
    </template>

    <section v-if="hasAttentionSources" class="attention-board" aria-labelledby="attention-heading">
      <header class="attention-head">
        <h2 id="attention-heading">需要关注</h2>
      </header>
      <div class="attention-grid">
        <article v-if="canReadOperations" class="attention-tile">
          <div class="attention-tile__head">
            <h3>运营提醒</h3>
          </div>
          <div class="attention-tile__body">
            <template v-if="dashboard">
              <ul v-if="opsAlerts.length" class="attention-alert-list">
                <li
                  v-for="alert in opsAlerts"
                  :key="alert.key"
                  class="attention-alert-chip"
                  :class="`attention-alert-chip--${alert.tone}`"
                >
                  <span class="attention-alert-chip__dot" aria-hidden="true"></span>
                  <span>{{ alert.text }}</span>
                </li>
              </ul>
              <p v-else class="attention-ok">
                <span class="attention-ok__dot" aria-hidden="true"></span>
                <span>运营概览暂无异常提醒</span>
              </p>
            </template>
            <p
              v-else
              class="attention-state"
              :class="{ 'attention-state--danger': opsStatus === 'error' }"
            >
              {{ opsStatus === 'error' ? '运营数据读取失败' : '正在读取运营数据…' }}
            </p>
          </div>
          <footer v-if="canOpenIntel" class="attention-tile__foot">
            <router-link class="card-link" :to="{ name: 'CaiyiIntel' }">查看运营配置</router-link>
          </footer>
        </article>

        <article v-if="canReadFeedback" class="attention-tile" aria-live="polite">
          <div class="attention-tile__head">
            <h3>待处理反馈</h3>
            <el-button
              text
              type="primary"
              size="small"
              :loading="feedback.status === 'loading'"
              @click="feedback.reload"
            >
              {{ feedback.status === 'error' ? '重试' : '刷新' }}
            </el-button>
          </div>
          <div class="attention-tile__body">
            <template v-if="feedback.result">
              <p v-if="feedback.result.count" class="attention-metric">
                <strong class="attention-metric__value attention-metric__value--warning">
                  {{ formatInt(feedback.result.count) }}
                </strong>
                <span class="attention-metric__unit">条待处理</span>
              </p>
              <p v-else class="attention-ok">
                <span class="attention-ok__dot" aria-hidden="true"></span>
                <span>暂无待处理反馈</span>
              </p>
              <small class="attention-time">读取于 {{ feedback.result.time }}（北京时间）</small>
            </template>
            <p
              v-else
              class="attention-state"
              :class="{ 'attention-state--danger': feedback.status === 'error' }"
            >
              {{ feedback.status === 'error' ? '反馈读取失败，请重试' : '正在读取反馈…' }}
            </p>
          </div>
          <footer class="attention-tile__foot">
            <router-link
              class="card-link"
              :to="{ name: 'CaiyiDiscussion', query: { tab: 'feedback' } }"
            >
              查看用户反馈
            </router-link>
          </footer>
        </article>

        <article v-if="canReadMonitor" class="attention-tile" aria-live="polite">
          <div class="attention-tile__head">
            <h3>近 24 小时采集异常</h3>
            <el-button
              text
              type="primary"
              size="small"
              :loading="monitor.status === 'loading'"
              @click="monitor.reload"
            >
              {{ monitor.status === 'error' ? '重试' : '刷新' }}
            </el-button>
          </div>
          <div class="attention-tile__body">
            <template v-if="monitor.result">
              <p v-if="monitor.result.count" class="attention-metric">
                <strong class="attention-metric__value attention-metric__value--danger">
                  {{ formatInt(monitor.result.count) }}
                </strong>
                <span class="attention-metric__unit">个渠道出现失败</span>
              </p>
              <p v-else class="attention-ok">
                <span class="attention-ok__dot" aria-hidden="true"></span>
                <span>暂无失败或部分异常的渠道</span>
              </p>
              <small class="attention-time">概览更新于 {{ monitor.result.time }}（北京时间）</small>
            </template>
            <p
              v-else
              class="attention-state"
              :class="{ 'attention-state--danger': monitor.status === 'error' }"
            >
              {{ monitor.status === 'error' ? '监控概览读取失败，请重试' : '正在读取监控概览…' }}
            </p>
          </div>
          <footer class="attention-tile__foot">
            <router-link class="card-link" :to="{ name: 'CaiyiMonitor' }">查看运行监控</router-link>
          </footer>
        </article>
      </div>
    </section>

    <template v-if="canReadOperations">
      <section
        v-if="!dashboard && opsStatus === 'loading'"
        class="ops-overview-grid"
        aria-busy="true"
      >
        <el-card v-for="n in 3" :key="n" class="board-card" shadow="never">
          <el-skeleton :rows="3" animated />
        </el-card>
      </section>

      <!-- 核心指标区：LLM 账单 / 平台出刊与夜间生成 / 模型与官方余额 -->
      <section v-if="dashboard" class="ops-overview-grid" aria-label="核心运营概览">
        <!-- LLM 账单 -->
        <el-card class="board-card" shadow="never">
          <header class="card-header">
            <h2>LLM 账单</h2>
            <el-tag
              size="small"
              :type="dashboard.pendingBills > 0 ? 'warning' : 'info'"
              effect="light"
            >
              待核 {{ formatInt(dashboard.pendingBills) }} 笔
            </el-tag>
          </header>

          <div class="card-main">
            <div v-if="dashboard.bills.length" class="bill-list">
              <div v-for="bill in dashboard.bills" :key="bill.currency" class="bill-row">
                <div class="bill-primary">
                  <span class="currency-badge">{{ bill.currency }}</span>
                  <div class="bill-head-meta">
                    <span
                      >已核 {{ formatInt(bill.reconciled) }} / {{ formatInt(bill.calls) }} 笔</span
                    >
                    <el-tag v-if="bill.mismatches > 0" size="small" type="danger" effect="light">
                      差异 {{ formatInt(bill.mismatches) }} 笔
                    </el-tag>
                  </div>
                </div>
                <dl class="bill-amounts-grid">
                  <div>
                    <dt>回传实扣</dt>
                    <dd>{{ formatAmount(bill.amount) }}</dd>
                  </div>
                  <div>
                    <dt>峰谷估算</dt>
                    <dd>{{ formatAmount(bill.estimatedAmount) }}</dd>
                  </div>
                  <div>
                    <dt>已核账单</dt>
                    <dd>{{ formatAmount(bill.billedAmount) }}</dd>
                  </div>
                </dl>
              </div>
            </div>

            <dl v-if="hasHistoricalGoCost" class="go-cost-grid">
              <div v-if="dashboard.allowance !== null" class="go-cost-item">
                <dt>历史 Go 额度</dt>
                <dd>{{ formatAmount(dashboard.allowance, 'USD') }}</dd>
              </div>
              <div v-if="dashboard.listCost !== null" class="go-cost-item">
                <dt>历史 Go 标价</dt>
                <dd>{{ formatAmount(dashboard.listCost, 'USD') }}</dd>
              </div>
            </dl>

            <p v-if="!dashboard.bills.length && !hasHistoricalGoCost" class="panel-empty">
              区间内暂无账单记录
            </p>
            <p v-else-if="!dashboard.bills.length" class="panel-empty"> 暂无回传实扣与估算账单 </p>
          </div>

          <footer v-if="canOpenIntel" class="card-footer card-footer--end">
            <router-link class="card-link" :to="{ name: 'CaiyiIntel' }"> 情报管理 </router-link>
          </footer>
        </el-card>

        <!-- 平台出刊与夜间生成 -->
        <el-card class="board-card" shadow="never">
          <header class="card-header">
            <h2>平台出刊</h2>
            <div class="status-tags">
              <el-tag
                size="small"
                :type="dashboard.publishingEnabled ? 'success' : 'info'"
                effect="light"
              >
                出刊{{ dashboard.publishingEnabled ? '开启' : '关闭' }}
              </el-tag>
              <el-tag
                size="small"
                :type="dashboard.automaticPublishing ? 'success' : 'warning'"
                effect="light"
              >
                自动发刊{{ dashboard.automaticPublishing ? '开启' : '未开启' }}
              </el-tag>
            </div>
          </header>

          <div class="card-main">
            <dl class="pub-metrics">
              <div class="pub-metric">
                <dt>赛前</dt>
                <dd>{{ formatInt(dashboard.publications.prematch) }}</dd>
              </div>
              <div class="pub-metric">
                <dt>复盘</dt>
                <dd>{{ formatInt(dashboard.publications.reviews) }}</dd>
              </div>
              <div class="pub-metric">
                <dt>日报</dt>
                <dd>{{ formatInt(dashboard.publications.editions) }}</dd>
              </div>
            </dl>

            <div class="automation-section">
              <div class="automation-header">
                <span class="automation-title">夜间生成</span>
                <span class="automation-scope">18:00–09:00 新稿/复盘</span>
              </div>

              <div v-if="canUpdateOperations" class="automation-controls">
                <el-switch
                  v-model="automationDraft.enabled"
                  :disabled="automationBusy"
                  size="small"
                  aria-label="夜间生成开关"
                />
                <el-select
                  v-model="automationDraft.intervalMinutes"
                  size="small"
                  :disabled="automationBusy"
                  class="interval-select"
                  aria-label="夜间生成最短间隔"
                >
                  <el-option
                    v-for="minutes in intervalOptions"
                    :key="minutes"
                    :label="`间隔 ${minutes} 分钟`"
                    :value="minutes"
                  />
                </el-select>
                <el-button
                  type="primary"
                  size="small"
                  :disabled="!automationDirty || automationBusy"
                  :loading="automationSaving"
                  @click="saveAutomationSettings"
                >
                  保存
                </el-button>
                <el-button
                  v-if="automationDirty && !automationBusy"
                  text
                  size="small"
                  @click="resetAutomationDraft"
                >
                  还原
                </el-button>
              </div>
              <div v-else class="automation-readonly">
                <el-tag
                  size="small"
                  :type="dashboard.automation.enabled ? 'success' : 'info'"
                  effect="light"
                >
                  {{ dashboard.automation.enabled ? '已开启' : '已关闭' }}
                </el-tag>
                <span>最短间隔 {{ dashboard.automation.intervalMinutes }} 分钟</span>
              </div>

              <div
                v-if="
                  (dashboard.automation.enabled && dashboard.automation.nextWindowAt) ||
                  dashboard.automation.lastStartedAt
                "
                class="automation-times tabular"
              >
                <span v-if="dashboard.automation.enabled && dashboard.automation.nextWindowAt">
                  下次可用：{{ beijingTime(dashboard.automation.nextWindowAt) }}
                </span>
                <span v-if="dashboard.automation.lastStartedAt">
                  上次：{{ beijingTime(dashboard.automation.lastStartedAt) }}
                </span>
              </div>

              <el-alert
                v-if="automationError"
                type="error"
                :title="automationError"
                :closable="false"
                class="automation-alert"
              >
                <template #default>
                  <el-button
                    type="primary"
                    link
                    size="small"
                    @click="reloadOperations(automationConflict)"
                  >
                    {{ automationConflict ? '刷新最新配置' : '重新读取' }}
                  </el-button>
                </template>
              </el-alert>
            </div>
          </div>

          <footer class="card-footer card-footer--split">
            <span class="footer-meta">区间发布版次</span>
            <router-link v-if="canOpenIntel" class="card-link" :to="{ name: 'CaiyiIntel' }">
              出刊管理
            </router-link>
          </footer>
        </el-card>

        <!-- 模型、今日配额与官方余额 -->
        <el-card class="board-card" shadow="never">
          <header class="card-header">
            <h2>模型与余额</h2>
            <div class="status-tags">
              <el-tag
                size="small"
                :type="dashboard.configured ? 'success' : 'danger'"
                effect="light"
              >
                {{ dashboard.configured ? '已配置' : '未配置' }}
              </el-tag>
              <el-tag v-if="quotaTag" size="small" :type="quotaTag.type" effect="light">
                {{ quotaTag.label }}
              </el-tag>
            </div>
          </header>

          <div class="card-main">
            <code class="model-ref">{{ dashboard.model || '—' }}</code>
            <div class="quota-row">
              <span class="quota-label">今日外发 / 每日上限</span>
              <strong class="quota-value">
                {{ formatInt(dashboard.todayCalls) }}
                <span class="quota-sep">/</span>
                {{ formatDailyLimit(dashboard.dailyLimit) }}
              </strong>
            </div>
            <el-progress
              v-if="quotaPercent !== null"
              :percentage="quotaPercent"
              :status="quotaStatus"
              :show-text="false"
              :stroke-width="6"
            />

            <div class="account-section">
              <div class="account-header">
                <span class="account-title">官方余额</span>
                <el-tag v-if="accountMeta" size="small" :type="accountMeta.type" effect="light">
                  {{ accountMeta.label }}
                </el-tag>
              </div>

              <div
                v-if="
                  (dashboard.account.state === 'AVAILABLE' ||
                    dashboard.account.state === 'NO_BALANCE') &&
                  dashboard.account.balances.length
                "
                class="balance-list"
              >
                <div
                  v-for="item in dashboard.account.balances"
                  :key="item.currency"
                  class="balance-row"
                >
                  <div class="balance-top">
                    <span class="currency-badge">{{ item.currency }}</span>
                    <strong class="balance-total">{{ formatAmount(item.total) }}</strong>
                  </div>
                  <div class="balance-sub tabular">
                    <span>赠金 {{ formatAmount(item.granted) }}</span>
                    <span>充值 {{ formatAmount(item.toppedUp) }}</span>
                  </div>
                </div>
              </div>
              <p v-else class="panel-empty">{{ accountMeta?.emptyText || '官方余额暂未取到' }}</p>
            </div>
          </div>
        </el-card>
      </section>
    </template>

    <!-- 快捷入口 -->
    <el-card class="shortcuts-card" shadow="never">
      <header class="card-header">
        <h2>快捷入口</h2>
      </header>
      <nav v-if="shortcuts.length" class="shortcuts-grid" aria-label="快捷入口">
        <router-link v-for="item in shortcuts" :key="item.name" class="shortcut-item" :to="item.to">
          <span class="shortcut-title">{{ item.title }}</span>
          <span class="shortcut-arrow" aria-hidden="true">→</span>
        </router-link>
      </nav>
      <p v-else class="shortcuts-empty">当前账号暂无可用的运营菜单</p>
    </el-card>

    <template v-if="canReadOperations && dashboard">
      <!-- 调用量趋势 -->
      <el-card class="board-card" shadow="never">
        <header class="card-header">
          <div class="section-title-group">
            <h2>调用量趋势</h2>
            <span class="range-badge">{{ dashboard.from }} 至 {{ dashboard.through }}</span>
          </div>
          <dl class="trend-summary-pills">
            <div>
              <dt>外发</dt>
              <dd>{{ formatInt(dashboard.usage.calls) }}</dd>
            </div>
            <div>
              <dt>HTTP 响应</dt>
              <dd>{{ formatInt(dashboard.usage.responses) }}</dd>
            </div>
            <div>
              <dt>HTTP 异常</dt>
              <dd :class="{ 'text-danger': dashboard.usage.httpErrors > 0 }">
                {{ formatInt(dashboard.usage.httpErrors) }}
              </dd>
            </div>
            <div>
              <dt>传输失败</dt>
              <dd :class="{ 'text-danger': dashboard.usage.transportFailures > 0 }">
                {{ formatInt(dashboard.usage.transportFailures) }}
              </dd>
            </div>
            <div>
              <dt>复用</dt>
              <dd>{{ formatInt(dashboard.usage.reused) }}</dd>
            </div>
            <div>
              <dt>总 Token</dt>
              <dd>{{ formatInt(dashboard.usage.totalTokens) }}</dd>
            </div>
            <div v-if="dashboard.unattributedResponses > 0">
              <dt>未归属响应</dt>
              <dd class="text-warning">{{ formatInt(dashboard.unattributedResponses) }}</dd>
            </div>
          </dl>
        </header>

        <LlmTrendChart :daily="dashboard.daily" :loading="opsStatus === 'loading'" />
      </el-card>

      <!-- 调用明细分页 -->
      <el-card class="board-card" shadow="never">
        <header class="card-header">
          <div class="section-title-group">
            <h2>调用明细</h2>
            <span class="range-badge">共 {{ formatInt(dashboard.total) }} 条</span>
          </div>
        </header>

        <div v-if="isNarrow" v-loading="opsStatus === 'loading'" class="call-cards">
          <ul v-if="dashboard.list.length" class="call-list" aria-label="调用明细列表">
            <li
              v-for="row in dashboard.list"
              :key="`${row.executionId}-${row.dispatchedAt}`"
              class="call-card"
            >
              <header class="call-card__head">
                <div class="call-card__status">
                  <el-tag size="small" :type="outcomeMeta(row.outcome).type" effect="light">
                    {{ outcomeMeta(row.outcome).label }}
                  </el-tag>
                  <span v-if="row.httpStatus != null" class="http-code tabular">
                    {{ row.httpStatus }}
                  </span>
                  <span class="call-card__kind">{{ kindLabel(row.kind) }}</span>
                  <el-tag v-if="row.historical" size="small" type="info" effect="plain">
                    历史
                  </el-tag>
                </div>
                <span class="call-card__time tabular">
                  {{ beijingTime(row.dispatchedAt) }}
                </span>
              </header>
              <p class="call-card__exec mono">{{ row.executionId }}</p>
              <dl class="call-card__grid">
                <div class="call-card__field call-card__field--wide">
                  <dt>模型</dt>
                  <dd class="mono">{{ row.model || '—' }}</dd>
                </div>
                <div class="call-card__field">
                  <dt>耗时</dt>
                  <dd class="tabular">{{ formatDuration(row.durationMs) }}</dd>
                </div>
                <div class="call-card__field">
                  <dt>计费来源</dt>
                  <dd>{{ row.billingSource?.trim() || '—' }}</dd>
                </div>
                <div class="call-card__field call-card__field--wide">
                  <dt>Token（总 / 入 / 出）</dt>
                  <dd class="call-card__tokens tabular">
                    <span>{{ formatInt(row.totalTokens) }}</span>
                    <small
                      v-if="row.inputTokens !== null || row.outputTokens !== null"
                      class="cell-sub"
                    >
                      {{ formatInt(row.inputTokens) }} / {{ formatInt(row.outputTokens) }}
                    </small>
                    <small
                      v-if="row.cacheHitTokens !== null || row.cacheMissTokens !== null"
                      class="cell-sub"
                    >
                      命中 {{ formatInt(row.cacheHitTokens) }} · 未中
                      {{ formatInt(row.cacheMissTokens) }}
                    </small>
                  </dd>
                </div>
                <div class="call-card__field">
                  <dt>峰谷估算</dt>
                  <dd>
                    <el-tag
                      v-if="tariffMeta(row.tariff)"
                      size="small"
                      :type="tariffMeta(row.tariff)!.type"
                      effect="plain"
                    >
                      {{ tariffMeta(row.tariff)!.label }}
                    </el-tag>
                    <span class="tabular">
                      {{ formatDetailAmount(row.estimatedAmount, row.currency || 'CNY') }}
                    </span>
                  </dd>
                </div>
                <div class="call-card__field">
                  <dt>回传实扣</dt>
                  <dd class="tabular">
                    {{ formatDetailAmount(row.reportedAmount, row.currency) }}
                  </dd>
                </div>
                <div
                  v-if="row.allowance !== null || row.listCost !== null"
                  class="call-card__field call-card__field--wide"
                >
                  <dt>历史 Go（USD）</dt>
                  <dd class="call-card__tokens tabular">
                    <span v-if="row.allowance !== null">
                      <small class="cell-sub">额度 </small>
                      {{ formatDetailAmount(row.allowance, 'USD') }}
                    </span>
                    <span v-if="row.listCost !== null">
                      <small class="cell-sub">标价 </small>
                      {{ formatDetailAmount(row.listCost, 'USD') }}
                    </span>
                  </dd>
                </div>
                <div class="call-card__field call-card__field--wide">
                  <dt>已核账单</dt>
                  <dd>
                    <el-tag
                      size="small"
                      :type="billingStateMeta(row.billingState).type"
                      effect="light"
                    >
                      {{ billingStateMeta(row.billingState).label }}
                    </el-tag>
                    <span v-if="row.billedAmount !== null" class="cell-sub tabular">
                      {{ formatDetailAmount(row.billedAmount, row.currency) }}
                    </span>
                  </dd>
                </div>
              </dl>
            </li>
          </ul>
          <el-empty v-else description="所选区间内暂无调用明细" :image-size="56" />
        </div>

        <el-table
          v-else
          v-loading="opsStatus === 'loading'"
          :data="dashboard.list"
          size="small"
          border
          stripe
          class="calls-table"
        >
          <el-table-column label="发起时间（北京时间）" width="160">
            <template #default="{ row }">
              <span class="tabular">{{ beijingTime(row.dispatchedAt) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="执行号" prop="executionId" min-width="132" show-overflow-tooltip>
            <template #default="{ row }">
              <span class="mono">{{ row.executionId }}</span>
            </template>
          </el-table-column>
          <el-table-column label="类型" width="118">
            <template #default="{ row }">
              <div class="cell-inline">
                <span>{{ kindLabel(row.kind) }}</span>
                <el-tag v-if="row.historical" size="small" type="info" effect="plain">
                  历史
                </el-tag>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="模型" min-width="124" show-overflow-tooltip>
            <template #default="{ row }">
              <span class="mono">{{ row.model || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="调用结果" width="136">
            <template #default="{ row }">
              <div class="cell-inline">
                <el-tag size="small" :type="outcomeMeta(row.outcome).type" effect="light">
                  {{ outcomeMeta(row.outcome).label }}
                </el-tag>
                <span v-if="row.httpStatus != null" class="http-code tabular">
                  {{ row.httpStatus }}
                </span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="耗时" width="84" align="right">
            <template #default="{ row }">
              <span class="tabular">{{ formatDuration(row.durationMs) }}</span>
            </template>
          </el-table-column>
          <el-table-column label="Token（总 / 入 / 出）" min-width="148" align="right">
            <template #default="{ row }">
              <div class="token-cell tabular">
                <span>{{ formatInt(row.totalTokens) }}</span>
                <small
                  v-if="row.inputTokens !== null || row.outputTokens !== null"
                  class="cell-sub"
                >
                  {{ formatInt(row.inputTokens) }} / {{ formatInt(row.outputTokens) }}
                </small>
                <small
                  v-if="row.cacheHitTokens !== null || row.cacheMissTokens !== null"
                  class="cell-sub"
                >
                  命中 {{ formatInt(row.cacheHitTokens) }} · 未中
                  {{ formatInt(row.cacheMissTokens) }}
                </small>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="计费来源" width="104" show-overflow-tooltip>
            <template #default="{ row }">
              <span>{{ row.billingSource?.trim() || '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="峰谷估算" min-width="156" align="right">
            <template #default="{ row }">
              <div class="cell-inline cell-inline--end">
                <el-tag
                  v-if="tariffMeta(row.tariff)"
                  size="small"
                  :type="tariffMeta(row.tariff)!.type"
                  effect="plain"
                >
                  {{ tariffMeta(row.tariff)!.label }}
                </el-tag>
                <span class="tabular">
                  {{ formatDetailAmount(row.estimatedAmount, row.currency || 'CNY') }}
                </span>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="回传实扣" min-width="132" align="right">
            <template #default="{ row }">
              <span class="tabular">
                {{ formatDetailAmount(row.reportedAmount, row.currency) }}
              </span>
            </template>
          </el-table-column>
          <el-table-column
            v-if="showDetailGoColumn"
            label="历史 Go（USD）"
            min-width="168"
            align="right"
          >
            <template #default="{ row }">
              <div
                v-if="row.allowance !== null || row.listCost !== null"
                class="token-cell tabular"
              >
                <span v-if="row.allowance !== null">
                  <small class="cell-sub">额度 </small>
                  {{ formatDetailAmount(row.allowance, 'USD') }}
                </span>
                <span v-if="row.listCost !== null">
                  <small class="cell-sub">标价 </small>
                  {{ formatDetailAmount(row.listCost, 'USD') }}
                </span>
              </div>
              <span v-else>—</span>
            </template>
          </el-table-column>
          <el-table-column label="已核账单" min-width="172">
            <template #default="{ row }">
              <div class="cell-inline">
                <el-tag size="small" :type="billingStateMeta(row.billingState).type" effect="light">
                  {{ billingStateMeta(row.billingState).label }}
                </el-tag>
                <span v-if="row.billedAmount !== null" class="cell-sub tabular">
                  {{ formatDetailAmount(row.billedAmount, row.currency) }}
                </span>
              </div>
            </template>
          </el-table-column>
          <template #empty>
            <el-empty description="所选区间内暂无调用明细" :image-size="56" />
          </template>
        </el-table>

        <div v-if="dashboard.total > 0" class="pager-bar">
          <el-pagination
            v-model:current-page="pageNo"
            v-model:page-size="pageSize"
            :page-sizes="[...PAGE_SIZE_OPTIONS]"
            :total="dashboard.total"
            :small="isNarrow"
            :pager-count="isNarrow ? 5 : 7"
            background
            layout="total, sizes, prev, pager, next"
            @size-change="handlePageSizeChange"
          />
        </div>
      </el-card>
    </template>
  </div>
</template>

<style scoped>
.workplace {
  display: grid;
  gap: 16px;
  min-width: 0;
}

.workplace-header {
  display: flex;
  padding: clamp(16px, 2vw, 28px);
  background: linear-gradient(112deg, var(--caiyi-obsidian), var(--caiyi-obsidian-elevated));
  border: 1px solid rgb(255 255 255 / 9%);
  border-radius: 14px;
  box-shadow: 0 8px 24px -20px var(--caiyi-obsidian);
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
}

.workplace-heading {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 4px;
}

.workplace-heading h1 {
  margin: 0;
  font-size: clamp(21px, 2.1vw, 28px);
  font-weight: 720;
  line-height: 1.2;
  letter-spacing: -0.025em;
  color: #fff;
}

.workplace-meta {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: rgb(255 255 255 / 70%);
  font-variant-numeric: tabular-nums;
}

.workplace-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  max-width: 100%;
  min-width: 0;
  gap: 10px;
}

.preset-group {
  display: inline-flex;
  padding: 3px;
  background: rgb(255 255 255 / 11%);
  border: 1px solid rgb(255 255 255 / 16%);
  border-radius: 9px;
}

.preset-btn {
  padding: 7px 11px;
  font-size: 13px;
  font-weight: 600;
  color: rgb(255 255 255 / 80%);
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 6px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    box-shadow 0.15s ease;
}

.preset-btn:hover {
  color: #fff;
  background: rgb(255 255 255 / 12%);
}

.preset-btn.is-active {
  color: var(--caiyi-accent-pressed);
  background: #fff;
}

.preset-btn:focus-visible {
  outline: 2px solid #fff;
  outline-offset: 1px;
}

.workplace-controls :deep(.el-range-editor) {
  width: 248px;
  max-width: 100%;
  min-width: 0;
}

/* 需要关注：异常与待办优先展示 */
.attention-board {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 10px;
}

.attention-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  padding: 0 2px;
}

.attention-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 240px), 1fr));
  gap: 1px;
  min-width: 0;
  overflow: hidden;
  background: var(--el-border-color);
  border: 1px solid var(--el-border-color);
  border-radius: 14px;
}

.attention-tile {
  display: flex;
  min-width: 0;
  padding: 14px 18px;
  background: var(--el-bg-color);
  flex-direction: column;
  gap: 10px;
}

.attention-tile__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 10px;
}

.attention-tile h3 {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-regular);
}

.attention-tile__body {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 6px;
}

.attention-alert-list {
  display: flex;
  padding: 0;
  margin: 0;
  list-style: none;
  flex-wrap: wrap;
  gap: 6px;
}

.attention-alert-chip {
  display: inline-flex;
  max-width: 100%;
  padding: 3px 8px;
  font-size: 12px;
  font-weight: 600;
  line-height: 1.4;
  border: 1px solid transparent;
  border-radius: 6px;
  align-items: center;
  gap: 5px;
  overflow-wrap: anywhere;
}

.attention-alert-chip__dot {
  width: 6px;
  height: 6px;
  background: currentcolor;
  border-radius: 999px;
  flex: none;
}

.attention-alert-chip--warning {
  color: var(--el-color-warning);
  background: var(--caiyi-amber-soft);
  border-color: var(--el-color-warning-light-8);
}

.attention-alert-chip--danger {
  color: var(--el-color-danger);
  background: var(--caiyi-accent-soft);
  border-color: var(--caiyi-accent-border);
}

.attention-ok {
  display: flex;
  flex-wrap: wrap;
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
  align-items: center;
  gap: 6px;
}

.attention-ok__dot {
  width: 7px;
  height: 7px;
  background: var(--el-color-success);
  border-radius: 999px;
  box-shadow: 0 0 0 3px var(--el-color-success-light-9);
  flex: none;
}

.attention-metric {
  display: flex;
  flex-wrap: wrap;
  margin: 0;
  align-items: baseline;
  gap: 6px;
}

.attention-metric__value {
  font-size: 26px;
  font-weight: 700;
  line-height: 1.15;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
}

.attention-metric__value--warning {
  color: var(--el-color-warning);
}

.attention-metric__value--danger {
  color: var(--el-color-danger);
}

.attention-metric__unit {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.attention-time {
  font-size: 12px;
  line-height: 1.5;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

.attention-state {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-secondary);
}

.attention-state--danger {
  color: var(--el-color-danger);
}

.attention-tile__foot {
  padding-top: 10px;
  border-top: 1px solid var(--el-border-color-extra-light);
}

.ops-overview-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 296px), 1fr));
  gap: 16px;
  min-width: 0;
}

.board-card,
.shortcuts-card {
  border-color: var(--el-border-color);
  border-radius: 14px;
}

.board-card :deep(.el-card__body),
.shortcuts-card :deep(.el-card__body) {
  display: flex;
  height: 100%;
  padding: 18px 20px;
  flex-direction: column;
  gap: 14px;
  box-sizing: border-box;
}

.card-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  overflow-wrap: anywhere;
}

.section-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}

.range-badge {
  padding: 2px 8px;
  font-size: 11px;
  font-weight: 600;
  color: var(--el-text-color-secondary);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
  font-variant-numeric: tabular-nums;
}

h2 {
  display: inline-flex;
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  line-height: 1.35;
  color: var(--el-text-color-primary);
  align-items: center;
  gap: 8px;
}

.attention-head h2::before {
  display: inline-block;
  width: 3px;
  height: 14px;
  background: var(--el-color-primary);
  border-radius: 999px;
  content: '';
}

.card-main {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 12px;
}

.status-tags {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

/* LLM 账单 */
.bill-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.bill-row {
  display: flex;
  padding: 12px 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  flex-direction: column;
  gap: 8px;
}

.bill-primary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}

.currency-badge {
  display: inline-flex;
  padding: 1px 6px;
  font-size: 12px;
  font-weight: 700;
  line-height: 1.4;
  letter-spacing: 0.04em;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 5px;
  align-items: center;
}

.bill-head-meta {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

.bill-amounts-grid {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
  margin: 0;
}

.bill-amounts-grid dt {
  font-size: 11px;
  color: var(--el-text-color-secondary);
}

.bill-amounts-grid dd {
  margin: 2px 0 0;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.35;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.bill-amounts-grid > div:first-child dd {
  font-size: 16px;
  font-weight: 700;
}

.go-cost-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
}

.go-cost-item {
  display: flex;
  padding: 10px 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  flex-direction: column;
  gap: 4px;
}

.go-cost-item dt {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.go-cost-item dd {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

/* 平台出刊 */
.pub-metrics {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 10px;
  margin: 0;
}

.pub-metric {
  display: flex;
  padding: 12px 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  flex-direction: column;
  gap: 6px;
}

.pub-metric dt {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.pub-metric dd {
  margin: 0;
  font-size: 26px;
  font-weight: 800;
  line-height: 1.15;
  letter-spacing: -0.02em;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

/* 模型与配额 */
.model-ref {
  display: inline-block;
  max-width: 100%;
  padding: 4px 10px;
  overflow: hidden;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  text-overflow: ellipsis;
  white-space: nowrap;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 7px;
  align-self: flex-start;
}

.quota-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 12px;
}

.quota-label {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.quota-value {
  font-size: 18px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
}

.quota-sep {
  margin: 0 4px;
  font-weight: 400;
  color: var(--el-text-color-placeholder);
}

/* 夜间生成 */
.automation-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  margin-top: auto;
  border-top: 1px solid var(--el-border-color-extra-light);
}

.automation-header {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 8px;
}

.automation-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.automation-scope {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.automation-controls,
.automation-readonly {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.interval-select {
  width: 128px;
}

.automation-times {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 12px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

.automation-alert {
  padding: 6px 10px;
}

/* 官方余额 */
.account-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding-top: 10px;
  margin-top: auto;
  border-top: 1px solid var(--el-border-color-extra-light);
}

.account-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.account-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.balance-list {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.balance-row {
  display: flex;
  padding: 10px 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  flex-direction: column;
  gap: 4px;
}

.balance-top {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
}

.balance-total {
  font-size: 18px;
  font-weight: 700;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.balance-sub {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 14px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

/* 趋势汇总条 */
.trend-summary-pills {
  display: flex;
  margin: 0;
  flex-wrap: wrap;
  gap: 6px 8px;
}

.trend-summary-pills > div {
  display: inline-flex;
  padding: 4px 10px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  align-items: baseline;
  gap: 6px;
}

.trend-summary-pills dt {
  font-size: 11px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.trend-summary-pills dd {
  margin: 0;
  font-size: 13px;
  font-weight: 700;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

/* 明细表格与窄屏卡片 */
.calls-table {
  width: 100%;
}

.tabular {
  font-variant-numeric: tabular-nums;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
}

.cell-inline {
  display: inline-flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.cell-inline--end {
  justify-content: flex-end;
}

.http-code {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.token-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-end;
  line-height: 1.35;
}

.cell-sub {
  font-size: 11px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
}

.call-cards {
  min-width: 0;
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.call-cards :deep(.el-empty) {
  padding: 12px 0;
}

.call-list {
  display: flex;
  padding: 0;
  margin: 0;
  list-style: none;
  flex-direction: column;
}

.call-card {
  display: flex;
  padding: 12px;
  border-bottom: 1px solid var(--el-border-color-lighter);
  flex-direction: column;
  gap: 8px;
}

.call-card:last-child {
  border-bottom: 0;
}

.call-card__head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}

.call-card__status {
  display: inline-flex;
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.call-card__kind {
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.call-card__time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.call-card__exec {
  margin: 0;
  font-size: 11px;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.call-card__grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 12px;
  margin: 0;
}

.call-card__field {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
}

.call-card__field--wide {
  grid-column: 1 / -1;
}

.call-card__field dt {
  font-size: 11px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.call-card__field dd {
  display: flex;
  flex-wrap: wrap;
  margin: 0;
  font-size: 13px;
  line-height: 1.45;
  color: var(--el-text-color-primary);
  align-items: center;
  gap: 4px 6px;
  overflow-wrap: anywhere;
}

.call-card__tokens {
  flex-direction: column;
  align-items: flex-start;
  gap: 2px;
}

.pager-bar {
  display: flex;
  justify-content: flex-end;
  padding-top: 4px;
}

.text-danger {
  color: var(--el-color-danger) !important;
}

.text-warning {
  color: var(--el-color-warning) !important;
}

.panel-empty {
  margin: 6px 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-secondary);
}

.card-footer {
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-extra-light);
}

.card-footer--split {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.card-footer--end {
  display: flex;
  justify-content: flex-end;
}

.footer-meta {
  font-size: 12px;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-secondary);
}

.card-link {
  display: inline-flex;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-color-primary);
  text-decoration: none;
  align-items: center;
  transition: color 0.15s ease;
}

.card-link:hover {
  color: var(--el-color-primary-light-3);
  text-decoration: underline;
}

.card-link:focus-visible {
  color: var(--el-color-primary);
  text-decoration: underline;
  border-radius: 3px;
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.shortcuts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 144px), 1fr));
  gap: 10px;
}

.shortcut-item {
  display: flex;
  min-height: 42px;
  padding: 9px 12px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  text-align: left;
  text-decoration: none;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 9px;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.shortcut-title {
  overflow-wrap: anywhere;
}

.shortcut-arrow {
  font-size: 13px;
  line-height: 1;
  color: var(--el-text-color-placeholder);
  flex: none;
  transition:
    color 0.15s ease,
    transform 0.15s ease;
}

.shortcut-item:hover {
  color: var(--el-color-primary);
  background: var(--caiyi-accent-soft);
  border-color: var(--caiyi-accent-border);
}

.shortcut-item:hover .shortcut-arrow {
  color: var(--el-color-primary);
  transform: translateX(2px);
}

.shortcut-item:focus-visible {
  color: var(--el-color-primary);
  background: var(--caiyi-accent-soft);
  border-color: var(--el-color-primary);
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}

.shortcut-item:focus-visible .shortcut-arrow {
  color: var(--el-color-primary);
  transform: translateX(2px);
}

.shortcuts-empty {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

@media (width <= 1220px) and (width >= 769px) {
  .ops-overview-grid > :last-child:nth-child(odd) {
    grid-column: 1 / -1;
  }
}

@media (width <= 768px) {
  .workplace {
    gap: 12px;
  }

  .workplace-header {
    padding: 14px 16px;
  }

  .workplace-heading {
    width: 100%;
  }

  .workplace-controls {
    width: 100%;
  }

  .workplace-controls :deep(.el-range-editor) {
    order: 2;
    width: 100%;
    max-width: none;
    flex: 1 0 100%;
  }

  .workplace-controls :deep(.el-button) {
    margin-left: auto;
  }

  .ops-overview-grid {
    gap: 12px;
  }

  .board-card :deep(.el-card__body),
  .shortcuts-card :deep(.el-card__body) {
    padding: 16px;
  }

  .attention-grid {
    gap: 8px;
  }

  .attention-tile {
    padding: 12px 14px;
    gap: 8px;
  }

  .attention-tile__body {
    flex-flow: row wrap;
    align-items: baseline;
    gap: 4px 10px;
  }

  .attention-metric__value {
    font-size: 22px;
  }

  .attention-tile__foot {
    padding-top: 8px;
  }

  .attention-time {
    font-size: 11px;
  }

  .pager-bar {
    justify-content: center;
  }

  .pager-bar :deep(.el-pagination) {
    justify-content: center;
  }
}

@media (width <= 640px) {
  .board-card :deep(.el-card__body),
  .shortcuts-card :deep(.el-card__body) {
    padding: 14px;
    gap: 12px;
  }

  .bill-amounts-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
    gap: 8px 10px;
  }

  .bill-amounts-grid > div:first-child {
    grid-column: 1 / -1;
  }

  .pub-metrics {
    gap: 8px;
  }

  .pub-metric {
    padding: 10px;
  }

  .pub-metric dd {
    font-size: 24px;
  }

  .trend-summary-pills {
    display: grid;
    width: 100%;
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .trend-summary-pills > div {
    justify-content: space-between;
  }

  .shortcuts-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .call-card__grid {
    gap: 8px 10px;
  }
}

@media (prefers-reduced-motion: reduce) {
  .preset-btn,
  .card-link,
  .shortcut-item,
  .shortcut-arrow {
    transition: none;
  }

  .shortcut-item:hover .shortcut-arrow,
  .shortcut-item:focus-visible .shortcut-arrow {
    transform: none;
  }
}
</style>
