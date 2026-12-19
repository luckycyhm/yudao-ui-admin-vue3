<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { useAppStore } from '@/store/modules/app'
import { usePageResults } from '../usePageResults'
import { beijingTime } from '../beijingTime'

const appStore = useAppStore()
const message = useMessage()
const pageNo = shallowRef(1)
const pageSize = shallowRef(20)
const detail = shallowRef<IntelApi.ManagedReportDetail>()
const reportId = shallowRef('')
const version = shallowRef(1)
const versions = shallowRef<number[]>([])
const visible = shallowRef(false)
const saving = shallowRef(false)
const detailLoading = shallowRef(false)
const detailError = shallowRef('')
const receipt = shallowRef('')
const savedCorrection = shallowRef<IntelApi.ReportCorrection>()
const validated = shallowRef(false)
const paths = ref<string[]>([]),
  explanation = ref('')
const questionId = shallowRef('')
const filters = reactive({ id: '', fixtureId: '' })
const selectedQuestion = computed(() => detail.value?.questions.find(item => item.businessRequestId === questionId.value))
const shownCorrections = computed(() => selectedQuestion.value?.corrections ?? detail.value?.corrections ?? [])
const resetSelection = () => {
  paths.value = []
  explanation.value = ''
  validated.value = false
}
const currentDetail = computed(() =>
  !!detail.value && detail.value.id === reportId.value && detail.value.version === version.value &&
  !detailLoading.value && !detailError.value
)
const sections: Record<string, string> = {
  summary: '摘要',
  facts: '事实',
  impacts: '可能影响',
  views: '观点',
  gaps: '资料缺口'
}
const claims = computed(() =>
  selectedQuestion.value
    ? [{ path: 'answer', label: '问答原文', text: selectedQuestion.value.answer }]
    : detail.value
    ? Object.entries(sections).flatMap(([section, label]) => {
        const items = detail.value!.payload[section]
        if (section === 'summary')
          return typeof items === 'string' && items.trim()
            ? [{ path: 'summary', label, text: items }]
            : []
        return Array.isArray(items)
          ? items
              .map((item, index) => ({
                path: section + '/' + index,
                label,
                text: typeof item === 'string' ? item : String(item.text || '')
              }))
              .filter((item) => item.text)
          : []
      })
    : []
)
const { rows, total, loading, load, readError, previousResults } = usePageResults(
  () => ({
    pageNo: pageNo.value,
    pageSize: pageSize.value,
    id: filters.id.trim() || undefined,
    fixtureId: filters.fixtureId.trim() || undefined
  }),
  IntelApi.getReports,
  q => `报告 ${q.id || '全部'}，比赛 ${q.fixtureId || '全部'}`
)
const search = () => {
  pageNo.value = 1
  return load()
}
const hasSearchFilter = computed(() => Boolean(filters.id.trim() || filters.fixtureId.trim()))
const resetSearch = () => {
  filters.id = ''
  filters.fixtureId = ''
  return search()
}
const closeReport = (done: () => void) => {
  if (!saving.value) done()
}
let detailRequest = 0
const readVersion = async () => {
  const request = ++detailRequest
  const id = reportId.value
  const requestedVersion = version.value
  const current = () =>
    request === detailRequest && id === reportId.value && requestedVersion === version.value
  detailLoading.value = true
  detailError.value = ''
  detail.value = undefined
  resetSelection()
  try {
    const result = await IntelApi.getReport(id, requestedVersion)
    if (!current()) return
    if (result.id !== id || result.version !== requestedVersion) throw new Error('报告版本不符')
    const saved = savedCorrection.value
    if (saved) {
      const corrections = saved.questionId
        ? result.questions.find(item => item.businessRequestId === saved.questionId)?.corrections
        : result.corrections
      if (!corrections?.some(item => item.id === saved.id)) throw new Error('更正记录尚未读回')
    }
    versions.value = result.versions
    detail.value = result
    if (!selectedQuestion.value) questionId.value = ''
  } catch {
    if (current()) {
      detailError.value = receipt.value
        ? '更正已经保存，刷新原文失败。请重新读取，无需再次提交。'
        : `报告 ${id} 第 ${requestedVersion} 版读取失败，请重新读取或切换版本。`
    }
  } finally {
    if (current()) detailLoading.value = false
  }
}
const selectVersion = (value: number) => {
  if (saving.value) return
  version.value = value
  questionId.value = ''
  receipt.value = ''
  savedCorrection.value = undefined
  return readVersion()
}
const open = (row: IntelApi.ManagedReport) => {
  if (saving.value) return
  reportId.value = row.id
  versions.value = [row.version]
  visible.value = true
  return selectVersion(row.version)
}
const save = async () => {
  if (!currentDetail.value || !detail.value || saving.value) return
  validated.value = true
  if (!paths.value.length || !explanation.value.trim()) return
  if (questionId.value && !selectedQuestion.value) return
  const command = {
    reportId: detail.value.id,
    version: detail.value.version,
    paths: [...paths.value],
    explanation: explanation.value,
    questionId: questionId.value || undefined
  }
  saving.value = true
  try {
    const saved = await IntelApi.correctReport(command)
    if (saved.reportId !== command.reportId || saved.reportVersion !== command.version ||
        (saved.questionId ?? undefined) !== command.questionId) {
      detail.value = undefined
      receipt.value = ''
      savedCorrection.value = undefined
      detailError.value = '回执与所选报告不一致，请先重新读取并核对更正记录。'
      return
    }
    savedCorrection.value = saved
    receipt.value = `报告 ${command.reportId} 第 ${command.version} 版的更正记录 ${saved.id} 已保存，原稿保持不变。`
    message.success(receipt.value)
    await readVersion()
  } finally {
    saving.value = false
  }
}
onMounted(load)
</script>

