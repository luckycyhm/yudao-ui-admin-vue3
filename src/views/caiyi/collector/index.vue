<template>
  <ContentWrap class="caiyi-collector-page">
    <header class="page-header">
      <div class="page-title-area">
        <h2 class="page-title">采集管理</h2>
        <span role="status" class="page-subtitle">
          {{
            loadingOverview
              ? '正在读取调度与发布情况…'
              : readAt
                ? '读取于 ' + fmt(readAt) + '（北京时间）'
                : '尚未取得概况'
          }}
        </span>
      </div>
      <el-button type="primary" plain :loading="loadingOverview" @click="load">刷新状态</el-button>
    </header>

    <el-alert
      v-if="overviewProblem"
      type="warning"
      show-icon
      :closable="false"
      :title="overviewProblem"
      class="mb-12px"
    />

    <div class="kpi-grid" :aria-busy="loadingOverview">
      <section class="kpi-card">
        <span class="kpi-label">已发布比赛</span>
        <strong class="kpi-value">{{ published?.fixtureCount ?? '—' }}</strong>
      </section>
      <section class="kpi-card" :class="{ 'kpi-card-warn': published?.gapLinks?.length }">
        <span class="kpi-label">当前缺口</span>
        <strong class="kpi-value" :class="{ warning: published?.gapLinks?.length }">
          {{ published?.gapLinks?.length ?? '—' }}
        </strong>
      </section>
      <section class="kpi-card kpi-card-wide">
        <span class="kpi-label">最近发布</span>
        <strong class="kpi-value kpi-value-time">{{ fmt(published?.publishedAt) }}</strong>
        <span v-if="published?.publicationId" class="publication-id">{{
          published.publicationId
        }}</span>
      </section>
      <section class="kpi-card" :class="{ 'kpi-card-ok': status?.health.status === 'UP' }">
        <span class="kpi-label">数据服务</span>
        <strong class="kpi-value" :class="{ 'text-ok': status?.health.status === 'UP' }">{{
          status?.health.status === 'UP' ? '连接正常' : status?.health.status || '状态未知'
        }}</strong>
      </section>
    </div>

    <section class="panel-card" aria-label="调度与资源">
      <div class="section-heading">
        <div class="section-title-group">
          <h3 class="section-title">调度与资源</h3>
          <el-tag v-if="resources" size="small" :type="resources.paused ? 'warning' : 'success'">
            {{ resources.paused ? '队列已暂停' : '队列已开启' }}
          </el-tag>
        </div>
        <div v-if="resources" v-hasPermi="['caiyi:collector:update']" class="control-button">
          <el-button
            v-if="resources.paused"
            size="small"
            type="primary"
            :disabled="loadingOverview"
            @click="handleResumeAll"
            >恢复采集</el-button
          >
          <el-button
            v-else
            size="small"
            type="warning"
            plain
            :disabled="loadingOverview"
            @click="handlePauseAll"
            >暂停采集</el-button
          >
        </div>
      </div>

      <div class="resources-grid">
        <template v-if="resources">
          <div class="resource-item">
            <div class="resource-head">
              <b>比赛列表</b>
              <el-button
                link
                type="primary"
                v-hasPermi="['caiyi:collector:update']"
                :disabled="loadingOverview"
                @click="editResource('list')"
                >调整间隔</el-button
              >
            </div>
            <div class="resource-val">
              每 {{ resources.listRefreshIntervalMs / 1000 }} 秒{{
                resources.listRefreshUsesDefault ? '（默认）' : ''
              }}
            </div>
            <small v-if="!resources.listScheduleEnabled">自动刷新未启用</small>
            <small v-else-if="resources.paused">自动刷新已暂停</small>
            <small v-else>下次刷新 {{ fmt(resources.nextListRefreshAt) }}</small>
          </div>
          <div class="resource-item">
            <div class="resource-head">
              <b>比分刷新</b>
            </div>
            <div class="resource-val">{{
              !resources.scoreScheduleEnabled ? '未启用' : resources.paused ? '已暂停' : '已启用'
            }}</div>
            <small>{{ scoreScopes }}</small>
          </div>
          <div class="resource-item">
            <div class="resource-head">
              <b>采集队列</b>
              <el-button
                link
                type="primary"
                v-hasPermi="['caiyi:collector:update']"
                :disabled="loadingOverview"
                @click="editResource('history')"
                >调整时限</el-button
              >
            </div>
            <div class="resource-val">{{ resources.workerThreads }} 路并发</div>
            <small>历史回填单次请求上限 {{ resources.historyFetchTimeoutSeconds }} 秒</small>
          </div>
        </template>
        <div v-if="capacity" class="resource-item">
          <div class="resource-head">
            <b>计算并发</b>
            <el-button
              link
              type="primary"
              v-hasPermi="['caiyi:collector:update']"
              :disabled="loadingOverview"
              @click="editResource('calculation')"
              >调整上限</el-button
            >
          </div>
          <div class="resource-val">{{ capacity.inUse }} / {{ capacity.limit }}</div>
          <MetricTrack :value="capacity.inUse" :total="capacity.limit" />
          <small>当前可用 {{ capacity.available }} 路</small>
        </div>
      </div>

      <el-alert
        v-if="resourceError"
        type="error"
        show-icon
        :title="resourceError"
        :closable="false"
        class="mt-10px"
      />
      <el-alert
        v-if="capacityError"
        type="error"
        show-icon
        :title="capacityError"
        :closable="false"
        class="mt-10px"
      />
    </section>

    <el-dialog v-model="resourceDialog" :title="'调整' + resourceTitles[editingResource]" width="min(420px, 94vw)">
      <div class="resource-dialog-body">
        <label for="collector-resource" class="resource-field-label">
          {{ resourceTitles[editingResource] }}（{{ resourceUnit }}，必填）
        </label>
        <span id="collector-resource-range" class="resource-range">{{ resourceRange }}</span>
        <span v-if="resourceInvalid" id="collector-resource-error" class="resource-error" role="alert">
          请填写范围内的数值。
        </span>
        <div class="resource-input-row">
          <el-input-number
            id="collector-resource"
            v-model="resourceValue"
            v-resource-validity="resourceInvalid"
            :disabled="savingResource"
            :min="editingResource === 'list' ? 0.001 : 1"
            :precision="editingResource === 'list' ? 3 : 0"
            :max="2147483647"
          />
          <span class="resource-unit">{{ resourceUnit }}</span>
        </div>
      </div>
      <template #footer>
        <el-button @click="resourceDialog = false">取消</el-button>
        <el-button
          v-if="editingResource === 'list'"
          :disabled="savingResource || resources?.listRefreshUsesDefault"
          @click="saveResource(true)"
          >恢复默认</el-button
        >
        <el-button
          type="primary"
          :loading="savingResource"
          :disabled="resourceInvalid"
          @click="saveResource()"
          >保存</el-button
        >
      </template>
    </el-dialog>

    <section class="panel-card" aria-label="来源批次">
      <div class="section-heading">
        <div class="section-title-group">
          <h3 class="section-title">来源批次</h3>
          <el-tag
            v-if="externalStatus"
            size="small"
            :type="externalStatus.scheduleEnabled ? 'success' : 'info'"
            effect="plain"
          >
            {{
              externalStatus.scheduleEnabled
                ? '定时批次 · ' + batchName(externalStatus.scheduledBatch)
                : '定时批次未启用'
            }}
          </el-tag>
        </div>
      </div>

      <div v-if="externalStatus" class="batch-state">
        <div class="batch-status-row">
          <span class="batch-quota-pill" :class="{ 'is-warn': externalStatus.oddsQuotaEmpty }">
            {{
              externalStatus.oddsQuotaEmpty
                ? '赔率接口额度已用尽，等待重新核对'
                : '赔率接口未报告额度耗尽'
            }}
          </span>
          <span v-if="externalStatus.oddsQuotaEmpty && externalStatus.oddsRetryAt" class="secondary">
            最早重试时间 {{ fmt(externalStatus.oddsRetryAt) }}（北京时间） ·
            {{ externalStatus.oddsRetryEnabled
              ? '每隔一小时核对一次，余额恢复后按原计划采集'
              : '自动核对未运行，请检查定时批次、暂停状态和接口配置' }}
          </span>
          <div class="cooldown-inline">
            <span class="secondary">读取时冷却剩余</span>
            <span v-if="!cooldowns.length" class="secondary">无</span>
            <el-tag v-for="[name, seconds] in cooldowns" :key="name" size="small" type="warning"
              >{{ name }} · {{ seconds }} 秒</el-tag
            >
          </div>
        </div>
        <div v-if="externalStatus.oddsQuota" class="quota-receipt">
          <span>最近额度回执 · {{ fmt(externalStatus.oddsQuota.recordedAt) }}（北京时间）</span>
          <span>当时剩余 <b>{{ externalStatus.oddsQuota.remaining ?? '—' }}</b></span>
          <span>累计已用 <b>{{ externalStatus.oddsQuota.used ?? '—' }}</b></span>
          <span>本次消耗 <b>{{ externalStatus.oddsQuota.lastCost ?? '—' }}</b></span>
          <span class="secondary">仅供核对历史用量，刷新本页不会查询实时余额。</span>
        </div>
        <span v-else class="secondary">暂无赔率额度回执，请在采集前确认可用额度。</span>
      </div>

      <p v-if="resources?.paused" class="pause-note">全局暂停中，手动采集请在恢复后操作。</p>

      <div class="filter-toolbar mb-0">
        <el-form :inline="true" class="query-form" @submit.prevent="startExternalBatch">
          <el-form-item label="手动选择">
            <el-select
              v-model="externalBatch"
              style="width: 240px"
              :disabled="loadingOverview || !externalStatus"
            >
              <el-option
                v-for="batch in externalStatus?.batches || []"
                :key="batch"
                :value="batch"
                :label="batchName(batch)"
              />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-button
              type="primary"
              native-type="submit"
              :loading="startingExternal"
              :disabled="!canEnqueue"
              v-hasPermi="['caiyi:collector:update']"
              >开始采集</el-button
            >
          </el-form-item>
        </el-form>
      </div>
      <el-alert
        v-if="externalError"
        :title="externalError"
        type="error"
        show-icon
        :closable="false"
        class="mt-10px"
      />
    </section>

    <section class="panel-section" aria-label="采集任务">
      <div class="section-heading">
        <div class="section-title-group">
          <h3 class="section-title">采集任务</h3>
          <span v-if="!taskError && !loading" class="count-pill">共 {{ total }} 条</span>
        </div>
      </div>

      <div class="filter-toolbar">
        <el-form :inline="true" class="query-form" @submit.prevent="search">
          <el-form-item label="来源">
            <el-select v-model="query.source" clearable filterable placeholder="全部来源" style="width: 240px">
              <el-option
                v-for="source in sources"
                :key="source"
                :label="sourceLabel(source)"
                :value="source"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="状态">
            <el-select v-model="query.state" clearable placeholder="全部状态" style="width: 150px">
              <el-option
                v-for="state in states"
                :key="state"
                :label="stateLabel(state)"
                :value="state"
              />
            </el-select>
          </el-form-item>
          <el-form-item label="盘口 / 玩法">
            <el-select v-model="query.market" clearable filterable placeholder="全部" style="width: 150px">
              <el-option v-for="market in markets" :key="market" :label="market" :value="market" />
            </el-select>
          </el-form-item>
          <el-form-item label="比赛 ID">
            <el-input
              v-model.trim="query.fixtureId"
              clearable
              placeholder="例如 f500-1428063"
              style="width: 160px"
            />
          </el-form-item>
          <el-form-item label="创建时间（北京时间）">
            <el-date-picker
              v-model="createdRange"
              type="datetimerange"
              value-format="YYYY-MM-DD HH:mm:ss"
              start-placeholder="起点（含）"
              end-placeholder="终点（不含）"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" native-type="submit">查询</el-button>
          </el-form-item>
        </el-form>
      </div>

      <el-alert
        v-if="taskError"
        :title="taskError"
        type="warning"
        show-icon
        class="mb-12px"
        :closable="false"
      />
      <el-table
        v-loading="loading"
        :data="tasks"
        row-key="id"
        border
        stripe
        size="small"
        max-height="520"
        :empty-text="taskError ? '任务暂不可读' : '没有符合条件的任务'"
      >
        <el-table-column label="状态" width="118">
          <template #default="{ row }">
            <el-tag size="small" :type="stateTone(row.state)">{{ stateLabel(row.state) }}</el-tag>
          </template>
        </el-table-column>
        <el-table-column label="来源" min-width="170" show-overflow-tooltip>
          <template #default="{ row }">{{ sourceLabel(row.source) }}</template>
        </el-table-column>
        <el-table-column label="创建时间" width="172">
          <template #default="{ row }"><span class="tabular">{{ fmt(row.created_at) }}</span></template>
        </el-table-column>
        <!-- @vue-generic {CollectorApi.CollectorTask} -->
        <el-table-column label="进度 / 异常" min-width="194" show-overflow-tooltip>
          <template #default="{ row }">{{ progress(row) }}</template>
        </el-table-column>
        <el-table-column label="比赛数" prop="fixtures_count" width="84" align="right" />
        <el-table-column label="比赛 ID" prop="fixture_id" width="144" show-overflow-tooltip />
        <el-table-column label="盘口 / 玩法" prop="market" width="124" show-overflow-tooltip />
        <el-table-column label="任务 ID" prop="id" min-width="168" show-overflow-tooltip />
        <el-table-column label="解析版本" prop="parser_version" width="146" show-overflow-tooltip />
        <!-- @vue-generic {CollectorApi.CollectorTask} -->
        <el-table-column
          label="操作"
          width="126"
          :fixed="appStore.getMobile ? false : 'right'"
          class-name="table-actions"
        >
          <template #default="{ row }">
            <el-button link type="primary" @click="detailRef?.open(row.id)">详情</el-button>
            <el-button
              v-if="row.allowedActions?.includes('PAUSE')"
              link
              type="warning"
              v-hasPermi="['caiyi:collector:update']"
              @click="handlePause(row)"
              >暂停</el-button
            >
            <el-button
              v-if="row.allowedActions?.includes('RESUME')"
              link
              type="primary"
              v-hasPermi="['caiyi:collector:update']"
              @click="handleResume(row)"
              >恢复</el-button
            >
          </template>
        </el-table-column>
      </el-table>
      <Pagination
        v-model:page="query.pageNo"
        v-model:limit="query.pageSize"
        :total="total"
        @pagination="loadTasks"
      />
      <CollectorTaskDetail ref="detailRef" @changed="load" />
    </section>

    <div class="publish-grid">
      <section class="panel-card" aria-label="按来源最近发布">
        <div class="section-heading compact">
          <div class="section-title-group">
            <h3 class="section-title">按来源最近发布</h3>
            <span class="count-pill">{{ perSource.length }} 项</span>
          </div>
        </div>
        <el-table v-if="perSource.length" :data="perSource" size="small" border stripe max-height="260">
          <el-table-column prop="source" label="来源" min-width="220" show-overflow-tooltip />
          <el-table-column prop="finishedAt" label="最近发布时间" width="190">
            <template #default="{ row }"><span class="tabular">{{ fmt(row.finishedAt) }}</span></template>
          </el-table-column>
        </el-table>
        <div v-else class="empty-inline">{{
          published?.sourceLastSuccess ? '尚无已发布记录' : '最近发布暂不可读'
        }}</div>
      </section>

      <section class="panel-card" aria-label="数据缺口">
        <div class="section-heading compact">
          <div class="section-title-group">
            <h3 class="section-title">数据缺口</h3>
            <span
              class="count-pill"
              :class="{ 'count-pill-warn': published?.gapLinks?.length }"
            >
              {{ published?.gapLinks?.length ?? 0 }} 项
            </span>
          </div>
        </div>
        <div v-if="!published?.gapLinks?.length" class="empty-inline">{{
          published?.gapLinks ? '当前无缺口记录' : '缺口暂不可读'
        }}</div>
        <el-table v-else :data="published.gapLinks" size="small" border stripe max-height="260">
          <el-table-column prop="scope" label="范围" min-width="180" />
          <el-table-column prop="reason" label="原因" min-width="240" show-overflow-tooltip />
          <el-table-column prop="sourceTimeMin" label="来源时间起" width="170">
            <template #default="{ row }">
              <span class="tabular">{{ row.sourceTimeMin ? fmt(row.sourceTimeMin) : '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="任务" width="230">
            <template #default="{ row }">
              <span v-if="!row.taskId" class="muted-text">来源缺口未绑定运行</span>
              <template v-else>
                <el-button link type="primary" @click="openGapTask(row.taskId)">{{
                  row.taskId
                }}</el-button>
                <span v-if="row.taskState" class="muted-text"> · {{ row.taskState }}</span>
              </template>
            </template>
          </el-table-column>
        </el-table>
      </section>
    </div>
  </ContentWrap>
  <DerivedMetrics />
</template>

<script setup lang="ts">
import MetricTrack from '../MetricTrack.vue'
import type { Directive } from 'vue'
import * as CollectorApi from '@/api/caiyi/collector'
import { useAppStore } from '@/store/modules/app'
import { stateLabel, sourceLabel, checkpointLabel, collectorTime as fmt } from './collectorLabels'
import DerivedMetrics from './DerivedMetrics.vue'
import CollectorTaskDetail from './CollectorTaskDetail.vue'

defineOptions({ name: 'CaiyiCollector' })
const appStore = useAppStore()
const message = useMessage()
const externalStatus = ref<CollectorApi.ExternalSourceStatus>()
const externalBatch = ref('epl-history')
const externalError = ref('')
const startingExternal = ref(false)
const batchLabels: Record<string, string> = {
  baseline: '基础来源',
  supplement: '补充来源',
  'epl-history': '英超历史',
  'epl-current': '英超当前',
  'official-clock': '竞彩官方时钟',
  'italy-current': '意甲当前',
  'spain-current': '西甲当前'
}
const batchName = (name: string) => batchLabels[name] ?? name
const loadingOverview = ref(false)
const readAt = ref('')
const failedOverview = ref(false)
const published = computed(() => status.value?.published)
const overviewProblem = computed(() => {
  if (failedOverview.value) return '发布概况暂不可读，请刷新状态。'
  const info = published.value
  return info && [info.channelError, info.gapError, info.scheduleError].some(Boolean)
    ? '部分发布数据暂不可读，缺失项以横线标出。请刷新后再判断是否需要补采。'
    : ''
})
const scoreScopes = computed(() => {
  const data = resources.value
  if (!data) return ''
  const fast = data.scoreRefreshScopes
    .filter((s) => s !== 'all')
    .map((s) => (s === 'jczq' ? '竞彩' : s))
  const detail = [...fast, '在赛详情'].join('、') + `每 ${data.scoreRefreshDelayMs / 1000} 秒`
  return data.scoreRefreshScopes.includes('all')
    ? `${detail} · 全部赛事每 ${data.scoreAllRefreshDelayMs / 1000} 秒，首轮和北京时间换日时刷新`
    : detail
})
const cooldowns = computed(() =>
  Object.entries(externalStatus.value?.cooldownRemainingSeconds ?? {})
    .filter(([, seconds]) => seconds > 0)
    .sort((a, b) => b[1] - a[1])
)
const canEnqueue = computed(
  () =>
    !loadingOverview.value &&
    resources.value?.paused === false &&
    externalStatus.value?.batches.includes(externalBatch.value)
)
const stateTone = (state: string) =>
  ['PUBLISHED', 'COMPLETED', 'SUCCESS'].includes(state)
    ? 'success'
    : state === 'FAILED'
      ? 'danger'
      : ['PAUSED', 'PARTIAL'].includes(state)
        ? 'warning'
        : 'info'
const progress = (row: CollectorApi.CollectorTask) => {
  if (row.error) return row.error
  const count = row.externalBatch?.sourcePublishedCount
  if (count != null) return `已生成 ${count} 份来源数据`
  return checkpointLabel(row.checkpoint)
}
const loadExternalStatus = async () => {
  try {
    const next = await CollectorApi.getExternalSourceStatus()
    externalStatus.value = next
    if (!next.batches.includes(externalBatch.value)) externalBatch.value = next.batches[0] ?? ''
    externalError.value = ''
  } catch (error: any) {
    externalStatus.value = undefined
    externalError.value = error?.message || '读取来源批次失败'
  }
}
const startExternalBatch = async () => {
  if (startingExternal.value || !canEnqueue.value) return
  const name = externalBatch.value
  startingExternal.value = true
  try {
    const limits = [
      externalStatus.value?.oddsQuotaEmpty && '当前赔率接口额度已用尽',
      cooldowns.value.length && '部分渠道仍在冷却'
    ]
      .filter(Boolean)
      .join('，')
    const ok = await message
      .confirm(
        `采集“${batchName(name)}”会占用渠道配额。${limits ? limits + '。' : ''}确认加入队列？`
      )
      .then(
        () => true,
        () => false
      )
    if (!ok || !canEnqueue.value || name !== externalBatch.value) return
    const task = await CollectorApi.enqueueExternalBatch(name)
    message.success('已加入采集队列')
    await load()
    await detailRef.value?.open(task.id)
  } catch (error: any) {
    message.error(error?.message || '创建采集任务失败')
  } finally {
    startingExternal.value = false
  }
}
/** AD-01.c：缺口与来源成功时间都按后端已保存的身份读取，界面只做展示与跳转。 */
const perSource = computed(() =>
  Object.entries(status.value?.published?.sourceLastSuccess || {}).map(([source, finishedAt]) => ({
    source: sourceLabel(source),
    finishedAt
  }))
)
const openGapTask = (taskId: string) => {
  void detailRef.value?.open(taskId)
}
const loading = ref(false)
const status = ref<CollectorApi.CollectorStatus>()
const tasks = ref<CollectorApi.CollectorTask[]>([])
const taskError = ref('')
let tasksRequest = 0
const total = ref(0)
const sources = ref<string[]>([])
const states = ref<string[]>([])
const markets = ref<string[]>([])
const createdRange = ref<[string, string] | null>(null)
const query = reactive({
  state: '',
  source: '',
  market: '',
  fixtureId: '',
  pageNo: 1,
  pageSize: 20
})
const detailRef = ref<InstanceType<typeof CollectorTaskDetail>>()
const resources = ref<CollectorApi.CollectorResources>()
const resourceError = ref('')
const resourceDialog = ref(false)
const savingResource = ref(false)
const capacity = ref<CollectorApi.CalculationCapacity>()
const capacityError = ref('')
const resourceTitles = {
  list: '列表刷新间隔',
  history: '回填请求时限',
  calculation: '计算并发上限'
}
type ResourceKind = keyof typeof resourceTitles
const editingResource = ref<ResourceKind>('history')
const resourceValue = ref<number>()
const resourceUnit = computed(() => editingResource.value === 'calculation' ? '路' : '秒')
const resourceRange = computed(() => editingResource.value === 'list'
  ? '0.001 至 2147483647 秒，最多 3 位小数'
  : `1 至 2147483647 ${resourceUnit.value}，限整数`)
const resourceInvalid = computed(() => {
  const value = resourceValue.value
  if (value == null || !Number.isFinite(value) || value > 2147483647) return true
  return editingResource.value === 'list' ? value < 0.001 : value < 1 || !Number.isInteger(value)
})
// ElInputNumber 把额外属性放在外层，读屏提示需要绑定到实际取得焦点的输入框。
const vResourceValidity: Directive<HTMLElement, boolean> = (root, { value }) => {
  // 初次挂载时 ElInput 还未把表单 ID 写入原生控件。
  const input = root.querySelector('input')
  if (!input) return
  input.setAttribute('aria-required', 'true')
  input.setAttribute('aria-invalid', String(value))
  input.setAttribute('aria-describedby', value
    ? 'collector-resource-range collector-resource-error'
    : 'collector-resource-range')
}

const loadResources = async () => {
  const [collector, calculation] = await Promise.allSettled([
    CollectorApi.getCollectorResources(),
    CollectorApi.getCalculationCapacity()
  ])
  resources.value = collector.status === 'fulfilled' ? collector.value : undefined
  resourceError.value =
    collector.status === 'rejected' ? collector.reason?.message || '读取采集资源失败' : ''
  capacity.value = calculation.status === 'fulfilled' ? calculation.value : undefined
  capacityError.value =
    calculation.status === 'rejected' ? calculation.reason?.message || '读取计算并发上限失败' : ''
}
const editResource = (kind: ResourceKind) => {
  editingResource.value = kind
  if (kind === 'calculation') resourceValue.value = capacity.value?.limit
  if (kind === 'history') resourceValue.value = resources.value?.historyFetchTimeoutSeconds
  if (kind === 'list' && resources.value)
    resourceValue.value = resources.value.listRefreshIntervalMs / 1000
  resourceDialog.value = true
}
const saveResource = async (listDefault = false) => {
  const value = resourceValue.value
  if ((!listDefault && resourceInvalid.value) || savingResource.value) return
  savingResource.value = true
  try {
    if (listDefault) await CollectorApi.setListRefreshInterval(null)
    else
      switch (editingResource.value) {
        case 'calculation':
          await CollectorApi.setCalculationCapacity(value!)
          break
        case 'history':
          await CollectorApi.setHistoryFetchTimeout(value!)
          break
        case 'list':
          await CollectorApi.setListRefreshInterval(Math.round(value! * 1000))
          break
      }
    resourceDialog.value = false
    await load()
    if (editingResource.value === 'calculation' ? capacity.value : resources.value)
      message.success('设置已保存')
  } catch (error: any) {
    message.error(error?.message || '保存资源设置失败')
  } finally {
    savingResource.value = false
  }
}

const loadTasks = async () => {
  const requestId = ++tasksRequest
  loading.value = true
  try {
    const [since, before] = createdRange.value ?? []
    const beijingOffset = (value?: string) =>
      value ? value.replace(' ', 'T') + '+08:00' : undefined
    const page = await CollectorApi.getCollectorTaskPage({
      ...query,
      since: beijingOffset(since),
      before: beijingOffset(before)
    })
    if (requestId !== tasksRequest) return
    taskError.value = ''
    tasks.value = page.list
    total.value = Number(page.total)
    sources.value = page.sources
    states.value = page.states
    markets.value = page.markets
  } catch (error: any) {
    if (requestId !== tasksRequest) return
    tasks.value = []
    total.value = 0
    taskError.value = error?.message || '读取采集任务失败，请重新查询'
  } finally {
    if (requestId === tasksRequest) loading.value = false
  }
}
const search = async () => {
  query.pageNo = 1
  await loadTasks()
}

const load = async () => {
  if (loadingOverview.value) return
  loadingOverview.value = true
  const overview = CollectorApi.getCollectorStatus()
    .then((data) => {
      status.value = data
      failedOverview.value = false
      readAt.value = new Date().toISOString()
    })
    .catch(() => {
      status.value = undefined
      readAt.value = ''
      failedOverview.value = true
    })
  try {
    await Promise.all([overview, loadResources(), loadExternalStatus(), loadTasks()])
  } finally {
    loadingOverview.value = false
  }
}

const handlePauseAll = async () => {
  await message.confirm('暂停采集队列与定时刷新？实时连接有独立的运行记录。')
  await CollectorApi.pauseAll()
  message.success('已暂停')
  await load()
}
const handleResumeAll = async () => {
  await message.confirm('恢复全局暂停的队列与定时刷新？此前手动暂停的任务将保持暂停。')
  await CollectorApi.resumeAll()
  message.success('已恢复全局调度，手动暂停的任务仍保持暂停')
  await load()
}
const handlePause = async (row: CollectorApi.CollectorTask) => {
  await CollectorApi.pauseTask(row.id)
  message.success('已暂停该任务')
  await load()
}
const handleResume = async (row: CollectorApi.CollectorTask) => {
  await message.confirm(
    `继续执行「${sourceLabel(row.source)}」的第 ${row.generation} 版任务？恢复后可能请求外部数据。`
  )
  await CollectorApi.resumeTask(row.id, { checkpoint: row.checkpoint, generation: row.generation })
  message.success('已恢复该任务')
  await load()
}

onMounted(() => {
  load()
})
</script>

<style scoped>
.tabular {
  font-variant-numeric: tabular-nums;
}

.caiyi-collector-page {
  font-variant-numeric: tabular-nums;
}

.page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 14px;
}

.page-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}

