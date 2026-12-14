<script setup lang="ts">
import {
  getPendingResearchDispatches,
  getResearchCostDetail,
  getResearchOutcomeSummary,
  getResearchReviews,
  getResearchCosts,
  reconcileResearchCost,
  reviewResearchClue,
  runControlledResearch,
  type AnswerCostRow,
  type CostNumber,
  type DailySalesApprovalRow,
  type MatchCostRow,
  type PendingResearchDispatch,
  type ReadCostRow,
  type ResearchCostDetail,
  type ResearchCostReconciliationState,
  type ResearchCostState,
  type ResearchCostSummary,
  type ResearchOutcome,
  type ResearchOutcomeSummary,
  type ResearchQuestion,
  type ResearchReview,
  type ResearchReviewDecision,
  type ResearchReviewRequest,
  type ResearchRunRequest,
  type ResearchRunResult,
  type ResearchSide
} from '@/api/caiyi/intel/researchCosts'
import { checkPermi } from '@/utils/permission'
import { beijingTime } from '../beijingTime'

const PATH_LABELS: Record<string, string> = {
  PLATFORM_PUBLICATION: '公开报告发布',
  PERSONAL_RESEARCH: '个人研究回答',
  RETRIEVAL: '数据检索'
}

interface StatusSource {
  executionCount?: number
  settledCount?: number
  unknownCount?: number
  reservedCount?: number
  releasedCount?: number
  billingMismatchCount?: number
  noIncrement?: boolean
}

const pathLabel = (value?: string | null) => (value ? PATH_LABELS[value] || value : '未记录')
const providerLabel = (value?: string | null) => {
  if (!value) return '未记录'
  if (/opencode/i.test(value)) return '平台模型服务'
  if (/deepseek/i.test(value)) return 'DeepSeek'
  return value
}
const cleanGap = (text: string) =>
  text
    .replace(/app\.[a-z_]+/g, '相关记录')
    .replace(/intel_report_task\.id/g, '生成执行记录')
    .replace(/research_cost_reservation/g, '费用台账')
    .replace(/period_key/g, '期次字段')
    .replace(/conversion_event/g, '访问记录')
    .replace(/fixture_id/g, '比赛标识')
    .replace(/intel_platform_publication/g, '发布记录')
    .replace(/intel_report_task/g, '报告任务')

const beijingToday = () => {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit'
  }).formatToParts(new Date())
  const pick = (type: string) => parts.find((part) => part.type === type)?.value || ''
  return `${pick('year')}-${pick('month')}-${pick('day')}`
}
const shiftDay = (iso: string, delta: number) => {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day + delta)).toISOString().slice(0, 10)
}

const today = beijingToday()
const range = ref<[string, string] | null>([shiftDay(today, -29), today])
const summary = ref<ResearchCostSummary>()
const loading = ref(false)
const error = ref('')