<template>
  <section class="report-mgmt" aria-label="报告原文与更正管理">
    <el-form inline class="filter-bar" @submit.prevent="search">
      <el-form-item label="报告 ID">
        <el-input v-model="filters.id" clearable placeholder="输入完整报告 ID" class="filter-input" />
      </el-form-item>
      <el-form-item label="比赛 ID">
        <el-input v-model="filters.fixtureId" clearable placeholder="输入比赛 ID" class="filter-input" />
      </el-form-item>
      <el-form-item>
        <el-button type="primary" native-type="submit" :loading="loading">查询报告</el-button>
      </el-form-item>
    </el-form>

    <el-alert v-if="readError" type="error" :closable="false" :title="readError" class="mb-12px">
      <el-button type="primary" link @click="load">重新读取</el-button>
    </el-alert>
    <el-alert v-else-if="previousResults" type="warning" :closable="false" :title="previousResults" class="mb-12px">
      <el-button type="primary" link @click="search">按当前条件查询</el-button>
    </el-alert>

    <el-table v-if="!readError" v-loading="loading" :data="rows" size="small" border stripe>
      <el-table-column label="报告" prop="id" min-width="260" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="mono">{{ row.id }}</span>
        </template>
      </el-table-column>
      <el-table-column label="标题" prop="title" min-width="250" />
      <el-table-column label="会员" prop="ownerId" width="145" />
      <el-table-column label="比赛" prop="fixtureId" width="155" />
      <el-table-column label="当前版本" prop="version" width="94" align="center">
        <template #default="{ row }">
          <el-tag size="small" type="info">第 {{ row.version }} 版</el-tag>
        </template>
      </el-table-column>
      <!-- @vue-generic {IntelApi.ManagedReport} -->
      <el-table-column
        label="操作"
        width="124"
        :fixed="appStore.getMobile ? false : 'right'"
        align="center"
      >
        <template #default="{ row }">
          <el-button type="primary" link :disabled="!row.version" @click="open(row)">
            原文与更正
          </el-button>
        </template>
      </el-table-column>
      <template #empty>
        <div class="table-empty">
          <span>{{
            loading
              ? '正在读取报告…'
              : hasSearchFilter
                ? '没有符合当前筛选条件的报告'
                : '暂无报告记录'
          }}</span>
          <el-button v-if="hasSearchFilter && !loading" link type="primary" @click="resetSearch">
            重置筛选
          </el-button>
        </div>
      </template>
    </el-table>

    <div v-if="total" class="pager-row">
      <Pagination
        v-model:page="pageNo"
        v-model:limit="pageSize"
        :total="total"
        @pagination="load"
      />
    </div>
  </section>

  <Dialog v-model="visible" title="固定报告原文与更正" width="900" :before-close="closeReport">
    <div class="dialog-body">
      <div class="version-bar">
        <div class="version-meta">
          <span class="break-all">报告 <code class="mono">{{ reportId }}</code> · 第 {{ version }} 版</span>
          <span v-if="currentDetail && detail" class="sub-meta">
            比赛 <code>{{ detail.fixtureId }}</code> · 会员 {{ detail.ownerId }}
          </span>
        </div>
        <div class="version-controls">
          <el-select
            :model-value="version"
            aria-label="报告版本"
            :disabled="saving"
            class="version-picker"
            @change="selectVersion"
          >
            <el-option v-for="item in versions" :key="item" :label="'第 ' + item + ' 版'" :value="item" />
          </el-select>
          <el-select
            v-if="currentDetail && detail"
            v-model="questionId"
            aria-label="更正对象"
            :disabled="saving"
            class="target-picker"
            @change="resetSelection"
          >
            <el-option label="报告正文" value="" />
            <el-option
              v-for="item in detail.questions"
              :key="item.businessRequestId"
              :label="'追问：' + item.question"
              :value="item.businessRequestId"
            />
          </el-select>
        </div>
      </div>

      <el-alert v-if="receipt" type="success" class="mt-10px" :closable="false" :title="receipt" />
      <p v-if="detailLoading" role="status" class="loading-status">正在读取第 {{ version }} 版…</p>
      <el-alert v-if="detailError" class="mt-10px" type="error" :closable="false" :title="detailError">
        <el-button link type="primary" @click="readVersion">重新读取</el-button>
      </el-alert>

      <section v-if="currentDetail && detail" class="report-body">
        <div v-if="selectedQuestion" class="question-callout">
          <strong>追问：</strong>{{ selectedQuestion.question }}
        </div>
        <div v-if="detail.payload.summary" class="summary-card">
          <div class="summary-label">摘要</div>
          <p class="summary-text">{{ detail.payload.summary }}</p>
        </div>

        <el-alert
          title="更正单独留存，原模型正文与引用保持不变。"
          type="info"
          :closable="false"
          class="mt-12px"
        />

        <div class="claims-panel">
          <el-scrollbar max-height="320px">
            <el-checkbox-group
              v-model="paths"
              aria-label="待更正原句"
              :disabled="saving"
              :aria-invalid="validated && !paths.length"
              :aria-describedby="validated && !paths.length ? 'report-claims-error' : undefined"
            >
              <el-checkbox v-for="item in claims" :key="item.path" :value="item.path" class="claim">
                <span class="claim-tag">{{ item.label }}</span>
                <span class="claim-text">{{ item.text }}</span>
              </el-checkbox>
            </el-checkbox-group>
          </el-scrollbar>
        </div>
        <p v-if="validated && !paths.length" id="report-claims-error" role="alert" class="form-error">
          请至少选择一句原文。
        </p>

        <el-form v-hasPermi="['caiyi:ops:update']" label-position="top" class="correction-form">
          <el-form-item label="更正说明（必填，最多 1000 字）" required>
            <el-input
              v-model="explanation"
              type="textarea"
              :rows="4"
              maxlength="1000"
              show-word-limit
              :disabled="saving"
              :aria-invalid="validated && !explanation.trim()"
              aria-describedby="report-explanation-help"
              placeholder="说明原句的问题、依据和更正后的理解"
            />
            <span id="report-explanation-help" aria-live="polite" class="form-error">
              {{ validated && !explanation.trim() ? '请填写更正说明。' : '' }}
            </span>
          </el-form-item>
        </el-form>

        <h4 class="section-heading mt-16px">已保存的更正（{{ shownCorrections.length }}）</h4>
        <p v-if="!shownCorrections.length" class="empty-note">当前对象暂无已保存的更正记录。</p>
        <section v-for="item in shownCorrections" :key="item.id" class="correction-card">
          <div class="correction-card-head">
            <span>更正 <code class="mono">{{ item.id }}</code></span>
            <span class="sub-meta">
              {{ beijingTime(item.createdAt) }}（北京时间） · 管理员 {{ item.operatorId }}
            </span>
          </div>
          <div class="correction-claims">
            <p v-for="claim in item.originalClaims" :key="claim.path" class="orig-claim">
              原句：{{ claim.text }}
            </p>
          </div>
          <p class="correction-explanation">{{ item.explanation }}</p>
          <small class="correction-citations">
            原引用：{{ item.citationIds.join('、') || '原句未单列引用' }}
          </small>
        </section>
      </section>
    </div>
    <template #footer>
      <el-button :disabled="saving" @click="visible = false">关闭</el-button>
      <el-button
        v-hasPermi="['caiyi:ops:update']"
        type="primary"
        :loading="saving"
        :disabled="!currentDetail"
        @click="save"
      >
        保存更正说明
      </el-button>
    </template>
  </Dialog>
