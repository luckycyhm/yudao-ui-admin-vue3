<template>
  <ContentWrap>
    <div class="toolbar">
      <h2>采集监控</h2>
      <span class="stat-sub">北京时间 · {{ overview ? '概览更新于 ' + fmt(overview.generatedAt) : '概览未取得' }}</span>
      <el-checkbox v-model="autoRefresh">每分钟更新概览</el-checkbox>
      <el-button type="primary" :loading="loading" :disabled="scanning" @click="refresh" v-hasPermi="['caiyi:monitor:query']">刷新</el-button>
      <el-button :loading="scanning" :disabled="loading" @click="runScan" v-hasPermi="['caiyi:monitor:query']">综合扫描</el-button>
    </div>
    <div aria-live="polite">
      <el-alert v-if="unavailable" :title="unavailable" type="error" show-icon :closable="false" class="mb-12px" />
      <el-alert
        v-if="problemCount && !failures['概览']"
        :type="channelCount.FAILING ? 'error' : 'warning'"
        show-icon :closable="false" class="mb-12px"
      >
        <template #title>
          近 24 小时有 {{ problemCount }} 个渠道出现失败
          <button class="stat-link" @click="filterProblems('ISSUES')">查看异常渠道</button>
        </template>
      </el-alert>
      <el-alert v-if="overview?.gate.error" title="入库状态不可用，请刷新重试" type="error" show-icon :closable="false" class="mb-12px" />
      <el-alert
        v-if="overview?.schedule && overview.schedule.status !== 'PASS'"
        :title="'自动更新' + checkLabel(overview.schedule.status)"
        :description="overview.schedule.detail"
        :type="overview.schedule.status === 'FAIL' ? 'error' : overview.schedule.status === 'SKIPPED' ? 'info' : 'warning'"
        show-icon
        :closable="false"
        class="mb-12px"
      />
      <el-alert v-if="scanError" :title="scanError" type="error" show-icon :closable="false" class="mb-12px" />
    </div>
    <div class="summary">
      <section>
        <div class="stat-label">已登记渠道 · 近 24 小时</div>
        <div class="stat-value">{{ overview?.channels.totalChannels ?? '—' }}</div>
        <div v-if="overview" class="stat-sub">
          <button class="stat-link text-danger" @click="filterProblems('FAILING')">失败 {{ channelCount.FAILING ?? 0 }}</button>
          · <button class="stat-link" @click="filterProblems('DEGRADED')">部分异常 {{ channelCount.DEGRADED ?? 0 }}</button>
          · 有成功且无失败 {{ channelCount.HEALTHY ?? 0 }}
          <div>仅往期成功 {{ channelCount.STALE ?? 0 }} · 无成功记录 {{ channelCount.NOT_COLLECTED ?? 0 }}</div>
          <button class="stat-link" @click="filterProblems('PARTIAL')">有部分完成记录 {{ partialChannels.length }}</button>
        </div>
      </section>
      <section>
        <div class="stat-label">累计写入次数</div>
        <div class="stat-value">{{ gateCommitted }}</div>
        <div class="stat-sub">已有值跳过 {{ outcomes ? outcomes.DISCARD_FWW ?? 0 : '—' }} · 隔离诊断（需重新采集） {{ outcomes ? outcomes.QUARANTINED ?? 0 : '—' }}</div>
      </section>
      <section>
        <div class="stat-label">数据库</div>
        <div class="stat-value" :class="{ 'text-danger': overview && !overview.database.reachable }">
          {{ !overview ? '—' : overview.database.reachable ? '可达' : '不可达' }}
        </div>
        <div class="stat-sub">入库核心表 {{ overview?.database.canonicalTables ?? '—' }} / 3</div>
      </section>
      <section>
        <div class="stat-label">历史失败运行</div>
        <div class="stat-value">{{ overview?.channels.failedRuns ?? '—' }}</div>
        <div class="stat-sub">含已恢复的渠道 · <button class="stat-link" @click="tab = 'errors'">排查历史错误</button></div>
      </section>
    </div>
    <el-tabs v-model="tab">
      <el-tab-pane label="渠道健康" name="channels" lazy>
        <div class="toolbar">
          <el-select v-model="channelFilter" style="width: 190px" aria-label="筛选渠道状态">
            <el-option label="全部渠道" value="ALL" />
            <el-option label="失败和部分异常" value="ISSUES" />
            <el-option label="有部分完成记录" value="PARTIAL" />
            <el-option v-for="status in statuses" :key="status" :value="status" :label="statusLabel(status)" />
          </el-select>
          <span class="stat-sub" aria-live="polite">{{ overview ? '展示 ' + filteredChannels.length + ' 个渠道' : '未取得渠道数据' }} · 部分完成单独计数，可与成功、失败并存。最近运行和最近成功可追溯到更早时间。</span>
        </div>
        <el-table :data="filteredChannels" v-loading="pending.has('概览') && !overview" :empty-text="overview ? '没有符合条件的渠道' : '尚无渠道数据'" border size="small" max-height="560">
          <el-table-column label="渠道" min-width="200">
            <template #default="{ row }">
              <button
                type="button" class="stat-link channel-link"
                :aria-label="'查看渠道详情 ' + row.source"
                @click="selectedChannel = row"
              >{{ row.source }}</button>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="110">
            <template #default="{ row }">
              <el-tag :type="statusType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="运行次数" width="90" align="right">
            <template #default="{ row }">{{ row.recentRuns }}</template>
          </el-table-column>
          <el-table-column label="成功率" width="90" align="right">
            <template #default="{ row }">{{ pct(row.successRate) }}</template>
          </el-table-column>
          <el-table-column label="失败" width="80" align="right">
            <template #default="{ row }">
              <span :class="{ 'text-danger': row.recentFailed > 0 }">{{ row.recentFailed }}</span>
            </template>
          </el-table-column>
          <el-table-column label="部分完成" width="88" align="right">
            <template #default="{ row }">
              <el-tag v-if="row.recentPartial > 0" type="warning" size="small">{{ row.recentPartial }}</el-tag>
              <span v-else>{{ row.recentPartial ?? '—' }}</span>
            </template>
          </el-table-column>
          <el-table-column label="最近运行" width="170">
            <template #default="{ row }">{{ fmt(row.lastRunAt) }}</template>
          </el-table-column>
          <el-table-column label="最近成功" width="170">
            <template #default="{ row }">{{ fmt(row.lastSuccessAt) }}</template>
          </el-table-column>
          <el-table-column label="历史最近错误" width="180">
            <template #default="{ row }">
              <button
                v-if="row.lastErrorCode || row.lastErrorMessage" type="button" class="stat-link channel-link"
                :aria-label="'查看 ' + row.source + ' 的历史最近错误'"
                @click="selectedChannel = row"
              >
                <span :class="{ 'text-danger': severityType(row.lastErrorSeverity) === 'danger' }">
                  {{ row.lastErrorCode || '查看详情' }}
                </span>
              </button>
              <span v-else>—</span>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="字段入库" name="fields" lazy>
        <p class="stat-sub" aria-live="polite">{{ pending.has('字段入库') ? '正在读取字段统计…' : readAt['字段入库'] ? '字段统计更新于 ' + fmt(readAt['字段入库']) : '尚无字段统计' }}</p>
        <el-divider content-position="left">统一关口规范属性覆盖</el-divider>
        <el-table :data="fields?.canonicalCoverage ?? []" border size="small" max-height="320">
          <el-table-column label="实体类型" prop="entityType" width="120" />
          <el-table-column label="属性" prop="attribute" min-width="160" />
          <el-table-column label="槽位数" prop="rows" width="100" align="right" />
          <el-table-column label="实体数" prop="entities" width="100" align="right" />
          <el-table-column label="来源数" prop="sources" width="90" align="right" />
          <el-table-column label="平均置信" width="100" align="right">
            <template #default="{ row }">{{ row.avgConfidence ?? '—' }}</template>
          </el-table-column>
          <el-table-column label="最近写入" width="170">
            <template #default="{ row }">{{ fmt(row.lastWrittenAt) }}</template>
          </el-table-column>
        </el-table>

        <el-divider content-position="left">来源表字段填充率</el-divider>
        <el-table :data="fields?.tableFieldStats ?? []" border size="small" max-height="320">
          <el-table-column label="表" prop="table" min-width="180" />
          <el-table-column label="字段" prop="field" min-width="160" />
          <el-table-column label="总数" prop="total" width="120" align="right" />
          <el-table-column label="已填" prop="filled" width="120" align="right" />
          <el-table-column label="填充率" width="120" align="right">
            <template #default="{ row }">{{ pct(row.fillRate) }}</template>
          </el-table-column>
        </el-table>

        <el-row :gutter="12" class="mt-12px">
          <el-col :xs="24" :sm="24" :md="12" class="field-table">
            <el-divider content-position="left">关口按来源贡献</el-divider>
            <el-table :data="fields?.canonicalBySource ?? []" border size="small">
              <el-table-column label="来源" prop="source" min-width="140" />
              <el-table-column label="槽位" prop="rows" width="90" align="right" />
              <el-table-column label="实体" prop="entities" width="90" align="right" />
              <el-table-column label="属性" prop="attributes" width="90" align="right" />
            </el-table>
          </el-col>
          <el-col :xs="24" :sm="24" :md="12" class="field-table">
            <el-divider content-position="left">当前报价按市场</el-divider>
            <el-table :data="fields?.quoteCurrentByMarket ?? []" border size="small">
              <el-table-column label="市场" prop="market" min-width="160" />
              <el-table-column label="数量" prop="count" width="120" align="right" />
            </el-table>
          </el-col>
        </el-row>
      </el-tab-pane>

      <el-tab-pane label="错误排查" name="errors" lazy>
        <p class="stat-sub" aria-live="polite">{{ pending.has('错误明细') ? '正在读取错误记录…' : readAt['错误明细'] ? '错误记录更新于 ' + fmt(readAt['错误明细']) : '尚无错误记录' }}</p>
        <el-divider content-position="left">错误码计数</el-divider>
        <div class="mb-12px">
          <el-tag
            v-for="(count, code) in errors?.runErrorCodeCounts ?? {}"
            :key="code"
            :type="severityType(codeSeverity(code))"
            class="mr-8px mb-4px"
          >
            {{ code }} · {{ count }}
          </el-tag>
        </div>
        <el-divider content-position="left">最近错误（采集与入库各取最近 50 条）</el-divider>
        <el-table :data="errorRows" border size="small" max-height="480">
          <el-table-column label="类型" width="74">
            <template #default="{ row }">
              <el-tag size="small" :type="row.kind === 'INGEST_RUN' ? 'info' : 'warning'">
                {{ row.kind === 'INGEST_RUN' ? '采集' : '关口' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="错误码" width="200">
            <template #default="{ row }">
              <el-tag :type="severityType(row.severity)" size="small">{{ row.errorCode }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="来源" prop="source" min-width="175" show-overflow-tooltip />
          <el-table-column label="说明" prop="title" min-width="142" show-overflow-tooltip />
          <el-table-column label="详情" prop="message" min-width="148" show-overflow-tooltip />
          <el-table-column label="时间" width="158">
            <template #default="{ row }">{{ fmt(row.at) }}</template>
          </el-table-column>
          <el-table-column label="排查" width="98" align="center">
            <template #default="{ row }">
              <el-button link type="primary" :aria-label="'查看处理建议 ' + row.errorCode + ' ' + fmt(row.at)" @click="selectedError = row">
                处理建议
              </el-button>
            </template>
          </el-table-column>
        </el-table>

        <el-divider content-position="left">错误状态码目录</el-divider>
        <el-table :data="errorCodes" border size="small" max-height="320">
          <el-table-column label="码" prop="code" width="220" />
          <el-table-column label="级别" width="100">
            <template #default="{ row }">
              <el-tag :type="severityType(row.severity)" size="small">{{ row.severity }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="含义" prop="title" min-width="180" />
          <el-table-column label="修复建议" prop="remediation" min-width="320" />
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="扫描报告" name="scan" lazy>
        <el-empty v-if="!scan" :description="scanError ? '请重新扫描' : '点击「综合扫描」生成运行状态报告'" />
        <template v-else>
          <el-alert
            :type="scanFailures ? 'error' : scanWarnings ? 'warning' : scanSkipped ? 'info' : 'success'"
            :title="`扫描结果 · ${scanFailures} 项失败，${scanWarnings} 项提醒，${scanSkipped} 项未运行`"
            :description="`${fmt(scan.generatedAt)} · 渠道 ${scan.channelSummary.totalChannels} 个 · 隔离诊断（需重新采集） ${scan.gate.outcomeCounts?.QUARANTINED ?? '—'} 条。刷新概览不会重新扫描。`"
            show-icon :closable="false" class="mb-12px"
          />
          <el-table :data="scan.expectations ?? []" border size="small" class="mb-12px">
            <el-table-column label="检查项" prop="check" min-width="200" />
            <el-table-column label="结果" width="100">
              <template #default="{ row }">
                <el-tag :type="checkType(row.status)" size="small">{{ checkLabel(row.status) }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="详情" prop="detail" min-width="320" />
          </el-table>

          <el-divider content-position="left">关口决策分布</el-divider>
          <el-table :data="scan.canonicalOutcomes ?? []" border size="small" max-height="320">
            <el-table-column label="属性" prop="attribute" min-width="160" />
            <el-table-column label="决策" prop="outcome" width="180" />
            <el-table-column label="数量" prop="count" width="120" align="right" />
          </el-table>
        </template>
      </el-tab-pane>
    </el-tabs>
    <el-dialog
      title="渠道详情与历史最近错误"
      width="min(580px, 94vw)"
      :model-value="!!selectedChannel"
      @close="selectedChannel = undefined"
    >
      <dl v-if="selectedChannel" class="error-facts">
        <dt>渠道</dt><dd>{{ selectedChannel.source }}</dd>
        <dt>状态</dt><dd>{{ statusLabel(selectedChannel.status) }}</dd>
        <dt>最近运行</dt><dd>{{ fmt(selectedChannel.lastRunAt) }}（北京时间）</dd>
        <dt>最近成功</dt><dd>{{ fmt(selectedChannel.lastSuccessAt) }}（北京时间）</dd>
        <dt>最近失败</dt><dd>{{ fmt(selectedChannel.lastFailedAt) }}（北京时间）</dd>
        <dt>错误码</dt><dd>{{ selectedChannel.lastErrorCode || '—' }}</dd>
        <dt>错误详情</dt><dd>{{ selectedChannel.lastErrorMessage || '暂无错误说明' }}</dd>
      </dl>
    </el-dialog>
    <el-dialog
      title="错误详情与处理建议"
      width="min(580px, 94vw)"
      :model-value="!!selectedError"
      @close="selectedError = undefined"
    >
      <dl v-if="selectedError" class="error-facts">
        <dt>发生时间</dt><dd>{{ fmt(selectedError.at) }} · 北京时间</dd>
        <dt>来源</dt><dd>{{ selectedError.source || '—' }}</dd>
        <dt>记录编号</dt><dd>{{ selectedError.id }}</dd>
        <template v-if="selectedError.kind === 'INGEST_RUN'">
          <dt>比赛编号</dt><dd>{{ selectedError.fixtureId || '—' }}</dd>
          <dt>原件编号</dt><dd>{{ selectedError.rawId || '—' }}</dd>
        </template>
        <template v-else>
          <dt>实体类型</dt><dd>{{ selectedError.entityType || '—' }}</dd>
          <dt>实体编号</dt><dd>{{ selectedError.entityId || '—' }}</dd>
          <dt>属性</dt><dd>{{ selectedError.attribute || '—' }}</dd>
        </template>
        <dt>市场</dt><dd>{{ selectedError.market || '—' }}</dd>
        <dt>错误码</dt><dd>{{ selectedError.errorCode }} · {{ selectedError.title }}</dd>
        <dt>详情</dt><dd>{{ selectedError.message || '暂无补充信息' }}</dd>
        <dt>处理建议</dt><dd>{{ selectedError.remediation || '请根据记录编号查看运行日志' }}</dd>
      </dl>
    </el-dialog>
  </ContentWrap>
</template>

<script setup lang="ts">
import * as MonitorApi from '@/api/caiyi/monitor'

defineOptions({ name: 'CaiyiMonitor' })

const tab = ref('channels')
const scanning = ref(false)
const overview = ref<MonitorApi.MonitorOverview>()
const channels = computed(() => overview.value?.channelRows ?? [])
const partialChannels = computed(() => channels.value.filter(row => row.recentPartial > 0))
const fields = ref<MonitorApi.MonitorFields>()
const errors = ref<MonitorApi.MonitorErrors>()
const selectedError = ref<MonitorApi.ErrorEntry>()
const selectedChannel = shallowRef<MonitorApi.ChannelHealth>()
const errorCodes = ref<MonitorApi.ErrorCodeDef[]>([])
const scan = ref<MonitorApi.MonitorScan>()
const channelFilter = ref('ALL')
const statuses: MonitorApi.ChannelHealth['status'][] = ['FAILING', 'DEGRADED', 'HEALTHY', 'STALE', 'NOT_COLLECTED']
const filteredChannels = computed(() => {
  if (channelFilter.value === 'ALL') return channels.value
  if (channelFilter.value === 'PARTIAL') return partialChannels.value
  if (channelFilter.value === 'ISSUES') {
    return channels.value.filter(row => row.status === 'FAILING' || row.status === 'DEGRADED')
  }
  return channels.value.filter(row => row.status === channelFilter.value)
})
const scanError = ref('')
const scanFailures = computed(() => scan.value?.expectations.filter(row => row.status === 'FAIL').length)
const scanWarnings = computed(() => scan.value?.expectations.filter(row => row.status === 'WARN').length)
const scanSkipped = computed(() => scan.value?.expectations.filter(row => row.status === 'SKIPPED').length)
const channelCount = computed(() => overview.value?.channels.byStatus ?? {})
const problemCount = computed(() => (channelCount.value.FAILING ?? 0) + (channelCount.value.DEGRADED ?? 0))
const outcomes = computed(() => overview.value?.gate.error ? undefined : overview.value?.gate.outcomeCounts)
const gateCommitted = computed(() => outcomes.value
  ? (outcomes.value.COMMITTED ?? 0) + (outcomes.value.FLAGGED_COMMIT ?? 0) : '—')
const errorRows = computed(() => [
  ...(errors.value?.recentRunErrors ?? []),
  ...(errors.value?.recentGateErrors ?? [])
].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? '')))

const clock = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium', hour12: false })
const fmt = (v?: string | null) => (v ? clock.format(new Date(v)) : '—')
const pct = (v?: number | null) => (v == null ? '—' : (v * 100).toFixed(1) + '%')

type TagType = 'primary' | 'success' | 'warning' | 'info' | 'danger'
const statusType = (s: string): TagType =>
  (({ HEALTHY: 'success', DEGRADED: 'warning', FAILING: 'danger', STALE: 'info', NOT_COLLECTED: 'info' } as Record<string, TagType>)[s] || 'info')
const statusLabel = (s: string) =>
  (({ HEALTHY: '有成功且无失败', DEGRADED: '部分异常', FAILING: '失败', STALE: '仅往期成功', NOT_COLLECTED: '无成功记录' } as Record<string, string>)[s] || s)
const severityType = (s?: string | null): TagType =>
  (({ INFO: 'info', WARN: 'warning', ERROR: 'danger', CRITICAL: 'danger' } as Record<string, TagType>)[s || ''] || 'info')
const checkLabel = (s: MonitorApi.ExpectationCheck['status']) =>
  ({ PASS: '通过', WARN: '需关注', FAIL: '失败', SKIPPED: '未运行' })[s]
const checkType = (s: string): TagType =>
  (({ PASS: 'success', WARN: 'warning', FAIL: 'danger' } as Record<string, TagType>)[s] || 'info')
const codeSeverity = (code: string) => errorCodes.value.find((c) => c.code === code)?.severity

type Panel = '概览' | '字段入库' | '错误明细' | '错误码目录'
const readAt = reactive<Partial<Record<Panel, string>>>({})
const pending = reactive(new Set<Panel>())
const failures = reactive<Partial<Record<Panel, string>>>({})
const loading = computed(() => pending.size > 0)
const details = computed<Panel[]>(() => {
  if (tab.value === 'fields') return ['字段入库']
  if (tab.value === 'errors') return ['错误明细', '错误码目录']
  return []
})
const unavailable = computed(() =>
  (['概览', ...details.value] as Panel[]).map(key => failures[key]).filter(Boolean).join('。')
)
const readPanel = async (key: Panel) => {
  if (pending.has(key)) return
  pending.add(key)
  try {
    if (key === '概览') {
      const next = await MonitorApi.getMonitorOverview()
      if (!Array.isArray(next?.channelRows) || next.channelRows.length !== next.channels.totalChannels) {
        throw new Error('渠道统计与明细不一致')
      }
      overview.value = next
    }
    if (key === '字段入库') fields.value = await MonitorApi.getMonitorFields()
    if (key === '错误明细') errors.value = await MonitorApi.getMonitorErrors(50)
    if (key === '错误码目录') errorCodes.value = await MonitorApi.getErrorCodes()
    readAt[key] = new Date().toISOString()
    delete failures[key]
  } catch {
    if (key === '概览') autoRefresh.value = false
    const time = readAt[key]
    failures[key] = key + '读取失败' + (time ? '，保留 ' + fmt(time) + ' 的数据' : '，尚无数据') + '，请刷新重试'
  } finally {
    pending.delete(key)
  }
}
const readDetails = () => details.value.forEach(readPanel)
const refresh = () => {
  if (loading.value || scanning.value) return
  readPanel('概览')
  readDetails()
}
watch(tab, readDetails)

const filterProblems = (status: string) => {
  tab.value = 'channels'
  channelFilter.value = status
}

const autoRefresh = ref(false)
const active = ref(false)
let refreshTimer: ReturnType<typeof setTimeout> | undefined
const scheduleRefresh = () => {
  clearTimeout(refreshTimer)
  if (!active.value || !autoRefresh.value || document.hidden) return
  refreshTimer = setTimeout(async () => {
    if (active.value && autoRefresh.value && !document.hidden && !scanning.value) await readPanel('概览')
    scheduleRefresh()
  }, 60_000)
}
const resume = () => {
  if (active.value) return
  active.value = true
  document.addEventListener('visibilitychange', scheduleRefresh)
  refresh()
  scheduleRefresh()
}
const pause = () => {
  active.value = false
  document.removeEventListener('visibilitychange', scheduleRefresh)
  clearTimeout(refreshTimer)
}
watch(autoRefresh, scheduleRefresh)
onMounted(resume)
onActivated(resume)
onBeforeUnmount(pause)
onDeactivated(pause)

const runScan = async () => {
  if (loading.value || scanning.value) return
  scanning.value = true
  try {
    const report = await MonitorApi.getMonitorScan()
    if (!report?.expectations?.length) throw new Error('缺少扫描结果')
    scan.value = report
    scanError.value = ''
    tab.value = 'scan'
  } catch {
    scanError.value = scan.value ? '扫描失败，报告仍显示上次结果，请重新扫描。' : '扫描失败，请稍后重新扫描。'
  } finally {
    scanning.value = false
  }
}

</script>

<style scoped>
.toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.toolbar h2 { font-size: 18px; margin: 0 auto 0 0; }
.toolbar .el-button { margin-left: 0; }
.error-facts { display: grid; grid-template-columns: 5em 1fr; gap: 12px; margin: 0; line-height: 1.65; }
.error-facts dt { color: var(--el-text-color-regular); }
.error-facts dd { overflow-wrap: anywhere; margin: 0; color: var(--el-text-color-primary); }
.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 225px), 1fr)); gap: 12px; margin-bottom: 12px; }
.summary section { border: 1px solid var(--el-border-color); border-radius: 6px; padding: 12px 14px; }
.stat-label, .stat-sub { font-size: 13px; line-height: 1.6; color: var(--el-text-color-regular); }
.stat-value { font-size: 24px; font-weight: 650; margin: 4px 0; font-variant-numeric: tabular-nums; }
.stat-link { appearance: none; color: var(--el-color-primary-dark-2); background: transparent; padding: 0; border: 0; font: inherit; text-decoration: underline; text-underline-offset: 3px; cursor: pointer; }
.stat-link:focus-visible { outline: 2px solid currentColor; outline-offset: 2px; }
.channel-link { max-width: 100%; overflow-wrap: anywhere; text-align: left; }
.field-table { min-width: 0; }
.error-facts dd { white-space: pre-wrap; }
@media (max-width: 480px) {
  .error-facts { grid-template-columns: minmax(0, 1fr); gap: 4px; }
  .error-facts dd { margin-bottom: 10px; }
}
.text-danger { color: var(--el-color-danger-dark-2); font-weight: 600; }
</style>
