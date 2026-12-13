<template>
  <ContentWrap>
    <div class="toolbar">
      <h2>采集监控</h2>
      <span class="stat-sub">北京时间 · {{ overview ? '概览更新于 ' + fmt(overview.generatedAt) : '概览未取得' }}</span>
      <el-button type="primary" :loading="loading" :disabled="scanning" @click="loadAll" v-hasPermi="['caiyi:monitor:query']">刷新</el-button>
      <el-button :loading="scanning" :disabled="loading" @click="runScan" v-hasPermi="['caiyi:monitor:query']">综合扫描</el-button>
    </div>
    <div aria-live="polite">
      <el-alert v-if="unavailable" :title="unavailable" type="error" show-icon :closable="false" class="mb-12px" />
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
        <div class="stat-label">已登记渠道</div>
        <div class="stat-value">{{ overview?.channels.totalChannels ?? '—' }}</div>
        <div v-if="overview" class="stat-sub">
          <span :class="{ 'text-danger': channelCount.FAILING }">失败 {{ channelCount.FAILING ?? 0 }}</span>
          · 部分异常 {{ channelCount.DEGRADED ?? 0 }} · 健康 {{ channelCount.HEALTHY ?? 0 }}
          <div>停滞 {{ channelCount.STALE ?? 0 }} · 暂无成功记录 {{ channelCount.NOT_COLLECTED ?? 0 }}</div>
        </div>
      </section>
      <section>
        <div class="stat-label">累计写入次数</div>
        <div class="stat-value">{{ gateCommitted }}</div>
        <div class="stat-sub">已有值跳过 {{ outcomes ? outcomes.DISCARD_FWW ?? 0 : '—' }} · 待处理隔离 {{ overview?.gate.openQuarantine ?? '—' }}</div>
      </section>
      <section>
        <div class="stat-label">数据库</div>
        <div class="stat-value" :class="{ 'text-danger': overview && !overview.database.reachable }">
          {{ !overview ? '—' : overview.database.reachable ? '可达' : '不可达' }}
        </div>
        <div class="stat-sub">入库核心表 {{ overview?.database.canonicalTables ?? '—' }} / 4</div>
      </section>
      <section>
        <div class="stat-label">历史失败运行</div>
        <div class="stat-value">{{ totalFailedRuns }}</div>
        <div class="stat-sub">按错误码归类，含已恢复的渠道</div>
      </section>
    </div>
    <el-tabs v-model="tab">
      <el-tab-pane label="渠道健康" name="channels" lazy>
        <div class="toolbar">
          <el-select v-model="channelFilter" style="width: 190px" aria-label="筛选渠道状态">
            <el-option label="全部渠道" value="ALL" />
            <el-option v-for="status in statuses" :key="status" :value="status" :label="statusLabel(status)" />
          </el-select>
          <span class="stat-sub">展示 {{ filteredChannels.length }} 个 · 运行次数、成功率和失败次数按近 24 小时统计</span>
        </div>
        <el-table :data="filteredChannels" v-loading="loading" border size="small" max-height="560">
          <el-table-column label="渠道" prop="source" min-width="200" show-overflow-tooltip />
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
          <el-table-column label="最近运行" width="170">
            <template #default="{ row }">{{ fmt(row.lastRunAt) }}</template>
          </el-table-column>
          <el-table-column label="最近成功" width="170">
            <template #default="{ row }">{{ fmt(row.lastSuccessAt) }}</template>
          </el-table-column>
          <el-table-column label="历史最近错误" width="180">
            <template #default="{ row }">
              <el-tooltip v-if="row.lastErrorCode" :content="row.lastErrorMessage || ''" placement="top">
                <el-tag :type="severityType(row.lastErrorSeverity)" size="small">{{ row.lastErrorCode }}</el-tag>
              </el-tooltip>
              <span v-else>—</span>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="字段入库" name="fields" lazy>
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
          <el-col :span="12">
            <el-divider content-position="left">关口按来源贡献</el-divider>
            <el-table :data="fields?.canonicalBySource ?? []" border size="small">
              <el-table-column label="来源" prop="source" min-width="140" />
              <el-table-column label="槽位" prop="rows" width="90" align="right" />
              <el-table-column label="实体" prop="entities" width="90" align="right" />
              <el-table-column label="属性" prop="attributes" width="90" align="right" />
            </el-table>
          </el-col>
          <el-col :span="12">
            <el-divider content-position="left">当前报价按市场</el-divider>
            <el-table :data="fields?.quoteCurrentByMarket ?? []" border size="small">
              <el-table-column label="市场" prop="market" min-width="160" />
              <el-table-column label="数量" prop="count" width="120" align="right" />
            </el-table>
          </el-col>
        </el-row>
      </el-tab-pane>

      <el-tab-pane label="错误排查" name="errors" lazy>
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
          <el-table-column label="类型" width="120">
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
          <el-table-column label="来源" prop="source" width="160" show-overflow-tooltip />
          <el-table-column label="说明" prop="title" min-width="160" show-overflow-tooltip />
          <el-table-column label="记录编号" prop="id" min-width="132" show-overflow-tooltip />
          <el-table-column label="详情" prop="message" min-width="220" show-overflow-tooltip />
          <el-table-column label="修复建议" prop="remediation" min-width="260" show-overflow-tooltip />
          <el-table-column label="时间" width="170">
            <template #default="{ row }">{{ fmt(row.at) }}</template>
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
          <el-table-column label="修复建议" prop="remediation" min-width="320" show-overflow-tooltip />
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="扫描报告" name="scan" lazy>
        <el-empty v-if="!scan" :description="scanError ? '请重新扫描' : '点击「综合扫描」生成运行状态报告'" />
        <template v-else>
          <el-alert
            :type="scanFailures ? 'error' : scanWarnings ? 'warning' : scanSkipped ? 'info' : 'success'"
            :title="`扫描结果 · ${scanFailures} 项失败，${scanWarnings} 项提醒，${scanSkipped} 项未运行`"
            :description="`${fmt(scan.generatedAt)} · 渠道 ${scan.channelSummary.totalChannels} 个 · 待处理隔离 ${scan.gate.openQuarantine ?? '—'} 条。刷新概览不会重新扫描。`"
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
  </ContentWrap>
