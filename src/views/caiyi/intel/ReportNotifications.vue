<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { useAppStore } from '@/store/modules/app'
import { checkPermi } from '@/utils/permission'
const appStore = useAppStore()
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
const runStateTagType = (status?: number): 'primary' | 'success' | 'danger' | 'info' => {
  if (status === 1) return 'success'
  if (status === 2) return 'danger'
  if (status === 0) return 'primary'
  return 'info'
}
const jobStateTagType = (status?: number): 'success' | 'warning' | 'info' => {
  if (status === 1) return 'success'
  if (status === 2) return 'warning'
  return 'info'
}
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
  <div v-loading="loading" class="report-notifications">
    <div class="toolbar">
      <h4 class="section-heading">定时检查任务</h4>
      <el-button :loading="loading" @click="refresh">刷新</el-button>
    </div>

    <el-alert v-if="error" :title="error" type="error" :closable="false" class="mb-12px" />

    <el-table :data="jobs.jobs" size="small" border stripe empty-text="未登记报告资料更新任务">
      <el-table-column label="任务ID" prop="id" width="100" align="center" />
      <el-table-column label="任务" prop="name" min-width="200" />
      <el-table-column label="状态" width="100" align="center">
        <template #default="{ row }">
          <el-tag size="small" :type="jobStateTagType(row.status)">
            {{ jobStates[row.status] || row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="运行计划" prop="cron" min-width="180">
        <template #default="{ row }">
          <span class="mono">{{ row.cron }}</span>
        </template>
      </el-table-column>
    </el-table>

    <h4 class="section-heading mt-18px">实际运行</h4>
    <el-form :inline="true" class="filter-bar" @submit.prevent="searchRuns">
      <el-form-item label="状态">
        <el-select v-model="runQuery.state" clearable placeholder="全部状态" class="select-state">
          <el-option
            v-for="(label, state) in states"
            :key="state"
            :label="label"
            :value="Number(state)"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" native-type="submit" :loading="loading">查询</el-button>
      </el-form-item>
    </el-form>

    <el-table
      :data="runs"
      size="small"
      border
      stripe
      :empty-text="
        loading
          ? '正在读取检查运行记录…'
          : runQuery.state != null
            ? '没有符合当前状态的检查运行记录'
            : '暂无检查运行记录'
      "
    >
      <el-table-column label="运行ID" prop="id" width="110" align="center" />
      <el-table-column label="任务ID" prop="jobId" width="100" align="center" />
      <el-table-column label="状态" width="96" align="center">
        <template #default="{ row }">
          <el-tag size="small" :type="runStateTagType(row.status)">
            {{ states[row.status] || row.status }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="实际耗时" width="128" align="right">
        <template #default="{ row }">{{
          row.elapsedMs == null ? '未记录' : `${row.elapsedMs} 毫秒`
        }}</template>
      </el-table-column>
      <el-table-column label="开始时间" width="184">
        <template #default="{ row }">{{ fmt(row.startedAt) }}</template>
      </el-table-column>
      <el-table-column label="结果/原错误" prop="result" min-width="200" show-overflow-tooltip />
      <!-- @vue-generic {IntelApi.ReportCheckRun} -->
      <el-table-column
        label="操作"
        width="84"
        :fixed="appStore.getMobile ? false : 'right'"
        align="center"
      >
        <template #default="{ row }">
          <el-button link type="primary" @click="openRun(row)">详情</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="pager-row">
      <Pagination
        v-model:page="runQuery.pageNo"
        v-model:limit="runQuery.pageSize"
        :total="runTotal"
        @pagination="refresh"
      />
    </div>

    <el-collapse class="mt-14px sub-collapse">
      <el-collapse-item :title="`报告订阅与当前检查错误（${jobs.subscriptions.length}）`">
        <el-table :data="jobs.subscriptions" size="small" border stripe empty-text="暂无报告订阅记录">
          <el-table-column label="报告" prop="reportId" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">
              <span class="mono">{{ row.reportId }}</span>
            </template>
          </el-table-column>
          <el-table-column label="会员" prop="ownerId" width="145" />
          <el-table-column label="订阅" width="96" align="center">
            <template #default="{ row }">
              <el-tag size="small" :type="row.enabled ? 'success' : 'info'">
                {{ row.enabled ? '已订阅' : '已取消' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="最近检查" width="184">
            <template #default="{ row }">{{ fmt(row.checkedAt) }}</template>
          </el-table-column>
          <el-table-column label="原错误" prop="error" min-width="200" show-overflow-tooltip />
        </el-table>
      </el-collapse-item>
    </el-collapse>

    <h4 class="section-heading mt-18px">站内通知</h4>
    <el-form :inline="true" class="filter-bar" @submit.prevent="searchNotices">
      <el-form-item label="会员">
        <el-input v-model="noticeQuery.ownerId" clearable placeholder="输入会员 ID" class="filter-input" />
      </el-form-item>
      <el-form-item label="报告">
        <el-input v-model="noticeQuery.reportId" clearable placeholder="输入报告 ID" class="filter-input" />
      </el-form-item>
      <el-form-item label="事件">
        <el-select v-model="noticeQuery.eventKind" class="select-event">
          <el-option label="全部事件" value="" />
          <el-option
            v-for="option in noticeEvents"
            :key="option.value"
            :label="option.label"
            :value="option.value"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" native-type="submit" :loading="loading">查询</el-button>
      </el-form-item>
    </el-form>

    <el-table
      :data="notices"
      size="small"
      border
      stripe
      :empty-text="
        loading
          ? '正在读取通知记录…'
          : noticeQuery.ownerId.trim() || noticeQuery.reportId.trim() || noticeQuery.eventKind
            ? '没有符合当前筛选条件的通知记录'
            : '暂无通知记录'
      "
    >
      <el-table-column label="通知ID" prop="id" min-width="200" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="mono">{{ row.id }}</span>
        </template>
      </el-table-column>
      <el-table-column label="会员" prop="ownerId" width="145" />
      <el-table-column label="报告版本" prop="reportVersion" width="96" align="center" />
      <!-- @vue-generic {IntelApi.ReportNotice} -->
      <el-table-column label="事件" width="136">
        <template #default="{ row }">{{ eventLabel(row) }}</template>
      </el-table-column>
      <el-table-column label="变化项" width="96" align="right">
        <template #default="{ row }">{{ row.changes ?? '—' }}</template>
      </el-table-column>
      <el-table-column label="状态" width="120" align="center">
        <template #default="{ row }">
          <el-tag size="small" :type="row.readAt ? 'info' : 'primary'">
            {{ row.readAt ? '已读' : '已入收件箱' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="入箱时间" width="184">
        <template #default="{ row }">{{ fmt(row.createdAt) }}</template>
      </el-table-column>
      <!-- @vue-generic {IntelApi.ReportNotice} -->
      <el-table-column
        label="操作"
        width="84"
        :fixed="appStore.getMobile ? false : 'right'"
        align="center"
      >
        <template #default="{ row }">
          <el-button link type="primary" @click="openNotice(row)">详情</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="pager-row">
      <Pagination
        v-model:page="noticeQuery.pageNo"
        v-model:limit="noticeQuery.pageSize"
        :total="noticeTotal"
        @pagination="refresh"
      />
    </div>
  </div>

  <el-dialog v-model="runVisible" title="报告资料检查运行" width="min(880px, 92vw)" append-to-body>
    <pre class="notice-json">{{ pretty(selectedRun) }}</pre>
    <el-alert v-if="retryError" :title="retryError" type="error" :closable="false" class="mt-12px" />
    <div v-if="canRetry && selectedRun?.status === 2" class="retry-box">
      <el-input
        v-model="reason"
        type="textarea"
        :rows="3"
        placeholder="填写重跑原因（必填）"
        :disabled="retrying || !!accepted"
      />
      <el-button
        class="mt-10px"
        type="primary"
        :loading="retrying"
        :disabled="!!accepted"
        @click="retry"
      >
        重跑个人订阅检查
      </el-button>
    </div>
    <el-alert v-if="accepted" class="mt-12px" :title="accepted" type="info" :closable="false" />
  </el-dialog>

  <el-dialog v-model="noticeVisible" title="站内通知详情" width="min(960px, 92vw)" append-to-body>
    <el-alert v-if="detailError" :title="detailError" type="error" :closable="false" class="mb-12px" />
    <pre class="notice-json">{{ pretty(notice) }}</pre>
  </el-dialog>
</template>

<style scoped>
.report-notifications {
  color: var(--caiyi-ink-secondary);
  font-variant-numeric: tabular-nums;
}

.toolbar {
  display: flex;
  margin-bottom: 10px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.section-heading {
  display: flex;
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--caiyi-ink);
  align-items: center;
  gap: 8px;
}

.toolbar .section-heading {
  margin-bottom: 0;
}

.section-heading::before {
  display: inline-block;
  width: 3px;
  height: 14px;
  background: var(--el-color-primary);
  border-radius: 999px;
  content: '';
  flex-shrink: 0;
}

.filter-bar {
  display: flex;
  padding: 12px 16px;
  margin-bottom: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
}

.filter-bar :deep(.el-form-item) {
  margin-right: 0;
  margin-bottom: 0;
}

.filter-bar :deep(.el-form-item__label) {
  font-weight: 500;
  color: var(--caiyi-ink-secondary);
}

.select-state {
  width: 140px;
}

.select-event {
  width: 180px;
}

.filter-input {
  width: 200px;
}

.report-notifications :deep(.el-table) {
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  font-variant-numeric: tabular-nums;
}

.report-notifications :deep(.el-table th.el-table__cell) {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-surface-muted);
}

.pager-row {
  display: flex;
  margin-top: 12px;
  justify-content: flex-end;
}

.sub-collapse {
  overflow: hidden;
  border-radius: 10px;
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
}

.notice-json {
  max-height: 560px;
  padding: 12px 16px;
  margin: 0;
  overflow: auto;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  white-space: pre-wrap;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  overflow-wrap: anywhere;
}

.retry-box {
  padding: 14px 16px;
  margin-top: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.mt-10px {
  margin-top: 10px;
}

.mt-12px {
  margin-top: 12px;
}

.mt-14px {
  margin-top: 14px;
}

.mt-18px {
  margin-top: 18px;
}

.mb-12px {
  margin-bottom: 12px;
}

@media (width <= 768px) {
  .filter-bar {
    padding: 10px 12px;
    flex-direction: column;
    align-items: stretch;
    gap: 8px;
  }

  .filter-bar :deep(.el-form-item) {
    display: flex;
    width: 100%;
    flex-direction: column;
    align-items: stretch;
  }

  .filter-bar :deep(.el-form-item__label) {
    padding-bottom: 4px;
    line-height: 1.4;
    justify-content: flex-start;
  }

  .select-state,
  .select-event,
  .filter-input {
    width: 100%;
  }
}
</style>
