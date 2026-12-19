<script setup lang="ts">
import type { SaleAudit } from '@/api/caiyi/intel'
import { beijingTime as time } from '../beijingTime'

const props = defineProps<{
  audit: SaleAudit
  selectedId: string
  explicit: boolean
  archiveOnly?: boolean
  publishedAt?: string | null
  disabled: boolean
  loading: boolean
}>()
const emit = defineEmits<{ select: [observationId: string]; latest: [] }>()

const audit = computed(() => props.audit)
const check = computed(() => props.audit.onSaleCheck)
const reconciliation = computed(() => props.audit.reconciliation)
const selectedObservation = computed(() =>
  props.audit.observations.find(item => item.observationId === props.selectedId)
)
const isCurrentArchive = computed(
  () => Boolean(props.archiveOnly || selectedObservation.value?.archiveOnly)
)
const archiveObsCount = computed(
  () => props.audit.observations.filter(item => item.archiveOnly).length
)
const observationLabel = (item: SaleAudit['observations'][number]) =>
  `${time(item.observedAt)}${item.archiveOnly ? ' [历史归档]' : ''} · ${item.count} 场 · 在售 ${item.onSale} · 版本 ${item.snapshotId}`
const selectedObservationLabel = computed(() =>
  selectedObservation.value ? observationLabel(selectedObservation.value) : props.selectedId || ''
)
const replayCutoff = computed(() => selectedObservation.value?.observedAt ?? null)
const cutoffText = computed(() => {
  if (!props.explicit) return '最新模式：开奖旁证截至本次读取'
  return replayCutoff.value
    ? `观察回看截止 ${time(replayCutoff.value)}：仅显示截至该时点收录的开奖`
    : '未找到所选观察时点，不显示开奖旁证'
})
const historyRows = computed(() => {
  if (!props.explicit) return props.audit.history
  const cutoff = Date.parse(replayCutoff.value || '')
  if (!Number.isFinite(cutoff)) return []
  return props.audit.history.filter(item => {
    const observed = Date.parse(item.observedAt)
    return Number.isFinite(observed) && observed <= cutoff
  })
})
const historyEmptyText = computed(() => {
  if (!props.explicit) return '尚无开奖旁证'
  return replayCutoff.value ? '截至该观察时点尚无开奖旁证' : '未找到所选观察时点，不显示开奖旁证'
})
const latestScheduleText = computed(() =>
  props.audit.latestScheduleAt ? time(props.audit.latestScheduleAt) : '暂无接收记录'
)
const hasCheckDiff = computed(() => {
  const item = check.value
  return (
    !!item &&
    [item.scheduleOnly, item.calculatorOnly, item.conflicts, item.unverified].some(
      list => list.length > 0
    )
  )
})
const hasReconciliationAnomaly = computed(
  () => reconciliation.value.conflicts.length > 0 || reconciliation.value.onlyResults.length > 0
)
const hasPrevChanges = computed(() =>
  Boolean(
    props.audit.previousObservationId &&
      (props.audit.added.length || props.audit.removed.length || props.audit.changed.length)
  )
)

const stateLabels: Record<string, string> = {
  VERIFIED_SNAPSHOT: '本次快照自检通过',
  INCOMPLETE_EVIDENCE: '本次返回证据不完整',
  NO_OBSERVATION: '尚无观察'
}
const stateTags: Record<string, 'success' | 'info' | 'warning' | 'danger'> = {
  VERIFIED_SNAPSHOT: 'success',
  INCOMPLETE_EVIDENCE: 'warning',
  NO_OBSERVATION: 'info'
}
const checkLabels: Record<string, string> = {
  ALIGNED: '在售清单一致',
  DIFFERENT: '在售清单有差异',
  NO_OPEN_ROWS: '本次无明确在售行',
  INCOMPLETE: '比对凭据不完整'
}
const checkTags: Record<string, 'success' | 'info' | 'warning' | 'danger'> = {
  ALIGNED: 'success',
  DIFFERENT: 'warning',
  NO_OPEN_ROWS: 'info',
  INCOMPLETE: 'warning'
}
const comparisonLabels: Record<string, string> = {
  MATCHED: '身份与场号一致',
  ONLY_RESULT: '仅结果留存',
  CONFLICT: '场号冲突',
  DATE_CANDIDATE: '日期候选'
}
const comparisonTags: Record<string, 'success' | 'info' | 'warning' | 'danger'> = {
  MATCHED: 'success',
  ONLY_RESULT: 'info',
  CONFLICT: 'danger',
  DATE_CANDIDATE: 'warning'
}