</template>

<style scoped>
.report-mgmt {
  color: var(--caiyi-ink-secondary);
  font-variant-numeric: tabular-nums;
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

.filter-input {
  width: 220px;
}

.report-mgmt :deep(.el-table) {
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  font-variant-numeric: tabular-nums;
}

.report-mgmt :deep(.el-table th.el-table__cell) {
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

.dialog-body {
  color: var(--caiyi-ink-secondary);
  font-variant-numeric: tabular-nums;
}

.version-bar {
  display: flex;
  padding: 12px 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
}

.version-meta {
  display: flex;
  font-size: 13px;
  color: var(--caiyi-ink);
  flex-direction: column;
  gap: 4px;
}

.version-meta code {
  padding: 1px 6px;
  font-size: 12px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.sub-meta {
  font-size: 12px;
  color: var(--caiyi-ink-muted);
}

.version-controls {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.version-picker {
  width: 140px;
}

.target-picker {
  width: 240px;
}

.loading-status {
  margin: 10px 0 0;
  font-size: 13px;
  color: var(--caiyi-ink-muted);
}

.report-body {
  margin-top: 12px;
  overflow-wrap: anywhere;
}

.question-callout {
  padding: 11px 14px;
  margin-bottom: 10px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--caiyi-ink);
  background: var(--caiyi-accent-soft);
  border: 1px solid var(--caiyi-accent-border);
  border-radius: 10px;
}

.summary-card {
  padding: 12px 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.summary-label {
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 600;
  color: var(--caiyi-ink-muted);
}

.summary-text {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--caiyi-ink);
}

.claims-panel {
  padding: 10px 14px;
  margin: 10px 0 12px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.claim {
  display: flex;
  height: auto;
  padding: 8px 6px;
  margin: 0;
  border-bottom: 1px solid var(--el-border-color-lighter);
  align-items: flex-start;
}

.claim:last-child {
  border-bottom: none;
}

.claim :deep(.el-checkbox__label) {
  line-height: 1.55;
  white-space: normal;
}

.claim-tag {
  display: inline-block;
  padding: 0 7px;
  margin-right: 6px;
  font-size: 11.5px;
  font-weight: 500;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-section);
  border-radius: 6px;
}

.claim-text {
  font-size: 13px;
  color: var(--caiyi-ink);
}

.correction-form {
  padding: 14px 16px;
  margin-top: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.correction-form :deep(.el-form-item:last-of-type) {
  margin-bottom: 0;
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

.section-heading::before {
  display: inline-block;
  width: 3px;
  height: 14px;
  background: var(--el-color-primary);
  border-radius: 999px;
  content: '';
  flex-shrink: 0;
}

.correction-card {
  padding: 12px 16px;
  margin-bottom: 10px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.correction-card-head {
  display: flex;
  font-size: 12.5px;
  font-weight: 500;
  color: var(--caiyi-ink);
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
}

.correction-claims {
  padding: 8px 12px;
  margin-top: 8px;
  background: var(--el-bg-color);
  border-left: 3px solid var(--el-color-primary);
  border-radius: 6px;
}

.orig-claim {
  margin: 2px 0;
  font-size: 12.5px;
  line-height: 1.55;
  color: var(--caiyi-ink-muted);
}

.correction-explanation {
  margin: 8px 0 6px;
  font-size: 13px;
  line-height: 1.6;
  color: var(--caiyi-ink);
  white-space: pre-wrap;
}

.correction-citations {
  font-size: 12px;
  color: var(--caiyi-ink-muted);
}

.empty-note {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--caiyi-ink-muted);
}

.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12.5px;
}

.form-error {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--caiyi-accent);
}

.mt-10px {
  margin-top: 10px;
}

.mt-12px {
  margin-top: 12px;
}

.mt-16px {
  margin-top: 16px;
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

  .filter-input,
  .version-picker,
  .target-picker {
    width: 100%;
  }
}
</style>