.page-subtitle {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 14px;
}

.kpi-card {
  display: flex;
  min-width: 0;
  padding: 14px 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
  transition:
    border-color 0.16s ease,
    box-shadow 0.16s ease;
  flex-direction: column;
  gap: 6px;
}

.kpi-card-warn {
  background: var(--caiyi-amber-soft);
  border-color: var(--el-color-warning-light-5);
}

.kpi-card-ok {
  background: var(--caiyi-emerald-soft);
  border-color: var(--el-color-success-light-5);
}

.kpi-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.kpi-value {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.kpi-value-time {
  font-size: 15px;
  line-height: 1.45;
  letter-spacing: 0;
}

.publication-id {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.text-ok {
  color: var(--caiyi-emerald);
}

.warning {
  color: var(--caiyi-amber);
}

.panel-card {
  padding: 16px 18px;
  margin-bottom: 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
}

.panel-section {
  margin-top: 16px;
  margin-bottom: 16px;
}

.section-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  margin-bottom: 12px;
}

.section-heading.compact {
  margin-bottom: 10px;
}

.section-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.count-pill {
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 500;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-section);
  border-radius: 999px;
  font-variant-numeric: tabular-nums;
}

.count-pill-warn {
  color: var(--caiyi-amber);
  background: var(--caiyi-amber-soft);
}