const stateLabel = (value: string) => stateLabels[value] || '待核'
const stateTag = (value: string) => stateTags[value] || 'info'
const checkLabel = (value: string) => checkLabels[value] || '待核'
const checkTag = (value: string) => checkTags[value] || 'info'
const comparisonLabel = (value: string) => comparisonLabels[value] || '待核'
const comparisonTag = (value: string) => comparisonTags[value] || 'info'
const numText = (value: number | null) => (value == null ? '待核' : value)
const listText = (items: string[]) => (items.length ? items.join('、') : '无')
const onSaleText = (value: string | null) => (value ? time(value) : '未观察到在售')
const dayText = (value: string) => (value ? time(value).slice(0, 10) : '—')

const reconciliationBuckets = computed(() => [
  {
    key: 'matched',
    label: '身份一致',
    count: reconciliation.value.matched.length,
    items: [] as string[],
    tone: 'ok'
  },
  {
    key: 'onlySchedule',
    label: '仅赛程',
    count: reconciliation.value.onlySchedule.length,
    items: reconciliation.value.onlySchedule,
    tone: 'neutral'
  },
  {
    key: 'onlyResults',
    label: '仅结果',
    count: reconciliation.value.onlyResults.length,
    items: reconciliation.value.onlyResults,
    tone: reconciliation.value.onlyResults.length ? 'warn' : 'neutral'
  },
  {
    key: 'conflicts',
    label: '场号冲突',
    count: reconciliation.value.conflicts.length,
    items: reconciliation.value.conflicts,
    tone: reconciliation.value.conflicts.length ? 'conflict' : 'neutral'
  },
  {
    key: 'unverified',
    label: '待核',
    count: reconciliation.value.unverified.length,
    items: reconciliation.value.unverified,
    tone: reconciliation.value.unverified.length ? 'warn' : 'neutral'
  }
])

function choose(value: unknown) {
  const observationId = typeof value === 'string' ? value : ''
  if (!observationId || props.disabled || props.loading || observationId === props.selectedId) return
  emit('select', observationId)
}
function latest() {
  if (props.disabled || props.loading) return
  emit('latest')
}
</script>

