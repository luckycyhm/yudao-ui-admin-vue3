<script setup lang="ts">
import {
  getResearchReviews,
  reviewResearchClue,
  type ResearchReview,
  type ResearchReviewDecision,
  type ResearchReviewRequest
} from '@/api/caiyi/intel/researchCosts'
import { checkPermi } from '@/utils/permission'
import { beijingTime } from '../beijingTime'

defineProps<{
  questionLabel: (value?: string | null) => string
  sideLabel: (value?: string | null) => string
}>()

const emit = defineEmits<{ reviewed: [] }>()

const REVIEW_DECISION_LABELS: Record<ResearchReviewDecision, string> = {
  ADOPTED: '采纳',
  FALSE_POSITIVE: '误报',
  NOT_ADOPTED: '不采纳'
}
const REVIEW_STATUS_LABELS: Record<string, string> = {
  PENDING: '待核',
  ...REVIEW_DECISION_LABELS
}
const REVIEW_DECISION_OPTIONS = (
  Object.keys(REVIEW_DECISION_LABELS) as ResearchReviewDecision[]
).map((value) => ({ value, label: REVIEW_DECISION_LABELS[value] }))
const reviewDecisionLabel = (value?: ResearchReviewDecision | null) =>
  value ? REVIEW_DECISION_LABELS[value] || value : '未记录'
const reviewStatusLabel = (value?: string | null) =>
  value ? REVIEW_STATUS_LABELS[value] || value : '未记录'
