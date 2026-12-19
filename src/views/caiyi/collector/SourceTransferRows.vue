<script setup lang="ts">
interface TransferRow {
  id: string
  sourceRowIndex: number
  playerName: string
  season: string
  directionLabel: string
  counterpartTeamName: string
  feeText: string
  feeEur: number | null
  feeState: string
  transferDate: string | null
  transferTimeText: string
  sourcePath: string
}
const props = defineProps<{
  snapshot: { payload: { rows: TransferRow[]; [key: string]: unknown }; [key: string]: unknown }
}>()
const page = ref(1)
const size = 20
const rows = computed(() =>
  props.snapshot.payload.rows.slice((page.value - 1) * size, page.value * size)
)
const metadata = computed(() => {
  const { rows: _rows, ...details } = props.snapshot.payload
  return JSON.stringify({ ...props.snapshot, payload: details }, null, 2)
})
const fee = (row: TransferRow) =>
  row.feeEur != null
    ? `${row.feeEur.toLocaleString('zh-CN', { maximumFractionDigits: 20 })} 欧元`
    : row.feeState === 'NOT_DISCLOSED'
      ? '未披露'
      : '来源口径待确认'
</script>
<template>
  <div class="transfer-panel">
    <div class="transfer-head">
      <strong class="transfer-title">来源转会明细</strong>
      <span class="transfer-count">共 {{ snapshot.payload.rows.length }} 条</span>
    </div>
    <el-table :data="rows" row-key="id" size="small" border stripe max-height="520">
      <el-table-column type="expand">
        <template #default="{ row }">
          <div class="transfer-expand">
            <pre class="source-json">{{ JSON.stringify(row, null, 2) }}</pre>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="序号" width="65" align="right">
        <template #default="{ row }">
          <span class="tabular">{{ row.sourceRowIndex + 1 }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="playerName" label="球员" min-width="120" />
      <el-table-column prop="season" label="转会窗口" min-width="125" />
      <el-table-column label="方向" width="76">
        <template #default="{ row }">
          <el-tag size="small" effect="plain">{{ row.directionLabel }}</el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="counterpartTeamName" label="对方球队" min-width="125" />
      <el-table-column label="来源日期" width="115">
        <template #default="{ row }">
          <span class="tabular">{{ row.transferDate || row.transferTimeText || '未提供' }}</span>
        </template>
      </el-table-column>
      <el-table-column prop="feeText" label="来源费用说明" min-width="130" />
      <!-- @vue-generic {TransferRow} -->
      <el-table-column label="金额" min-width="140" align="right">
        <template #default="{ row }">
          <span class="tabular">{{ fee(row) }}</span>
        </template>
      </el-table-column>
    </el-table>
    <div class="transfer-pager">
      <el-pagination
        v-model:current-page="page"
        :page-size="size"
        :total="snapshot.payload.rows.length"
        layout="total, prev, pager, next, jumper"
        size="small"
      />
    </div>
    <details class="transfer-fold">
      <summary class="transfer-fold-summary">版本信息</summary>
      <div class="transfer-fold-body">
        <pre class="source-json">{{ metadata }}</pre>
      </div>
    </details>
  </div>
</template>
<style scoped>
.tabular {
  font-variant-numeric: tabular-nums;
}

.transfer-panel {
  display: flex;
  margin-top: 10px;
  flex-direction: column;
  gap: 10px;
  font-variant-numeric: tabular-nums;
}

.transfer-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.transfer-title {
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.transfer-count {
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 500;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-section);
  border-radius: 999px;
  font-variant-numeric: tabular-nums;
}

.transfer-expand {
  padding: 10px 14px;
}

.transfer-pager {
  display: flex;
  justify-content: flex-end;
}

.transfer-fold {
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.transfer-fold-summary {
  display: flex;
  padding: 10px 14px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  list-style: none;
  cursor: pointer;
  background: var(--caiyi-surface-muted);
  user-select: none;
  align-items: center;
  gap: 8px;
}

.transfer-fold-summary::-webkit-details-marker {
  display: none;
}

.transfer-fold-summary::before {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  content: '▸';
  transition: transform 0.15s ease;
}

.transfer-fold[open] > .transfer-fold-summary::before {
  transform: rotate(90deg);
}

.transfer-fold-summary:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}

.transfer-fold-body {
  padding: 12px 14px;
}

.source-json {
  max-height: 320px;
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
</style>