<template>
  <section class="audit-panel" aria-label="每日清单自检">
    <header class="audit-topbar">
      <div class="audit-title-group">
        <h4 class="audit-title">清单自检与日累计对账</h4>
        <el-tag size="small" :type="stateTag(audit.state)">{{ stateLabel(audit.state) }}</el-tag>
        <el-tag v-if="isCurrentArchive" size="small" type="info" effect="dark">
          历史归档 · 只读
        </el-tag>
        <el-tag size="small" :type="audit.inLatestSchedule ? 'success' : 'info'" effect="plain">
          {{ audit.inLatestSchedule ? '在最新整份赛程中' : '不在最新整份赛程中' }}
        </el-tag>
        <el-tag v-if="props.explicit" size="small" type="warning" effect="plain">
          历史观察回看中
        </el-tag>
      </div>

      <div class="audit-replay-bar">
        <span class="audit-replay-label">留存观察回看</span>
        <el-select
          class="audit-obs-select"
          :model-value="props.selectedId"
          filterable
          :disabled="props.disabled || props.loading || !audit.observations.length"
          :placeholder="
            audit.observations.length ? '搜索观察时间、场次数、在售数或快照版本' : '暂无留存观察'
          "
          no-data-text="无匹配留存观察"
          popper-class="audit-obs-popper"
          aria-label="留存观察"
          :title="selectedObservationLabel"
          @change="choose"
        >
          <el-option
            v-for="obs in audit.observations"
            :key="obs.observationId"
            :label="observationLabel(obs)"
            :value="obs.observationId"
          >
            <div class="audit-obs-option">
              <div class="audit-obs-head">
                <span class="audit-obs-time">{{ time(obs.observedAt) }}</span>
                <span v-if="obs.archiveOnly" class="audit-obs-archive-tag">归档只读</span>
              </div>
              <span class="audit-obs-meta">
                共 {{ obs.count }} 场 · 明确在售 {{ obs.onSale }} · 快照 {{ obs.snapshotId }}
              </span>
            </div>
          </el-option>
        </el-select>
        <el-button
          v-if="props.explicit"
          size="small"
          type="primary"
          plain
          :disabled="props.disabled || props.loading"
          @click="latest"
        >
          回到最新
        </el-button>
      </div>
    </header>

    <p class="audit-boundary-note">
      同源自检与双源自动核对仅限本次观察；独立清单核对单列，不一致将阻断当前分母。切换留存观察仅重读对应快照，历史回看与归档只读。
    </p>

    <div v-if="isCurrentArchive" class="audit-callout audit-callout-archive" role="status">
      <strong>历史归档原件（只读）：</strong>
      快照自检仅证明原件自洽，不生成归属评估、不参与自动核对、不计当前分母。
    </div>

    <div class="audit-cards">
      <!-- Card 1: Snapshot Self-Check & Delta -->
      <div class="audit-card">
        <div class="audit-card-head">
          <strong>同源快照与赛程接收</strong>
          <span class="audit-meta-inline">
            <template v-if="isCurrentArchive">发布状态：未发布（归档原件） · </template>
            <template v-else-if="props.publishedAt">发布于 {{ time(props.publishedAt) }} · </template>
            全站赛程最后接收：{{ latestScheduleText }}
          </span>
        </div>

        <div v-if="audit.state !== 'NO_OBSERVATION'" class="audit-kv-row">
          <div class="audit-kv">
            <span>来源更新</span>
            <strong>{{ time(audit.sourceUpdatedAt) }}</strong>
          </div>
          <div class="audit-kv">
            <span>源声明总数</span>
            <strong>{{ numText(audit.totalCount) }}</strong>
          </div>
          <div class="audit-kv">
            <span>本次收到</span>
            <strong>{{ numText(audit.receivedCount) }}</strong>
          </div>
          <div class="audit-kv">
            <span>覆盖销售日数</span>
            <strong>{{ numText(audit.dateCount) }}</strong>
          </div>
        </div>
        <p v-else class="audit-empty-inline">
          当前销售日尚无有效观察，以下保留留存观察、日累计与开奖旁证。
        </p>

        <div v-if="!audit.inLatestSchedule" class="audit-callout audit-callout-info">
          不在最新整份赛程不能推断本日无赛或已撤回。<template v-if="audit.observations.length"
            >下列场次为最后留存，非当前售态。</template
          >
        </div>

        <div class="audit-delta-box">
          <template v-if="audit.previousObservationId">
            <div class="audit-delta-head">
              <span>较前次观察</span>
              <code>{{ audit.previousObservationId }}</code>
            </div>
            <div v-if="hasPrevChanges" class="audit-delta-list">
              <div class="audit-delta-chip">
                <span class="delta-tag delta-add">新增 {{ audit.added.length }}</span>
                <span>{{ listText(audit.added) }}</span>
              </div>
              <div class="audit-delta-chip">
                <span class="delta-tag delta-remove">撤下 {{ audit.removed.length }}</span>
                <span>{{ listText(audit.removed) }}</span>
              </div>
              <div class="audit-delta-chip">
                <span class="delta-tag delta-change">变化 {{ audit.changed.length }}</span>
                <span>{{ listText(audit.changed) }}</span>
              </div>
            </div>
            <div v-else class="audit-note">与前次观察相比，新增、撤下、变化均为 0 场。</div>
          </template>
          <div v-else class="audit-note">无前次观察，未比较新增、撤下或变化。</div>
        </div>
      </div>

      <!-- Card 2: Official Dual-Source On-Sale Check -->
      <div class="audit-card">
        <div class="audit-card-head">
          <strong>官方双源在售比对</strong>
          <el-tag v-if="check" size="small" :type="checkTag(check.state)">
            {{ checkLabel(check.state) }}
          </el-tag>
          <el-tag v-else size="small" type="info" effect="plain">无在售比对凭据</el-tag>
        </div>

        <template v-if="check">
          <div class="audit-kv-row audit-kv-3">
            <div class="audit-kv">
              <span>赛程清单在售</span>
              <strong>{{ check.scheduleCount }} 场</strong>
            </div>
            <div class="audit-kv">
              <span>计算器在售</span>
              <strong>{{ check.calculatorCount }} 场</strong>
            </div>
            <div class="audit-kv">
              <span>双方一致</span>
              <strong :class="{ 'text-ok': check.state === 'ALIGNED' && check.matched > 0 }">
                {{ check.matched }} 场
              </strong>
            </div>
          </div>
          <div class="audit-timestamps">
            <span>比对时间：{{ time(check.observedAt) }}</span>
            <span>来源更新：{{ time(check.sourceUpdatedAt) }}</span>
          </div>
          <div v-if="hasCheckDiff" class="audit-delta-list">
            <div v-if="check.scheduleOnly.length" class="audit-delta-chip">
              <span class="delta-tag delta-change">仅赛程 {{ check.scheduleOnly.length }}</span>
              <span>{{ listText(check.scheduleOnly) }}</span>
            </div>
            <div v-if="check.calculatorOnly.length" class="audit-delta-chip">
              <span class="delta-tag delta-change">仅计算器 {{ check.calculatorOnly.length }}</span>
              <span>{{ listText(check.calculatorOnly) }}</span>
            </div>
            <div v-if="check.conflicts.length" class="audit-delta-chip">
              <span class="delta-tag delta-remove">冲突 {{ check.conflicts.length }}</span>
              <span>{{ listText(check.conflicts) }}</span>
            </div>
            <div v-if="check.unverified.length" class="audit-delta-chip">
              <span class="delta-tag delta-change">未核实 {{ check.unverified.length }}</span>
              <span>{{ listText(check.unverified) }}</span>
            </div>
          </div>
          <p class="audit-note">
            同批两次接收，仅核对各自明确在售场次；不能证明全天完整，零不推断无赛。
          </p>
        </template>
        <p v-else class="audit-empty-inline">
          本次快照无官方双源在售比对凭据。
        </p>
      </div>
    </div>

    <!-- Cumulative Summary & Reconciliation -->
    <div id="sale-daily-audit-reconciliation" class="audit-cum-box">
      <div class="audit-cum-head">
        <div class="audit-cum-stats">
          <strong>本日累计留存</strong>
          <span>记录观察 <b>{{ audit.observationCount }}</b> 次</span>
          <span v-if="archiveObsCount">含历史归档 <b>{{ archiveObsCount }}</b> 次</span>
          <span>快照版本 <b>{{ audit.versionCount }}</b> 个</span>
          <span>清单曾出现 <b>{{ audit.everSeen }}</b> 场</span>
          <span>曾明确在售 <b>{{ audit.everOnSale }}</b> 场</span>
        </div>
        <span class="audit-note">
          仅赛程含未赛及未到开奖，待核含日期候选，均不按漏场；后到开奖不改当时结论。
        </span>
      </div>

      <div class="audit-rec-grid">
        <div
          v-for="bucket in reconciliationBuckets"
          :key="bucket.key"
          class="audit-rec-card"
          :class="`audit-rec-${bucket.tone}`"
        >
          <div class="audit-rec-top">
            <span>{{ bucket.label }}</span>
            <strong>{{ bucket.count }} 场</strong>
          </div>
          <div v-if="bucket.items.length" class="audit-rec-list">
            {{ listText(bucket.items) }}
          </div>
        </div>
      </div>
    </div>

    <!-- Collapsible Detail Tables -->
    <div class="audit-folds">
      <details class="audit-fold">
        <summary class="audit-fold-summary">
          <span class="audit-fold-title">日累计场次明细</span>
          <span class="audit-fold-count">{{ audit.matches.length }} 场</span>
          <span class="audit-fold-hint">按本日留存观察合并去重，未观察时段不推断</span>
        </summary>
        <div class="audit-fold-body">
          <el-table
            :data="audit.matches"
            size="small"
            max-height="320"
            stripe
            empty-text="尚无日累计场次"
          >
            <el-table-column label="场号与身份" min-width="150">
              <template #default="{ row }">
                <strong class="tabular">{{ row.number }}</strong>
                <div class="audit-sub tabular">{{ row.saleId }}</div>
              </template>
            </el-table-column>
            <el-table-column label="比赛对阵" min-width="220">
              <template #default="{ row }">{{ row.home }} 对 {{ row.away }}</template>
            </el-table-column>
            <el-table-column label="首次出现" min-width="165">
              <template #default="{ row }">
                <span class="tabular">{{ time(row.firstSeen) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="最近出现" min-width="165">
              <template #default="{ row }">
                <span class="tabular">{{ time(row.lastSeen) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="首次明确在售" min-width="165">
              <template #default="{ row }">
                <span class="tabular">{{ onSaleText(row.firstOnSale) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="最近明确在售" min-width="165">
              <template #default="{ row }">
                <span class="tabular">{{ onSaleText(row.lastOnSale) }}</span>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </details>

      <details class="audit-fold" :open="hasReconciliationAnomaly">
        <summary class="audit-fold-summary">
          <span class="audit-fold-title">开奖旁证对照</span>
          <span class="audit-fold-count">{{ historyRows.length }} 场</span>
          <span class="audit-fold-cutoff" :class="{ 'is-replay': props.explicit }">
            {{ cutoffText }}
          </span>
        </summary>
        <div class="audit-fold-body">
          <p class="audit-note mb-8px">
            仅补历史场号，一致判定含身份；不推断当时售态与整日覆盖，不提供投注建议。
          </p>
          <el-table
            :data="historyRows"
            size="small"
            max-height="320"
            stripe
            :empty-text="historyEmptyText"
          >
            <el-table-column label="场号与身份" min-width="150">
              <template #default="{ row }">
                <strong class="tabular">{{ row.number }}</strong>
                <div class="audit-sub tabular">{{ row.saleId }}</div>
              </template>
            </el-table-column>
            <el-table-column label="比赛对阵" min-width="220">
              <template #default="{ row }">{{ row.home }} 对 {{ row.away }}</template>
            </el-table-column>
            <el-table-column label="比赛日期" min-width="120">
              <template #default="{ row }">
                <span class="tabular">{{ dayText(row.matchDate) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="旁证关系" min-width="140">
              <template #default="{ row }">
                <el-tag size="small" :type="comparisonTag(row.comparison)">
                  {{ comparisonLabel(row.comparison) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="收录时点与版本" min-width="185">
              <template #default="{ row }">
                <span class="tabular">{{ time(row.observedAt) }}</span>
                <div class="audit-sub tabular">快照版本 {{ row.snapshotId }}</div>
              </template>
            </el-table-column>
          </el-table>
        </div>
      </details>
    </div>
  </section>
</template>

<style scoped>
.tabular {
  font-variant-numeric: tabular-nums;
}

.audit-panel {
  padding: 16px 18px;
  margin-top: 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  font-variant-numeric: tabular-nums;
}

.audit-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.audit-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.audit-title {
  display: flex;
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--caiyi-ink);
  align-items: center;
  gap: 8px;
}

.audit-title::before {
  display: inline-block;
  width: 3px;
  height: 14px;
  background: var(--el-color-primary);
  border-radius: 999px;
  content: '';
  flex-shrink: 0;
}

.audit-replay-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  flex: 1 1 360px;
  justify-content: flex-end;
}

.audit-replay-label {
  font-size: 12px;
  color: var(--caiyi-ink-secondary);
  white-space: nowrap;
}

.audit-obs-select {
  max-width: 460px;
  min-width: 0;
  flex: 1 1 280px;
}

.audit-obs-select :deep(.el-select__wrapper) {
  height: auto;
  min-height: 32px;
  padding-block: 4px;
}

.audit-obs-select :deep(.el-select__selected-item) {
  line-height: 1.4;
  white-space: normal;
  overflow-wrap: anywhere;
}

.audit-boundary-note {
  margin: 8px 0 14px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--caiyi-ink-muted);
}

.audit-cards {
  display: grid;
  margin-bottom: 12px;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 12px;
}

.audit-card {
  display: flex;
  min-width: 0;
  padding: 14px 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  flex-direction: column;
  gap: 10px;
}

.audit-card-head {
  display: flex;
  font-size: 13px;
  color: var(--caiyi-ink);
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 10px;
}

.audit-meta-inline {
  font-size: 12px;
  color: var(--caiyi-ink-muted);
}

.audit-kv-row {
  display: grid;
  padding: 10px 12px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}

.audit-kv-3 {
  grid-template-columns: repeat(3, minmax(0, 1fr));
}

.audit-kv {
  min-width: 0;
}

.audit-kv span {
  display: block;
  font-size: 12px;
  color: var(--caiyi-ink-muted);
}

.audit-kv strong {
  display: block;
  margin-top: 2px;
  font-size: 14px;
  color: var(--caiyi-ink);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.text-ok {
  color: var(--caiyi-emerald) !important;
}

.audit-timestamps {
  display: flex;
  font-size: 12px;
  color: var(--caiyi-ink-secondary);
  flex-wrap: wrap;
  gap: 4px 16px;
}

.audit-empty-inline {
  padding: 10px 12px;
  margin: 0;
  font-size: 13px;
  color: var(--caiyi-ink-muted);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.audit-callout {
  padding: 8px 12px;
  font-size: 12px;
  line-height: 1.5;
  border-radius: 8px;
}

.audit-callout-info {
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-amber-soft);
  border: 1px solid var(--el-color-warning-light-7);
}

.audit-callout-archive {
  margin-bottom: 12px;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
}

.audit-callout-archive strong {
  color: var(--caiyi-ink);
}

.audit-delta-box {
  display: flex;
  padding-top: 6px;
  border-top: 1px dashed var(--el-border-color);
  flex-direction: column;
  gap: 6px;
}

.audit-delta-head {
  display: flex;
  font-size: 12px;
  color: var(--caiyi-ink-secondary);
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.audit-delta-head code {
  padding: 1px 6px;
  font-size: 12px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  overflow-wrap: anywhere;
}

.audit-delta-list {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.audit-delta-chip {
  display: flex;
  font-size: 12px;
  line-height: 1.5;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  overflow-wrap: anywhere;
}

.delta-tag {
  display: inline-block;
  padding: 1px 7px;
  font-weight: 500;
  white-space: nowrap;
  border-radius: 6px;
}

.delta-add {
  color: var(--caiyi-emerald);
  background: var(--caiyi-emerald-soft);
}

.delta-remove {
  color: var(--caiyi-accent);
  background: var(--caiyi-accent-soft);
}

.delta-change {
  color: var(--caiyi-amber);
  background: var(--caiyi-amber-soft);
}

.audit-cum-box {
  padding: 14px 16px;
  margin-bottom: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.audit-cum-head {
  display: flex;
  margin-bottom: 10px;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 16px;
}

.audit-cum-stats {
  display: flex;
  font-size: 13px;
  color: var(--caiyi-ink);
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 14px;
}

.audit-rec-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(160px, 1fr));
  gap: 10px;
}

.audit-rec-card {
  min-width: 0;
  padding: 10px 12px;
  font-size: 12px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  font-variant-numeric: tabular-nums;
}

.audit-rec-top {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.audit-rec-list {
  padding-top: 5px;
  margin-top: 5px;
  line-height: 1.45;
  color: var(--caiyi-ink-secondary);
  border-top: 1px dashed var(--el-border-color-lighter);
  overflow-wrap: anywhere;
}

.audit-rec-ok {
  background: var(--caiyi-emerald-soft);
  border-color: var(--el-color-success-light-7);
}

.audit-rec-ok .audit-rec-top strong {
  color: var(--caiyi-emerald);
}

.audit-rec-warn {
  background: var(--caiyi-amber-soft);
  border-color: var(--el-color-warning-light-7);
}

.audit-rec-warn .audit-rec-top strong {
  color: var(--caiyi-amber);
}

.audit-rec-conflict {
  background: var(--caiyi-accent-soft);
  border-color: var(--caiyi-accent-border);
}

.audit-rec-conflict .audit-rec-top strong {
  color: var(--caiyi-accent);
}

.audit-folds {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.audit-fold {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.audit-fold-summary {
  display: flex;
  padding: 10px 14px;
  font-size: 13px;
  list-style: none;
  cursor: pointer;
  background: var(--caiyi-surface-muted);
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
  user-select: none;
}

.audit-fold-summary::-webkit-details-marker {
  display: none;
}

.audit-fold-summary::before {
  font-size: 12px;
  color: var(--caiyi-ink-muted);
  content: '▸';
  transition: transform 0.15s ease;
}

.audit-fold[open] > .audit-fold-summary::before {
  transform: rotate(90deg);
}

.audit-fold-summary:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.audit-fold-title {
  font-weight: 600;
  color: var(--caiyi-ink);
}

.audit-fold-count {
  padding: 1px 8px;
  font-size: 12px;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-section);
  border-radius: 999px;
}

.audit-fold-hint,
.audit-fold-cutoff {
  margin-left: auto;
  font-size: 12px;
  color: var(--caiyi-ink-muted);
}

.audit-fold-cutoff.is-replay {
  font-weight: 500;
  color: var(--caiyi-amber);
}

.audit-fold-body {
  padding: 12px 14px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.audit-panel :deep(.el-table) {
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  font-variant-numeric: tabular-nums;
}

.audit-panel :deep(.el-table th.el-table__cell) {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-surface-muted);
}

.mb-8px {
  margin-bottom: 8px !important;
}

.audit-note,
.audit-sub {
  margin: 0;
  font-size: 12px;
  line-height: 1.5;
  color: var(--caiyi-ink-muted);
  overflow-wrap: anywhere;
}

@media (width <= 960px) {
  .audit-cards {
    grid-template-columns: 1fr;
  }

  .audit-replay-bar {
    justify-content: flex-start;
  }

  .audit-obs-select {
    max-width: none;
  }

  .audit-fold-hint,
  .audit-fold-cutoff {
    width: 100%;
    margin-left: 0;
  }
}

@media (width <= 640px) {
  .audit-kv-row,
  .audit-kv-3 {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
</style>

<style>
.audit-obs-popper {
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.audit-obs-popper .el-select-dropdown__item {
  height: auto;
  line-height: 1.45;
  white-space: normal;
  padding-block: 7px;
}

.audit-obs-popper .audit-obs-option {
  display: flex;
  flex-direction: column;
  gap: 2px;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}

.audit-obs-popper .audit-obs-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.audit-obs-popper .audit-obs-time {
  font-weight: 600;
  color: var(--caiyi-ink);
}

.audit-obs-popper .audit-obs-archive-tag {
  padding: 0 6px;
  font-size: 11px;
  line-height: 18px;
  color: var(--caiyi-ink-secondary);
  white-space: nowrap;
  background: var(--caiyi-section);
  border-radius: 6px;
}

.audit-obs-popper .audit-obs-meta {
  font-size: 12px;
  color: var(--caiyi-ink-muted);
}
</style>
