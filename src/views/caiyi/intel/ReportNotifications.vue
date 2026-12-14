<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { checkPermi } from '@/utils/permission'
const message = useMessage()
const jobs = ref<IntelApi.ReportCheckJobs>({ jobs: [], subscriptions: [] })
const runs = ref<IntelApi.ReportCheckRun[]>([])
const notices = ref<IntelApi.ReportNotice[]>([])
const runTotal = ref(0)
const noticeTotal = ref(0)
const runQuery = reactive({ pageNo: 1, pageSize: 20, state: undefined as number | undefined })
const noticeQuery = reactive({ pageNo: 1, pageSize: 20, ownerId: '', reportId: '', eventKind: '' as '' | IntelApi.ReportNotice['eventKind'] })
const loading = ref(false)
const error = ref('')
const selectedRun = ref<IntelApi.ReportCheckRun>()
const runVisible = ref(false)
const reason = ref('')
const retrying = ref(false)
const retryError = ref('')
const accepted = ref('')
const notice = ref<IntelApi.ReportNotice>()
const noticeVisible = ref(false)
const detailError = ref('')
const noticeNames: Record<IntelApi.ReportNotice['eventKind'], string> = {
  REPORT_VERSION: '新版报告已生成',
  EVIDENCE_CHANGE: '资料变化',
  FACT_CORRECTION: '事实更正',
  REPORT_WITHDRAWN: '平台报告停发'
}
const noticeEvents = (Object.entries(noticeNames) as [IntelApi.ReportNotice['eventKind'], string][]).map(
  ([value, label]) => ({ value, label })
)
const eventLabel = (row: IntelApi.ReportNotice) => noticeNames[row.eventKind]
const canRetry = checkPermi(['caiyi:ops:update'])
const states: Record<number, string> = { 0: '运行中', 1: '成功', 2: '失败' }
const jobStates: Record<number, string> = { 0: '初始化', 1: '启用', 2: '暂停' }
const fmt = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '未记录'
const pretty = (value: unknown) => (value == null ? '未记录' : JSON.stringify(value, null, 2))
const loadRuns = async () => {
  const result = await IntelApi.getReportCheckRuns(runQuery)
  runs.value = result.list
  runTotal.value = result.total
}
const loadNotices = async () => {
  const result = await IntelApi.getReportNotices({ ...noticeQuery, eventKind: noticeQuery.eventKind || undefined })
  notices.value = result.list
  noticeTotal.value = result.total
}
const refresh = async () => {
  loading.value = true
  error.value = ''
  const result = await Promise.allSettled([
    IntelApi.getReportCheckJobs().then((value) => {
      jobs.value = value
    }),
    loadRuns(),
    loadNotices()
  ])
  error.value = result
    .filter((x): x is PromiseRejectedResult => x.status === 'rejected')
    .map((x) => x.reason?.message || '读取失败')
    .join('；')
  loading.value = false
}
const searchRuns = async () => {
  runQuery.pageNo = 1
  await refresh()
}
const searchNotices = async () => {
  noticeQuery.pageNo = 1
  await refresh()
}
const openRun = (row: IntelApi.ReportCheckRun) => {
  selectedRun.value = row
  reason.value = ''
  accepted.value = ''
  retryError.value = ''
  runVisible.value = true
}
const retry = async () => {
  if (!selectedRun.value || !reason.value.trim()) {
    message.warning('请填写重跑原因')
    return
  }
  retrying.value = true
  retryError.value = ''
  try {
    const result = await IntelApi.retryReportCheck({
      logId: selectedRun.value.id,
      reason: reason.value.trim()
    })
    accepted.value = `任务 ${result.jobId} 已于 ${fmt(result.requestedAt)} 提交；原失败运行 ${result.sourceLogId} 保留。请刷新运行记录查看结果。`
    await refresh()
  } catch (cause: any) {
    retryError.value = cause?.message || '提交重跑失败'
  } finally {
    retrying.value = false
  }
}
const openNotice = async (row: IntelApi.ReportNotice) => {
  noticeVisible.value = true
  notice.value = undefined
  detailError.value = ''
  try {
    notice.value = await IntelApi.getReportNotice(row.id)
  } catch (cause: any) {
    detailError.value = cause?.message || '读取通知原件失败'
  }
}
onMounted(refresh)
</script>
<template>
  <div v-loading="loading">
    <el-button class="mb-12px" @click="refresh">刷新</el-button>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-table :data="jobs.jobs" empty-text="未登记报告资料更新任务">
      <el-table-column label="任务ID" prop="id" width="100" /><el-table-column
        label="任务"
        prop="name"
      />
      <el-table-column label="状态" width="100"
        ><template #default="{ row }">{{
          jobStates[row.status] || row.status
        }}</template></el-table-column
      ><el-table-column label="运行计划" prop="cron" />
    </el-table>
    <el-divider content-position="left">实际运行</el-divider>
    <el-form :inline="true"
      ><el-form-item label="状态"
        ><el-select v-model="runQuery.state" clearable style="width: 140px"
          ><el-option
            v-for="(label, state) in states"
            :key="state"
            :label="label"
            :value="Number(state)" /></el-select></el-form-item
      ><el-form-item><el-button @click="searchRuns">查询</el-button></el-form-item></el-form
    >
    <el-table :data="runs"
      ><el-table-column label="运行ID" prop="id" width="110" /><el-table-column
        label="任务ID"
        prop="jobId"
        width="100"
      /><el-table-column label="状态" width="100"
        ><template #default="{ row }">{{
          states[row.status] || row.status
        }}</template></el-table-column
      ><el-table-column label="实际耗时" width="130"
        ><template #default="{ row }">{{
          row.elapsedMs == null ? '未记录' : `${row.elapsedMs} 毫秒`
        }}</template></el-table-column
      ><el-table-column label="开始时间" width="190"
        ><template #default="{ row }">{{ fmt(row.startedAt) }}</template></el-table-column
      ><el-table-column label="结果/原错误" prop="result" show-overflow-tooltip /><el-table-column
        label="操作"
        width="90"
        ><template #default="{ row }"
          ><el-button link type="primary" @click="openRun(row)">详情</el-button></template
        ></el-table-column
      ></el-table
    >
    <Pagination
      v-model:page="runQuery.pageNo"
      v-model:limit="runQuery.pageSize"
      :total="runTotal"
      @pagination="refresh"
    />
    <el-collapse
      ><el-collapse-item title="报告订阅与当前检查错误"
        ><el-table :data="jobs.subscriptions"
          ><el-table-column label="报告" prop="reportId" /><el-table-column
            label="会员"
            prop="ownerId"
            width="150" /><el-table-column label="订阅" width="100"
            ><template #default="{ row }">{{
              row.enabled ? '已订阅' : '已取消'
            }}</template></el-table-column
          ><el-table-column label="最近检查" width="190"
            ><template #default="{ row }">{{ fmt(row.checkedAt) }}</template></el-table-column
          ><el-table-column
            label="原错误"
            prop="error"
            show-overflow-tooltip /></el-table></el-collapse-item
    ></el-collapse>
    <el-divider content-position="left">站内通知</el-divider>
    <el-form :inline="true" @submit.prevent="searchNotices"
      ><el-form-item label="会员"><el-input v-model="noticeQuery.ownerId" clearable /></el-form-item
      ><el-form-item label="报告"
        ><el-input v-model="noticeQuery.reportId" clearable /></el-form-item
      ><el-form-item label="事件"
        ><el-select v-model="noticeQuery.eventKind" style="width: 180px"
          ><el-option label="全部事件" value="" /><el-option
            v-for="option in noticeEvents"
            :key="option.value"
            :label="option.label"
            :value="option.value" /></el-select></el-form-item
      ><el-form-item><el-button native-type="submit">查询</el-button></el-form-item></el-form
    >
    <el-table :data="notices"
      ><el-table-column
        label="通知ID"
        prop="id"
        min-width="200"
        show-overflow-tooltip
      /><el-table-column label="会员" prop="ownerId" width="150" /><el-table-column
        label="报告版本"
        prop="reportVersion"
        width="100"
      /><el-table-column label="事件" width="130"><template #default="{ row }">{{ eventLabel(row) }}</template></el-table-column>
      <el-table-column label="变化项" width="100">
        <template #default="{ row }">{{ row.changes ?? '—' }}</template>
      </el-table-column><el-table-column
        label="状态"
        width="140"
        ><template #default="{ row }">{{
          row.readAt ? '已读' : '已入收件箱'
        }}</template></el-table-column
      ><el-table-column label="入箱时间" width="190"
        ><template #default="{ row }">{{ fmt(row.createdAt) }}</template></el-table-column
      ><el-table-column label="操作" width="90"
        ><template #default="{ row }"
          ><el-button link type="primary" @click="openNotice(row)">详情</el-button></template
        ></el-table-column
      ></el-table
    >
    <Pagination
      v-model:page="noticeQuery.pageNo"
      v-model:limit="noticeQuery.pageSize"
      :total="noticeTotal"
      @pagination="refresh"
    />
  </div>
  <el-dialog v-model="runVisible" title="报告资料检查运行" width="75%" append-to-body>
    <pre class="notice-json">{{ pretty(selectedRun) }}</pre>
    <el-alert v-if="retryError" :title="retryError" type="error" :closable="false" />
    <div v-if="canRetry && selectedRun?.status === 2"
      ><el-input v-model="reason" type="textarea" placeholder="重跑原因" /><el-button
        class="mt-12px"
        type="primary"
        :loading="retrying"
        :disabled="!!accepted"
        @click="retry"
        >按原任务输入重跑</el-button
      ></div
    >
    <el-alert v-if="accepted" class="mt-12px" :title="accepted" type="info" :closable="false" />
  </el-dialog>
  <el-dialog v-model="noticeVisible" title="站内通知详情" width="85%" append-to-body
    ><el-alert v-if="detailError" :title="detailError" type="error" :closable="false" /><pre
      class="notice-json"
      >{{ pretty(notice) }}</pre
    >
  </el-dialog>
</template>
<style scoped>
.notice-json {
  max-height: 600px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