const reviewStatusTagType = (value?: string | null): 'warning' | 'success' | 'danger' | 'info' => {
  if (value === 'PENDING') return 'warning'
  if (value === 'ADOPTED') return 'success'
  if (value === 'FALSE_POSITIVE') return 'danger'
  return 'info'
}
const validReviewDomain = (value?: string | null) => {
  const domain = value?.trim().toLowerCase() || ''
  return (
    !!domain &&
    domain.length <= 253 &&
    !domain.startsWith('.') &&
    !domain.endsWith('.') &&
    !/[:/?#@\s]/.test(domain)
  )
}
const validReviewDigest = (value?: string | null) => /^[0-9a-f]{64}$/i.test(value?.trim() || '')
const validReviewTime = (value?: string | null) => {
  if (!value?.trim()) return null
  const time = Date.parse(value)
  return Number.isNaN(time) ? null : time
}
function reviewClueBlockedReason(row?: ResearchReview | null) {
  if (!row) return '请选择要核实的待核线索。'
  if (row.status !== 'PENDING') return '该线索已有核实结论，不能重复提交或改判。'
  if (!validReviewDomain(row.originalDomain)) return '定位域缺失或无效，暂不能提交核实。'
  if (!validReviewDigest(row.locatorDigest)) return '定位摘要缺失或无效，暂不能提交核实。'
  if (!row.frozenAt || !row.cutoffAt || !row.publishedAt || !row.availableAt)
    return '研究开始、实际可核截止、发布时间或采集时间不完整，暂不能提交核实。'
  const frozenAt = validReviewTime(row.frozenAt)
  const cutoffAt = validReviewTime(row.cutoffAt)
  const publishedAt = validReviewTime(row.publishedAt)
  const availableAt = validReviewTime(row.availableAt)
  if (frozenAt == null || cutoffAt == null || publishedAt == null || availableAt == null)
    return '线索时间格式无效，暂不能提交核实。'
  if (frozenAt > cutoffAt) return '研究开始晚于实际可核截止，暂不能提交核实。'
  if (publishedAt > availableAt) return '发布时间晚于采集时间，暂不能提交核实。'
  if (availableAt > cutoffAt) return '采集时间晚于实际可核截止，暂不能提交核实。'
  return ''
}
const reviewSourceGroupText = (row?: ResearchReview | null) => {
  if (!row) return '未记录'
  if (row.sourceGroup) return row.sourceGroup
  if (row.status === 'PENDING') return '待核（采纳后显示）'
  if (row.status === 'ADOPTED') return '未记录'
  return '未采纳'
}

const canReadReviews = checkPermi(['caiyi:ops:query'])
const canReviewResearch = checkPermi(['caiyi:ops:update'])
const researchReviews = ref<ResearchReview[]>([])
const reviewsLoaded = ref(false)
const reviewsLoading = ref(false)
const reviewsError = ref('')

async function loadResearchReviews() {
  if (!canReadReviews || reviewsLoading.value) return
  reviewsLoading.value = true
  reviewsError.value = ''
  try {
    researchReviews.value = await getResearchReviews()
    reviewsLoaded.value = true
  } catch {
    reviewsError.value = '未能读取待核单页线索，请稍后重试。'
  } finally {
    reviewsLoading.value = false
  }
}

async function refreshIfLoaded() {
  if (reviewsLoaded.value) await loadResearchReviews()
}

const reviewForm = reactive<Required<ResearchReviewRequest>>({
  executionId: '',
  decision: 'NOT_ADOPTED',
  announcementId: '',
  reason: ''
})
const reviewSubmitting = ref(false)
const reviewError = ref('')
const reviewNotice = ref('')
const reviewConfirmVisible = ref(false)
const reviewConfirmPayload = ref<ResearchReviewRequest>()

const selectedReviewClue = computed(() =>
  researchReviews.value.find((item) => item.executionId === reviewForm.executionId)
)
const selectedReviewBlockedReason = computed(() => reviewClueBlockedReason(selectedReviewClue.value))
const reviewConfirmClue = computed(() =>
  researchReviews.value.find((item) => item.executionId === reviewConfirmPayload.value?.executionId)
)

function resetReviewForm() {
  if (reviewSubmitting.value) return
  reviewForm.executionId = ''
  reviewForm.decision = 'NOT_ADOPTED'
  reviewForm.announcementId = ''
  reviewForm.reason = ''
  reviewError.value = ''
  reviewNotice.value = ''
  reviewConfirmPayload.value = undefined
  reviewConfirmVisible.value = false
}

function selectReviewClue(row: ResearchReview) {
  if (!canReviewResearch || reviewSubmitting.value) return
  const blocked = reviewClueBlockedReason(row)
  if (blocked) {
    reviewError.value = blocked
    return
  }
  reviewForm.executionId = row.executionId
  reviewForm.decision = 'NOT_ADOPTED'
  reviewForm.announcementId = ''
  reviewForm.reason = ''
  reviewError.value = ''
  reviewNotice.value = ''
  reviewConfirmPayload.value = undefined
  reviewConfirmVisible.value = false
}

watch(
  () => reviewForm.decision,
  (decision) => {
    if (decision !== 'ADOPTED') reviewForm.announcementId = ''
  }
)

function currentReviewPayload(): ResearchReviewRequest {
  const payload: ResearchReviewRequest = {
    executionId: reviewForm.executionId,
    decision: reviewForm.decision,
    reason: reviewForm.reason.trim()
  }
  if (reviewForm.decision === 'ADOPTED') payload.announcementId = reviewForm.announcementId.trim()
  return payload
}

function reviewPayloadError(payload: ResearchReviewRequest) {
  const clue = researchReviews.value.find((item) => item.executionId === payload.executionId)
  const blocked = reviewClueBlockedReason(clue)
  if (blocked) return blocked
  if (!Object.prototype.hasOwnProperty.call(REVIEW_DECISION_LABELS, payload.decision))
    return '请选择核实决定。'
  if (!payload.reason) return '请输入核实原因。'
  if (payload.reason.length > 400) return '核实原因最多 400 个字符。'
  const announcementId = payload.announcementId?.trim() || ''
  if (payload.decision === 'ADOPTED') {
    if (!announcementId)
      return '采纳决定必须填写已在授权公告表中独立核实的真实公告编号。'
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,199}$/.test(announcementId))
      return '请填写不超过 200 个字符的站内公告编号，不可填网址。'
  } else if (announcementId) {
    return '仅采纳决定可以填写公告编号，其他决定不得携带公告编号。'
  }
  return ''
}

