<script setup lang="ts">
import * as TaskApi from '@/api/caiyi/intel/modelTask'
import { ElMessageBox } from 'element-plus'
import { beijingTime } from '../beijingTime'
const emit = defineEmits<{ (event: 'recovery-submitted'): void }>()
const message = useMessage()
const states: Record<string, string> = {
  QUEUED: '等待处理',
  RUNNING: '处理中',
  PENDING_RECONCILE: '待核',
  COMPLETED: '完成',
  FAILED: '失败'
}
const query = reactive({ pageNo: 1, pageSize: 20, state: '', kind: '', reportId: '' })
const rows = ref<TaskApi.ModelTask[]>([])
const total = ref(0)
const summary = ref<TaskApi.ModelRequestSummary>()
const loading = ref(false)
const pageError = ref('')
const visible = ref(false)
const detailLoading = ref(false)
const detailError = ref('')
const detail = ref<TaskApi.ModelTaskDetail>()
const reason = ref('')
const retrying = ref(false)
const resolving = ref(false)
const resolveReference = ref('')
const resolveReason = ref('')
const resolveError = ref('')
const busy = computed(() => retrying.value || resolving.value)
const currentPendingReconcile = computed(() => {
  const task = detail.value
  if (!task || task.state !== 'PENDING_RECONCILE' || task.canResolve === false) return false
  if (task.canResolve === true) return true
  return task.attemptNo === Math.max(task.attemptNo, ...task.attempts.map((item) => item.attemptNo))
})
const charCount = (value: string) => Array.from(value).length
const snapshots = [
  { key: 'input', label: '原业务输入与证据' },
  { key: 'request', label: '原模型请求体' },
  { key: 'modelResponse', label: '原模型响应' },
  { key: 'result', label: '已保存结果' }
] as const
const pretty = (value: unknown) =>
  value == null ? '尚无已保存记录' : JSON.stringify(value, null, 2)
const fmt = (value: string | null) => value ? beijingTime(value) : '未记录'
const callStart = (value: string | null | undefined) => value ? fmt(value) : '未调用'
const billing = (row: TaskApi.ModelTask) =>
  row.reusedFromTaskId ? '复用原响应' : row.billingSource || '未返回'
