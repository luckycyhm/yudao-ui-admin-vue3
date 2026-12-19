<script setup lang="ts">
import * as OpsApi from '@/api/caiyi/ops'
import { useAppStore } from '@/store/modules/app'

const appStore = useAppStore()
// 管理接口保留原算法标识以便核账，展示时省略采集渠道前缀。
const optimizationVersionLabel = (value?: string | null) => value?.replace(/^500-(?=\d+\.)/, '')
const kinds: Record<OpsApi.CalculationRecordKind, string> = {
  CALCULATION: '金额计算',
  OPTIMIZATION: '奖金优化',
  REDUCTION: '缩水任务'
}
const query = reactive({
  kind: 'CALCULATION' as OpsApi.CalculationRecordKind,
  pageNo: 1,
  pageSize: 20,
  ownerId: ''
})
const rows = ref<OpsApi.CalculationRecord[]>([])
const total = ref(0)
const rules = ref<OpsApi.CalculationRules>()
const ruleCatalog = ref<OpsApi.PublishedCalculationRule[]>()
const ruleCatalogLoading = ref(false)
const ruleCatalogError = ref('')
async function loadRuleCatalog() {
  if (ruleCatalogLoading.value) return
  ruleCatalogLoading.value = true
  ruleCatalogError.value = ''
  try {
    ruleCatalog.value = await OpsApi.getPublishedCalculationRules()
  } catch (cause) {
    ruleCatalog.value = undefined
    ruleCatalogError.value = cause instanceof Error ? cause.message : '读取发布目录失败'
  } finally {
    ruleCatalogLoading.value = false
  }
}
const ruleDraft = reactive({ version: '', rule: '' })
const rulePublishing = ref(false)
const rulePublishError = ref('')
const ruleReceipt = ref<OpsApi.CalculationRuleReceipt>()
async function publishRule() {
  if (rulePublishing.value) return
  rulePublishing.value = true
  rulePublishError.value = ''
  ruleReceipt.value = undefined
  try {
    ruleReceipt.value = await OpsApi.publishCalculationRule({
      version: ruleDraft.version.trim(),
      rule: ruleDraft.rule.trim()
    })
    ruleDraft.version = ''
    ruleDraft.rule = ''
    if (ruleCatalog.value) await loadRuleCatalog()
  } catch (cause) {
    rulePublishError.value = cause instanceof Error ? cause.message : '发布计算规则失败'
  } finally {
    rulePublishing.value = false
  }
}
interface VersionReport {
  key: string
  label: string
  rows: (OpsApi.SavedVersionGroup & { version: string | null | undefined })[]
}
const versionReports = computed<VersionReport[]>(() => [
  {
    key: 'calculation',
    label: '金额计算',
    rows: (rules.value?.calculationVersions || []).map((row) => ({
      ...row,
      version: row.rule_version
    }))
  },
  {
    key: 'optimization',
    label: '奖金优化',
    rows: (rules.value?.optimizationVersions || []).map((row) => ({
      ...row,
      version: optimizationVersionLabel(row.optimization_version)
    }))
  },
  {
    key: 'comparison',
    label: '优化情景',
    rows: (rules.value?.comparisonVersions || []).map((row) => ({
      ...row,
      version: row.comparison_version
    }))
  },
  {
    key: 'reduction',
    label: '缩水任务',
    rows: (rules.value?.reductionVersions || []).map((row) => ({
      ...row,
      version: row.solver_version
    }))
  },
  {
    key: 'scheme',
    label: '当前方案',
    rows: (rules.value?.schemeVersions || []).map((row) => ({ ...row, version: row.rule_version }))
  },
  {
    key: 'revision',
    label: '方案历史修订',
    rows: (rules.value?.schemeRevisionVersions || []).map((row) => ({
      ...row,
      version: row.rule_version
    }))
  }
])
const loading = ref(false)
const error = ref('')
const rulesError = ref('')
const visible = ref(false)
const detailLoading = ref(false)
const detailError = ref('')
const detail = ref<OpsApi.CalculationRecord>()
const fields = [
  { key: 'originalCalculation', label: '关联的原计算快照' },
  { key: 'input', label: '原任务输入' },
  { key: 'progress', label: '已保存阶段与进度' },
  { key: 'payload', label: '已保存结果' }
] as const
const pretty = (value: unknown) => (value == null ? '此记录未提供' : JSON.stringify(value, null, 2))
const fmt = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '未记录'
const duration = (value: number | null) => (value == null ? '未记录' : `${value} 毫秒`)
const load = async () => {
  loading.value = true
  error.value = ''
  try {
    const page = await OpsApi.getCalculationRecords(query)
    rows.value = page.list
    total.value = page.total
  } catch (cause: any) {
    error.value = cause?.message || '读取计算记录失败'
  } finally {
    loading.value = false
  }
}
const search = async () => {
  query.pageNo = 1
  await load()
}
const open = async (row: OpsApi.CalculationRecord) => {
  visible.value = true
  detail.value = undefined
  detailLoading.value = true
  detailError.value = ''
  try {
    detail.value = await OpsApi.getCalculationRecord(row.kind, row.id)
  } catch (cause: any) {
    detailError.value = cause?.message || '读取记录失败'
  } finally {
    detailLoading.value = false
  }
}
onMounted(async () => {
  try {
    rules.value = await OpsApi.getCalculationRules()
  } catch (cause: any) {
    rulesError.value = cause?.message || '读取当前规则失败'
  }
  await load()
})
</script>
<template>
  <ContentWrap class="caiyi-ops-calc">
    <div class="section-header">
      <div class="section-title-area">
        <h3 class="section-title">计算、优化与缩水记录</h3>
      </div>
      <el-button
        v-hasPermi="['caiyi:collector:query']"
        :loading="ruleCatalogLoading"
        @click="loadRuleCatalog"
      >
        读取规则发布目录
      </el-button>
    </div>

    <div class="calc-stack">
      <section v-hasPermi="['caiyi:collector:update']" class="calc-card" aria-label="规则版本发布">
        <div class="calc-card-head">
          <h4 class="calc-card-title">登记并发布新规则版本</h4>
        </div>
        <el-form label-width="96px" class="rule-publish-form" @submit.prevent="publishRule">
          <el-form-item label="待发布版本">
            <el-input v-model="ruleDraft.version" :disabled="rulePublishing" />
          </el-form-item>
          <el-form-item label="规则">
            <el-input v-model="ruleDraft.rule" type="textarea" :rows="3" :disabled="rulePublishing" />
          </el-form-item>
          <el-form-item>
            <el-button
              type="primary"
              native-type="submit"
              :loading="rulePublishing"
              :disabled="!ruleDraft.version.trim() || !ruleDraft.rule.trim()"
            >
              发布规则版本
            </el-button>
          </el-form-item>
          <el-alert
            v-if="ruleReceipt"
            type="success"
            :closable="false"
            class="calc-alert"
            :title="'已登记：' + ruleReceipt.previousVersion + ' → ' + ruleReceipt.version"
          />
          <el-alert
            v-if="rulePublishError"
            type="error"
            :closable="false"
            class="calc-alert"
            :title="rulePublishError"
          />
        </el-form>
      </section>

      <el-alert
        v-if="ruleCatalogError"
        type="error"
        :closable="false"
        class="calc-alert"
        :title="ruleCatalogError"
      />
      <section v-if="ruleCatalog" class="calc-card" aria-label="规则发布目录">
        <div class="calc-card-head">
          <h4 class="calc-card-title">规则发布目录</h4>
          <span class="calc-card-hint">共 {{ ruleCatalog.length }} 条登记记录</span>
        </div>
        <el-table :data="ruleCatalog" row-key="version" empty-text="尚无登记版本" border stripe>
          <el-table-column prop="version" label="登记版本" min-width="220" />
          <el-table-column label="登记状态" width="120">
            <template #default="{ row }">
              <el-tag :type="row.status === 'PUBLISHED' ? 'success' : 'info'" size="small">
                {{ row.status === 'PUBLISHED' ? '当前发布' : '已退役' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column prop="effectiveAt" label="登记生效时刻" min-width="200" />
        </el-table>
      </section>

      <el-alert v-if="rulesError" type="error" :title="rulesError" :closable="false" />
      <section v-if="rules" class="calc-card" aria-label="当前生效规则">
        <div class="calc-card-head">
          <h4 class="calc-card-title">当前生效规则</h4>
          <span class="calc-card-hint">实时读取服务端与求解器当前登记版本</span>
        </div>
        <el-descriptions
          :column="appStore.getMobile ? 1 : 2"
          :direction="appStore.getMobile ? 'vertical' : 'horizontal'"
          border
          class="calc-descriptions"
        >
          <el-descriptions-item label="计算引擎当前规则">{{
            rules.currentCalculationRule
          }}</el-descriptions-item>
          <el-descriptions-item label="客户端优化版本">{{
            optimizationVersionLabel(rules.currentOptimizationRule) || '未登记'
          }}</el-descriptions-item>
          <el-descriptions-item label="服务端优化版本">{{
            optimizationVersionLabel(rules.currentServerOptimizationRule) || '未登记'
          }}</el-descriptions-item>
          <el-descriptions-item label="当前情景规则">{{
            rules.currentComparisonRule
          }}</el-descriptions-item>
          <el-descriptions-item label="当前缩水求解版本">{{
            rules.currentReductionRule
          }}</el-descriptions-item>
        </el-descriptions>
      </section>

      <el-collapse class="calc-collapse">
        <el-collapse-item title="全部已保存记录的版本分布">
          <el-tabs>
            <el-tab-pane
              v-for="report in versionReports"
              :key="report.key"
              :name="report.key"
              :label="report.label"
            >
              <el-table :data="report.rows" empty-text="暂无已保存记录" border stripe>
                <el-table-column label="原记录版本" min-width="260"
                  ><template #default="{ row }">{{
                    row.version || '未保存'
                  }}</template></el-table-column
                >
                <el-table-column label="记录数" prop="records" width="100" />
                <el-table-column label="最早保存（北京）" width="180"
                  ><template #default="{ row }">{{
                    fmt(row.first_record)
                  }}</template></el-table-column
                >
                <el-table-column label="最近保存（北京）" width="180"
                  ><template #default="{ row }">{{ fmt(row.last_record) }}</template></el-table-column
                >
              </el-table>
            </el-tab-pane>
          </el-tabs>
        </el-collapse-item>
      </el-collapse>

      <div class="filter-toolbar">
        <el-form :inline="true" class="query-form" @submit.prevent="search">
          <el-form-item label="类型"
            ><el-select v-model="query.kind" style="width: 160px" @change="search"
              ><el-option
                v-for="(label, value) in kinds"
                :key="value"
                :value="value"
                :label="label" /></el-select
          ></el-form-item>
          <el-form-item label="会员归属"><el-input v-model="query.ownerId" clearable /></el-form-item>
          <el-form-item><el-button type="primary" native-type="submit">查询</el-button></el-form-item>
        </el-form>
      </div>

      <el-alert v-if="error" type="error" :title="error" :closable="false" />
      <el-table :data="rows" v-loading="loading" border stripe>
        <el-table-column
          label="记录ID"
          prop="id"
          min-width="210"
          show-overflow-tooltip
        /><el-table-column label="会员" prop="ownerId" width="155" />
        <el-table-column label="金额规则" prop="ruleVersion" min-width="240" show-overflow-tooltip />
        <el-table-column
          v-if="query.kind === 'OPTIMIZATION'"
          label="优化算法"
          min-width="240"
          show-overflow-tooltip
        >
                <template #default="{ row }">{{
                  optimizationVersionLabel(row.optimizationVersion) || '未保存'
                }}</template>
        </el-table-column>
        <el-table-column
          v-if="query.kind === 'OPTIMIZATION'"
          label="情景规则"
          min-width="230"
          show-overflow-tooltip
        >
          <template #default="{ row }">{{ row.comparisonVersion || '未保存' }}</template>
        </el-table-column>
        <el-table-column
          v-if="query.kind === 'REDUCTION'"
          label="求解版本"
          prop="solverVersion"
          min-width="180"
          show-overflow-tooltip
        />
        <el-table-column label="状态" width="110"
          ><template #default="{ row }">{{ row.state || '已保存结果' }}</template></el-table-column
        >
        <el-table-column label="已记录耗时" width="135"
          ><template #default="{ row }">{{ duration(row.elapsedMs) }}</template></el-table-column
        >
        <el-table-column label="保存时间" width="190"
          ><template #default="{ row }">{{ fmt(row.createdAt) }}</template></el-table-column
        >
        <!-- @vue-generic {OpsApi.CalculationRecord} -->
        <el-table-column label="操作" width="80" fixed="right"
          ><template #default="{ row }"
            ><el-button type="primary" link @click="open(row)">详情</el-button></template
          ></el-table-column
        >
      </el-table>
      <Pagination
        v-model:page="query.pageNo"
        v-model:limit="query.pageSize"
        :total="total"
        @pagination="load"
      />
    </div>
  </ContentWrap>
  <el-dialog v-model="visible" title="计算记录" width="85%" append-to-body>
    <el-alert v-if="detailError" :title="detailError" type="error" :closable="false" class="mb-12px" />
    <div v-loading="detailLoading" v-if="detail" class="record-detail">
      <el-descriptions :column="2" border>
        <el-descriptions-item label="记录ID">{{ detail.id }}</el-descriptions-item
        ><el-descriptions-item label="类型">{{ kinds[detail.kind] }}</el-descriptions-item>
        <el-descriptions-item label="原计算">{{
          detail.calculationId || '本记录'
        }}</el-descriptions-item
        ><el-descriptions-item label="会员">{{ detail.ownerId }}</el-descriptions-item>
        <el-descriptions-item
          :label="detail.kind === 'CALCULATION' ? '金额规则' : '原计算金额规则'"
          >{{ detail.ruleVersion || '关联记录未提供' }}</el-descriptions-item
        ><el-descriptions-item label="求解版本">{{
          detail.solverVersion || '不适用'
        }}</el-descriptions-item>
        <el-descriptions-item v-if="detail.kind === 'OPTIMIZATION'" label="优化算法">{{
          optimizationVersionLabel(detail.optimizationVersion) || '原记录未保存'
        }}</el-descriptions-item>
        <el-descriptions-item v-if="detail.kind === 'OPTIMIZATION'" label="情景规则">{{
          detail.comparisonVersion || '原记录未保存'
        }}</el-descriptions-item>
        <el-descriptions-item label="任务状态">{{
          detail.state || '同步结果已保存'
        }}</el-descriptions-item
        ><el-descriptions-item label="结果状态">{{
          detail.resultState || '—'
        }}</el-descriptions-item>
        <el-descriptions-item label="开始时间">{{ fmt(detail.startedAt) }}</el-descriptions-item
        ><el-descriptions-item label="结束时间">{{ fmt(detail.finishedAt) }}</el-descriptions-item>
        <el-descriptions-item
          :label="detail.timingScope === 'ENGINE_CALL' ? '计算段耗时' : '求解任务耗时'"
          >{{ duration(detail.elapsedMs) }}</el-descriptions-item
        ><el-descriptions-item label="执行时并发上限">{{
          detail.executionCapacity ?? '未记录'
        }}</el-descriptions-item>
        <el-descriptions-item label="优化模式">{{ detail.mode || '—' }}</el-descriptions-item>
      </el-descriptions>
      <el-alert
        v-if="detail.error"
        :title="detail.error"
        type="error"
        class="my-12px"
        :closable="false"
      />
      <el-collapse class="mt-12px"
        ><el-collapse-item
          v-for="field in fields"
          :key="field.key"
          :name="field.key"
          :title="field.label"
        >
          <pre class="record-json">{{ pretty(detail[field.key]) }}</pre>
        </el-collapse-item></el-collapse
      >
    </div>
  </el-dialog>