.control-button {
  margin-left: auto;
}

.resources-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(220px, 100%), 1fr));
  gap: 12px;
}

.resource-item {
  display: flex;
  min-width: 0;
  padding: 12px 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  flex-direction: column;
  gap: 5px;
}

.resource-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  font-size: 13px;
}

.resource-head b {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.resource-val {
  font-size: 15px;
  font-weight: 700;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.resource-item small,
.secondary {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.resource-dialog-body {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.resource-field-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.resource-range {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.resource-error {
  display: block;
  font-size: 12px;
  color: var(--el-color-danger);
}

.resource-input-row {
  display: flex;
  align-items: center;
  gap: 8px;
}

.resource-unit {
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.batch-state {
  display: flex;
  margin-bottom: 12px;
  font-size: 13px;
  flex-direction: column;
  gap: 8px;
}

.batch-status-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 14px;
}

.batch-quota-pill {
  padding: 3px 10px;
  font-size: 12px;
  font-weight: 600;
  color: var(--caiyi-emerald);
  background: var(--caiyi-emerald-soft);
  border-radius: 6px;
}

.batch-quota-pill.is-warn {
  color: var(--caiyi-amber);
  background: var(--caiyi-amber-soft);
}

.cooldown-inline {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.quota-receipt {
  display: flex;
  padding: 10px 14px;
  font-size: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  flex-wrap: wrap;
  gap: 6px 18px;
  align-items: baseline;
  font-variant-numeric: tabular-nums;
}

.pause-note {
  padding: 8px 12px;
  margin: 0 0 12px;
  font-size: 12px;
  color: var(--caiyi-amber);
  background: var(--caiyi-amber-soft);
  border: 1px solid var(--el-color-warning-light-7);
  border-radius: 8px;
}

.filter-toolbar {
  display: flex;
  padding: 12px 16px;
  margin-bottom: 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
}

.mb-0 {
  margin-bottom: 0;
}

.query-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.query-form :deep(.el-form-item) {
  margin-right: 0;
  margin-bottom: 0;
}

:deep(td.table-actions .cell) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

:deep(td.table-actions .el-button + .el-button) {
  margin-left: 0;
}

.publish-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.publish-grid .panel-card {
  min-width: 0;
  margin-bottom: 0;
}

.empty-inline {
  padding: 14px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: var(--caiyi-surface-muted);
  border: 1px dashed var(--el-border-color);
  border-radius: 10px;
}

.muted-text {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

@media (width <= 1080px) {
  .kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }

  .publish-grid {
    grid-template-columns: 1fr;
  }
}

@media (width <= 640px) {
  .kpi-grid {
    grid-template-columns: 1fr;
  }

  .query-form {
    width: 100%;
    min-width: 0;
  }

  .query-form :deep(.el-form-item) {
    display: block;
    width: 100%;
  }

  .query-form :deep(.el-form-item__label) {
    height: auto;
    margin-bottom: 4px;
    line-height: 1.5;
  }

  .query-form :deep(.el-select),
  .query-form :deep(.el-input),
  .query-form :deep(.el-range-editor) {
    width: 100% !important;
    min-width: 0;
  }
}
</style>
