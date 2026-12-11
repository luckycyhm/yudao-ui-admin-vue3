<template>
  <ContentWrap>
    <el-row :gutter="12" class="mb-12px">
      <el-col :span="6">
        <el-card shadow="never">
          <div class="stat-label">采集渠道</div>
          <div class="stat-value">{{ overview?.channels?.totalChannels ?? '-' }}</div>
          <div class="stat-sub">
            <el-tag size="small" type="success">健康 {{ overview?.channels?.byStatus?.HEALTHY ?? 0 }}</el-tag>
            <el-tag size="small" type="danger" class="ml-4px">失败 {{ overview?.channels?.byStatus?.FAILING ?? 0 }}</el-tag>
          </div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never">
          <div class="stat-label">统一关口</div>
          <div class="stat-value">{{ gateCommitted }}</div>
          <div class="stat-sub">已填槽位 · 丢弃 {{ gateDiscarded }} · 隔离 {{ overview?.gate?.openQuarantine ?? 0 }}</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never">
          <div class="stat-label">数据库</div>
          <div class="stat-value">
            <el-tag :type="overview?.database?.reachable ? 'success' : 'danger'">
              {{ overview?.database?.reachable ? '可达' : '不可达' }}
            </el-tag>
          </div>
          <div class="stat-sub">关口表 {{ overview?.database?.canonicalTables ?? 0 }}/4</div>
        </el-card>
      </el-col>
      <el-col :span="6">
        <el-card shadow="never">
          <div class="stat-label">失败运行</div>
          <div class="stat-value">{{ totalFailedRuns }}</div>
          <div class="stat-sub">按错误码归类供排查</div>
        </el-card>
      </el-col>
    </el-row>

    <div class="mb-12px">
      <el-button type="primary" :loading="loading" @click="loadAll" v-hasPermi="['caiyi:monitor:query']">
        刷新
      </el-button>
      <el-button type="warning" :loading="scanning" @click="runScan" v-hasPermi="['caiyi:monitor:query']">
        综合扫描
      </el-button>
      <span v-if="overview?.generatedAt" class="ml-12px stat-sub">更新于 {{ fmt(overview.generatedAt) }}</span>
    </div>

    <el-tabs v-model="tab">
      <el-tab-pane label="渠道健康" name="channels">
        <el-table :data="channels" v-loading="loading" border size="small" max-height="560">
          <el-table-column label="渠道" prop="source" min-width="200" show-overflow-tooltip />
          <el-table-column label="状态" width="110">
            <template #default="{ row }">
              <el-tag :type="statusType(row.status)" size="small">{{ statusLabel(row.status) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="近24h" width="90" align="right">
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
          <el-table-column label="最近错误码" width="180">
            <template #default="{ row }">
              <el-tooltip v-if="row.lastErrorCode" :content="row.lastErrorMessage || ''" placement="top">
                <el-tag :type="severityType(row.lastErrorSeverity)" size="small">{{ row.lastErrorCode }}</el-tag>
              </el-tooltip>
              <span v-else>—</span>
            </template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="字段入库" name="fields">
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

      <el-tab-pane label="错误排查" name="errors">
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
        <el-divider content-position="left">最近错误（采集运行 + 关口）</el-divider>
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

      <el-tab-pane label="扫描报告" name="scan">
        <el-empty v-if="!scan" description="点击「综合扫描」生成运行状态报告" />
        <template v-else>
          <el-divider content-position="left">运行指标是否符合预期</el-divider>
          <el-table :data="scan.expectations ?? []" border size="small" class="mb-12px">
            <el-table-column label="检查项" prop="check" min-width="200" />
            <el-table-column label="结果" width="100">
              <template #default="{ row }">
                <el-tag :type="checkType(row.status)" size="small">{{ row.status }}</el-tag>
              </template>
            </el-table-column>
            <el-table-column label="详情" prop="detail" min-width="320" />
          </el-table>
          <el-alert
            :title="`扫描时间 ${fmt(scan.generatedAt)} · 渠道 ${scan.channelSummary?.totalChannels ?? 0} · 隔离 ${scan.gate?.openQuarantine ?? 0}`"
            type="info"
            :closable="false"
            class="mb-12px"
          />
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

const message = useMessage()
const tab = ref('channels')
const loading = ref(false)
const scanning = ref(false)
const overview = ref<MonitorApi.MonitorOverview>()
const channels = ref<MonitorApi.ChannelHealth[]>([])
const fields = ref<MonitorApi.MonitorFields>()
const errors = ref<MonitorApi.MonitorErrors>()
const errorCodes = ref<MonitorApi.ErrorCodeDef[]>([])
const scan = ref<Record<string, any>>()

const gateCommitted = computed(() => overview.value?.gate?.outcomeCounts?.COMMITTED ?? 0)
const gateDiscarded = computed(() => overview.value?.gate?.outcomeCounts?.DISCARD_FWW ?? 0)
const totalFailedRuns = computed(() =>
  Object.values(overview.value?.runErrorCodeCounts ?? {}).reduce((a, b) => a + b, 0)
)
const errorRows = computed(() => [
  ...(errors.value?.recentRunErrors ?? []),
  ...(errors.value?.recentGateErrors ?? [])
])

const fmt = (v?: string | null) => (v ? new Date(v).toLocaleString('zh-CN', { hour12: false }) : '—')
const pct = (v?: number | null) => (v == null ? '—' : (v * 100).toFixed(1) + '%')

type TagType = 'primary' | 'success' | 'warning' | 'info' | 'danger'
const statusType = (s: string): TagType =>
  (({ HEALTHY: 'success', DEGRADED: 'warning', FAILING: 'danger', STALE: 'info', NOT_COLLECTED: 'info' } as Record<string, TagType>)[s] || 'info')
const statusLabel = (s: string) =>
  (({ HEALTHY: '健康', DEGRADED: '降级', FAILING: '失败', STALE: '停滞', NOT_COLLECTED: '未采集' } as Record<string, string>)[s] || s)
const severityType = (s?: string | null): TagType =>
  (({ INFO: 'info', WARN: 'warning', ERROR: 'danger', CRITICAL: 'danger' } as Record<string, TagType>)[s || ''] || 'info')
const checkType = (s: string): TagType =>
  (({ PASS: 'success', WARN: 'warning', FAIL: 'danger' } as Record<string, TagType>)[s] || 'info')
const codeSeverity = (code: string) => errorCodes.value.find((c) => c.code === code)?.severity

const loadAll = async () => {
  loading.value = true
  try {
    const [o, c, f, e, codes] = await Promise.all([
      MonitorApi.getMonitorOverview(),
      MonitorApi.getMonitorChannels(),
      MonitorApi.getMonitorFields(),
      MonitorApi.getMonitorErrors(50),
      MonitorApi.getErrorCodes()
    ])
    overview.value = o
    channels.value = c
    fields.value = f
    errors.value = e
    errorCodes.value = codes
  } catch (e: any) {
    message.error('加载监控数据失败：' + (e?.message || e))
  } finally {
    loading.value = false
  }
}

const runScan = async () => {
  scanning.value = true
  try {
    scan.value = await MonitorApi.getMonitorScan()
    tab.value = 'scan'
    message.success('综合扫描完成')
  } catch (e: any) {
    message.error('扫描失败：' + (e?.message || e))
  } finally {
    scanning.value = false
  }
}

onMounted(loadAll)
</script>

<style scoped>
.stat-label {
  font-size: 12px;
  color: #888;
}
.stat-value {
  font-size: 22px;
  font-weight: 700;
  margin: 4px 0;
}
.stat-sub {
  font-size: 11px;
  color: #aaa;
}
.text-danger {
  color: #f56c6c;
  font-weight: 600;
}
</style>