const problem = (row: TaskApi.ModelTask) => {
  if (row.state === 'PENDING_RECONCILE') return '模型调用结果尚未确认，已保留占用待核对'
  if (row.state !== 'FAILED') return '—'
  const error = row.error || ''
  if (row.responseStatus === '429' || /HTTP 429/.test(error)) return '请求过多，请稍后核对'
  if (row.responseStatus === '402' || /HTTP 402/.test(error)) return '请核对模型账户余额'
  if (/timeout|超时/i.test(error)) return '连接超时，先核对已有响应'
  if (/上限|预算|暂停/.test(error)) return '请核对当日用量与限制'
  return '执行失败，查看详情'
}
const duration = (ms: number | null) => (ms == null ? '未记录' : `${(ms / 1000).toFixed(3)} 秒`)
let listRead = 0
let taskRead = 0
const refresh = async () => {
  const current = ++listRead
  loading.value = true
  pageError.value = ''
  try {
    const page = await TaskApi.getModelTaskPage({ ...query, reportId: query.reportId.trim() })
    if (current !== listRead) return
    rows.value = page.list
    total.value = page.total
    summary.value = page.requestSummary
  } catch {
    if (current !== listRead) return
    rows.value = []
    total.value = 0
    summary.value = undefined
    pageError.value = '读取任务失败。筛选条件已保留，请重新查询。'
  } finally {
    if (current === listRead) loading.value = false
  }
}
const search = async () => {
  query.pageNo = 1
  await refresh()
}
const open = async (id: string) => {
  if (resolving.value) return
  const current = ++taskRead
  visible.value = true
  detailLoading.value = true
  detailError.value = ''
  detail.value = undefined
  reason.value = ''
  resolveReference.value = ''
  resolveReason.value = ''
  resolveError.value = ''
  try {
    const result = await TaskApi.getModelTask(id)
    if (current === taskRead) detail.value = result
  } catch {
    if (current === taskRead) detailError.value = '无法读取此任务，请刷新列表或核对权限。'
  } finally {
    if (current === taskRead) detailLoading.value = false
  }
}
const retry = async () => {
  const attempt = detail.value
  if (busy.value || !attempt?.canRetry || attempt.state !== 'FAILED') return
  if (!reason.value.trim()) {
    message.error('请填写恢复原因')
    return
  }
  const consent = await ElMessageBox.confirm(
    '恢复报告 ' + attempt.reportId + ' 的原请求。操作会预留会员额度，可能发起计费调用，成功保存后才扣次。',
    '确认恢复任务', { type: 'warning', confirmButtonText: '恢复原请求', cancelButtonText: '取消' }
  ).then(() => true, () => false)
  if (!consent || retrying.value || !visible.value || attempt !== detail.value) return
  retrying.value = true
  try {
    const result = await TaskApi.retryModelTask({
      taskId: attempt.id,
      reason: reason.value.trim()
    })
    await refresh()
    await open(result.task.id)
    if (detail.value) message.success('已提交恢复，已读取当前执行记录')
    else message.warning('已提交恢复，详情读取失败，请刷新')
  } catch {
    detailError.value = '未确认恢复结果，请先刷新列表并核对同一请求的执行记录。'
    attempt.canRetry = false
  } finally {
    retrying.value = false
    // 即使提交回执丢失也只重新读取用量，不能重复发起恢复。
    emit('recovery-submitted')
  }
}
const resolveTask = async () => {
  const attempt = detail.value
  if (busy.value || !attempt || !currentPendingReconcile.value) return
  const reference = resolveReference.value.trim()
  const note = resolveReason.value.trim()
  if (!reference || charCount(reference) > 160) {
    message.error('请填写 1 至 160 字的核实凭证')
    return
  }
  if (!note || charCount(note) > 400) {
    message.error('请填写 1 至 400 字的处置原因')
    return
  }
  resolving.value = true
  resolveError.value = ''
  let sent = false
  try {
    const first = await ElMessageBox.confirm(
      '核实任务 ' + attempt.id + '（第 ' + attempt.attemptNo
        + ' 次执行）本次未交付。提交后仅释放该请求的会员占用，供应商费用独立待核，不会自动重发请求。',
      '确认核实未交付', { type: 'warning', confirmButtonText: '继续核对', cancelButtonText: '取消' }
    ).then(() => true, () => false)
    if (!first || retrying.value || !visible.value || attempt !== detail.value) return
    const second = await ElMessageBox.confirm(
      '核实凭证：' + reference + '；处置原因：' + note
        + '。确认后只处理本次待核执行，释放会员占用，供应商费用仍独立待核。',
      '再次确认释放占用', { type: 'warning', confirmButtonText: '确认释放占用', cancelButtonText: '返回修改' }
    ).then(() => true, () => false)
    if (!second || retrying.value || !visible.value || attempt !== detail.value) return
    sent = true
    const result = await TaskApi.resolveModelTask(attempt.id, {
      reference,
      reason: note,
      attemptNo: attempt.attemptNo
    })
    if (attempt === detail.value) {
      detail.value = result
      resolveReference.value = ''
      resolveReason.value = ''
    }
    await refresh()
    message.success('已核实本次未交付并释放会员占用，供应商费用仍独立待核')
  } catch {
    resolveError.value = '未确认处置结果，核实凭证和原因已保留；请刷新列表核对当前执行状态后再处理。'
  } finally {
    resolving.value = false
    if (sent) emit('recovery-submitted')
  }
}
onMounted(refresh)
defineExpose({ refresh })
</script>
<template>
  <el-form :inline="true" @submit.prevent="search" class="mt-12px">
    <el-form-item label="状态"
      ><el-select v-model="query.state" clearable style="width: 150px"
        ><el-option
          v-for="(label, value) in states"
          :key="value"
          :label="label"
          :value="value" /></el-select
    ></el-form-item>
    <el-form-item label="类型"
      ><el-select v-model="query.kind" clearable style="width: 130px"
        ><el-option label="生成报告" value="GENERATE" /><el-option
          label="追问"
          value="ASK" /></el-select
    ></el-form-item>
    <el-form-item label="报告"><el-input v-model="query.reportId" clearable placeholder="输入报告 ID" /></el-form-item>
    <el-form-item><el-button type="primary" native-type="submit">查询</el-button></el-form-item>
  </el-form>
  <el-alert v-if="pageError" :title="pageError" type="error" :closable="false" />
  <section v-if="summary?.requests" class="request-outcomes" aria-label="用户请求结果" :aria-busy="loading">
    <p role="status">
      筛选命中 <b>{{ total.toLocaleString() }}</b> 次执行，涉及
      <b>{{ summary.requests.toLocaleString() }}</b> 个用户请求
    </p>
    <dl>
      <div><dt>已完成</dt><dd>{{ summary.completed.toLocaleString() }}</dd></div>
      <div><dt>等待、处理中或待核</dt><dd>{{ summary.pending.toLocaleString() }}</dd></div>
      <div><dt>仍失败</dt><dd>{{ summary.failed.toLocaleString() }}</dd></div>
      <div><dt>失败过两次及以上</dt><dd>{{ summary.repeatedFailures.toLocaleString() }}</dd></div>
      <div><dt>失败后已完成</dt><dd>{{ summary.recovered.toLocaleString() }}</dd></div>
    </dl>
    <p class="outcome-note">
      按用户请求合并重试，统计所有符合筛选的请求及其后续结果。同一请求可以多次失败后完成；
      待处理按当前执行统计，待核执行继续保留占用。
    </p>
  </section>
  <el-table :data="rows" v-loading="loading" :empty-text="pageError ? '暂时无法读取' : '没有符合条件的任务'">
    <el-table-column label="发起时间（北京时间）" width="182">
      <template #default="{ row }">{{ fmt(row.createdAt) }}</template>
    </el-table-column>
    <el-table-column label="模型调用开始（北京时间）" width="190">
      <template #default="{ row }">{{ callStart(row.providerCallStartedAt) }}</template>
    </el-table-column>
    <el-table-column label="比赛编号" width="115">
      <template #default="{ row }">{{ row.fixtureId?.replace(/^f500-/, '') || '—' }}</template>
    </el-table-column>
    <el-table-column label="类型" width="100"
      ><template #default="{ row }">{{
        row.kind === 'ASK' ? '追问' : '生成报告'
      }}</template></el-table-column
    >
    <el-table-column label="执行号" width="86">
      <template #default="{ row }">第 {{ row.attemptNo }} 次</template>
    </el-table-column>
    <el-table-column label="状态" width="100"
      ><template #default="{ row }">{{ states[row.state] || row.state }}</template></el-table-column
    >
    <el-table-column label="报告版本" width="100">
      <template #default="{ row }">{{ row.reportVersion ? '第 ' + row.reportVersion + ' 版' : '尚未保存' }}</template>
    </el-table-column>
    <el-table-column label="执行耗时" width="115"
      ><template #default="{ row }">{{ duration(row.elapsedMs) }}</template></el-table-column
    >
    <el-table-column label="计量方式" width="112">
      <template #default="{ row }">{{ billing(row) }}</template>
    </el-table-column>
    <el-table-column label="处理建议" min-width="202" show-overflow-tooltip>
      <template #default="{ row }">{{ problem(row) }}</template>
    </el-table-column>
    <el-table-column label="任务 ID" prop="id" min-width="143" show-overflow-tooltip />
    <el-table-column label="操作" width="85" fixed="right"
      ><template #default="{ row }"
        ><el-button link type="primary" :aria-label="`查看任务详情 ${row.id}`" @click="open(row.id)">详情</el-button></template
      ></el-table-column
    >
  </el-table>
  <Pagination
    v-model:page="query.pageNo"
    v-model:limit="query.pageSize"
    :total="total"
    @pagination="refresh"
  />

  <el-dialog v-model="visible" title="生成任务" width="min(1140px, 94vw)" append-to-body
    :close-on-click-modal="!busy" :show-close="!busy" :close-on-press-escape="!busy">
    <div v-loading="detailLoading">
      <el-alert v-if="detailError" :title="detailError" type="error" :closable="false" />
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="任务">{{ detail.id }}</el-descriptions-item
          ><el-descriptions-item label="业务请求">{{
            detail.businessRequestId
          }}</el-descriptions-item>
          <el-descriptions-item label="执行号">第 {{ detail.attemptNo }} 次</el-descriptions-item
          ><el-descriptions-item label="模型调用开始">{{
            callStart(detail.providerCallStartedAt)
          }}</el-descriptions-item>
          <el-descriptions-item label="报告">{{ detail.reportId }}</el-descriptions-item
          ><el-descriptions-item label="会员">{{ detail.ownerId }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{
            states[detail.state] || detail.state
          }}</el-descriptions-item
          ><el-descriptions-item label="比赛编号">{{ detail.fixtureId?.replace(/^f500-/, '') }}</el-descriptions-item>
          <el-descriptions-item label="绑定版本">{{
            detail.reportVersion ?? '尚未保存'
          }}</el-descriptions-item
          ><el-descriptions-item label="报告当前版本">{{
            detail.currentReportVersion
          }}</el-descriptions-item>
          <el-descriptions-item label="开始时间">{{ fmt(detail.startedAt) }}</el-descriptions-item
          ><el-descriptions-item label="结束时间">{{
            fmt(detail.finishedAt)
          }}</el-descriptions-item>
          <el-descriptions-item label="执行耗时">{{
            duration(detail.elapsedMs)
          }}</el-descriptions-item
          ><el-descriptions-item label="恢复自">{{ detail.retryOf || '—' }}</el-descriptions-item>
          <el-descriptions-item label="模型">{{
            detail.model || '尚未准备请求'
          }}</el-descriptions-item
          >
          <el-descriptions-item v-if="detail.reusedFromTaskId" label="复用原响应">
            <el-button link type="primary" :disabled="busy"
              :aria-label="`查看原响应和用量 ${detail.reusedFromTaskId}`" @click="open(detail.reusedFromTaskId)">
              {{ detail.reusedFromTaskId }}
            </el-button>
          </el-descriptions-item>
          <el-descriptions-item v-else label="模型服务">
            {{ detail.provider || '未记录' }} / HTTP {{ detail.responseStatus || '—' }}
          </el-descriptions-item>
          <el-descriptions-item label="会员计量规则">{{
            detail.billingRuleVersion || '未记录'
          }}</el-descriptions-item
          ><el-descriptions-item label="计量方式">{{
            billing(detail)
          }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.sourceCheckId" label="来源检查">{{
            detail.sourceCheckId
          }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.question" label="原问题" :span="2">{{
            detail.question
          }}</el-descriptions-item>
        </el-descriptions>
        <el-alert
          v-if="detail.error || detail.state === 'PENDING_RECONCILE'"
          :title="detail.error || '模型调用结果尚未确认，本次保留额度占用，待核对后再处理。'"
          class="my-12px"
          :type="detail.state === 'PENDING_RECONCILE' ? 'warning' : 'error'"
          :closable="false"
        />
        <el-form
          v-if="currentPendingReconcile"
          v-hasPermi="['caiyi:ops:update']"
          label-position="top"
          class="mt-12px"
          @submit.prevent="resolveTask"
        >
          <el-alert
            title="仅核实本次未交付并释放会员占用；供应商费用独立待核，不自动重发。"
            type="info"
            :closable="false"
            class="mb-12px"
          />
          <el-form-item label="核实凭证（1 至 160 字）">
            <el-input
              v-model="resolveReference"
              :disabled="busy"
              maxlength="160"
              show-word-limit
              placeholder="填写供应商回执、查询记录或其他核实凭证"
              style="max-width: 520px"
            />
          </el-form-item>
          <el-form-item label="处置原因（1 至 400 字）">
            <el-input
              v-model="resolveReason"
              :disabled="busy"
              type="textarea"
              :rows="3"
              maxlength="400"
              show-word-limit
              placeholder="说明核实本次未交付的依据"
              style="max-width: 760px"
            />
          </el-form-item>
          <el-alert v-if="resolveError" :title="resolveError" type="error" :closable="false" class="mb-12px" />
          <el-form-item>
            <el-button :loading="resolving" :disabled="busy" type="warning" native-type="submit">
              核实未交付并释放占用
            </el-button>
          </el-form-item>
        </el-form>
        <el-form
          v-if="detail.canRetry && detail.state === 'FAILED'"
          v-hasPermi="['caiyi:ops:update']"
          inline
          class="mt-12px"
          @submit.prevent="retry"
        >
          <el-form-item label="恢复原因"
            ><el-input v-model="reason" :disabled="retrying" maxlength="1000" style="width: min(420px, 60vw)"
          /></el-form-item>
          <el-form-item
            ><el-button :loading="retrying" type="primary" native-type="submit"
              >恢复原请求</el-button
            ></el-form-item
          >
        </el-form>
        <el-collapse class="mt-12px">
          <el-collapse-item
            v-for="field in snapshots"
            :key="field.key"
            :title="field.label"
            :name="field.key"
          >
            <p v-if="field.key === 'modelResponse' && detail.reusedFromTaskId">
              本次未再次调用模型。点击上方执行编号可查看原始响应和用量。
            </p>
            <pre v-else class="task-json">{{ pretty(detail[field.key]) }}</pre>
          </el-collapse-item>
        </el-collapse>
        <el-divider content-position="left">同一业务请求的执行记录</el-divider>
        <el-table :data="detail.attempts">
          <el-table-column label="执行任务" min-width="230"
            ><template #default="{ row }"
              ><el-button link type="primary" :disabled="busy" :aria-label="`查看执行记录 ${row.id}`" @click="open(row.id)">{{
                row.id
              }}</el-button></template
            ></el-table-column
          >
          <el-table-column label="状态" width="100"
            ><template #default="{ row }">{{
              states[row.state] || row.state
            }}</template></el-table-column
          >
          <el-table-column label="执行号" width="86">
            <template #default="{ row }">第 {{ row.attemptNo }} 次</template>
          </el-table-column>
          <el-table-column label="模型调用开始（北京时间）" width="190">
            <template #default="{ row }">{{ callStart(row.providerCallStartedAt) }}</template>
          </el-table-column>
          <el-table-column
            label="恢复自"
            prop="retryOf"
            min-width="210"
            show-overflow-tooltip
          /><el-table-column label="原错误" prop="error" min-width="220" />
          <el-table-column label="创建时间" width="185"
            ><template #default="{ row }">{{ fmt(row.createdAt) }}</template></el-table-column
          >
        </el-table>
      </template>
    </div>
  </el-dialog>
</template>
<style scoped>
.request-outcomes {
  margin: 0 0 16px;
  padding: 14px 16px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}
.request-outcomes p {
  margin: 0;
  line-height: 1.6;
}
.request-outcomes dl {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 145px), 1fr));
  gap: 12px;
  margin: 12px 0;
}
.request-outcomes dt,
.outcome-note {
  font-size: 13px;
  color: var(--el-text-color-regular);
}
.request-outcomes dd {
  margin: 4px 0 0;
  font-size: 22px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.task-json {
  max-height: 460px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0;
}
</style>