</template>

<script setup lang="ts">
import * as MonitorApi from '@/api/caiyi/monitor'

defineOptions({ name: 'CaiyiMonitor' })

const tab = ref('channels')
const loading = ref(false)
const scanning = ref(false)
const overview = ref<MonitorApi.MonitorOverview>()
const channels = ref<MonitorApi.ChannelHealth[]>([])
const fields = ref<MonitorApi.MonitorFields>()
const errors = ref<MonitorApi.MonitorErrors>()
const errorCodes = ref<MonitorApi.ErrorCodeDef[]>([])
const scan = ref<MonitorApi.MonitorScan>()
const channelFilter = ref('ALL')
const statuses: MonitorApi.ChannelHealth['status'][] = ['FAILING', 'DEGRADED', 'HEALTHY', 'STALE', 'NOT_COLLECTED']
const filteredChannels = computed(() => channelFilter.value !== 'ALL'
  ? channels.value.filter(item => item.status === channelFilter.value)
  : channels.value)
const scanError = ref('')
const scanFailures = computed(() => scan.value?.expectations.filter(row => row.status === 'FAIL').length)
const scanWarnings = computed(() => scan.value?.expectations.filter(row => row.status === 'WARN').length)
const scanSkipped = computed(() => scan.value?.expectations.filter(row => row.status === 'SKIPPED').length)
const channelCount = computed(() => overview.value?.channels.byStatus ?? {})
const outcomes = computed(() => overview.value?.gate.error ? undefined : overview.value?.gate.outcomeCounts)
const gateCommitted = computed(() => outcomes.value
  ? (outcomes.value.COMMITTED ?? 0) + (outcomes.value.FLAGGED_COMMIT ?? 0) : '—')
const totalFailedRuns = computed(() => overview.value
  ? Object.values(overview.value.runErrorCodeCounts).reduce((a, b) => a + b, 0) : '—')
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
  (({ HEALTHY: '健康', DEGRADED: '部分异常', FAILING: '失败', STALE: '停滞', NOT_COLLECTED: '暂无成功记录' } as Record<string, string>)[s] || s)
const severityType = (s?: string | null): TagType =>
  (({ INFO: 'info', WARN: 'warning', ERROR: 'danger', CRITICAL: 'danger' } as Record<string, TagType>)[s || ''] || 'info')
const checkLabel = (s: MonitorApi.ExpectationCheck['status']) =>
  ({ PASS: '通过', WARN: '需关注', FAIL: '失败', SKIPPED: '未运行' })[s]
const checkType = (s: string): TagType =>
  (({ PASS: 'success', WARN: 'warning', FAIL: 'danger' } as Record<string, TagType>)[s] || 'info')
const codeSeverity = (code: string) => errorCodes.value.find((c) => c.code === code)?.severity

const panels = {
  概览: async () => { overview.value = await MonitorApi.getMonitorOverview() },
  渠道明细: async () => { channels.value = await MonitorApi.getMonitorChannels() },
  字段入库: async () => { fields.value = await MonitorApi.getMonitorFields() },
  错误明细: async () => { errors.value = await MonitorApi.getMonitorErrors(50) },
  错误码目录: async () => { errorCodes.value = await MonitorApi.getErrorCodes() }
}
const lastRead = new Map<string, string>()
const unavailable = ref('')
const loadAll = async () => {
  if (loading.value || scanning.value) return
  loading.value = true
  try {
    const parts = Object.entries(panels)
    const results = await Promise.allSettled(parts.map(([, read]) => read()))
    const issues: string[] = []
    results.forEach((result, index) => {
      const key = parts[index][0]
      if (result.status === 'fulfilled') {
        lastRead.set(key, new Date().toISOString())
      } else {
        const time = lastRead.get(key)
        issues.push(key + '读取失败' + (time ? '，保留 ' + fmt(time) + ' 读取的数据' : '，尚无数据'))
      }
    })
    unavailable.value = issues.length ? issues.join('。') + '。请刷新重试。' : ''
  } finally {
    loading.value = false
  }
}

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

onMounted(loadAll)
</script>

<style scoped>
.toolbar { display: flex; align-items: center; flex-wrap: wrap; gap: 8px; margin-bottom: 16px; }
.toolbar h2 { font-size: 18px; margin: 0 auto 0 0; }
.toolbar .el-button { margin-left: 0; }
.summary { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 225px), 1fr)); gap: 12px; margin-bottom: 12px; }
.summary section { border: 1px solid var(--el-border-color); border-radius: 6px; padding: 12px 14px; }
.stat-label, .stat-sub { font-size: 13px; line-height: 1.6; color: var(--el-text-color-regular); }
.stat-value { font-size: 24px; font-weight: 650; margin: 4px 0; font-variant-numeric: tabular-nums; }
.text-danger { color: var(--el-color-danger-dark-2); font-weight: 600; }
</style>
