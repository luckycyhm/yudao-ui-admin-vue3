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
  <el-table :data="rows" row-key="id" size="small" max-height="520">
    <el-table-column type="expand">
      <template #default="{ row }">
        <pre class="source-json">{{ JSON.stringify(row, null, 2) }}</pre>
      </template>
    </el-table-column>
    <el-table-column label="序号" width="65">
      <template #default="{ row }">{{ row.sourceRowIndex + 1 }}</template>
    </el-table-column>
    <el-table-column prop="playerName" label="球员" min-width="120" />
    <el-table-column prop="season" label="转会窗口" min-width="125" />
    <el-table-column prop="directionLabel" label="方向" width="65" />
    <el-table-column prop="counterpartTeamName" label="对方球队" min-width="125" />
    <el-table-column label="来源日期" width="115">
      <template #default="{ row }">{{
        row.transferDate || row.transferTimeText || '未提供'
      }}</template>
    </el-table-column>
    <el-table-column prop="feeText" label="来源费用说明" min-width="130" />
    <el-table-column label="金额" min-width="140">
      <template #default="{ row }">{{ fee(row) }}</template>
    </el-table-column>
  </el-table>
  <el-pagination
    v-model:current-page="page"
    :page-size="size"
    :total="snapshot.payload.rows.length"
    layout="total, prev, pager, next, jumper"
    class="mt-12px"
  />
  <details class="mt-12px">
    <summary>版本信息</summary>
    <pre class="source-json">{{ metadata }}</pre>
  </details>
</template>
<style scoped>
.source-json {
  max-height: 320px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  padding: 12px;
}
</style>