function openReviewConfirm() {
  if (!canReviewResearch || reviewSubmitting.value || reviewConfirmVisible.value) return
  const payload = currentReviewPayload()
  const invalid = reviewPayloadError(payload)
  if (invalid) {
    reviewError.value = invalid
    return
  }
  reviewError.value = ''
  reviewNotice.value = ''
  reviewConfirmPayload.value = payload
  reviewConfirmVisible.value = true
}

async function submitReview() {
  if (!canReviewResearch || reviewSubmitting.value) return
  const payload = reviewConfirmPayload.value
  if (!payload) {
    reviewConfirmVisible.value = false
    return
  }
  const invalid = reviewPayloadError(payload)
  if (invalid) {
    reviewConfirmVisible.value = false
    reviewConfirmPayload.value = undefined
    reviewError.value = `${invalid} 请修改后重新确认。`
    return
  }
  reviewSubmitting.value = true
  reviewError.value = ''
  reviewNotice.value = ''
  const body: ResearchReviewRequest = {
    executionId: payload.executionId,
    decision: payload.decision,
    reason: payload.reason
  }
  if (payload.decision === 'ADOPTED') body.announcementId = payload.announcementId?.trim()
  try {
    const result = await reviewResearchClue(body)
    researchReviews.value = researchReviews.value.map((item) =>
      item.executionId === result.executionId ? result : item
    )
    reviewConfirmVisible.value = false
    reviewConfirmPayload.value = undefined
    reviewForm.executionId = ''
    reviewForm.decision = 'NOT_ADOPTED'
    reviewForm.announcementId = ''
    reviewForm.reason = ''
    emit('reviewed')
    await loadResearchReviews()
    reviewNotice.value = reviewsError.value
      ? '已提交核实结论，但待核线索刷新失败，请稍后刷新核对。'
      : '已提交核实结论，待核线索已刷新。'
  } catch (cause: any) {
    reviewConfirmVisible.value = false
    reviewConfirmPayload.value = undefined
    const reason = cause?.message ? String(cause.message) : '核实提交未完成'
    reviewError.value = `${reason}。当前输入已保留，请核对后重试。`
  } finally {
    reviewSubmitting.value = false
  }
}

function onReviewConfirmClosed() {
  if (!reviewSubmitting.value) reviewConfirmPayload.value = undefined
}

defineExpose({ refreshIfLoaded })
</script>