</template>
<style scoped>
.caiyi-ops-calc {
  margin-top: 14px;
  font-variant-numeric: tabular-nums;
}

.section-header {
  display: flex;
  margin-bottom: 14px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}

.section-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}

.section-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.calc-stack {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.calc-card {
  padding: 16px 18px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.calc-card-head {
  display: flex;
  margin-bottom: 12px;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
}

.calc-card-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.calc-card-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.rule-publish-form :deep(.el-form-item:last-of-type) {
  margin-bottom: 0;
}

.calc-alert {
  margin-top: 10px;
}

.calc-descriptions :deep(.el-descriptions__body) {
  overflow: hidden;
  background: var(--el-bg-color);
  border-radius: 10px;
}

.calc-descriptions :deep(.el-descriptions__table) {
  border-color: var(--el-border-color);
}

.calc-collapse {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.calc-collapse :deep(.el-collapse-item__header) {
  padding: 0 16px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  background: var(--caiyi-surface-muted);
}

.calc-collapse :deep(.el-collapse-item__wrap) {
  border-bottom: none;
}

.calc-collapse :deep(.el-collapse-item__content) {
  padding: 14px 16px;
}

.filter-toolbar {
  display: flex;
  padding: 12px 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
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

.record-detail {
  font-variant-numeric: tabular-nums;
}

.record-json {
  max-height: 460px;
  padding: 12px 14px;
  margin: 0;
  overflow: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  overflow-wrap: anywhere;
}

@media (width <= 768px) {
  .rule-publish-form :deep(.el-form-item) {
    display: block;
  }

  .rule-publish-form :deep(.el-form-item__label) {
    justify-content: flex-start;
  }
}
</style>
