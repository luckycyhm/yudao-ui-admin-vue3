<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
const message = useMessage()
const states: Record<string, string> = {
  QUEUED: '等待处理',
  RUNNING: '处理中',
  COMPLETED: '完成',
  FAILED: '失败'
}
const query = reactive({ pageNo: 1, pageSize: 20, state: '', kind: '', reportId: '' })
const rows = ref<IntelApi.ModelTask[]>([])
const total = ref(0)
const loading = ref(false)
const pageError = ref('')
const visible = ref(false)
const detailLoading = ref(false)
const detailError = ref('')
const detail = ref<IntelApi.ModelTaskDetail>()
const reason = ref('')
const retrying = ref(false)
const snapshots = [
  { key: 'input', label: '原业务输入与证据' },
  { key: 'request', label: '原模型请求体' },
  { key: 'modelResponse', label: '原模型响应' },
  { key: 'result', label: '已保存结果' }
] as const
const pretty = (value: unknown) =>
  value == null ? '尚无已保存记录' : JSON.stringify(value, null, 2)
const fmt = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '未记录'
const duration = (ms: number | null) => (ms == null ? '未记录' : `${(ms / 1000).toFixed(3)} 秒`)
const refresh = async () => {
  loading.value = true
  pageError.value = ''
  try {
    const page = await IntelApi.getModelTaskPage(query)
    rows.value = page.list
    total.value = page.total
  } catch (error: any) {
    pageError.value = error?.message || '读取生成任务失败'
  } finally {
    loading.value = false
  }
}
const search = async () => {
  query.pageNo = 1
  await refresh()
}
const open = async (id: string) => {
  visible.value = true
  detailLoading.value = true
  detailError.value = ''
  detail.value = undefined
  reason.value = ''
  try {
    detail.value = await IntelApi.getModelTask(id)
  } catch (error: any) {
    detailError.value = error?.message || '读取任务详情失败'
  } finally {
    detailLoading.value = false
  }
}
const retry = async () => {
  if (!detail.value || !reason.value.trim()) {
    message.error('请填写恢复原因')
    return
  }
  retrying.value = true
  try {
    const result = await IntelApi.retryModelTask({
      taskId: detail.value.id,
      reason: reason.value.trim()
    })
    await refresh()
    await open(result.task.id)
    if (detail.value) message.success('已提交恢复，已读取当前执行记录')
    else message.warning('已提交恢复，详情读取失败，请刷新')
  } catch (error: any) {
    detailError.value = error?.message || '恢复失败'
  } finally {
    retrying.value = false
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
    <el-form-item label="报告"><el-input v-model="query.reportId" clearable /></el-form-item>
    <el-form-item><el-button type="primary" native-type="submit">查询</el-button></el-form-item>
  </el-form>
  <el-alert v-if="pageError" :title="pageError" type="error" :closable="false" />
  <el-table :data="rows" v-loading="loading">
    <el-table-column label="任务" prop="id" min-width="220" show-overflow-tooltip />
    <el-table-column label="比赛" prop="fixtureId" min-width="155" />
    <el-table-column label="类型" width="100"
      ><template #default="{ row }">{{
        row.kind === 'ASK' ? '追问' : '生成报告'
      }}</template></el-table-column
    >
    <el-table-column label="状态" width="100"
      ><template #default="{ row }">{{ states[row.state] || row.state }}</template></el-table-column
    >
    <el-table-column label="报告版本" prop="reportVersion" width="100" />
    <el-table-column label="执行耗时" width="115"
      ><template #default="{ row }">{{ duration(row.elapsedMs) }}</template></el-table-column
    >
    <el-table-column label="供应商计量" prop="billingSource" width="120" />
    <el-table-column label="错误" prop="error" min-width="190" show-overflow-tooltip />
    <el-table-column label="操作" width="85" fixed="right"
      ><template #default="{ row }"
        ><el-button link type="primary" @click="open(row.id)">详情</el-button></template
      ></el-table-column
    >
  </el-table>
  <Pagination
    v-model:page="query.pageNo"
    v-model:limit="query.pageSize"
    :total="total"
    @pagination="refresh"
  />

  <el-dialog v-model="visible" title="生成任务" width="90%" append-to-body>
    <div v-loading="detailLoading">
      <el-alert v-if="detailError" :title="detailError" type="error" :closable="false" />
      <template v-if="detail">
        <el-descriptions :column="2" border>
          <el-descriptions-item label="任务">{{ detail.id }}</el-descriptions-item
          ><el-descriptions-item label="业务请求">{{
            detail.businessRequestId
          }}</el-descriptions-item>
          <el-descriptions-item label="报告">{{ detail.reportId }}</el-descriptions-item
          ><el-descriptions-item label="会员">{{ detail.ownerId }}</el-descriptions-item>
          <el-descriptions-item label="状态">{{
            states[detail.state] || detail.state
          }}</el-descriptions-item
          ><el-descriptions-item label="比赛">{{ detail.fixtureId }}</el-descriptions-item>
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
          ><el-descriptions-item label="模型服务"
            >{{ detail.provider || '未记录' }} / HTTP
            {{ detail.responseStatus || '—' }}</el-descriptions-item
          >
          <el-descriptions-item label="会员计量规则">{{
            detail.billingRuleVersion || '未记录'
          }}</el-descriptions-item
          ><el-descriptions-item label="供应商计量">{{
            detail.billingSource || '未返回'
          }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.sourceCheckId" label="来源检查">{{
            detail.sourceCheckId
          }}</el-descriptions-item>
          <el-descriptions-item v-if="detail.question" label="原问题" :span="2">{{
            detail.question
          }}</el-descriptions-item>
        </el-descriptions>
        <el-alert
          v-if="detail.error"
          :title="detail.error"
          class="my-12px"
          type="error"
          :closable="false"
        />
        <el-form
          v-if="detail.canRetry"
          v-hasPermi="['caiyi:ops:update']"
          inline
          class="mt-12px"
          @submit.prevent="retry"
        >
          <el-form-item label="恢复原因"
            ><el-input v-model="reason" maxlength="1000" style="width: 420px"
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
            <pre class="task-json">{{ pretty(detail[field.key]) }}</pre>
          </el-collapse-item>
        </el-collapse>
        <el-divider content-position="left">同一业务请求的执行记录</el-divider>
        <el-table :data="detail.attempts">
          <el-table-column label="执行任务" min-width="230"
            ><template #default="{ row }"
              ><el-button link type="primary" @click="open(row.id)">{{
                row.id
              }}</el-button></template
            ></el-table-column
          >
          <el-table-column label="状态" width="100"
            ><template #default="{ row }">{{
              states[row.state] || row.state
            }}</template></el-table-column
          >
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
.task-json {
  max-height: 460px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  margin: 0;
}
</style>