<template>
  <section
    v-hasPermi="['caiyi:ops:query']"
    aria-label="待核单页线索与运营核实"
    class="cost-section"
  >
    <header class="research-head">
      <div>
        <h4>待核单页线索与运营核实</h4>
        <p class="cost-note">
          按需加载已有单页线索的预留及事后核实状态，待核在前；仅展示定位域、定位摘要、研究开始与实际可核截止、发布与采集时间及核实结论等安全元数据，不展示网页标题、正文或外部链接，不提供引流入口。定位域来自线索主机，仅用于定位线索，不代表原发布方。
        </p>
        <p class="cost-note">
          仅“待核”且定位域、定位摘要、研究开始、实际可核截止、发布时间与采集时间完整且时序有效的线索可提交：研究开始不晚于可核截止，发布不晚于采集且均不晚于可核截止，不要求发布时间晚于研究开始。来源组未经采纳时为空属正常，仅采纳后由已核公告给出。核实原因必填 1~400 字；采纳仅可填写已在授权公告表中独立核实的真实公告编号，不得填写网址、标题或正文；误报与不采纳不得带公告编号；已核实结论保留原记录，不能改判。
        </p>
      </div>
      <el-button
        :loading="reviewsLoading"
        :disabled="reviewsLoading || reviewSubmitting"
        @click="loadResearchReviews"
      >
        {{ reviewsLoaded ? '刷新待核线索' : '加载待核线索' }}
      </el-button>
    </header>
    <p v-if="reviewsError" role="alert" class="cost-error">{{ reviewsError }}</p>
    <template v-if="reviewsLoaded">
      <el-table
        v-if="researchReviews.length"
        :data="researchReviews"
        size="small"
        border
        class="cost-table"
      >
        <el-table-column label="执行号" min-width="290">
          <template #default="{ row }">
            <span class="mono">{{ row.executionId }}</span>
          </template>
        </el-table-column>
        <el-table-column label="比赛 / 主客侧 / 问题" min-width="160">
          <template #default="{ row }">
            {{ row.fixtureId }}
            <span class="cell-sub">{{ sideLabel(row.side) }} / {{ questionLabel(row.question) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="主体标识" min-width="220">
          <template #default="{ row }">
            <span class="mono">{{ row.subjectKey }}</span>
          </template>
        </el-table-column>
        <el-table-column label="研究开始" min-width="160">
          <template #default="{ row }">{{ beijingTime(row.frozenAt) }}</template>
        </el-table-column>
        <el-table-column label="实际可核截止" min-width="160">
          <template #default="{ row }">{{ beijingTime(row.cutoffAt) }}</template>
        </el-table-column>
        <el-table-column label="定位域 / 来源组" min-width="160">
          <template #default="{ row }">
            {{ row.originalDomain || '未记录' }}
            <span class="cell-sub">来源组：{{ reviewSourceGroupText(row) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="定位摘要" min-width="170">
          <template #default="{ row }">
            <span class="mono digest">{{ row.locatorDigest || '未记录' }}</span>
          </template>
        </el-table-column>
        <el-table-column label="发布 / 采集时间" min-width="170">
          <template #default="{ row }">
            {{ beijingTime(row.publishedAt) }}
            <span class="cell-sub">采集 {{ beijingTime(row.availableAt) }}</span>
          </template>
        </el-table-column>
        <el-table-column label="状态" min-width="90">
          <template #default="{ row }">
            <el-tag :type="reviewStatusTagType(row.status)" size="small">
              {{ reviewStatusLabel(row.status) }}
            </el-tag>
          </template>
        </el-table-column>
        <el-table-column label="核实信息" min-width="220">
          <template #default="{ row }">
            <template v-if="row.status === 'PENDING'">
              <span class="cell-sub">尚未核实</span>
            </template>
            <template v-else>
              <span class="cell-sub">决定：{{ reviewStatusLabel(row.status) }}</span>
              <span v-if="row.announcementId" class="cell-sub">
                公告编号：<span class="mono">{{ row.announcementId }}</span>
              </span>
              <span v-if="row.reason" class="cell-sub">原因：{{ row.reason }}</span>
              <span class="cell-sub">
                核实人：{{ row.operatorId == null ? '未记录' : row.operatorId }} ·
                {{ beijingTime(row.reviewedAt) }}
              </span>
            </template>
          </template>
        </el-table-column>
        <el-table-column v-if="canReviewResearch" label="操作" min-width="170">
          <template #default="{ row }">
            <template v-if="row.status === 'PENDING'">
              <el-button
                size="small"
                type="primary"
                :disabled="reviewSubmitting || !!reviewClueBlockedReason(row)"
                @click="selectReviewClue(row)"
              >
                核实
              </el-button>
              <span v-if="reviewClueBlockedReason(row)" class="cell-sub">
                {{ reviewClueBlockedReason(row) }}
              </span>
            </template>
            <span v-else class="cell-sub">已核实，不可改判</span>
          </template>
        </el-table-column>
      </el-table>
      <p v-else-if="!reviewsLoading" class="cost-empty">
        暂无已有单页线索的预留记录。
      </p>

      <div
        v-if="canReviewResearch && selectedReviewClue"
        v-hasPermi="['caiyi:ops:update']"
        class="review-panel"
      >
        <h5>运营核实</h5>
        <p class="cost-note">
          仅已有研究结果登记的待核线索可提交；来源组仅采纳后由已核公告给出。服务端会核验授权公告未撤销且与线索的主体、问题、定位域、定位摘要及时间一致，并通过现有计划核验。
        </p>
        <dl class="detail-grid" aria-label="已选待核线索">
          <div>
            <dt>执行号</dt>
            <dd class="mono">{{ selectedReviewClue.executionId }}</dd>
          </div>
          <div>
            <dt>比赛 / 主客侧 / 问题</dt>
            <dd>
              {{ selectedReviewClue.fixtureId }} · {{ sideLabel(selectedReviewClue.side) }} /
              {{ questionLabel(selectedReviewClue.question) }}
            </dd>
          </div>
          <div>
            <dt>主体标识</dt>
            <dd class="mono">{{ selectedReviewClue.subjectKey }}</dd>
          </div>
          <div>
            <dt>定位域</dt>
            <dd>{{ selectedReviewClue.originalDomain || '未记录' }}</dd>
          </div>
          <div>
            <dt>定位摘要</dt>
            <dd class="mono digest">{{ selectedReviewClue.locatorDigest || '未记录' }}</dd>
          </div>
          <div>
            <dt>来源组（仅采纳后）</dt>
            <dd>{{ reviewSourceGroupText(selectedReviewClue) }}</dd>
          </div>
          <div>
            <dt>发布时间 / 采集时间</dt>
            <dd>
              {{ beijingTime(selectedReviewClue.publishedAt) }} /
              {{ beijingTime(selectedReviewClue.availableAt) }}
            </dd>
          </div>
          <div>
            <dt>研究开始</dt>
            <dd>{{ beijingTime(selectedReviewClue.frozenAt) }}</dd>
          </div>
          <div>
            <dt>实际可核截止</dt>
            <dd>{{ beijingTime(selectedReviewClue.cutoffAt) }}</dd>
          </div>
        </dl>
        <p v-if="selectedReviewBlockedReason" role="alert" class="cost-warn">
          {{ selectedReviewBlockedReason }}
        </p>
        <el-form class="research-form" label-position="top" @submit.prevent="openReviewConfirm">
          <el-form-item label="执行号">
            <el-input :model-value="reviewForm.executionId" disabled />
          </el-form-item>
          <div class="research-form-grid">
            <el-form-item label="核实决定">
              <el-select v-model="reviewForm.decision" :disabled="reviewSubmitting">
                <el-option
                  v-for="item in REVIEW_DECISION_OPTIONS"
                  :key="item.value"
                  :label="item.label"
                  :value="item.value"
                />
              </el-select>
            </el-form-item>
            <el-form-item label="授权公告编号（仅采纳必填）">
              <el-input
                v-model="reviewForm.announcementId"
                :disabled="reviewSubmitting || reviewForm.decision !== 'ADOPTED'"
                maxlength="200"
                show-word-limit
                clearable
                placeholder="填写授权公告表中的真实公告编号"
              />
            </el-form-item>
          </div>
          <el-form-item label="核实原因（1~400 字）">
            <el-input
              v-model="reviewForm.reason"
              type="textarea"
              :rows="3"
              maxlength="400"
              show-word-limit
              :disabled="reviewSubmitting"
              placeholder="记录本次核实的依据与结论"
            />
          </el-form-item>
          <el-form-item>
            <el-button
              type="primary"
              native-type="submit"
              :loading="reviewSubmitting"
              :disabled="reviewSubmitting || !!selectedReviewBlockedReason"
            >
              提交核实
            </el-button>
            <el-button native-type="button" :disabled="reviewSubmitting" @click="resetReviewForm">
              取消选择
            </el-button>
          </el-form-item>
        </el-form>
      </div>
      <p v-if="canReviewResearch && !selectedReviewClue" class="cost-note">
        在上方待核线索中选择一条符合条件的记录后填写核实结论。
      </p>
      <p v-if="!canReviewResearch" class="cost-note">
        当前账号仅可查看核实线索，提交运营核实需要运营更新权限。
      </p>
      <p v-if="reviewError" role="alert" class="cost-error">{{ reviewError }}</p>
      <p v-if="reviewNotice" role="status" class="reconcile-success">{{ reviewNotice }}</p>
    </template>
    <p v-else-if="!reviewsLoading && !reviewsError" class="cost-empty">
      点击“加载待核线索”后按当前权限读取，不自动加载。
    </p>
  </section>

  <el-dialog
    v-model="reviewConfirmVisible"
    title="确认提交单页线索核实"
    width="min(640px, 92vw)"
    :close-on-click-modal="false"
    :close-on-press-escape="!reviewSubmitting"
    :show-close="!reviewSubmitting"
    @closed="onReviewConfirmClosed"
  >
    <template v-if="reviewConfirmPayload">
      <p class="confirm-warn">
        请再次核对执行号、核实决定、公告编号与原因。仅待核且元数据完整、时序有效的线索可提交；定位域不代表原发布方，来源组仅在采纳后由已核公告给出。
      </p>
      <dl class="confirm-grid">
        <div>
          <dt>执行号</dt>
          <dd class="mono">{{ reviewConfirmPayload.executionId }}</dd>
        </div>
        <div>
          <dt>核实决定</dt>
          <dd>{{ reviewDecisionLabel(reviewConfirmPayload.decision) }}</dd>
        </div>
        <div v-if="reviewConfirmPayload.decision === 'ADOPTED'">
          <dt>授权公告编号</dt>
          <dd class="mono">{{ reviewConfirmPayload.announcementId }}</dd>
        </div>
        <div>
          <dt>核实原因</dt>
          <dd>{{ reviewConfirmPayload.reason }}</dd>
        </div>
        <template v-if="reviewConfirmClue">
          <div>
            <dt>定位域 / 来源组</dt>
            <dd>
              {{ reviewConfirmClue.originalDomain || '未记录' }} /
              {{ reviewSourceGroupText(reviewConfirmClue) }}
            </dd>
          </div>
          <div>
            <dt>定位摘要</dt>
            <dd class="mono digest">{{ reviewConfirmClue.locatorDigest || '未记录' }}</dd>
          </div>
          <div>
            <dt>研究开始 / 实际可核截止</dt>
            <dd>
              {{ beijingTime(reviewConfirmClue.frozenAt) }} /
              {{ beijingTime(reviewConfirmClue.cutoffAt) }}
            </dd>
          </div>
          <div>
            <dt>发布 / 采集时间</dt>
            <dd>
              {{ beijingTime(reviewConfirmClue.publishedAt) }} /
              {{ beijingTime(reviewConfirmClue.availableAt) }}
            </dd>
          </div>
        </template>
      </dl>
    </template>
    <template #footer>
      <el-button :disabled="reviewSubmitting" @click="reviewConfirmVisible = false">
        返回检查
      </el-button>
      <el-button
        v-hasPermi="['caiyi:ops:update']"
        type="primary"
        :loading="reviewSubmitting"
        :disabled="reviewSubmitting || !canReviewResearch"
        @click="submitReview"
      >
        确认提交
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.cost-note,
.cost-empty,
.cell-sub {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}
.cost-error,
.cost-warn {
  margin: 8px 0 0;
  color: var(--el-color-danger);
  font-size: 13px;
  line-height: 1.6;
}
.cost-section {
  padding-top: 16px;
  margin-top: 20px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.cost-section h4 {
  margin: 0 0 10px;
  font-size: 15px;
}
.cost-section h5 {
  margin: 16px 0 8px;
  font-size: 14px;
}
.cost-note,
.cost-empty {
  margin: 8px 0;
}
.cost-table {
  width: 100%;
  margin-top: 8px;
}
.cell-sub {
  display: block;
  font-size: 12px;
}
.detail-grid,
.confirm-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  gap: 12px;
  margin: 12px 0;
}
.detail-grid div,
.confirm-grid div {
  min-width: 0;
  padding: 12px 14px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}
.detail-grid dt,
.confirm-grid dt {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}
.detail-grid dd,
.confirm-grid dd {
  margin: 6px 0 0;
  font-size: 14px;
  overflow-wrap: anywhere;
}
.mono {
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 13px;
}
.digest {
  word-break: break-all;
}
.review-panel {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--el-border-color-lighter);
}
.review-panel h5 {
  margin: 0 0 8px;
  font-size: 14px;
}
.reconcile-success {
  margin: 8px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-color-success);
}
.confirm-warn {
  margin: 0 0 12px;
  font-size: 13px;
  line-height: 1.6;
  color: #a53617;
}
.research-head {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-start;
  justify-content: space-between;
}
.research-head h4 {
  margin-bottom: 4px;
}
.research-form {
  max-width: 760px;
  margin-top: 12px;
}
.research-form-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 200px), 1fr));
  gap: 0 16px;
}
</style>