const daySpan = (from: string, through: string) =>
  Math.round((Date.parse(`${through}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000) + 1

async function refresh() {
  if (loading.value) return
  const selected = range.value
  if (!selected || selected.length !== 2 || !selected[0] || !selected[1]) {
    error.value = '请选择完整的开始和结束日期。'
    return
  }
  const [from, through] = selected
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(through)) {
    error.value = '日期格式应为 YYYY-MM-DD。'
    return
  }
  if (through < from) {
    error.value = '结束日期不能早于开始日期。'
    return
  }
  if (daySpan(from, through) > 366) {
    error.value = '统计范围最多 366 天，请缩短日期范围后重新查询。'
    return
  }
  loading.value = true
  error.value = ''
  try {
    summary.value = await getResearchCosts({ from, through })
  } catch {
    error.value = '未能读取成本看板，请稍后重新查询。'
  } finally {
    loading.value = false
  }
}

const fmtCount = (value?: number | null) =>
  value == null ? '—' : value.toLocaleString('zh-CN')
const toNumber = (value: CostNumber) => {
  if (value == null) return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}
const fmtMoney = (value: CostNumber) => {
  const parsed = toNumber(value)
  if (parsed == null) return '—'
  return parsed.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
}
const fmtVariance = (value: CostNumber) => {
  const parsed = toNumber(value)
  if (parsed == null) return '—'
  const text = parsed.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 6 })
  return parsed > 0 ? `+${text}` : text
}
const amountWithCount = (value: CostNumber, count?: number) => {
  if (!count) return '—'
  return fmtMoney(value)
}
const statusTags = (row: StatusSource) => {
  const tags: Array<{ label: string; type: 'success' | 'warning' | 'primary' | 'danger' | 'info' }> = []
  if (row.settledCount) tags.push({ label: '已结算', type: 'success' })
  if (row.unknownCount) tags.push({ label: '待核', type: 'warning' })
  if (row.reservedCount) tags.push({ label: '预留', type: 'primary' })
  if (row.billingMismatchCount) tags.push({ label: '对账差异', type: 'danger' })
  if (row.releasedCount && !row.settledCount && !row.unknownCount && !row.reservedCount)
    tags.push({ label: '已释放', type: 'info' })
  if (!tags.length) tags.push({ label: '无增量', type: 'info' })
  return tags
}

const answerCostText = (row: AnswerCostRow) => {
  if (!row.coveredDeliveredAnswers) return '无增量'
  if (row.costPerDeliveredAnswer != null) return fmtMoney(row.costPerDeliveredAnswer)
  if (row.unknownCount > 0 || row.reservedCount > 0) return '未核'
  return '—'
}
const readCostText = (row: ReadCostRow, reads: number) => {
  if (!reads) return '无分母'
  if (row.noIncrement && !row.settledCount) return '无增量'
  if (row.costPerThousandReads != null) return fmtMoney(row.costPerThousandReads)
  if (row.unknownCount > 0 || row.reservedCount > 0) return '未核'
  return '—'
}
const activityTokens = (value: number | null) =>
  value == null ? '未回报' : value.toLocaleString('zh-CN')

const matchCostText = (row: MatchCostRow) => {
  if (row.costPerMatch != null) return fmtMoney(row.costPerMatch)
  if (row.costState === 'NO_MATCH') return '无分母'
  if (row.costState === 'NO_INCREMENT') return '无增量'
  if (row.costState === 'INCOMPLETE') return '未核（不报低）'
  return '—'
}
const matchCostStateLabel = (row: MatchCostRow) => {
  if (row.costState === 'COMPLETE') return '已核'
  if (row.costState === 'INCOMPLETE') return '不完整'
  if (row.costState === 'NO_MATCH') return '无分母'
  return '无增量'
}
const matchCostStateTagType = (row: MatchCostRow) => {
  if (row.costState === 'COMPLETE') return 'success'
  if (row.costState === 'INCOMPLETE') return 'warning'
  return 'info'
}
const matchCostNote = (row: MatchCostRow) =>
  row.costState === 'INCOMPLETE' && row.incompleteReason
    ? row.incompleteReason
    : row.costState === 'COMPLETE'
      ? '已结算金额 ÷ 本组可归属比赛数'
      : row.costState === 'NO_MATCH'
        ? '本组无可归属比赛分母'
        : row.noIncrement
          ? '本组无未释放费用记录'
          : ''
const salesApprovalText = (row: DailySalesApprovalRow) =>
  row.known && row.approvedCount != null ? fmtCount(row.approvedCount) : '未知'
const salesApprovalNote = (row: DailySalesApprovalRow) => {
  if (row.known) return row.source || ''
  return row.reason || '销售核准数量未知，不按 0 处理'
}
const perMatchDayRows = computed(() => {
  const perMatch = summary.value?.perMatch
  if (!perMatch) return []
  const sales = new Map<string, DailySalesApprovalRow>(
    perMatch.salesApproval.days.map((row) => [row.day, row])
  )
  return perMatch.dayDenominators.map((row) => ({
    ...row,
    sales: sales.get(row.day || '')
  }))
})

const STATE_LABELS: Record<ResearchCostState, string> = {
  RESERVED: '预留',
  PENDING_BILL: '待账',
  SETTLED: '已结算',
  RELEASED: '已释放'
}
const RECONCILIATION_LABELS: Record<ResearchCostReconciliationState, string> = {
  MATCHED: '核对一致',
  MISMATCH: '核对有差异',
  UNRECONCILED: '未核对'
}
const stateLabel = (value: string) => STATE_LABELS[value as ResearchCostState] || value || '未记录'
const reconciliationLabel = (value: string) =>
  RECONCILIATION_LABELS[value as ResearchCostReconciliationState] || value || '未记录'
const reconciliationTagType = (value: ResearchCostReconciliationState) =>
  value === 'MATCHED' ? 'success' : value === 'MISMATCH' ? 'danger' : 'warning'

const BILLED_AMOUNT_PATTERN = /^\d+(\.\d{1,6})?$/

const executionId = ref('')
const detail = ref<ResearchCostDetail>()
const detailExecutionId = ref('')
const detailLoading = ref(false)
const detailError = ref('')
let detailRead = 0
let loadingExecutionId = ''

const reconcileForm = reactive({
  billedAmount: '',
  billReference: ''
})
const reconcileError = ref('')
const reconcileNotice = ref('')
const reconciling = ref(false)
const confirmVisible = ref(false)

interface PendingReconcile {
  executionId: string
  path: string
  provider: string
  currency: string
  reservedAmount: CostNumber
  settledAmount: CostNumber
  billedAmount: string
  billReference: string
}
const pendingConfirm = ref<PendingReconcile>()

const detailMatchesInput = computed(
  () => !!detail.value && executionId.value.trim() === detail.value.executionId
)

const reconcileBlockedReason = computed(() => {
  const item = detail.value
  if (!item) return '请先按执行号查询费用记录。'
  if (!detailMatchesInput.value) return '当前执行号与已读取记录不一致，请按执行号重新查询后再操作。'
  if (item.state !== 'PENDING_BILL' && item.state !== 'SETTLED')
    return '仅待账或已结算的费用记录可以核对供应商账单。'
  if (item.reconciliationState !== 'UNRECONCILED') return '该记录已完成核对，不能重复核对。'
  if (!item.dispatchedAt || !item.dispatchedAt.trim()) return '该费用记录尚未发送，不能核对供应商账单。'
  if (!item.currency || !item.currency.trim()) return '该费用记录未登记币种，不能核对。'
  if (detailLoading.value) return '正在读取费用记录，请稍候。'
  if (reconciling.value) return '正在提交核对，请勿重复操作。'
  return ''
})
const canReconcile = computed(
  () => detailMatchesInput.value && reconcileBlockedReason.value === ''
)

function resetReconcileDraft() {
  reconcileForm.billedAmount = ''
  reconcileForm.billReference = ''
  reconcileError.value = ''
  reconcileNotice.value = ''
  pendingConfirm.value = undefined
  confirmVisible.value = false
}

function validateReconcileDraft() {
  const amount = reconcileForm.billedAmount.trim()
  const reference = reconcileForm.billReference.trim()
  if (!amount) return '请输入供应商账单金额。'
  if (!BILLED_AMOUNT_PATTERN.test(amount))
    return '账单金额须为不小于 0 的十进制数，最多 6 位小数。'
  if (!reference) return '请输入账单参考号。'
  if (reference.length > 128) return '账单参考号最多 128 个字符。'
  return ''
}

async function loadDetail(targetId?: string, keepReconcileMessage = false) {
  if (reconciling.value) return
  const id = (targetId ?? executionId.value).trim()
  if (!id) {
    detailError.value = '请输入执行号。'
    return
  }
  if (detailLoading.value && loadingExecutionId === id) return
  const read = ++detailRead
  loadingExecutionId = id
  detailLoading.value = true
  detailError.value = ''
  if (!keepReconcileMessage) {
    reconcileError.value = ''
    reconcileNotice.value = ''
  }
  try {
    const result = await getResearchCostDetail(id)
    if (read !== detailRead) return
    const previousId = detailExecutionId.value
    detailExecutionId.value = result.executionId
    detail.value = result
    executionId.value = result.executionId
    if (previousId !== result.executionId) resetReconcileDraft()
  } catch (cause: any) {
    if (read !== detailRead) return
    detail.value = undefined
    pendingConfirm.value = undefined
    confirmVisible.value = false
    detailError.value = cause?.message || '未能读取该执行号的费用记录，请核对执行号后重试。'
  } finally {
    if (read === detailRead) {
      detailLoading.value = false
      loadingExecutionId = ''
    }
  }
}

function openConfirm() {
  if (reconciling.value || detailLoading.value || confirmVisible.value) return
  const item = detail.value
  if (!item) return
  if (reconcileBlockedReason.value) {
    reconcileError.value = reconcileBlockedReason.value
    return
  }
  const invalid = validateReconcileDraft()
  if (invalid) {
    reconcileError.value = invalid
    return
  }
  pendingConfirm.value = {
    executionId: item.executionId,
    path: item.path,
    provider: item.provider,
    currency: item.currency,
    reservedAmount: item.reservedAmount,
    settledAmount: item.settledAmount,
    billedAmount: reconcileForm.billedAmount.trim(),
    billReference: reconcileForm.billReference.trim()
  }
  reconcileError.value = ''
  reconcileNotice.value = ''
  confirmVisible.value = true
}

async function submitReconcile() {
  if (reconciling.value) return
  const pending = pendingConfirm.value
  const item = detail.value
  if (
    !pending ||
    !item ||
    !canReconcile.value ||
    pending.executionId !== item.executionId ||
    pending.currency !== item.currency ||
    executionId.value.trim() !== item.executionId ||
    !BILLED_AMOUNT_PATTERN.test(pending.billedAmount) ||
    !pending.billReference ||
    pending.billReference.length > 128
  ) {
    pendingConfirm.value = undefined
    confirmVisible.value = false
    reconcileError.value = '执行对象或金额校验未通过，请按执行号重新读取后再核对。'
    return
  }
  reconciling.value = true
  reconcileError.value = ''
  let failedId = ''
  try {
    const result = await reconcileResearchCost({
      executionId: pending.executionId,
      billedAmount: pending.billedAmount,
      currency: pending.currency,
      billReference: pending.billReference
    })
    detail.value = result
    detailExecutionId.value = result.executionId
    executionId.value = result.executionId
    confirmVisible.value = false
    pendingConfirm.value = undefined
    reconcileForm.billedAmount = ''
    reconcileForm.billReference = ''
    await refresh()
    reconcileNotice.value = error.value
      ? '已完成供应商账单核对；汇总刷新失败，请稍后重新查询。'
      : '已完成供应商账单核对，汇总已刷新。'
  } catch (cause: any) {
    failedId = pending.executionId
    confirmVisible.value = false
    pendingConfirm.value = undefined
    const reason = cause?.message ? String(cause.message) : '核对失败'
    reconcileError.value = `${reason}。草稿已保留，正在按执行号重新读取当前记录。`
  } finally {
    reconciling.value = false
  }
  if (failedId) await loadDetail(failedId, true)
}

function onConfirmClosed() {
  if (!reconciling.value) pendingConfirm.value = undefined
}

const QUESTION_LABELS: Record<ResearchQuestion, string> = {
  INJURY: '伤停',
  SUSPENSION: '停赛',
  LINEUP: '首发名单',
  TEAM_NEWS: '球队新闻',
  SCHEDULE_CHANGE: '赛程变更',
  VENUE_WEATHER: '场地天气',
  TRANSFER_ELIGIBILITY: '报名资格',
  OFFICIAL_ANNOUNCEMENT: '官方公告'
}
const RESEARCH_QUESTION_OPTIONS = (Object.keys(QUESTION_LABELS) as ResearchQuestion[]).map(
  (value) => ({ value, label: QUESTION_LABELS[value] })
)
const SIDE_LABELS: Record<string, string> = { HOME: '主队', AWAY: '客队' }
const RESEARCH_REASON_LABELS: Record<string, string> = {
  DISABLED: '补查未启用',
  CONFIG_INCOMPLETE: '授权或配置不完整',
  PAID_OR_CLOUD_FORBIDDEN: '不允许付费或云端检索',
  APPROVAL_EXPIRED: '授权已过期',
  TRUSTED_INPUT_INVALID: '可信比赛输入无效',
  DEADLINE_PASSED: '已过截止时间',
  SEARCH_FAILED: '检索失败',
  SEARCH_TIMEOUT: '检索超时',
  SEARCH_BAD_STATUS: '检索返回异常状态',
  SEARCH_TOO_LARGE: '检索结果过大',
  SEARCH_INVALID_RESPONSE: '检索响应无效',
  NO_APPROVED_CANDIDATE: '没有批准的候选页面',
  PAGE_FAILED: '页面读取失败',
  PAGE_TIMEOUT: '页面读取超时',
  PAGE_BAD_STATUS: '页面返回异常状态',
  PAGE_TOO_LARGE: '页面内容过大',
  PAGE_EMPTY_CONTENT: '页面没有可核内容',
  PAGE_INVALID_RESPONSE: '页面响应无效',
  EGRESS_POLICY_UNVERIFIED: '本机抓取服务未通过隔离策略核对，未发起搜索',
  INVALID_INPUT: '输入无效',
  TERM_MISMATCH: '检索词不匹配',
  PLAN_NOT_SEARCH_READY: '计划尚未就绪',
  INTERNAL_ERROR: '内部处理失败',
  UNKNOWN: '未确认原因'
}
const PLAN_OUTCOME_LABELS: Record<string, string> = {
  SUFFICIENT_IN_SITE: '站内已足够',
  WAITING_FOR_LINEUP: '等待名单',
  SEARCH_READY: '允许本机零费检索',
  REJECTED: '计划被拒绝'
}
const VERIFICATION_OUTCOME_LABELS: Record<string, string> = {
  EVIDENCE_READY: '证据已核',
  CONFLICT_PENDING: '矛盾待核',
  INSUFFICIENT: '证据不足',
  REJECTED: '核验被拒'
}
const ADOPTION_REASON_LABELS: Record<string, string> = {
  NEW_VERIFIED_FACT: '新增已核事实',
  CONFIRMS_IN_SITE: '印证站内结论',
  RESOLVES_CONFLICT: '解决冲突',
  OFFICIAL_ANNOUNCEMENT: '登记官方公告',
  NOT_ADOPTED: '未采纳'
}
const LINEUP_STATE_LABELS: Record<string, string> = {
  PENDING: '名单待发布',
  EXPECTED_ONLY: '仅预计名单',
  PUBLISHED: '正式名单已发布'
}
const questionLabel = (value?: string | null) =>
  value ? QUESTION_LABELS[value as ResearchQuestion] || '预置问题' : '未记录'
const sideLabel = (value?: string | null) => (value ? SIDE_LABELS[value] || value : '未记录')
const researchReasonLabel = (value?: string | null) =>
  value ? RESEARCH_REASON_LABELS[value] || '未登记原因' : '未登记原因'
const planOutcomeLabel = (value?: string | null) =>
  value ? PLAN_OUTCOME_LABELS[value] || '未登记' : '未登记'
const verificationOutcomeLabel = (value?: string | null) =>
  value ? VERIFICATION_OUTCOME_LABELS[value] || '未登记' : '未登记'
const adoptionReasonLabel = (value?: string | null) =>
  value ? ADOPTION_REASON_LABELS[value] || '未登记' : '未登记'
const lineupStateLabel = (value?: string | null) =>
  value ? LINEUP_STATE_LABELS[value] || '未登记' : '未登记'

type TagType = 'success' | 'warning' | 'primary' | 'danger' | 'info'
const researchStateTag = (result: ResearchRunResult): { label: string; type: TagType } => {
  const effective =
    result.state === 'DUPLICATE_NO_RESEND' ? result.dispatchState || result.state : result.state
  const reason = effective === 'SEARCH_DISABLED' ? result.reason : result.resultReason || result.reason
  if (effective === 'IN_SITE_SUFFICIENT') return { label: '成功：站内已足够', type: 'success' }
  if (effective === 'COMPLETED') return { label: '成功：补查完成', type: 'success' }
  if (effective === 'WAITING_FOR_LINEUP') return { label: '等待：名单待发布', type: 'warning' }
  if (effective === 'SEARCH_DISABLED')
    return { label: `缺授权：${researchReasonLabel(reason)}`, type: 'warning' }
  if (effective === 'PLAN_REJECTED') return { label: '未执行：计划未通过', type: 'info' }
  if (effective === 'DEADLINE_PASSED') return { label: '未执行：已过截止时间', type: 'info' }
  if (effective === 'BLOCKED') return { label: '受阻：比赛输入未通过', type: 'danger' }
  if (effective === 'FAILED') return { label: '失败：补查未完成', type: 'danger' }
  if (effective === 'RESERVED') return { label: '等待：执行占用中', type: 'warning' }
  if (effective === 'DUPLICATE_NO_RESEND') return { label: '重复请求：未重发', type: 'info' }
  return { label: '未确认状态', type: 'info' }
}
const researchResultTags = (result: ResearchRunResult) => {
  const tags: Array<{ label: string; type: TagType }> = []
  if (result.state === 'DUPLICATE_NO_RESEND' && result.dispatchState)
    tags.push({ label: '已存在执行，未重发', type: 'info' })
  tags.push(researchStateTag(result))
  const outcome = result.outcome
  if (outcome) {
    tags.push(
      outcome.addedFacts > 0
        ? { label: '有效新增', type: 'success' }
        : { label: '无新增', type: 'info' }
    )
    if (outcome.costPending) tags.push({ label: '待核：增量成本未知', type: 'warning' })
    if (outcome.pendingVerification > 0)
      tags.push({ label: `待核：证据 ${outcome.pendingVerification}`, type: 'warning' })
  }
  if (result.verification?.outcome === 'CONFLICT_PENDING')
    tags.push({ label: '待核：证据矛盾', type: 'warning' })
  return tags
}
const researchReasonNote = (result: ResearchRunResult) => {
  const effective =
    result.state === 'DUPLICATE_NO_RESEND' ? result.dispatchState : result.state
  if (effective === 'SEARCH_DISABLED')
    return `检索未执行：${researchReasonLabel(result.reason)}。仅允许站内优先与本机授权零费检索。`
  if (effective === 'IN_SITE_SUFFICIENT') return '站内证据已足够，未发起本机检索。'
  if (effective === 'WAITING_FOR_LINEUP') return '正式名单尚未发布，待条件满足后再补查。'
  if (effective === 'COMPLETED') return '已在本机授权零费检索范围内完成，未调用模型。'
  if (effective === 'FAILED')
    return `补查未完成：${researchReasonLabel(result.resultReason || result.reason || result.discoveryReason)}。`
  if (effective === 'PLAN_REJECTED')
    return `计划未通过：${researchReasonLabel(result.reason || result.plan?.stopReason)}。`
  if (effective === 'DEADLINE_PASSED') return '已过补查截止时间，未发起检索。'
  if (effective === 'BLOCKED') return '比赛可信输入未通过，未发起检索。'
  if (result.state === 'DUPLICATE_NO_RESEND')
    return `重复请求未重发，复用已有执行记录${
      result.finishedAt ? `（完成于 ${beijingTime(result.finishedAt)}）` : ''
    }。`
  return ''
}
const outcomeCostText = (outcome: ResearchOutcome) => {
  const amount = toNumber(outcome.costAmount)
  if (amount != null) return `${outcome.currency || '未记录币种'} ${fmtMoney(outcome.costAmount)}`
  if (outcome.costPending) return '待核'
  return '未记录'
}
const outcomeCostNote = (outcome: ResearchOutcome) => {
  const amount = toNumber(outcome.costAmount)
  if (amount == null && outcome.costPending) return '增量成本待核，不按零计'
  if (outcome.costPending) return '已有回报金额，仍标记待核'
  if (amount == null) return '未记录增量成本'
  return '来自评估台账'
}
const summaryCostText = (row: ResearchOutcomeSummary) => {
  const amount = toNumber(row.costAmount)
  if (amount != null) return `${row.currency || '未记录币种'} ${fmtMoney(row.costAmount)}`
  if (row.costPendingCount > 0) return '待核'
  return '未记录'
}
const summaryCostNote = (row: ResearchOutcomeSummary) => {
  const parts: string[] = []
  if (row.costKnownCount > 0) parts.push(`已知 ${fmtCount(row.costKnownCount)} 笔`)
  if (row.costPendingCount > 0) parts.push(`待核 ${fmtCount(row.costPendingCount)} 笔`)
  return parts.length ? parts.join(' · ') : '无成本记录'
}

const canReadResearch = checkPermi(['caiyi:ops:query'])
const canReviewResearch = checkPermi(['caiyi:ops:update'])
const researchSummary = ref<ResearchOutcomeSummary[]>([])
const researchSummaryLoading = ref(false)
const researchSummaryError = ref('')

async function loadResearchSummary() {
  if (!canReadResearch || researchSummaryLoading.value) return
  researchSummaryLoading.value = true
  researchSummaryError.value = ''
  try {
    researchSummary.value = await getResearchOutcomeSummary()
  } catch {
    researchSummaryError.value = '未能读取公开研究增量汇总，请稍后重试。'
  } finally {
    researchSummaryLoading.value = false
  }
}

const pendingDispatches = ref<PendingResearchDispatch[]>([])
const pendingLoading = ref(false)
const pendingError = ref('')

async function loadPendingDispatches() {
  if (!canReadResearch || pendingLoading.value) return
  pendingLoading.value = true
  pendingError.value = ''
  try {
    pendingDispatches.value = await getPendingResearchDispatches()
  } catch {
    pendingError.value = '未能读取待核执行清单，请稍后重试。'
  } finally {
    pendingLoading.value = false
  }
}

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
const reviewStatusTagType = (value?: string | null): TagType => {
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
function reviewClueBlockedReason(row?: ResearchReview | null) {
  if (!row) return '请选择要核实的待核线索。'
  if (row.status !== 'PENDING') return '该线索已有核实结论，不能重复提交或改判。'
  if (!validReviewDomain(row.originalDomain)) return '来源域缺失或无效，暂不能提交核实。'
  if (!validReviewDigest(row.locatorDigest)) return '定位摘要缺失或无效，暂不能提交核实。'
  if (!row.sourceGroup?.trim() || !row.publishedAt || !row.availableAt)
    return '来源组、发布时间或采集时间不完整，暂不能提交核实。'
  return ''
}

const researchReviews = ref<ResearchReview[]>([])
const reviewsLoaded = ref(false)
const reviewsLoading = ref(false)
const reviewsError = ref('')

async function loadResearchReviews() {
  if (!canReadResearch || reviewsLoading.value) return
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

const reviewForm = reactive<ResearchReviewRequest>({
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
  if (reviewForm.decision === 'ADOPTED') payload.announcementId = reviewForm.announcementId?.trim()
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
    await Promise.all([loadResearchReviews(), loadResearchSummary()])
    reviewNotice.value =
      reviewsError.value || researchSummaryError.value
        ? '已提交核实结论，但待核线索或公开研究增量刷新失败，请稍后刷新核对。'
        : '已提交核实结论，待核线索与公开研究增量已刷新。'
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

const RESEARCH_UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
function newExecutionId() {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function')
    return crypto.randomUUID().toLowerCase()
  const template = 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'
  return template.replace(/[xy]/g, (char) => {
    const value = Math.floor(Math.random() * 16)
    const digit = char === 'x' ? value : (value & 0x3) | 0x8
    return digit.toString(16)
  })
}

const researchForm = reactive<ResearchRunRequest>({
  fixtureId: '',
  side: 'HOME' as ResearchSide,
  question: 'INJURY' as ResearchQuestion,
  executionId: newExecutionId(),
  reason: ''
})
const researchResult = ref<ResearchRunResult>()
const researchOutcome = computed(() => researchResult.value?.outcome)
const researchSubmitting = ref(false)
const researchError = ref('')
const researchConfirmVisible = ref(false)
const researchConfirmPayload = ref<ResearchRunRequest>()
const researchLastAttempt = ref<ResearchRunRequest>()

function currentResearchPayload(): ResearchRunRequest {
  return {
    fixtureId: researchForm.fixtureId.trim(),
    side: researchForm.side,
    question: researchForm.question,
    executionId: researchForm.executionId,
    reason: researchForm.reason.trim()
  }
}
function researchPayloadKey(payload: ResearchRunRequest) {
  return [payload.fixtureId, payload.side, payload.question, payload.executionId, payload.reason].join(
    '\u0001'
  )
}
const canRetryResearch = computed(
  () =>
    !!researchLastAttempt.value &&
    researchPayloadKey(currentResearchPayload()) === researchPayloadKey(researchLastAttempt.value)
)
function researchPayloadError(payload: ResearchRunRequest) {
  if (!payload.fixtureId) return '请输入比赛标识。'
  if (payload.side !== 'HOME' && payload.side !== 'AWAY') return '主客侧必须选择主队或客队。'
  if (!Object.prototype.hasOwnProperty.call(QUESTION_LABELS, payload.question))
    return '请选择预置问题类别。'
  if (!RESEARCH_UUID_PATTERN.test(payload.executionId)) return '执行号必须是标准 UUID。'
  if (!payload.reason) return '请输入补查原因。'
  if (payload.reason.length > 400) return '补查原因最多 400 个字符。'
  return ''
}

watch(
  () => [researchForm.fixtureId, researchForm.side, researchForm.question, researchForm.reason],
  () => {
    if (researchSubmitting.value || !researchLastAttempt.value) return
    if (
      researchPayloadKey(currentResearchPayload()) !== researchPayloadKey(researchLastAttempt.value)
    ) {
      researchLastAttempt.value = undefined
      researchForm.executionId = newExecutionId()
      researchError.value = ''
    }
  }
)

function rotateResearchExecutionId() {
  if (researchSubmitting.value) return
  researchLastAttempt.value = undefined
  researchForm.executionId = newExecutionId()
  researchError.value = ''
}

function openResearchConfirm(useRetry = false) {
  if (researchSubmitting.value || researchConfirmVisible.value) return
  researchError.value = ''
  let payload: ResearchRunRequest
  if (useRetry) {
    if (!researchLastAttempt.value || !canRetryResearch.value) return
    payload = { ...researchLastAttempt.value }
  } else {
    if (!researchLastAttempt.value || !canRetryResearch.value) {
      if (researchLastAttempt.value) {
        researchLastAttempt.value = undefined
        researchForm.executionId = newExecutionId()
      }
    }
    payload = currentResearchPayload()
  }
  const invalid = researchPayloadError(payload)
  if (invalid) {
    researchError.value = invalid
    return
  }
  researchConfirmPayload.value = payload
  researchConfirmVisible.value = true
}

async function submitResearch() {
  if (researchSubmitting.value) return
  const payload = researchConfirmPayload.value
  if (!payload) {
    researchConfirmVisible.value = false
    return
  }
  const invalid = researchPayloadError(payload)
  if (invalid) {
    researchConfirmVisible.value = false
    researchConfirmPayload.value = undefined
    researchError.value = `${invalid} 请修改后重新确认。`
    return
  }
  researchSubmitting.value = true
  researchError.value = ''
  researchResult.value = undefined
  researchLastAttempt.value = payload
  try {
    const result = await runControlledResearch({
      fixtureId: payload.fixtureId,
      side: payload.side,
      question: payload.question,
      executionId: payload.executionId,
      reason: payload.reason
    })
    researchResult.value = result
    researchLastAttempt.value = undefined
    researchConfirmVisible.value = false
    researchConfirmPayload.value = undefined
    researchForm.executionId = newExecutionId()
    if (canReadResearch) {
      await loadResearchSummary()
      await loadPendingDispatches()
      if (reviewsLoaded.value) await loadResearchReviews()
    }
  } catch (cause: any) {
    researchConfirmVisible.value = false
    researchConfirmPayload.value = undefined
    const reason = cause?.message ? String(cause.message) : '补查请求未完成'
    researchError.value = `${reason}。草稿与执行号已保留，请点击“重试上次请求”复用原执行号。`
  } finally {
    researchSubmitting.value = false
  }
}

function onResearchConfirmClosed() {
  if (!researchSubmitting.value) researchConfirmPayload.value = undefined
}

onMounted(() => {
  refresh()
  if (canReadResearch) {
    loadResearchSummary()
    loadPendingDispatches()
  }
})
</script>

<template>
  <ContentWrap>
    <header class="cost-header">
      <div>
        <h3>研究成本与单位成本</h3>
        <p class="cost-sub">按北京时间统计，只读查看预留、待核、结算与对账差异。</p>
      </div>
      <el-button v-if="summary" :loading="loading" @click="refresh">刷新数据</el-button>
    </header>

    <form class="cost-tools" @submit.prevent="refresh">
      <el-date-picker
        v-model="range"
        type="daterange"
        value-format="YYYY-MM-DD"
        format="YYYY-MM-DD"
        range-separator="至"
        start-placeholder="开始日期"
        end-placeholder="结束日期"
        :clearable="false"
        :disabled="loading"
        unlink-panels
        aria-label="统计日期范围"
      />
      <el-button type="primary" native-type="submit" :loading="loading">查询成本</el-button>
    </form>
    <p v-if="error" role="alert" class="cost-error">
      {{ error }}{{ summary ? '下方保留上次查询结果。' : '' }}
    </p>

    <section aria-live="polite" :aria-busy="loading">
      <p v-if="loading && !summary">正在读取成本统计…</p>
      <template v-if="summary">
        <p class="cost-range">
          {{ summary.from }} 至 {{ summary.through }} · 北京时间 · 共
          {{ summary.dayCount }} 天
        </p>

        <section aria-label="按币种汇总" class="cost-section">
          <h4>按币种汇总</h4>
          <p class="cost-note">
            预留与待核均不计入已结算；待核金额是保留的原预留占用，不代表实际成本，未知费用不按零处理。
          </p>
          <el-table
            v-if="summary.ledger.totalsByCurrency.length"
            :data="summary.ledger.totalsByCurrency"
            size="small"
            border
            class="cost-table"
          >
            <el-table-column label="币种" min-width="76">
              <template #default="{ row }">{{ row.currency || '未记录' }}</template>
            </el-table-column>
            <el-table-column label="执行数" min-width="84" align="right">
              <template #default="{ row }">{{ fmtCount(row.executionCount) }}</template>
            </el-table-column>
            <el-table-column label="预留" min-width="130" align="right">
              <template #default="{ row }">
                <span class="cell-amount">{{ amountWithCount(row.reservedAmount, row.reservedCount) }}</span>
                <span class="cell-sub">{{ fmtCount(row.reservedCount) }} 笔</span>
              </template>
            </el-table-column>
            <el-table-column label="待核（保留占用）" min-width="150" align="right">
              <template #default="{ row }">
                <span class="cell-amount">{{ amountWithCount(row.unknownAmount, row.unknownCount) }}</span>
                <span class="cell-sub">{{ fmtCount(row.unknownCount) }} 笔</span>
              </template>
            </el-table-column>
            <el-table-column label="已结算" min-width="130" align="right">
              <template #default="{ row }">
                <span class="cell-amount">{{ amountWithCount(row.settledAmount, row.settledCount) }}</span>
                <span class="cell-sub">{{ fmtCount(row.settledCount) }} 笔</span>
              </template>
            </el-table-column>
            <el-table-column label="已释放" min-width="120" align="right">
              <template #default="{ row }">
                <span class="cell-amount">{{ amountWithCount(row.releasedAmount, row.releasedCount) }}</span>
                <span class="cell-sub">{{ fmtCount(row.releasedCount) }} 笔</span>
              </template>
            </el-table-column>
            <el-table-column label="账单金额" min-width="130" align="right">
              <template #default="{ row }">
                <span class="cell-amount">{{ amountWithCount(row.billedAmount, row.reconciledCount) }}</span>
                <span class="cell-sub">{{ fmtCount(row.reconciledCount) }} 笔已对账</span>
              </template>
            </el-table-column>
            <el-table-column label="对账差异" min-width="140" align="right">
              <template #default="{ row }">
                <span class="cell-amount">{{ row.reconciledCount ? fmtVariance(row.billingVarianceAmount) : '—' }}</span>
                <span class="cell-sub">{{ fmtCount(row.billingMismatchCount) }} 笔差异</span>
              </template>
            </el-table-column>
            <el-table-column label="状态" min-width="150">
              <template #default="{ row }">
                <el-tag
                  v-for="tag in statusTags(row)"
                  :key="tag.label"
                  :type="tag.type"
                  size="small"
                  class="status-tag"
                >
                  {{ tag.label }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
          <p v-else class="cost-empty">
            统计区间内暂无新费用台账记录（无增量），不代表费用为零。
          </p>
        </section>

        <section aria-label="重复尝试与业务请求区分" class="cost-section">
          <h4>执行尝试与业务请求</h4>
          <dl class="metric-grid">
            <div>
              <dt>执行次数</dt>
              <dd>{{ fmtCount(summary.ledger.attemptDistinction.executionCount) }}</dd>
              <span>费用台账中的执行记录数</span>
            </div>
            <div>
              <dt>业务请求数</dt>
              <dd>{{ fmtCount(summary.ledger.attemptDistinction.businessRequestCount) }}</dd>
              <span>已关联执行按业务请求去重</span>
            </div>
            <div>
              <dt>重复尝试执行</dt>
              <dd>{{ fmtCount(summary.ledger.attemptDistinction.repeatedAttemptExecutionCount) }}</dd>
              <span>同一请求的第 2 次及以后尝试</span>
            </div>
            <div>
              <dt>复用响应执行</dt>
              <dd>{{ fmtCount(summary.ledger.attemptDistinction.reusedExecutionCount) }}</dd>
              <span>复用已有响应，不重复计费</span>
            </div>
            <div>
              <dt>未关联执行的费用记录</dt>
              <dd>{{ fmtCount(summary.ledger.attemptDistinction.unlinkedExecutionCount) }}</dd>
              <span>未匹配生成执行记录，不计入请求去重</span>
            </div>
            <div>
              <dt>每次业务请求平均执行</dt>
              <dd>
                {{ summary.ledger.attemptDistinction.averageExecutionsPerLinkedBusinessRequest ?? '—' }}
              </dd>
              <span>已关联执行数 ÷ 去重业务请求数</span>
            </div>
          </dl>
          <p
            v-if="
              summary.ledger.attemptDistinction.unlinkedExecutionCount > 0 &&
              summary.ledger.attemptDistinction.executionCount > 0
            "
            class="cost-warn"
          >
            有 {{ fmtCount(summary.ledger.attemptDistinction.unlinkedExecutionCount) }}
            条费用记录未匹配到执行，按业务请求去重时未计入。
          </p>
        </section>

        <section aria-label="按路径与供应商" class="cost-section">
          <h4>按路径与供应商</h4>
          <el-table
            v-if="summary.ledger.byPathProvider.length"
            :data="summary.ledger.byPathProvider"
            size="small"
            border
            class="cost-table"
          >
            <el-table-column label="路径" min-width="120">
              <template #default="{ row }">{{ pathLabel(row.path) }}</template>
            </el-table-column>
            <el-table-column label="供应商" min-width="120">
              <template #default="{ row }">{{ providerLabel(row.provider) }}</template>
            </el-table-column>
            <el-table-column label="币种" min-width="72">
              <template #default="{ row }">{{ row.currency || '未记录' }}</template>
            </el-table-column>
            <el-table-column label="执行数" min-width="80" align="right">
              <template #default="{ row }">{{ fmtCount(row.executionCount) }}</template>
            </el-table-column>
            <el-table-column label="预留" min-width="110" align="right">
              <template #default="{ row }">
                {{ amountWithCount(row.reservedAmount, row.reservedCount) }}
              </template>
            </el-table-column>
            <el-table-column label="待核（保留占用）" min-width="130" align="right">
              <template #default="{ row }">
                {{ amountWithCount(row.unknownAmount, row.unknownCount) }}
              </template>
            </el-table-column>
            <el-table-column label="已结算" min-width="110" align="right">
              <template #default="{ row }">
                {{ amountWithCount(row.settledAmount, row.settledCount) }}
              </template>
            </el-table-column>
            <el-table-column label="对账差异" min-width="115" align="right">
              <template #default="{ row }">
                {{ row.reconciledCount ? fmtVariance(row.billingVarianceAmount) : '—' }}
              </template>
            </el-table-column>
            <el-table-column label="状态" min-width="140">
              <template #default="{ row }">
                <el-tag
                  v-for="tag in statusTags(row)"
                  :key="tag.label"
                  :type="tag.type"
                  size="small"
                  class="status-tag"
                >
                  {{ tag.label }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
          <p v-else class="cost-empty">暂无路径与供应商费用记录（无增量）。</p>
        </section>

        <section aria-label="按月份与日期" class="cost-section">
          <h4>按月与按日</h4>
          <p class="cost-note">按北京时间归集，只列出有费用台账记录的月份和日期。</p>
          <h5>按月</h5>
          <el-table
            v-if="summary.ledger.byMonth.length"
            :data="summary.ledger.byMonth"
            size="small"
            border
            class="cost-table"
          >
            <el-table-column label="月份" min-width="88">
              <template #default="{ row }">{{ row.month }}</template>
            </el-table-column>
            <el-table-column label="路径" min-width="120">
              <template #default="{ row }">{{ pathLabel(row.path) }}</template>
            </el-table-column>
            <el-table-column label="供应商" min-width="120">
              <template #default="{ row }">{{ providerLabel(row.provider) }}</template>
            </el-table-column>
            <el-table-column label="币种" min-width="72">
              <template #default="{ row }">{{ row.currency || '未记录' }}</template>
            </el-table-column>
            <el-table-column label="预留" min-width="110" align="right">
              <template #default="{ row }">
                {{ amountWithCount(row.reservedAmount, row.reservedCount) }}
              </template>
            </el-table-column>
            <el-table-column label="待核（保留占用）" min-width="130" align="right">
              <template #default="{ row }">
                {{ amountWithCount(row.unknownAmount, row.unknownCount) }}
              </template>
            </el-table-column>
            <el-table-column label="已结算" min-width="110" align="right">
              <template #default="{ row }">
                {{ amountWithCount(row.settledAmount, row.settledCount) }}
              </template>
            </el-table-column>
            <el-table-column label="对账差异" min-width="115" align="right">
              <template #default="{ row }">
                {{ row.reconciledCount ? fmtVariance(row.billingVarianceAmount) : '—' }}
              </template>
            </el-table-column>
            <el-table-column label="状态" min-width="140">
              <template #default="{ row }">
                <el-tag
                  v-for="tag in statusTags(row)"
                  :key="tag.label"
                  :type="tag.type"
                  size="small"
                  class="status-tag"
                >
                  {{ tag.label }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
          <p v-else class="cost-empty">暂无月度费用记录（无增量）。</p>

          <h5>按日</h5>
          <el-table
            v-if="summary.ledger.byDay.length"
            :data="summary.ledger.byDay"
            size="small"
            border
            max-height="420"
            class="cost-table"
          >
            <el-table-column label="日期" min-width="102">
              <template #default="{ row }">{{ row.day }}</template>
            </el-table-column>
            <el-table-column label="路径" min-width="120">
              <template #default="{ row }">{{ pathLabel(row.path) }}</template>
            </el-table-column>
            <el-table-column label="供应商" min-width="120">
              <template #default="{ row }">{{ providerLabel(row.provider) }}</template>
            </el-table-column>
            <el-table-column label="币种" min-width="72">
              <template #default="{ row }">{{ row.currency || '未记录' }}</template>
            </el-table-column>
            <el-table-column label="预留" min-width="110" align="right">
              <template #default="{ row }">
                {{ amountWithCount(row.reservedAmount, row.reservedCount) }}
              </template>
            </el-table-column>
            <el-table-column label="待核（保留占用）" min-width="130" align="right">
              <template #default="{ row }">
                {{ amountWithCount(row.unknownAmount, row.unknownCount) }}
              </template>
            </el-table-column>
            <el-table-column label="已结算" min-width="110" align="right">
              <template #default="{ row }">
                {{ amountWithCount(row.settledAmount, row.settledCount) }}
              </template>
            </el-table-column>
            <el-table-column label="对账差异" min-width="115" align="right">
              <template #default="{ row }">
                {{ row.reconciledCount ? fmtVariance(row.billingVarianceAmount) : '—' }}
              </template>
            </el-table-column>
            <el-table-column label="状态" min-width="140">
              <template #default="{ row }">
                <el-tag
                  v-for="tag in statusTags(row)"
                  :key="tag.label"
                  :type="tag.type"
                  size="small"
                  class="status-tag"
                >
                  {{ tag.label }}
                </el-tag>
              </template>
            </el-table-column>
          </el-table>
          <p v-else class="cost-empty">暂无日度费用记录（无增量）。</p>
        </section>

        <section aria-label="单位成本与分母" class="cost-section">
          <h4>单位成本与分母</h4>

          <div class="denominator-block">
            <h5>个人研究回答 · 每次成功交付成本</h5>
            <dl class="metric-grid compact">
              <div>
                <dt>成功交付回答</dt>
                <dd>{{ fmtCount(summary.personalAnswerCost.denominator.deliveredAnswers) }}</dd>
                <span>答案与引用均非空的已完成个人回答</span>
              </div>
              <div>
                <dt>复用交付回答</dt>
                <dd>{{ fmtCount(summary.personalAnswerCost.denominator.reusedDeliveredAnswers) }}</dd>
                <span>复用已有响应，不重复计费</span>
              </div>
              <div>
                <dt>已关联费用回答</dt>
                <dd>{{ fmtCount(summary.personalAnswerCost.denominator.ledgerLinkedAnswers) }}</dd>
                <span>可覆盖到新费用台账的执行</span>
              </div>
              <div>
                <dt>未覆盖回答</dt>
                <dd>{{ fmtCount(summary.personalAnswerCost.denominator.uncoveredDeliveredAnswers) }}</dd>
                <span>未关联新费用台账，不按零成本计</span>
              </div>
            </dl>
            <el-table
              v-if="summary.personalAnswerCost.currencies.length"
              :data="summary.personalAnswerCost.currencies"
              size="small"
              border
              class="cost-table"
            >
              <el-table-column label="币种" min-width="76">
                <template #default="{ row }">{{ row.currency || '未记录' }}</template>
              </el-table-column>
              <el-table-column label="覆盖交付回答" min-width="112" align="right">
                <template #default="{ row }">{{ fmtCount(row.coveredDeliveredAnswers) }}</template>
              </el-table-column>
              <el-table-column label="预留" min-width="110" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.reservedAmount, row.reservedCount) }}
                </template>
              </el-table-column>
              <el-table-column label="待核（保留占用）" min-width="130" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.unknownAmount, row.unknownCount) }}
                </template>
              </el-table-column>
              <el-table-column label="已结算" min-width="110" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.settledAmount, row.settledCount) }}
                </template>
              </el-table-column>
              <el-table-column label="每次交付成本" min-width="130" align="right">
                <template #default="{ row }">
                  <span class="cell-amount">{{ answerCostText(row) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="状态" min-width="140">
                <template #default="{ row }">
                  <el-tag
                    v-for="tag in statusTags(row)"
                    :key="tag.label"
                    :type="tag.type"
                    size="small"
                    class="status-tag"
                  >
                    {{ tag.label }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
            <p v-else class="cost-empty">暂无个人信息回答费用分母或无增量记录。</p>
            <ul v-if="summary.personalAnswerCost.gaps.length" class="gap-list">
              <li v-for="(gap, index) in summary.personalAnswerCost.gaps" :key="index">
                {{ cleanGap(gap) }}
              </li>
            </ul>
          </div>

          <div class="denominator-block">
            <h5>公开报告 · 每千次阅读成本</h5>
            <dl class="metric-grid compact">
              <div>
                <dt>公开报告阅读</dt>
                <dd>{{ fmtCount(summary.perThousandReads.reportReads) }}</dd>
                <span>统计区间内的阅读事件数</span>
              </div>
              <div>
                <dt>阅读会话</dt>
                <dd>{{ fmtCount(summary.perThousandReads.readSessions) }}</dd>
                <span>按会话去重</span>
              </div>
              <div>
                <dt>状态</dt>
                <dd>
                  <el-tag :type="summary.perThousandReads.noIncrement ? 'info' : 'success'" size="small">
                    {{ summary.perThousandReads.noIncrement ? '无增量' : '已有统计口径' }}
                  </el-tag>
                </dd>
                <span>仅公开报告页阅读，会员私有阅读不计入</span>
              </div>
            </dl>
            <p class="cost-note">阅读记录覆盖公开报告页，不等同全部阅读量。</p>
            <el-table
              v-if="summary.perThousandReads.currencies.length"
              :data="summary.perThousandReads.currencies"
              size="small"
              border
              class="cost-table"
            >
              <el-table-column label="币种" min-width="76">
                <template #default="{ row }">{{ row.currency || '未记录' }}</template>
              </el-table-column>
              <el-table-column label="已结算" min-width="110" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.settledAmount, row.settledCount) }}
                </template>
              </el-table-column>
              <el-table-column label="待核（保留占用）" min-width="130" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.unknownAmount, row.unknownCount) }}
                </template>
              </el-table-column>
              <el-table-column label="预留" min-width="110" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.reservedAmount, row.reservedCount) }}
                </template>
              </el-table-column>
              <el-table-column label="每千次阅读成本" min-width="135" align="right">
                <template #default="{ row }">
                  <span class="cell-amount">{{ readCostText(row, summary.perThousandReads.reportReads) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="状态" min-width="140">
                <template #default="{ row }">
                  <el-tag
                    v-for="tag in statusTags(row)"
                    :key="tag.label"
                    :type="tag.type"
                    size="small"
                    class="status-tag"
                  >
                    {{ tag.label }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
            <p v-else class="cost-empty">暂无公开报告费用记录（无增量）。</p>
            <ul v-if="summary.perThousandReads.gaps.length" class="gap-list">
              <li v-for="(gap, index) in summary.perThousandReads.gaps" :key="index">
                {{ cleanGap(gap) }}
              </li>
            </ul>
          </div>

          <div class="denominator-block">
            <h5>每场比赛成本</h5>
            <p class="cost-note">
              分母为统计区间内实际有未释放研究消耗且可归属到比赛的唯一比赛；平台发布按期次标识查发布记录，其他路径按执行号经报告任务归属。已释放记录不计入分母；未结算、待核或存在未归属记录时不给单位成本，避免报低。
            </p>
            <dl class="metric-grid compact" aria-label="按场次成本分母">
              <div>
                <dt>区间场次分母</dt>
                <dd>{{ fmtCount(summary.perMatch.denominator.matchCount) }}</dd>
                <span>未释放且可归属的唯一比赛</span>
              </div>
              <div>
                <dt>未释放费用记录</dt>
                <dd>{{ fmtCount(summary.perMatch.denominator.activeExecutionCount) }}</dd>
                <span>
                  可归属 {{ fmtCount(summary.perMatch.denominator.attributedActiveExecutionCount) }} 条 ·
                  未归属 {{ fmtCount(summary.perMatch.denominator.unattributedActiveExecutionCount) }} 条
                </span>
              </div>
              <div>
                <dt>归属来源</dt>
                <dd>
                  发布 {{ fmtCount(summary.perMatch.denominator.platformAttributedActiveExecutionCount) }} ·
                  任务 {{ fmtCount(summary.perMatch.denominator.taskAttributedActiveExecutionCount) }}
                </dd>
                <span>按未释放费用记录条数</span>
              </div>
              <div>
                <dt>每日销售核准数量</dt>
                <dd>
                  <el-tag
                    :type="summary.perMatch.salesApproval.complete ? 'success' : 'warning'"
                    size="small"
                  >
                    {{ summary.perMatch.salesApproval.complete ? '全部已知' : '含未知' }}
                  </el-tag>
                </dd>
                <span>
                  已知 {{ fmtCount(summary.perMatch.salesApproval.knownDayCount) }} 天 · 未知
                  {{ fmtCount(summary.perMatch.salesApproval.unknownDayCount) }} 天
                </span>
              </div>
            </dl>

            <p class="cost-note">分币种分路径实计（区间合计）</p>
            <el-table
              v-if="summary.perMatch.currencies.length"
              :data="summary.perMatch.currencies"
              size="small"
              border
              class="cost-table"
            >
              <el-table-column label="路径" min-width="120">
                <template #default="{ row }">{{ pathLabel(row.path) }}</template>
              </el-table-column>
              <el-table-column label="币种" min-width="72">
                <template #default="{ row }">{{ row.currency || '未记录' }}</template>
              </el-table-column>
              <el-table-column label="场次分母" min-width="86" align="right">
                <template #default="{ row }">{{ fmtCount(row.matchCount) }}</template>
              </el-table-column>
              <el-table-column label="预留" min-width="115" align="right">
                <template #default="{ row }">
                  <span class="cell-amount">{{ amountWithCount(row.reservedAmount, row.reservedCount) }}</span>
                  <span class="cell-sub">{{ fmtCount(row.reservedCount) }} 笔</span>
                </template>
              </el-table-column>
              <el-table-column label="待核（保留占用）" min-width="135" align="right">
                <template #default="{ row }">
                  <span class="cell-amount">{{ amountWithCount(row.unknownAmount, row.unknownCount) }}</span>
                  <span class="cell-sub">{{ fmtCount(row.unknownCount) }} 笔</span>
                </template>
              </el-table-column>
              <el-table-column label="已结算" min-width="115" align="right">
                <template #default="{ row }">
                  <span class="cell-amount">{{ amountWithCount(row.settledAmount, row.settledCount) }}</span>
                  <span class="cell-sub">{{ fmtCount(row.settledCount) }} 笔</span>
                </template>
              </el-table-column>
              <el-table-column label="对账差异" min-width="115" align="right">
                <template #default="{ row }">
                  {{ row.reconciledCount ? fmtVariance(row.billingVarianceAmount) : '—' }}
                </template>
              </el-table-column>
              <el-table-column label="每场成本" min-width="150" align="right">
                <template #default="{ row }">
                  <span class="cell-amount">{{ matchCostText(row) }}</span>
                  <span class="cell-sub">{{ matchCostNote(row) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="状态" min-width="140">
                <template #default="{ row }">
                  <el-tag
                    :type="matchCostStateTagType(row)"
                    size="small"
                    class="status-tag"
                  >
                    {{ matchCostStateLabel(row) }}
                  </el-tag>
                  <el-tag
                    v-for="tag in statusTags(row)"
                    :key="tag.label"
                    :type="tag.type"
                    size="small"
                    class="status-tag"
                  >
                    {{ tag.label }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
            <p v-else class="cost-empty">暂无按路径与币种的场次费用记录（无增量）。</p>

            <p class="cost-note">按日场次分母与每日销售核准数量（北京时间）</p>
            <el-table
              :data="perMatchDayRows"
              size="small"
              border
              max-height="360"
              class="cost-table"
            >
              <el-table-column label="日期" min-width="102">
                <template #default="{ row }">{{ row.day }}</template>
              </el-table-column>
              <el-table-column label="场次分母" min-width="86" align="right">
                <template #default="{ row }">{{ fmtCount(row.matchCount) }}</template>
              </el-table-column>
              <el-table-column label="可归属记录" min-width="96" align="right">
                <template #default="{ row }">{{ fmtCount(row.attributedActiveExecutionCount) }}</template>
              </el-table-column>
              <el-table-column label="未归属有效记录" min-width="112" align="right">
                <template #default="{ row }">
                  {{ fmtCount(row.unattributedActiveExecutionCount) }}
                </template>
              </el-table-column>
              <el-table-column label="每日销售核准数量" min-width="190" align="right">
                <template #default="{ row }">
                  <template v-if="row.sales">
                    <span class="cell-amount">{{ salesApprovalText(row.sales) }}</span>
                    <span class="cell-sub">{{ salesApprovalNote(row.sales) }}</span>
                  </template>
                  <template v-else>
                    <span class="cell-amount">未知</span>
                    <span class="cell-sub">未返回该日数量，不按 0 处理</span>
                  </template>
                </template>
              </el-table-column>
            </el-table>

            <p class="cost-note">按月场次分母</p>
            <el-table
              v-if="summary.perMatch.monthDenominators.length"
              :data="summary.perMatch.monthDenominators"
              size="small"
              border
              class="cost-table"
            >
              <el-table-column label="月份" min-width="88">
                <template #default="{ row }">{{ row.month }}</template>
              </el-table-column>
              <el-table-column label="场次分母" min-width="86" align="right">
                <template #default="{ row }">{{ fmtCount(row.matchCount) }}</template>
              </el-table-column>
              <el-table-column label="可归属记录" min-width="96" align="right">
                <template #default="{ row }">{{ fmtCount(row.attributedActiveExecutionCount) }}</template>
              </el-table-column>
              <el-table-column label="未归属有效记录" min-width="112" align="right">
                <template #default="{ row }">
                  {{ fmtCount(row.unattributedActiveExecutionCount) }}
                </template>
              </el-table-column>
              <el-table-column label="已释放记录" min-width="96" align="right">
                <template #default="{ row }">{{ fmtCount(row.releasedCount) }}</template>
              </el-table-column>
            </el-table>

            <p class="cost-note">按日路径与币种实计</p>
            <el-table
              v-if="summary.perMatch.byDayCurrencies.length"
              :data="summary.perMatch.byDayCurrencies"
              size="small"
              border
              max-height="360"
              class="cost-table"
            >
              <el-table-column label="日期" min-width="102">
                <template #default="{ row }">{{ row.day }}</template>
              </el-table-column>
              <el-table-column label="路径" min-width="110">
                <template #default="{ row }">{{ pathLabel(row.path) }}</template>
              </el-table-column>
              <el-table-column label="币种" min-width="68">
                <template #default="{ row }">{{ row.currency || '未记录' }}</template>
              </el-table-column>
              <el-table-column label="场次分母" min-width="82" align="right">
                <template #default="{ row }">{{ fmtCount(row.matchCount) }}</template>
              </el-table-column>
              <el-table-column label="预留" min-width="105" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.reservedAmount, row.reservedCount) }}
                </template>
              </el-table-column>
              <el-table-column label="待核（保留占用）" min-width="125" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.unknownAmount, row.unknownCount) }}
                </template>
              </el-table-column>
              <el-table-column label="已结算" min-width="105" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.settledAmount, row.settledCount) }}
                </template>
              </el-table-column>
              <el-table-column label="每场成本" min-width="145" align="right">
                <template #default="{ row }">
                  <span class="cell-amount">{{ matchCostText(row) }}</span>
                  <span class="cell-sub">{{ matchCostNote(row) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="状态" min-width="130">
                <template #default="{ row }">
                  <el-tag :type="matchCostStateTagType(row)" size="small" class="status-tag">
                    {{ matchCostStateLabel(row) }}
                  </el-tag>
                  <el-tag
                    v-for="tag in statusTags(row)"
                    :key="tag.label"
                    :type="tag.type"
                    size="small"
                    class="status-tag"
                  >
                    {{ tag.label }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
            <p v-else class="cost-empty">暂无按日路径与币种费用记录（无增量）。</p>

            <p class="cost-note">按月路径与币种实计</p>
            <el-table
              v-if="summary.perMatch.byMonthCurrencies.length"
              :data="summary.perMatch.byMonthCurrencies"
              size="small"
              border
              class="cost-table"
            >
              <el-table-column label="月份" min-width="88">
                <template #default="{ row }">{{ row.month }}</template>
              </el-table-column>
              <el-table-column label="路径" min-width="110">
                <template #default="{ row }">{{ pathLabel(row.path) }}</template>
              </el-table-column>
              <el-table-column label="币种" min-width="68">
                <template #default="{ row }">{{ row.currency || '未记录' }}</template>
              </el-table-column>
              <el-table-column label="场次分母" min-width="82" align="right">
                <template #default="{ row }">{{ fmtCount(row.matchCount) }}</template>
              </el-table-column>
              <el-table-column label="预留" min-width="105" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.reservedAmount, row.reservedCount) }}
                </template>
              </el-table-column>
              <el-table-column label="待核（保留占用）" min-width="125" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.unknownAmount, row.unknownCount) }}
                </template>
              </el-table-column>
              <el-table-column label="已结算" min-width="105" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.settledAmount, row.settledCount) }}
                </template>
              </el-table-column>
              <el-table-column label="每场成本" min-width="145" align="right">
                <template #default="{ row }">
                  <span class="cell-amount">{{ matchCostText(row) }}</span>
                  <span class="cell-sub">{{ matchCostNote(row) }}</span>
                </template>
              </el-table-column>
              <el-table-column label="状态" min-width="130">
                <template #default="{ row }">
                  <el-tag :type="matchCostStateTagType(row)" size="small" class="status-tag">
                    {{ matchCostStateLabel(row) }}
                  </el-tag>
                  <el-tag
                    v-for="tag in statusTags(row)"
                    :key="tag.label"
                    :type="tag.type"
                    size="small"
                    class="status-tag"
                  >
                    {{ tag.label }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
            <p v-else class="cost-empty">暂无按月路径与币种费用记录（无增量）。</p>

            <p class="cost-note">{{ summary.perMatch.salesApproval.note }}</p>
            <ul v-if="summary.perMatch.gaps.length" class="gap-list">
              <li v-for="(gap, index) in summary.perMatch.gaps" :key="index">
                {{ cleanGap(gap) }}
              </li>
            </ul>
          </div>

          <div class="denominator-block">
            <h5>每期成本</h5>
            <p class="cost-note">
              按费用台账登记的期次拆分，不另造期次分母。
              <el-tag :type="summary.perPeriod.noIncrement ? 'info' : 'success'" size="small" class="status-tag">
                {{ summary.perPeriod.noIncrement ? '无增量' : `共 ${summary.perPeriod.periodCount} 期` }}
              </el-tag>
            </p>
            <el-table
              v-if="summary.ledger.byPeriod.length"
              :data="summary.ledger.byPeriod"
              size="small"
              border
              class="cost-table"
            >
              <el-table-column label="期次" min-width="110">
                <template #default="{ row }">{{ row.periodKey || '未登记' }}</template>
              </el-table-column>
              <el-table-column label="路径" min-width="120">
                <template #default="{ row }">{{ pathLabel(row.path) }}</template>
              </el-table-column>
              <el-table-column label="供应商" min-width="120">
                <template #default="{ row }">{{ providerLabel(row.provider) }}</template>
              </el-table-column>
              <el-table-column label="币种" min-width="72">
                <template #default="{ row }">{{ row.currency || '未记录' }}</template>
              </el-table-column>
              <el-table-column label="预留" min-width="110" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.reservedAmount, row.reservedCount) }}
                </template>
              </el-table-column>
              <el-table-column label="待核（保留占用）" min-width="130" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.unknownAmount, row.unknownCount) }}
                </template>
              </el-table-column>
              <el-table-column label="已结算" min-width="110" align="right">
                <template #default="{ row }">
                  {{ amountWithCount(row.settledAmount, row.settledCount) }}
                </template>
              </el-table-column>
              <el-table-column label="对账差异" min-width="115" align="right">
                <template #default="{ row }">
                  {{ row.reconciledCount ? fmtVariance(row.billingVarianceAmount) : '—' }}
                </template>
              </el-table-column>
              <el-table-column label="状态" min-width="140">
                <template #default="{ row }">
                  <el-tag
                    v-for="tag in statusTags(row)"
                    :key="tag.label"
                    :type="tag.type"
                    size="small"
                    class="status-tag"
                  >
                    {{ tag.label }}
                  </el-tag>
                </template>
              </el-table-column>
            </el-table>
            <p v-else class="cost-empty">暂无期次费用记录（无增量）。</p>
          </div>
        </section>

        <section aria-label="模型调用技术指标" class="cost-section">
          <h4>模型调用技术指标</h4>
          <p class="cost-note">
            按北京时间日汇总请求量、复用、响应、回执覆盖与异常；可证 Token 仅统计供应方明确返回的用量回执，未回报保持未知，不按零处理。本板块不计费用，费用仅按上方研究费用台账查看，未决不按零计。
          </p>
          <dl class="metric-grid compact">
            <div>
              <dt>发起调用</dt>
              <dd>{{ fmtCount(summary.modelActivity.totals.startedCalls) }}</dd>
              <span>含失败调用</span>
            </div>
            <div>
              <dt>复用响应</dt>
              <dd>{{ fmtCount(summary.modelActivity.totals.reusedResponses) }}</dd>
              <span>不计入发起调用</span>
            </div>
            <div>
              <dt>收到响应</dt>
              <dd>{{ fmtCount(summary.modelActivity.totals.httpResponses) }}</dd>
              <span>
                非成功响应 {{ fmtCount(summary.modelActivity.totals.httpErrors) }} 次 · 传输失败
                {{ fmtCount(summary.modelActivity.totals.transportFailures) }} 次
              </span>
            </div>
            <div>
              <dt>用量回执覆盖与可证 Token</dt>
              <dd>{{ activityTokens(summary.modelActivity.totals.totalTokens) }}</dd>
              <span>
                有用量回执 {{ fmtCount(summary.modelActivity.totals.tokenReports) }} 次 / 收到响应
                {{ fmtCount(summary.modelActivity.totals.httpResponses) }} 次
              </span>
            </div>
          </dl>
          <el-table
            v-if="summary.modelActivity.days.length"
            :data="summary.modelActivity.days"
            size="small"
            border
            max-height="360"
            class="cost-table"
          >
            <el-table-column label="日期" min-width="100">
              <template #default="{ row }">{{ row.day }}</template>
            </el-table-column>
            <el-table-column label="发起调用" min-width="90" align="right">
              <template #default="{ row }">{{ fmtCount(row.startedCalls) }}</template>
            </el-table-column>
            <el-table-column label="复用响应" min-width="90" align="right">
              <template #default="{ row }">{{ fmtCount(row.reusedResponses) }}</template>
            </el-table-column>
            <el-table-column label="收到响应" min-width="90" align="right">
              <template #default="{ row }">{{ fmtCount(row.httpResponses) }}</template>
            </el-table-column>
            <el-table-column label="异常响应" min-width="110" align="right">
              <template #default="{ row }">
                {{ fmtCount(row.httpErrors + row.transportFailures) }}
                <span class="cell-sub">
                  非成功 {{ fmtCount(row.httpErrors) }} · 传输失败 {{ fmtCount(row.transportFailures) }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="用量回执覆盖" min-width="125" align="right">
              <template #default="{ row }">
                <span class="cell-amount">{{ fmtCount(row.tokenReports) }} 次</span>
                <span class="cell-sub">收到响应 {{ fmtCount(row.httpResponses) }} 次</span>
              </template>
            </el-table-column>
            <el-table-column label="可证 Token" min-width="115" align="right">
              <template #default="{ row }">{{ activityTokens(row.totalTokens) }}</template>
            </el-table-column>
          </el-table>
          <p v-else class="cost-empty">统计区间内暂无模型调用技术指标记录（无增量）。</p>
        </section>

        <section v-hasPermi="['caiyi:ops:query']" aria-label="公开研究增量汇总" class="cost-section">
          <header class="research-head">
            <div>
              <h4>公开研究增量</h4>
              <p class="cost-note">
                按预置问题与币种汇总评估台账；有效新增、无新增、成本待核分开显示，未知成本不按零计。
              </p>
            </div>
            <el-button :loading="researchSummaryLoading" @click="loadResearchSummary">刷新增量</el-button>
          </header>
          <p v-if="researchSummaryError" role="alert" class="cost-error">{{ researchSummaryError }}</p>
          <el-table
            v-if="researchSummary.length"
            :data="researchSummary"
            size="small"
            border
            class="cost-table"
          >
            <el-table-column label="问题" min-width="100">
              <template #default="{ row }">{{ questionLabel(row.question) }}</template>
            </el-table-column>
            <el-table-column label="币种" min-width="72">
              <template #default="{ row }">{{ row.currency || '未记录' }}</template>
            </el-table-column>
            <el-table-column label="执行" min-width="70" align="right">
              <template #default="{ row }">{{ fmtCount(row.executions) }}</template>
            </el-table-column>
            <el-table-column label="检索前 / 后事实" min-width="120" align="right">
              <template #default="{ row }">
                {{ fmtCount(row.beforeFacts) }} / {{ fmtCount(row.afterFacts) }}
              </template>
            </el-table-column>
            <el-table-column label="有效新增" min-width="90" align="right">
              <template #default="{ row }">{{ fmtCount(row.addedFacts) }}</template>
            </el-table-column>
            <el-table-column label="状态" min-width="160">
              <template #default="{ row }">
                <el-tag
                  :type="row.addedFacts > 0 ? 'success' : 'info'"
                  size="small"
                  class="status-tag"
                >
                  {{ row.addedFacts > 0 ? '有效新增' : '无新增' }}
                </el-tag>
                <el-tag
                  v-if="row.pendingVerification > 0 || row.costPendingCount > 0"
                  type="warning"
                  size="small"
                  class="status-tag"
                >
                  待核
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="证据组 / 误报 / 待核" min-width="145" align="right">
              <template #default="{ row }">
                {{ fmtCount(row.evidenceGroups) }} / {{ fmtCount(row.falsePositives) }} /
                {{ fmtCount(row.pendingVerification) }}
              </template>
            </el-table-column>
            <el-table-column label="增量成本" min-width="175" align="right">
              <template #default="{ row }">
                <span class="cell-amount">{{ summaryCostText(row) }}</span>
                <span class="cell-sub">{{ summaryCostNote(row) }}</span>
              </template>
            </el-table-column>
          </el-table>
          <p v-else-if="!researchSummaryLoading" class="cost-empty">
            暂无公开研究增量记录（无增量）。
          </p>
        </section>

        <section v-hasPermi="['caiyi:ops:query']" aria-label="待核补查执行" class="cost-section">
          <header class="research-head">
            <div>
              <h4>待核补查执行</h4>
              <p class="cost-note">
                仅展示占用中的待核补查执行；此类执行禁止重复外发。请勿换新执行号重复提交，如需处理请按原执行号核对后续处置。仅展示执行号、问题类别、原因与占用时间，不展示外链、检索词或正文。
              </p>
            </div>
            <el-button :loading="pendingLoading" @click="loadPendingDispatches">刷新待核</el-button>
          </header>
          <p v-if="pendingError" role="alert" class="cost-error">{{ pendingError }}</p>
          <el-table
            v-if="pendingDispatches.length"
            :data="pendingDispatches"
            size="small"
            border
            class="cost-table"
          >
            <el-table-column label="执行号" min-width="290">
              <template #default="{ row }">
                <span class="mono">{{ row.executionId }}</span>
              </template>
            </el-table-column>
            <el-table-column label="问题类别" min-width="100">
              <template #default="{ row }">{{ questionLabel(row.question) }}</template>
            </el-table-column>
            <el-table-column label="结果 / 原因" min-width="170">
              <template #default="{ row }">
                {{ researchReasonLabel(row.resultReason) }}
              </template>
            </el-table-column>
            <el-table-column label="占用时间" min-width="160">
              <template #default="{ row }">{{ beijingTime(row.reservedAt) }}</template>
            </el-table-column>
            <el-table-column label="操作约束" min-width="130">
              <template #default>
                <el-tag type="warning" size="small">禁止重复外发</el-tag>
              </template>
            </el-table-column>
          </el-table>
          <p v-else-if="!pendingLoading && !pendingError" class="cost-empty">
            当前没有占用中的待核补查执行。
          </p>
        </section>

        <section v-hasPermi="['caiyi:ops:query']" aria-label="待核单页线索与运营核实" class="cost-section">
          <header class="research-head">
            <div>
              <h4>待核单页线索与运营核实</h4>
              <p class="cost-note">
                按需加载已有单页线索的预留及事后核实状态，待核在前；仅展示来源域、定位摘要、来源组、时间与核实结论等安全元数据，不展示网页标题、正文或外部链接，不提供引流入口。
              </p>
              <p class="cost-note">
                仅“待核”且来源域、定位摘要、来源组、发布时间与采集时间完整的线索可提交。核实原因必填 1~400 字；采纳仅可填写已在授权公告表中独立核实的真实公告编号，不得填写网址、标题或正文；误报与不采纳不得带公告编号。已核实结论保留原记录，不能改判。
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
              <el-table-column label="截止时间" min-width="160">
                <template #default="{ row }">{{ beijingTime(row.cutoffAt) }}</template>
              </el-table-column>
              <el-table-column label="来源域 / 来源组" min-width="160">
                <template #default="{ row }">
                  {{ row.originalDomain || '未记录' }}
                  <span class="cell-sub">来源组：{{ row.sourceGroup || '未记录' }}</span>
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
                提交后将保留原核实记录，仅已有研究结果登记的待核线索可提交；不同结论或公告证据不匹配会冲突。采纳公告编号须为授权公告记录中未撤销的真实编号，不能填写网址、标题或正文；服务端会核验公告与线索的主体、问题、来源域、来源组、定位摘要及时间是否一致，并通过现有计划核验。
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
                  <dt>来源域</dt>
                  <dd>{{ selectedReviewClue.originalDomain || '未记录' }}</dd>
                </div>
                <div>
                  <dt>定位摘要</dt>
                  <dd class="mono digest">{{ selectedReviewClue.locatorDigest || '未记录' }}</dd>
                </div>
                <div>
                  <dt>来源组</dt>
                  <dd>{{ selectedReviewClue.sourceGroup || '未记录' }}</dd>
                </div>
                <div>
                  <dt>发布时间 / 采集时间</dt>
                  <dd>
                    {{ beijingTime(selectedReviewClue.publishedAt) }} /
                    {{ beijingTime(selectedReviewClue.availableAt) }}
                  </dd>
                </div>
                <div>
                  <dt>截止时间</dt>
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
                      placeholder="填写授权公告记录中的真实公告编号，非网址或正文"
                    />
                    <span class="field-hint">
                      仅采纳决定可填写；须已在授权公告表独立核实，不能填写网址、标题或正文。
                    </span>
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

        <section v-hasPermi="['caiyi:ops:update']" aria-label="受控公开研究补查" class="cost-section">
          <h4>受控公开研究补查</h4>
          <p class="cost-note">
            仅允许站内优先；站内不足时仅使用本机已授权的零费检索，不调用模型，不发起付费或云端检索，不展示外部正文、外链或检索词。
          </p>
          <el-form
            class="research-form"
            label-position="top"
            @submit.prevent="openResearchConfirm(false)"
          >
            <div class="research-form-grid">
              <el-form-item label="比赛标识">
                <el-input
                  v-model="researchForm.fixtureId"
                  :disabled="researchSubmitting"
                  clearable
                  placeholder="输入可信比赛标识"
                />
              </el-form-item>
              <el-form-item label="主客侧">
                <el-select v-model="researchForm.side" :disabled="researchSubmitting">
                  <el-option label="主队" value="HOME" />
                  <el-option label="客队" value="AWAY" />
                </el-select>
              </el-form-item>
              <el-form-item label="预置问题类别">
                <el-select v-model="researchForm.question" :disabled="researchSubmitting">
                  <el-option
                    v-for="item in RESEARCH_QUESTION_OPTIONS"
                    :key="item.value"
                    :label="item.label"
                    :value="item.value"
                  />
                </el-select>
              </el-form-item>
            </div>
            <el-form-item label="执行号（自动生成，重试复用）">
              <div class="execution-row">
                <el-input
                  :model-value="researchForm.executionId"
                  disabled
                  class="execution-id-input"
                />
                <el-button
                  native-type="button"
                  :disabled="researchSubmitting"
                  @click="rotateResearchExecutionId"
                >
                  换新执行号
                </el-button>
              </div>
            </el-form-item>
            <el-form-item label="补查原因（1~400 字）">
              <el-input
                v-model="researchForm.reason"
                type="textarea"
                :rows="3"
                maxlength="400"
                show-word-limit
                :disabled="researchSubmitting"
                placeholder="记录本次补查的审计原因"
              />
            </el-form-item>
            <el-form-item>
              <el-button
                type="primary"
                native-type="submit"
                :loading="researchSubmitting"
                :disabled="researchSubmitting"
              >
                发起受控补查
              </el-button>
              <el-button
                v-if="canRetryResearch"
                native-type="button"
                :loading="researchSubmitting"
                :disabled="researchSubmitting"
                @click="openResearchConfirm(true)"
              >
                重试上次请求（复用执行号）
              </el-button>
            </el-form-item>
          </el-form>
          <p v-if="researchError" role="alert" class="cost-error">{{ researchError }}</p>
          <p v-if="researchLastAttempt && canRetryResearch" class="cost-warn">
            上次提交结果未确认，可复用执行号 {{ researchLastAttempt.executionId }} 重试；编辑表单将生成新执行号。
          </p>

          <div v-if="researchResult" class="research-result" aria-live="polite">
            <h5>补查结果</h5>
            <div>
              <el-tag
                v-for="tag in researchResultTags(researchResult)"
                :key="tag.label"
                :type="tag.type"
                size="small"
                class="status-tag"
              >
                {{ tag.label }}
              </el-tag>
            </div>
            <dl class="detail-grid">
              <div>
                <dt>执行号</dt>
                <dd class="mono">{{ researchResult.executionId }}</dd>
              </div>
              <div>
                <dt>比赛标识</dt>
                <dd>{{ researchResult.fixtureId }}</dd>
              </div>
              <div>
                <dt>主客侧 / 问题类别</dt>
                <dd>
                  {{ sideLabel(researchResult.side) }} / {{ questionLabel(researchResult.question) }}
                </dd>
              </div>
              <div>
                <dt>名单状态</dt>
                <dd>{{ lineupStateLabel(researchResult.lineupState) }}</dd>
              </div>
              <div>
                <dt>完成时间</dt>
                <dd>
                  {{ beijingTime(researchResult.finishedAt || researchResult.outcome?.finishedAt) }}
                </dd>
              </div>
            </dl>
            <p v-if="researchReasonNote(researchResult)" class="cost-note">
              {{ researchReasonNote(researchResult) }}
            </p>
            <dl v-if="researchOutcome" class="metric-grid compact" aria-label="增量评估结果">
              <div>
                <dt>新增事实</dt>
                <dd>{{ fmtCount(researchOutcome.addedFacts) }}</dd>
                <span>
                  检索前 {{ fmtCount(researchOutcome.beforeFacts) }} / 检索后
                  {{ fmtCount(researchOutcome.afterFacts) }}
                </span>
              </div>
              <div>
                <dt>有无新增</dt>
                <dd>
                  <el-tag
                    :type="researchOutcome.addedFacts > 0 ? 'success' : 'info'"
                    size="small"
                  >
                    {{ researchOutcome.addedFacts > 0 ? '有效新增' : '无新增' }}
                  </el-tag>
                </dd>
                <span>采纳原因：{{ adoptionReasonLabel(researchOutcome.adoptionReason) }}</span>
              </div>
              <div>
                <dt>增量成本</dt>
                <dd>{{ outcomeCostText(researchOutcome) }}</dd>
                <span>{{ outcomeCostNote(researchOutcome) }}</span>
              </div>
              <div>
                <dt>证据组 / 误报 / 待核</dt>
                <dd>
                  {{ fmtCount(researchOutcome.evidenceGroups) }} /
                  {{ fmtCount(researchOutcome.falsePositives) }} /
                  {{ fmtCount(researchOutcome.pendingVerification) }}
                </dd>
                <span>仅展示计数，不展示正文或外链</span>
              </div>
            </dl>
            <p v-else class="cost-note">本次未生成增量评估记录（未外发或尚无结果）。</p>
            <p v-if="researchResult.plan" class="cost-note">
              计划：{{ planOutcomeLabel(researchResult.plan.outcome) }} · 站内参考
              {{ fmtCount(researchResult.plan.inSiteRefs?.length || 0) }} 条
              <template v-if="researchResult.plan.siteConflict"> · 站内存在冲突</template>
              <template v-if="researchResult.plan.rejections?.length">
                · 未采纳计划项 {{ fmtCount(researchResult.plan.rejections.length) }}
              </template>
            </p>
            <p v-if="researchResult.verification" class="cost-note">
              核验：{{ verificationOutcomeLabel(researchResult.verification.outcome) }} · 采纳组
              {{ fmtCount(researchResult.verification.accepted?.length || 0) }} · 拒绝
              {{ fmtCount(researchResult.verification.rejected?.length || 0) }} · 矛盾
              {{ fmtCount(researchResult.verification.contradictions?.length || 0) }}
            </p>
          </div>
        </section>

        <section aria-label="口径说明" class="cost-section">
          <h4>口径说明</h4>
          <ul class="note-list">
            <li>日、月与个人回答交付时间均按北京时间统计；统计区间为闭区间，最多 366 天。</li>
            <li>待核金额表示结果不明时保留的原预留占用，不代表已确认成本；已释放记录不计入成本。</li>
            <li>账单价差按账单金额减已结算金额单列；每次成本与每千阅读成本仅按已结算金额计算。</li>
            <li>复用响应不重复计费；模型调用技术指标与费用台账分开统计，费用仅按研究费用台账查看，未决不按零计。</li>
          </ul>
        </section>

        <section
          v-hasPermi="['caiyi:ops:query']"
          aria-label="逐笔费用与供应商账单核对"
          class="cost-section"
        >
          <h4>逐笔查询与供应商账单核对</h4>
          <p class="cost-note">
            按执行号精确读取单笔费用记录并核对供应商账单。仅操作费用台账，不查找会员账户，与会员扣次、权益或额度无关，也不触发模型调用。
          </p>
          <form class="reconcile-tools" @submit.prevent="loadDetail()">
            <el-input
              v-model="executionId"
              clearable
              :disabled="detailLoading || reconciling"
              placeholder="输入完整执行号精确查询"
              aria-label="执行号"
              class="execution-input"
            />
            <el-button
              type="primary"
              native-type="submit"
              :loading="detailLoading"
              :disabled="reconciling"
            >
              查询执行
            </el-button>
            <el-button
              v-if="detail"
              native-type="button"
              :disabled="detailLoading || reconciling"
              @click="loadDetail()"
            >
              重新读取
            </el-button>
          </form>
          <p v-if="detailError" role="alert" class="cost-error">{{ detailError }}</p>

          <template v-if="detail">
            <p v-if="!detailMatchesInput" role="alert" class="cost-warn">
              当前输入的执行号与下方已读取记录不一致，核对操作已锁定，请按执行号重新查询。
            </p>
            <dl class="detail-grid" aria-label="单笔费用详情">
              <div>
                <dt>执行号</dt>
                <dd class="mono">{{ detail.executionId }}</dd>
              </div>
              <div>
                <dt>路径</dt>
                <dd>{{ pathLabel(detail.path) }}</dd>
              </div>
              <div>
                <dt>供应商</dt>
                <dd>{{ providerLabel(detail.provider) }}</dd>
              </div>
              <div>
                <dt>费用状态</dt>
                <dd>
                  <el-tag size="small">{{ stateLabel(detail.state) }}</el-tag>
                </dd>
              </div>
              <div>
                <dt>对账状态</dt>
                <dd>
                  <el-tag size="small" :type="reconciliationTagType(detail.reconciliationState)">
                    {{ reconciliationLabel(detail.reconciliationState) }}
                  </el-tag>
                </dd>
              </div>
              <div>
                <dt>币种</dt>
                <dd>{{ detail.currency || '未记录' }}</dd>
              </div>
              <div>
                <dt>预留金额</dt>
                <dd class="money">{{ fmtMoney(detail.reservedAmount) }}</dd>
              </div>
              <div>
                <dt>已结算金额</dt>
                <dd class="money">{{ fmtMoney(detail.settledAmount) }}</dd>
              </div>
              <div>
                <dt>已登记账单金额</dt>
                <dd class="money">{{ fmtMoney(detail.billedAmount) }}</dd>
              </div>
              <div>
                <dt>发送时间</dt>
                <dd>{{ beijingTime(detail.dispatchedAt) }}</dd>
              </div>
              <div>
                <dt>核对时间</dt>
                <dd>{{ beijingTime(detail.reconciledAt) }}</dd>
              </div>
            </dl>

            <p v-if="reconcileBlockedReason" class="cost-note">{{ reconcileBlockedReason }}</p>
            <el-form
              v-hasPermi="['caiyi:ops:update']"
              class="reconcile-form"
              label-position="top"
              @submit.prevent="openConfirm"
            >
              <el-form-item label="执行号">
                <el-input :model-value="detail.executionId" disabled />
              </el-form-item>
              <el-form-item label="币种">
                <el-input :model-value="detail.currency" disabled />
                <span class="field-hint">币种取自费用记录，不能修改。</span>
              </el-form-item>
              <el-form-item label="供应商账单金额">
                <el-input
                  v-model="reconcileForm.billedAmount"
                  :disabled="!canReconcile"
                  inputmode="decimal"
                  placeholder="不小于 0，最多 6 位小数"
                />
              </el-form-item>
              <el-form-item label="账单参考号">
                <el-input
                  v-model="reconcileForm.billReference"
                  :disabled="!canReconcile"
                  maxlength="128"
                  show-word-limit
                  placeholder="输入供应商账单参考号"
                />
              </el-form-item>
              <el-form-item>
                <el-button
                  type="primary"
                  native-type="submit"
                  :loading="reconciling"
                  :disabled="!canReconcile || reconciling"
                >
                  核对供应商账单
                </el-button>
              </el-form-item>
            </el-form>
            <p v-if="reconcileError" role="alert" class="cost-error">{{ reconcileError }}</p>
            <p v-if="reconcileNotice" role="status" class="reconcile-success">
              {{ reconcileNotice }}
            </p>
          </template>
          <p v-else-if="!detailLoading && !detailError" class="cost-empty">
            输入执行号后可查看单笔费用，并对符合条件的待账或已结算记录核对供应商账单。
          </p>
        </section>
      </template>
    </section>
  </ContentWrap>

  <el-dialog
    v-model="researchConfirmVisible"
    title="确认发起受控公开研究补查"
    width="min(560px, 92vw)"
    :close-on-click-modal="false"
    :close-on-press-escape="!researchSubmitting"
    :show-close="!researchSubmitting"
    @closed="onResearchConfirmClosed"
  >
    <template v-if="researchConfirmPayload">
      <p class="confirm-warn">
        仅允许站内优先；站内不足时仅使用本机已授权的零费检索，不调用模型，不发起付费或云端检索，不展示外部正文、外链或检索词。请核对比赛、主客侧、预置问题与执行号；同一执行号重复提交不会重复外发。
      </p>
      <dl class="confirm-grid">
        <div>
          <dt>比赛标识</dt>
          <dd>{{ researchConfirmPayload.fixtureId }}</dd>
        </div>
        <div>
          <dt>主客侧</dt>
          <dd>{{ sideLabel(researchConfirmPayload.side) }}</dd>
        </div>
        <div>
          <dt>问题类别</dt>
          <dd>{{ questionLabel(researchConfirmPayload.question) }}</dd>
        </div>
        <div>
          <dt>执行号</dt>
          <dd class="mono">{{ researchConfirmPayload.executionId }}</dd>
        </div>
        <div>
          <dt>补查原因</dt>
          <dd>{{ researchConfirmPayload.reason }}</dd>
        </div>
      </dl>
    </template>
    <template #footer>
      <el-button :disabled="researchSubmitting" @click="researchConfirmVisible = false">
        返回检查
      </el-button>
      <el-button
        v-hasPermi="['caiyi:ops:update']"
        type="primary"
        :loading="researchSubmitting"
        :disabled="researchSubmitting"
        @click="submitResearch"
      >
        确认提交
      </el-button>
    </template>
  </el-dialog>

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
        请再次核对执行号、核实决定、公告编号与原因。仅待核且证据元数据完整的线索可提交；采纳仅可关联已在授权公告表独立核实的真实公告编号，不能填写网址或正文；误报与不采纳不得带公告编号。提交后保留原记录，不同结论将冲突，不能改判。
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
            <dt>来源域 / 来源组</dt>
            <dd>
              {{ reviewConfirmClue.originalDomain || '未记录' }} /
              {{ reviewConfirmClue.sourceGroup || '未记录' }}
            </dd>
          </div>
          <div>
            <dt>定位摘要</dt>
            <dd class="mono digest">{{ reviewConfirmClue.locatorDigest || '未记录' }}</dd>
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

  <el-dialog
    v-model="confirmVisible"
    title="确认核对供应商账单"
    width="min(560px, 92vw)"
    :close-on-click-modal="false"
    :close-on-press-escape="!reconciling"
    :show-close="!reconciling"
    @closed="onConfirmClosed"
  >
    <template v-if="pendingConfirm">
      <p class="confirm-warn">
        请再次核对执行号、币种和金额。核对仅登记供应商账单与费用台账结果，与会员扣次、权益或额度无关，不触发模型调用；提交成功后不能重复核对。
      </p>
      <dl class="confirm-grid">
        <div>
          <dt>执行号</dt>
          <dd class="mono">{{ pendingConfirm.executionId }}</dd>
        </div>
        <div>
          <dt>路径 / 供应商</dt>
          <dd>{{ pathLabel(pendingConfirm.path) }} / {{ providerLabel(pendingConfirm.provider) }}</dd>
        </div>
        <div>
          <dt>币种</dt>
          <dd>{{ pendingConfirm.currency }}</dd>
        </div>
        <div>
          <dt>预留金额</dt>
          <dd class="money">{{ fmtMoney(pendingConfirm.reservedAmount) }}</dd>
        </div>
        <div>
          <dt>已结算金额</dt>
          <dd class="money">{{ fmtMoney(pendingConfirm.settledAmount) }}</dd>
        </div>
        <div>
          <dt>本次账单金额</dt>
          <dd class="money">{{ fmtMoney(pendingConfirm.billedAmount) }}</dd>
        </div>
        <div>
          <dt>账单参考号</dt>
          <dd>{{ pendingConfirm.billReference }}</dd>
        </div>
      </dl>
    </template>
    <template #footer>
      <el-button :disabled="reconciling" @click="confirmVisible = false">返回修改</el-button>
      <el-button
        v-hasPermi="['caiyi:ops:update']"
        type="primary"
        :loading="reconciling"
        :disabled="reconciling || !canReconcile"
        @click="submitReconcile"
      >
        确认核对
      </el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.cost-header {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: flex-start;
  justify-content: space-between;
}
.cost-header h3 {
  margin: 0;
  font-size: 16px;
}
.cost-sub,
.cost-note,
.cost-range,
.cost-empty,
.cost-warn,
.metric-grid span,
.gap-list,
.note-list,
.cell-sub {
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}
.cost-sub {
  margin: 4px 0 0;
}
.cost-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin-top: 16px;
}
.cost-error,
.cost-warn {
  margin: 8px 0 0;
  color: var(--el-color-danger);
  font-size: 13px;
  line-height: 1.6;
}
.cost-range {
  margin: 12px 0;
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
.cell-amount {
  display: block;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.cell-sub {
  display: block;
  font-size: 12px;
}
.status-tag {
  margin: 2px 4px 2px 0;
}
.metric-grid {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr));
  gap: 12px;
  margin: 12px 0;
}
.metric-grid div {
  min-width: 0;
  padding: 14px 16px;
  background: var(--el-fill-color-light);
  border-radius: 6px;
}
.metric-grid.compact {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 170px), 1fr));
}
.metric-grid dt {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}
.metric-grid dd {
  margin: 6px 0;
  font-size: 22px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}
.denominator-block {
  padding-top: 8px;
}
.denominator-block + .denominator-block {
  margin-top: 18px;
  border-top: 1px dashed var(--el-border-color-lighter);
}
.gap-list,
.note-list {
  margin: 8px 0 0;
  padding-left: 20px;
}
.gap-list li,
.note-list li {
  margin: 4px 0;
  overflow-wrap: anywhere;
}
.reconcile-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 12px;
  align-items: center;
  margin: 12px 0;
}
.execution-input {
  width: min(320px, 100%);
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
.money {
  font-variant-numeric: tabular-nums;
}
.reconcile-form {
  max-width: 560px;
  margin-top: 12px;
}
.field-hint {
  display: block;
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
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
.execution-row {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  width: 100%;
}
.execution-id-input {
  flex: 1 1 260px;
  min-width: 0;
}
.research-result {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px dashed var(--el-border-color-lighter);
}
.research-result h5 {
  margin: 0 0 8px;
  font-size: 14px;
}
</style>
