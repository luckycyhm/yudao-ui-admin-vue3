<template>
  <ContentWrap class="caiyi-monitor-page">
    <header class="page-header">
      <div class="page-title-area">
        <h2 class="page-title">采集监控</h2>
        <span class="page-subtitle">
          北京时间 · {{ overview ? '概览更新于 ' + fmt(overview.generatedAt) : '概览未取得' }}
        </span>
      </div>
      <div class="header-actions">
        <el-checkbox v-model="autoRefresh">每分钟更新概览</el-checkbox>
        <el-button
          type="primary"
          :loading="loading"
          :disabled="scanning"
          @click="refresh"
          v-hasPermi="['caiyi:monitor:query']"
          >刷新</el-button
        >
        <el-button
          :loading="scanning"
          :disabled="loading"
          @click="runScan"
          v-hasPermi="['caiyi:monitor:query']"
          >综合扫描</el-button
        >
      </div>
    </header>

    <div aria-live="polite">
      <el-alert v-if="unavailable" :title="unavailable" type="error" show-icon :closable="false" class="mb-12px" />
      <el-alert
        v-if="problemCount && !failures['概览']"
        :type="channelCount.FAILING ? 'error' : 'warning'"
        show-icon
        :closable="false"
        class="mb-12px"
      >
        <template #title>
          近 24 小时有 {{ problemCount }} 个渠道出现失败
          <button type="button" class="stat-link ml-6px" @click="filterProblems('ISSUES')">查看异常渠道</button>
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
      <section class="summary-card" :class="{ 'summary-card-warn': problemCount > 0 }">
        <div class="stat-label">已登记渠道 · 近 24 小时</div>
        <div class="stat-value">{{ overview?.channels.totalChannels ?? '—' }}</div>
        <div v-if="overview" class="stat-sub">
          <div class="stat-sub-line">
            <button type="button" class="stat-link text-danger" @click="filterProblems('FAILING')">失败 {{ channelCount.FAILING ?? 0 }}</button>
            · <button type="button" class="stat-link" @click="filterProblems('DEGRADED')">部分异常 {{ channelCount.DEGRADED ?? 0 }}</button>
            · 有成功且无失败 {{ channelCount.HEALTHY ?? 0 }}
          </div>
          <div class="stat-sub-line">仅往期成功 {{ channelCount.STALE ?? 0 }} · 无成功记录 {{ channelCount.NOT_COLLECTED ?? 0 }}</div>
          <div class="stat-sub-line">
            <button type="button" class="stat-link" @click="filterProblems('PARTIAL')">有部分完成记录 {{ partialChannels.length }}</button>
          </div>
        </div>
      </section>
      <section class="summary-card">
        <div class="stat-label">累计写入次数</div>
        <div class="stat-value">{{ gateCommitted }}</div>
        <div class="stat-sub">已有值跳过 {{ outcomes ? outcomes.DISCARD_FWW ?? 0 : '—' }} · 隔离诊断（需重新采集） {{ outcomes ? outcomes.QUARANTINED ?? 0 : '—' }}</div>
      </section>
      <section
        class="summary-card"
        :class="{
          'summary-card-ok': overview?.database.reachable,
          'summary-card-danger': overview && !overview.database.reachable
        }"
      >
        <div class="stat-label">数据库</div>
        <div
          class="stat-value"
          :class="{
            'text-ok': overview?.database.reachable,
            'text-danger': overview && !overview.database.reachable
          }"
        >
          {{ !overview ? '—' : overview.database.reachable ? '可达' : '不可达' }}
        </div>
        <div class="stat-sub">入库核心表 {{ overview?.database.canonicalTables ?? '—' }} / 3</div>
      </section>
      <section class="summary-card">
        <div class="stat-label">历史失败运行</div>
        <div class="stat-value">{{ overview?.channels.failedRuns ?? '—' }}</div>
        <div class="stat-sub">
          含已恢复的渠道 · <button type="button" class="stat-link" @click="tab = 'errors'">排查历史错误</button>
        </div>
      </section>
    </div>

    <el-tabs v-model="tab">
      <el-tab-pane label="渠道健康" name="channels" lazy>
        <div class="filter-toolbar">
          <div class="toolbar-controls">
            <el-select v-model="channelFilter" style="width: 190px" aria-label="筛选渠道状态">
              <el-option label="全部渠道" value="ALL" />
              <el-option label="失败和部分异常" value="ISSUES" />
              <el-option label="有部分完成记录" value="PARTIAL" />
              <el-option v-for="status in statuses" :key="status" :value="status" :label="statusLabel(status)" />
            </el-select>
            <span class="count-pill">{{ overview ? filteredChannels.length + ' 个渠道' : '未取得' }}</span>
          </div>
          <span class="stat-sub" aria-live="polite">
            {{ overview ? '展示 ' + filteredChannels.length + ' 个渠道' : '未取得渠道数据' }}
          </span>
        </div>
        <el-table
          :data="filteredChannels"
          v-loading="pending.has('概览') && !overview"
          :empty-text="overview ? '没有符合条件的渠道' : '尚无渠道数据'"
          border
          stripe
          size="small"
          max-height="560"
        >
          <!-- @vue-generic {MonitorApi.ChannelHealth} -->
          <el-table-column label="渠道" min-width="200">
            <template #default="{ row }">
              <button
                type="button"
                class="stat-link channel-link"
                :aria-label="'查看渠道详情 ' + row.source"
                @click="selectedChannel = row"
              >{{ row.source }}</button>
            </template>
          </el-table-column>
          <el-table-column label="状态" width="118">
            <template #default="{ row }">
              <el-tag :type="statusType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="运行次数" width="90" align="right">
            <template #default="{ row }">{{ row.recentRuns }}</template>
          </el-table-column>
          <el-table-column label="成功率" width="90" align="right">
            <template #default="{ row }">
              {{ pct(row.successRate) }}
              <MetricTrack v-if="row.recentRuns > 0" tone="emerald" :value="row.successRate" :total="1" />
            </template>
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
          <!-- @vue-generic {MonitorApi.ChannelHealth} -->
          <el-table-column label="历史最近错误" width="180">
            <template #default="{ row }">
              <button
                v-if="row.lastErrorCode || row.lastErrorMessage"
                type="button"
                class="stat-link channel-link"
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
        <div class="tab-status-bar" aria-live="polite">
          <span>{{ pending.has('字段入库') ? '正在读取字段统计…' : readAt['字段入库'] ? '字段统计更新于 ' + fmt(readAt['字段入库']) : '尚无字段统计' }}</span>
        </div>

        <section class="panel-card" aria-label="统一关口规范属性覆盖">
          <div class="section-heading">
            <h3 class="section-title">统一关口规范属性覆盖</h3>
            <span class="count-pill">{{ (fields?.canonicalCoverage ?? []).length }} 项</span>
          </div>
          <el-table :data="fields?.canonicalCoverage ?? []" border stripe size="small" max-height="320">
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
        </section>

        <section class="panel-card" aria-label="来源表字段填充率">
          <div class="section-heading">
            <h3 class="section-title">来源表字段填充率</h3>
            <span class="count-pill">{{ (fields?.tableFieldStats ?? []).length }} 项</span>
          </div>
          <el-table :data="fields?.tableFieldStats ?? []" border stripe size="small" max-height="320">
            <el-table-column label="表" prop="table" min-width="180" />
            <el-table-column label="字段" prop="field" min-width="160" />
            <el-table-column label="总数" prop="total" width="120" align="right" />
            <el-table-column label="已填" prop="filled" width="120" align="right" />
            <el-table-column label="填充率" width="120" align="right">
              <template #default="{ row }">
                {{ pct(row.fillRate) }}
                <MetricTrack v-if="row.total > 0" :value="row.fillRate" :total="1" />
              </template>
            </el-table-column>
          </el-table>
        </section>

        <el-row :gutter="12" class="mt-12px">
          <el-col :xs="24" :sm="24" :md="12" class="field-table">
            <section class="panel-card mb-0" aria-label="关口按来源贡献">
              <div class="section-heading">
                <h3 class="section-title">关口按来源贡献</h3>
                <span class="count-pill">{{ (fields?.canonicalBySource ?? []).length }} 项</span>
              </div>
              <el-table :data="fields?.canonicalBySource ?? []" border stripe size="small">
                <el-table-column label="来源" prop="source" min-width="140" />
                <el-table-column label="槽位" width="106" align="right">
                  <template #default="{ row }">
                    {{ row.rows }}
                    <MetricTrack :value="row.rows" :total="sourceSlotTotal" />
                  </template>
                </el-table-column>
                <el-table-column label="实体" prop="entities" width="90" align="right" />
                <el-table-column label="属性" prop="attributes" width="90" align="right" />
              </el-table>
            </section>
          </el-col>
          <el-col :xs="24" :sm="24" :md="12" class="field-table">
            <section class="panel-card mb-0" aria-label="当前报价按市场">
              <div class="section-heading">
                <h3 class="section-title">当前报价按市场</h3>
                <span class="count-pill">{{ (fields?.quoteCurrentByMarket ?? []).length }} 项</span>
              </div>
              <el-table :data="fields?.quoteCurrentByMarket ?? []" border stripe size="small">
                <el-table-column label="市场" prop="market" min-width="160" />
                <el-table-column label="数量" width="140" align="right">
                  <template #default="{ row }">
                    {{ row.count }}
                    <MetricTrack :value="row.count" :total="marketQuoteTotal" />
                  </template>
                </el-table-column>
              </el-table>
            </section>
          </el-col>
        </el-row>
      </el-tab-pane>

      <el-tab-pane label="错误排查" name="errors" lazy>
        <div class="tab-status-bar" aria-live="polite">
          <span>{{ pending.has('错误明细') ? '正在读取错误记录…' : readAt['错误明细'] ? '错误记录更新于 ' + fmt(readAt['错误明细']) : '尚无错误记录' }}</span>
        </div>

        <section class="panel-card" aria-label="错误码计数">
          <div class="section-heading">
            <h3 class="section-title">错误码计数</h3>
          </div>
          <div class="code-tag-list">
            <el-tag
              v-for="(count, code) in errors?.runErrorCodeCounts ?? {}"
              :key="code"
              :type="severityType(codeSeverity(code))"
              size="small"
            >
              {{ code }} · {{ count }}
            </el-tag>
          </div>
        </section>

        <section class="panel-card" aria-label="最近错误">
          <div class="section-heading">
            <h3 class="section-title">最近错误（采集与入库各取最近 50 条）</h3>
            <span class="count-pill">{{ errorRows.length }} 条</span>
          </div>
          <el-table :data="errorRows" border stripe size="small" max-height="480">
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
            <!-- @vue-generic {MonitorApi.ErrorEntry} -->
            <el-table-column
              label="排查"
              width="98"
              align="center"
              :fixed="appStore.getMobile ? false : 'right'"
            >
              <template #default="{ row }">
                <el-button link type="primary" :aria-label="'查看处理建议 ' + row.errorCode + ' ' + fmt(row.at)" @click="selectedError = row">
                  处理建议
                </el-button>
              </template>
            </el-table-column>
          </el-table>
        </section>

        <section class="panel-card mb-0" aria-label="错误状态码目录">
          <div class="section-heading">
            <h3 class="section-title">错误状态码目录</h3>
            <span class="count-pill">{{ errorCodes.length }} 项</span>
          </div>
          <el-table :data="errorCodes" border stripe size="small" max-height="320">
            <el-table-column label="码" prop="code" width="220" />
            <el-table-column label="级别" width="100">
              <template #default="{ row }">
                <el-tag :type="severityType(row.severity)" size="small">{{ row.severity }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="含义" prop="title" min-width="180" />
            <el-table-column label="修复建议" prop="remediation" min-width="320" />
          </el-table>
        </section>
      </el-tab-pane>

      <el-tab-pane label="扫描报告" name="scan" lazy>
        <el-empty v-if="!scan" :description="scanError ? '请重新扫描' : '暂无扫描结果'" />
        <template v-else>
          <el-alert
            :type="scanFailures ? 'error' : scanWarnings ? 'warning' : scanSkipped ? 'info' : 'success'"
            :title="`扫描结果 · ${scanFailures} 项失败，${scanWarnings} 项提醒，${scanSkipped} 项未运行`"
            :description="`${fmt(scan.generatedAt)} · 渠道 ${scan.channelSummary.totalChannels} 个 · 隔离诊断（需重新采集） ${scan.gate.outcomeCounts?.QUARANTINED ?? '—'} 条。刷新概览不会重新扫描。`"
            show-icon
            :closable="false"
            class="mb-12px"
          />
          <section class="panel-card" aria-label="扫描检查项">
            <div class="section-heading">
              <h3 class="section-title">检查项明细</h3>
              <span class="count-pill">{{ (scan.expectations ?? []).length }} 项</span>
            </div>
            <el-table :data="scan.expectations ?? []" border stripe size="small">
              <el-table-column label="检查项" prop="check" min-width="200" />
              <el-table-column label="结果" width="100">
                <template #default="{ row }">
                  <el-tag :type="checkType(row.status)" size="small">{{ checkLabel(row.status) }}</el-tag>
                </template>
              </el-table-column>
              <el-table-column label="详情" prop="detail" min-width="320" />
            </el-table>
          </section>

          <section class="panel-card mb-0" aria-label="关口决策分布">
            <div class="section-heading">
              <h3 class="section-title">关口决策分布</h3>
              <span class="count-pill">{{ (scan.canonicalOutcomes ?? []).length }} 项</span>
            </div>
            <el-table :data="scan.canonicalOutcomes ?? []" border stripe size="small" max-height="320">
              <el-table-column label="属性" prop="attribute" min-width="160" />
              <el-table-column label="决策" prop="outcome" width="180" />
              <el-table-column label="数量" width="140" align="right">
                <template #default="{ row }">
                  {{ row.count }}
                  <MetricTrack :value="row.count" :total="decisionTotal" />
                </template>
              </el-table-column>
            </el-table>
          </section>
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
import MetricTrack from '../MetricTrack.vue'
import * as MonitorApi from '@/api/caiyi/monitor'
import { useAppStore } from '@/store/modules/app'

defineOptions({ name: 'CaiyiMonitor' })
const appStore = useAppStore()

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
const sourceSlotTotal = computed(() =>
  fields.value?.canonicalBySource?.reduce((total, source) => total + source.rows, 0) ?? 0
)
const decisionTotal = computed(() =>
  scan.value?.canonicalOutcomes?.reduce((total, decision) => total + decision.count, 0) ?? 0
)
const marketQuoteTotal = computed(() =>
  fields.value?.quoteCurrentByMarket?.reduce((total, market) => total + market.count, 0) ?? 0
)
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
.caiyi-monitor-page {
  font-variant-numeric: tabular-nums;
}

.page-header {
  display: flex;
  margin-bottom: 14px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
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

.header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px;
}

.header-actions .el-button {
  margin-left: 0;
}

.summary {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 12px;
  margin-bottom: 16px;
}

.summary-card {
  display: flex;
  min-width: 0;
  padding: 14px 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
  flex-direction: column;
  gap: 6px;
}

.summary-card-ok {
  background: var(--caiyi-emerald-soft);
  border-color: var(--el-color-success-light-5);
}

.summary-card-warn {
  background: var(--caiyi-amber-soft);
  border-color: var(--el-color-warning-light-5);
}

.summary-card-danger {
  background: var(--caiyi-accent-soft);
  border-color: var(--caiyi-accent-border);
}

.stat-label {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.stat-value {
  font-size: 24px;
  font-weight: 700;
  line-height: 1.25;
  letter-spacing: -0.02em;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.stat-sub {
  font-size: 12px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
}

.stat-sub-line {
  line-height: 1.55;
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

.toolbar-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.tab-status-bar {
  margin-bottom: 10px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.panel-card {
  padding: 16px 18px;
  margin-bottom: 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
}

.mb-0 {
  margin-bottom: 0;
}

.section-heading {
  display: flex;
  margin-bottom: 12px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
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

.code-tag-list {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 8px;
}

.error-facts {
  display: grid;
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  grid-template-columns: 5.5em 1fr;
  gap: 10px 12px;
}

.error-facts dt {
  color: var(--el-text-color-secondary);
}

.error-facts dd {
  margin: 0;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.stat-link {
  padding: 0;
  font: inherit;
  color: var(--caiyi-cobalt);
  text-decoration: underline;
  cursor: pointer;
  background: transparent;
  border: 0;
  transition: opacity 0.15s ease;
  appearance: none;
  text-underline-offset: 3px;
}

.stat-link:hover {
  opacity: 0.8;
}

.stat-link:focus-visible {
  outline: 2px solid currentcolor;
  outline-offset: 2px;
}

.channel-link {
  max-width: 100%;
  text-align: left;
  overflow-wrap: anywhere;
}

.field-table {
  min-width: 0;
}

.text-ok {
  color: var(--caiyi-emerald);
}

.text-danger {
  font-weight: 600;
  color: var(--caiyi-accent);
}

@media (width <= 1080px) {
  .summary {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width <= 640px) {
  .summary {
    grid-template-columns: 1fr;
  }
}

@media (width <= 480px) {
  .error-facts {
    grid-template-columns: minmax(0, 1fr);
    gap: 4px;
  }

  .error-facts dd {
    margin-bottom: 10px;
  }
}
</style>
