<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { checkPermi } from '@/utils/permission'
import { beijingTime as time } from '../beijingTime'
import {
  describeSaleGap,
  saleAutoCheckLabel,
  saleGuidance,
  saleLabel as label,
  saleScopeLabel,
  type SaleView
} from './saleGaps'
import SaleDailyAudit from './SaleDailyAudit.vue'

const emit = defineEmits<{ plans: [fixtureId: string]; reconciled: [] }>()
const message = useMessage()

const day = ref(time(Date.now()).slice(0, 10))
const observation = ref('')
const coverage = shallowRef<IntelApi.SaleCoverage>()
const loading = ref(false)
const failed = ref(false)
const saving = ref(false)
const reconciling = ref(false)
const reviewing = ref(false)
const inventory = reactive({
  evidenceRef: '',
  total: undefined as number | undefined,
  text: ''
})
const canCorrect = checkPermi(['caiyi:ops:update'])
const correction = reactive({
  visible: false,
  row: null as IntelApi.SaleItem | null,
  observationId: '',
  observedAt: '',
  useObservedAt: true,
  action: '' as '' | 'DISABLE' | 'REBIND',
  targetFixtureId: '',
  effectiveAt: '',
  evidenceRef: '',
  reason: ''
})
const submitting = ref(false)
const submitError = ref('')
let generation = 0

const explicitObservation = computed(() => Boolean(observation.value.trim()))
const isArchiveOnly = computed(() => Boolean(coverage.value?.archiveOnly))
let viewBeforeArchive: SaleView | null = null

async function load() {
  const serial = ++generation
  const date = day.value
  const id = observation.value.trim() || undefined
  loading.value = true
  failed.value = false
  coverage.value = undefined
  try {
    const result = await IntelApi.getSaleCoverage(date, id)
    if (serial !== generation) return
    if (
      result.businessDate !== date ||
      (id && result.observationId && result.observationId !== id)
    ) {
      throw new Error('销售日或观察号不符')
    }
    coverage.value = result
    if (result.archiveOnly) {
      reviewing.value = false
      correction.visible = false
      if (view.value !== 'ALL') {
        viewBeforeArchive = view.value
        view.value = 'ALL'
      }
    } else if (viewBeforeArchive) {
      view.value = viewBeforeArchive
      viewBeforeArchive = null
    }
  } catch {
    if (serial === generation) failed.value = true
  } finally {
    if (serial === generation) loading.value = false
  }
}

async function reconcile() {
  if (saving.value || !coverage.value || observation.value.trim() || coverage.value.archiveOnly) return
  saving.value = true
  reconciling.value = true
  try {
    await IntelApi.reconcileSales(coverage.value.businessDate)
    emit('reconciled')
    await load()
    if (!failed.value) message.success('当日销售归属已重核并刷新')
  } finally {
    reconciling.value = false
    saving.value = false
  }
}

function startReview() {
  if (saving.value || !coverage.value || coverage.value.groupCount == null || coverage.value.archiveOnly) return
  Object.assign(inventory, { evidenceRef: '', total: undefined, text: '' })
  reviewing.value = true
}

const inventoryStats = computed(() => {
  const lines = inventory.text
    .trim()
    .split(/\r?\n/)
    .map(line => line.trim())
    .filter(Boolean)
  const parsed = lines.map((line, index) => {
    const [saleId, number, ...other] = line.split(/[\s,，]+/)
    const valid =
      !other.length &&
      /^[1-9]\d{0,15}$/.test(saleId || '') &&
      /^周[一二三四五六日]\d{3}$/.test(number || '')
    return { index: index + 1, saleId, number, valid }
  })
  const invalidLines = parsed.filter(item => !item.valid).map(item => item.index)
  const validItems = parsed.filter(item => item.valid)
  const hasDuplicate =
    new Set(validItems.map(i => i.saleId)).size !== validItems.length ||
    new Set(validItems.map(i => i.number)).size !== validItems.length
  return {
    count: lines.length,
    invalidLines,
    hasDuplicate,
    countMatches: inventory.total != null && lines.length === inventory.total
  }
})

async function review() {
  const sale = coverage.value
  if (
    saving.value ||
    !sale?.observationId ||
    !sale.observedAt ||
    sale.groupCount == null ||
    sale.archiveOnly
  )
    return
  const evidenceRef = inventory.evidenceRef.trim()
  if (!/^(OFFICIAL_LIST|OFFICIAL_RECORD)\/[A-Za-z0-9_-]{4,128}$/.test(evidenceRef)) {
    return message.error('请用 OFFICIAL_LIST/ 或 OFFICIAL_RECORD/ 加 4 到 128 位凭证编号')
  }
  const items = inventory.text
    .trim()
    .split(/\r?\n/)
    .filter(line => line.trim())
    .map(line => {
      const [saleId, number, ...other] = line.trim().split(/[\s,，]+/)
      return { saleId, number: other.length ? '' : number }
    })
  if (
    items.length !== inventory.total ||
    items.some(
      i => !/^[1-9]\d{0,15}$/.test(i.saleId) || !/^周[一二三四五六日]\d{3}$/.test(i.number)
    )
  ) {
    return message.error('核对总数，每行只填官方比赛号和场次编号，以空格分隔')
  }
  if (
    new Set(items.map(i => i.saleId)).size !== items.length ||
    new Set(items.map(i => i.number)).size !== items.length
  ) {
    return message.error('独立清单有重复比赛号或场次编号')
  }
  saving.value = true
  try {
    await IntelApi.reviewSales({
      businessDate: sale.businessDate,
      observationId: sale.observationId,
      asOf: sale.observedAt,
      evidenceRef,
      total: items.length,
      items
    })
    reviewing.value = false
    observation.value = sale.observationId
    message.success('独立官方清单核对已提交并留档')
    await load()
  } finally {
    saving.value = false
  }
}

function canCorrectRow(row: IntelApi.SaleItem) {
  return (
    canCorrect &&
    !!coverage.value?.observationId &&
    !!coverage.value?.observedAt &&
    !coverage.value.archiveOnly &&
    row.currentObservation === true &&
    !row.supersededAt &&
    typeof row.bindingRevision === 'number' &&
    row.bindingRevision > 0
  )
}
function isCurrentAssessment(row: IntelApi.SaleItem, assessment: IntelApi.SaleAssessment) {
  return (
    typeof row.bindingRevision === 'number' && assessment.bindingRevision === row.bindingRevision
  )
}
function formatImpact(impact?: Record<string, number> | null) {
  const parts = Object.entries(impact || {})
    .filter(([, count]) => typeof count === 'number')
    .map(([key, count]) => `${label(key)} ${count}`)
  return parts.join('，') || '—'
}
function openCorrection(row: IntelApi.SaleItem) {
  const sale = coverage.value
  if (submitting.value || !sale?.observationId || !sale.observedAt || !canCorrectRow(row)) return
  Object.assign(correction, {
    visible: true,
    row,
    observationId: sale.observationId,
    observedAt: sale.observedAt,
    useObservedAt: true,
    action: '',
    targetFixtureId: '',
    effectiveAt: time(sale.observedAt),
    evidenceRef: '',
    reason: ''
  })
  submitError.value = ''
}
function resetEffectiveToObserved() {
  if (submitting.value || !correction.observedAt) return
  correction.useObservedAt = true
  correction.effectiveAt = time(correction.observedAt)
}
function onEffectiveAtChange(value: string) {
  const next = value || ''
  if (next !== correction.effectiveAt) {
    correction.useObservedAt = false
  }
  correction.effectiveAt = next
}

const correctionPreview = computed(() => {
  const row = correction.row
  if (!row) return ''
  const activeRequirements = (row.requirements || []).filter(r => r.state !== 'SUPERSEDED').length
  const target = correction.targetFixtureId.trim() || '待填写的新比赛'
  const actionText =
    correction.action === 'DISABLE'
      ? '停用当前错误归属'
      : correction.action === 'REBIND'
        ? `将当前归属改绑至已核实比赛 ${target}`
        : '请选择停用归属或改绑比赛'
  return `${actionText}（原归属版本 ${row.bindingRevision ?? '—'} · 当前比赛 ${row.fixtureId || '未关联比赛'}，有效应采项 ${activeRequirements} 项、已开售玩法核对 ${(row.drawCoverage || []).length} 项）。纠正生效后旧归属停用并生成新映射版本，相关应采项、计划、页面跳转、榜单样本与报告引用重算，已冻结方案、结算和报告保持原记录。`
})

function buildCorrectionPayload() {
  const sale = coverage.value
  const row = correction.row
  if (
    !sale?.observationId ||
    !row ||
    !canCorrectRow(row) ||
    correction.observationId !== sale.observationId
  ) {
    message.error('只能纠正当前最新观察中的有效归属，请重新读取')
    return
  }
  const baseRevision = row.bindingRevision
  if (typeof baseRevision !== 'number') {
    message.error('当前归属版本缺失，请重新读取')
    return
  }
  const action = correction.action
  if (action !== 'DISABLE' && action !== 'REBIND') {
    message.error('请选择停用归属或改绑比赛')
    return
  }
  const targetFixtureId = correction.targetFixtureId.trim()
  if (action === 'REBIND') {
    if (!/^f500-[1-9]\d{0,17}$/.test(targetFixtureId)) {
      message.error('请填写已核实的目标比赛编号，如 f500-1234567')
      return
    }
    if (targetFixtureId === row.fixtureId) {
      message.error('目标比赛与当前归属相同，无需改绑')
      return
    }
  }
  const evidenceRef = correction.evidenceRef.trim()
  if (!evidenceRef) {
    message.error('请填写纠正依据')
    return
  }
  const reason = correction.reason.trim()
  if (!reason) {
    message.error('请填写纠正原因')
    return
  }
  const observedAt = correction.observedAt.trim()
  const observedMs = Date.parse(observedAt)
  if (!Number.isFinite(observedMs)) {
    message.error('销售观察时间无效，请重新读取')
    return
  }
  let effectiveAt: string
  if (correction.useObservedAt) {
    if (observedMs > Date.now()) {
      message.error('生效起点不能晚于当前时间')
      return
    }
    effectiveAt = observedAt
  } else {
    const effectiveMs = Date.parse(correction.effectiveAt.trim().replace(' ', 'T') + '+08:00')
    if (!Number.isFinite(effectiveMs)) {
      message.error('请填写有效的生效起点（北京时间）')
      return
    }
    const hasSubSecond = observedMs % 1000 !== 0 || /\.\d*[1-9]/.test(observedAt)
    if (
      effectiveMs < observedMs ||
      (hasSubSecond && effectiveMs === Math.floor(observedMs / 1000) * 1000)
    ) {
      message.error(
        `生效起点不得早于销售观察时间 ${time(observedAt)}（精确值 ${observedAt}），如需使用观察时刻请点击“设为观察时间”`
      )
      return
    }
    if (effectiveMs > Date.now()) {
      message.error('生效起点不能晚于当前时间')
      return
    }
    effectiveAt = new Date(effectiveMs).toISOString()
  }
  return {
    saleId: row.saleId,
    observationId: correction.observationId,
    baseRevision,
    action,
    ...(action === 'REBIND' ? { targetFixtureId } : {}),
    effectiveAt,
    evidenceRef,
    reason
  }
}

async function submitCorrection() {
  if (submitting.value) return
  const sale = coverage.value
  const row = correction.row
  const payload = buildCorrectionPayload()
  if (!payload || !sale || !row) return
  const actionSummary =
    payload.action === 'DISABLE'
      ? '停用当前错误归属'
      : `改绑至已核实比赛 ${payload.targetFixtureId}`
  const effectiveSummary = correction.useObservedAt
    ? `${time(payload.effectiveAt)}（精确使用观察时刻 ${payload.effectiveAt}）`
    : `${time(payload.effectiveAt)}（手选，${payload.effectiveAt}）`
  submitting.value = true
  submitError.value = ''
  try {
    const consent = await ElMessageBox.confirm(
      `销售行 ${row.number}（${row.saleId}）${row.home} 对 ${row.away}。${actionSummary}。基于归属版本 ${payload.baseRevision}，生效起点 ${effectiveSummary}。影响 ${correctionPreview.value}。依据 ${payload.evidenceRef}。原因 ${payload.reason}。提交后生成新归属版本，请核对无误后确认。`,
      '确认纠正销售归属',
      { type: 'warning', confirmButtonText: '确认纠正', cancelButtonText: '取消' }
    ).then(
      () => true,
      () => false
    )
    if (!consent) return
    if (
      coverage.value !== sale ||
      correction.row !== row ||
      !canCorrectRow(row) ||
      correction.observationId !== sale.observationId
    ) {
      submitError.value = '当前观察或归属已变化，本次未提交，请关闭后重新读取当前观察。'
      return
    }
    let result: IntelApi.SaleCorrectionResult
    try {
      result = await IntelApi.correctSale(payload)
    } catch {
      submitError.value =
        '提交失败或结果未确认，草稿已保留。如原归属或观察状态已变化，请关闭后重新读取当前观察再核对提交。'
      return
    }
    correction.visible = false
    message.success(
      `已记录归属纠正 #${result.correctionId} · 新归属版本 ${result.bindingRevision}${result.fixtureId ? ' · 当前比赛 ' + result.fixtureId : ''} · 影响 ${formatImpact(result.impact)}`
    )
    await load()
  } finally {
    submitting.value = false
  }
}

const view = ref<SaleView>('GAPS')
const salesRows = computed(() =>
  (coverage.value?.list ?? []).map(row => ({
    ...row,
    gap: describeSaleGap(row)
  }))
)
const filterCounts = computed(() => {
  const rows = salesRows.value
  const current = rows.filter(row => !row.gap.historical)
  return {
    all: rows.length,
    current: current.length,
    history: rows.length - current.length,
    onSale: current.filter(row => row.saleState === 'ON_SALE').length,
    suspended: current.filter(row => row.saleState === 'SUSPENDED').length,
    notListed: current.filter(row => row.saleState === 'NOT_LISTED').length,
    unconfirmed: current.filter(row => row.saleState === 'UNCONFIRMED').length,
    gaps: current.filter(row => row.gap.hasGap).length,
    identity: current.filter(row => row.gap.identityPending).length,
    late: current.filter(row => row.gap.late).length,
    incomplete: current.filter(row => row.gap.incomplete).length
  }
})
const visibleRows = computed(() => {
  const rows = salesRows.value
  if (view.value === 'ALL') {
    return [...rows].sort(
      (left, right) => Number(left.gap.historical) - Number(right.gap.historical)
    )
  }
  return rows.filter(row => {
    const summary = row.gap
    if (summary.historical) return false
    if (view.value === 'GAPS') return summary.hasGap
    if (view.value === 'IDENTITY') return summary.identityPending
    if (view.value === 'LATE') return summary.late
    return summary.incomplete
  })
})

const isIndependentVeto = computed(
  () => coverage.value?.scope === 'MISMATCH' || coverage.value?.review?.verdict === 'MISMATCH'
)
const isAutoVerified = computed(
  () => !isIndependentVeto.value && coverage.value?.scope === 'AUTO_VERIFIED'
)
const isIndependentApproved = computed(
  () => !isIndependentVeto.value && coverage.value?.scope === 'MATCHED'
)
const needsManualReview = computed(
  () =>
    !isIndependentVeto.value &&
    !isAutoVerified.value &&
    !isIndependentApproved.value &&
    (coverage.value?.autoCheck?.state === 'REVIEW_REQUIRED' ||
      coverage.value?.scope === 'INDEPENDENT_CHECK_REQUIRED' ||
      coverage.value?.scope === 'GROUPS_UNAVAILABLE')
)
const isAutoCheckPending = computed(
  () =>
    !isIndependentVeto.value &&
    !isAutoVerified.value &&
    !isIndependentApproved.value &&
    !needsManualReview.value &&
    coverage.value?.autoCheck?.state === 'PENDING'
)
const canReconcileNow = computed(
  () =>
    canCorrect &&
    !saving.value &&
    !!coverage.value?.observationId &&
    !explicitObservation.value &&
    !coverage.value?.archiveOnly
)
const canReviewNow = computed(
  () =>
    canCorrect &&
    !saving.value &&
    coverage.value?.groupCount != null &&
    !coverage.value?.archiveOnly
)
const autoCheckSummary = computed(() => {
  const item = coverage.value?.autoCheck
  if (!item) return ''
  const parts = [saleAutoCheckLabel(item.state)]
  if (item.total != null) parts.push(`${item.total} 场`)
  if (item.observedAt) parts.push(time(item.observedAt))
  const text = parts.join(' · ')
  return item.reason ? `${text}（${label(item.reason)}）` : text
})
const auditConflicts = computed(() => coverage.value?.audit?.reconciliation?.conflicts ?? [])
const auditOnlyResults = computed(() => coverage.value?.audit?.reconciliation?.onlyResults ?? [])
const hasPostDrawAnomaly = computed(
  () => auditConflicts.value.length > 0 || auditOnlyResults.value.length > 0
)
function scrollToAuditReconciliation() {
  document
    .getElementById('sale-daily-audit-reconciliation')
    ?.scrollIntoView({ behavior: 'smooth', block: 'start' })
}

const passMetric = computed(() => {
  const sale = coverage.value
  const count = sale?.denominator
  if (!sale || sale.state !== 'OBSERVED')
    return { ready: false, blocked: false, text: '没有可核对的销售场次，暂不计算通过率' }
  if (sale.archiveOnly)
    return { ready: false, blocked: false, text: '历史归档原件不生成归属评估，不计算当前通过率' }
  if (sale.paused) return { ready: false, blocked: false, text: '采集已暂停，暂不计算通过率' }
  if (sale.scope === 'MISMATCH' || sale.review?.verdict === 'MISMATCH')
    return { ready: false, blocked: true, text: '独立核对不一致（已阻断），不计算通过率' }
  if (sale.scope !== 'MATCHED' && sale.scope !== 'AUTO_VERIFIED') {
    if (sale.autoCheck?.state === 'REVIEW_REQUIRED') {
      const reason = sale.autoCheck.reason ? `（${label(sale.autoCheck.reason)}）` : ''
      return { ready: false, blocked: false, text: `自动核对异常${reason}，待人工复核，暂不计算通过率` }
    }
    if (sale.autoCheck?.state === 'PENDING') {
      return { ready: false, blocked: false, text: '自动核对等待中，分母尚未确认，暂不计算通过率' }
    }
    return { ready: false, blocked: false, text: `${saleScopeLabel(sale.scope)}，暂不计算通过率` }
  }
  if (filterCounts.value.history)
    return { ready: false, blocked: false, text: '含历史归属，暂不计算当前通过率' }
  if (filterCounts.value.unconfirmed)
    return {
      ready: false,
      blocked: false,
      text: `存在 ${filterCounts.value.unconfirmed} 场售态待确认，暂不计算通过率`
    }
  if (count == null)
    return { ready: false, blocked: false, text: '在售分母待确认，暂不计算通过率' }
  const currentRows = salesRows.value.filter(row => !row.gap.historical)
  const onSaleRows = currentRows.filter(row => row.saleState === 'ON_SALE')
  const excludedParts = [
    filterCounts.value.suspended ? `${filterCounts.value.suspended} 场明确暂停` : '',
    filterCounts.value.notListed ? `${filterCounts.value.notListed} 场本次未列为在售` : ''
  ].filter(Boolean)
  if (count <= 0) {
    return {
      ready: false,
      blocked: false,
      text: excludedParts.length
        ? `在售分母为 0（当前仅 ${excludedParts.join('、')}），不计算通过率`
        : '在售分母为零，暂不计算通过率'
    }
  }
  if (
    count !== onSaleRows.length ||
    (sale.observedOnSale != null && count !== sale.observedOnSale)
  )
    return { ready: false, blocked: false, text: '在售分母与明确在售场数不一致，暂不计算通过率' }
  const passed = onSaleRows.filter(row => row.gap.allPublished).length
  const percent = Math.floor((passed * 1000) / count) / 10
  const basis = sale.scope === 'MATCHED' ? '独立全日核准' : '自动核对范围'
  const excludedNote = excludedParts.length ? `，不含 ${excludedParts.join('、')}` : ''
  return {
    ready: true,
    blocked: false,
    percent,
    passed,
    count,
    basis,
    text: `按${basis}在售分母：四栏均有正式内容的场次占比 ${percent}%（${passed} / ${count} 场${excludedNote}）`
  }
})
const passSummary = computed(() => passMetric.value.text)

const emptyText = computed(() => {
  if (!coverage.value?.list.length)
    return isArchiveOnly.value ? '本次归档观察的官方清单为空' : '本次观察的官方清单为空'
  if (isArchiveOnly.value) return '历史归档原件仅作只读追溯，切换到“全部”查看原件清单'
  if (!filterCounts.value.current) return '本次记录均为历史归属，切换到“全部”查阅'
  if (filterCounts.value.suspended + filterCounts.value.notListed === filterCounts.value.current)
    return '当前有效场次均为明确暂停或本次未列为在售，不计缺口；切换到“全部”查看原始清单'
  return '当前筛选无场次，切换到“全部”查看原始清单'
})

const scopeTagType = (scope?: string): 'success' | 'warning' | 'danger' | 'info' => {
  if (scope === 'MATCHED' || scope === 'AUTO_VERIFIED') return 'success'
  if (scope === 'MISMATCH') return 'danger'
  if (scope === 'INDEPENDENT_CHECK_REQUIRED' || scope === 'GROUPS_UNAVAILABLE') return 'warning'
  return 'info'
}
const autoCheckTagType = (state?: string | null): 'success' | 'warning' | 'info' => {
  if (state === 'PASSED') return 'success'
  if (state === 'REVIEW_REQUIRED') return 'warning'
  return 'info'
}
const bindingTagType = (state?: string, historical?: boolean): 'success' | 'warning' | 'danger' | 'info' => {
  if (historical || state === 'DISABLED') return 'info'
  if (state === 'VERIFIED') return 'success'
  if (state === 'CONFLICTING_IDENTITIES' || state === 'SALE_ID_MISMATCH') return 'danger'
  return 'warning'
}
const reqTagType = (state?: string): 'success' | 'warning' | 'danger' | 'info' => {
  if (state === 'PUBLISHED') return 'success'
  if (state === 'EMPTY' || state === 'SUPERSEDED') return 'info'
  if (state === 'LATE' || state === 'BLOCKED' || state === 'REJECTED') return 'danger'
  return 'warning'
}
const shortColName: Record<string, string> = {
  RANK: '积分',
  FORM: '近况',
  MEETINGS: '交锋',
  NEWS: '新闻'
}

const historyCountText = (item: IntelApi.SaleItem['drawCoverage'][number]) => {
  if (!['SINGLE', 'INITIAL_KNOWN', 'INITIAL_UNKNOWN'].includes(item.historyState)) return ''
  if (item.historyRevision == null) return ''
  return `修订 ${item.historyRevision} · ${item.historyCount} 笔`
}
const sellStatusText = (value: string | null) =>
  value === '1' ? '已开售' : value === '2' ? '暂停' : value == null || value === '' ? '未标注' : '未知'
const saleStateText = (state?: string) =>
  state === 'ON_SALE'
    ? '在售'
    : state === 'SUSPENDED'
      ? '明确暂停'
      : state === 'NOT_LISTED'
        ? '本次未列为在售'
        : '待确认'
const saleStateTagType = (state?: string): 'success' | 'info' | 'warning' =>
  state === 'ON_SALE'
    ? 'success'
    : state === 'SUSPENDED' || state === 'NOT_LISTED'
      ? 'info'
      : 'warning'

function selectObservation(observationId: string) {
  if (saving.value || loading.value) return
  observation.value = observationId
  void load()
}
function showLatest() {
  if (saving.value || loading.value) return
  observation.value = ''
  void load()
}
onMounted(load)
</script>

<template>
  <section class="sales-workspace" aria-label="赛前资料覆盖" v-loading="loading">
    <!-- Top Header & Query Toolbar -->
    <header class="sales-header">
      <div class="sales-title-area">
        <h3 class="sales-title">赛前资料覆盖与归属核查</h3>
        <template v-if="coverage">
          <el-tag v-if="coverage.archiveOnly" size="small" type="info" effect="dark">
            历史归档 · 只读
          </el-tag>
          <el-tag v-if="coverage.paused" size="small" type="warning">采集已暂停</el-tag>
          <el-tag v-if="explicitObservation" size="small" type="warning" effect="plain">
            指定观察回看
          </el-tag>
          <el-tag
            v-else-if="coverage.observationId && !coverage.archiveOnly"
            size="small"
            type="success"
            effect="plain"
          >
            最新观察
          </el-tag>
        </template>
      </div>

      <el-form class="sales-query-bar" inline @submit.prevent="load">
        <el-form-item label="销售日" class="!mb-0">
          <el-date-picker
            v-model="day"
            value-format="YYYY-MM-DD"
            class="!w-150px"
            :clearable="false"
            :disabled="saving"
            @change="
              observation = '';
              load()
            "
          />
        </el-form-item>
        <el-form-item label="观察号" class="!mb-0">
          <el-input
            v-model="observation"
            clearable
            maxlength="120"
            class="!w-230px"
            :disabled="saving"
            placeholder="留空读取最近一次观察"
            @input="
              coverage = undefined;
              generation++;
              loading = false
            "
            @clear="load"
          />
        </el-form-item>
        <el-form-item class="!mb-0 !mr-0">
          <div class="sales-action-group">
            <el-button type="primary" plain native-type="submit" :disabled="saving">
              读取观察
            </el-button>
            <el-button
              v-hasPermi="['caiyi:ops:update']"
              :loading="reconciling"
              :disabled="saving || !coverage?.observationId || explicitObservation || coverage?.archiveOnly"
              :title="
                coverage?.archiveOnly
                  ? '历史归档原件不生成归属评估，不可触发重核'
                  : explicitObservation
                    ? '回看指定观察时不可重核，请先切回最新观察'
                    : '基于最新观察重核当日归属与应采项'
              "
              @click="reconcile"
            >
              重核当日归属
            </el-button>
            <el-button
              v-hasPermi="['caiyi:ops:update']"
              :disabled="saving || coverage?.groupCount == null || coverage?.archiveOnly"
              :title="
                coverage?.archiveOnly
                  ? '历史归档原件不允许核准独立清单'
                  : '正常日默认自动核对；如需独立全日核准或异常复核，可自愿提交同刻独立官方清单'
              "
              @click="startReview"
            >
              独立清单核对
            </el-button>
          </div>
        </el-form-item>
      </el-form>
    </header>

    <!-- Error State -->
    <el-alert
      v-if="failed"
      type="error"
      show-icon
      :closable="false"
      class="mb-12px"
      title="读取失败，请核对销售日和观察号后重试"
    >
      <el-button link type="primary" :disabled="loading || saving" @click="load">
        重新读取
      </el-button>
    </el-alert>

    <template v-if="coverage">
      <!-- Paused & Replay Mode Banners -->
      <el-alert
        v-if="coverage.paused"
        type="warning"
        show-icon
        :closable="false"
        class="mb-10px"
        title="采集已暂停，保留已有记录，暂停期间不派发新任务"
      />
      <div
        v-if="coverage.archiveOnly && coverage.state !== 'NO_OBSERVATION'"
        class="replay-banner replay-banner-archive"
        role="status"
      >
        <span>
          <strong>历史归档原件（只读 · 未发布）：</strong>
          观察 <code>{{ coverage.observationId }}</code>（观察于 {{ time(coverage.observedAt) }}，发布时间为空）。
          仅以历史原件身份参与每日累计、观察差异与开奖旁证，不生成归属评估，不允许核准独立清单、纠正归属、派发或触发重核。
        </span>
        <el-button
          v-if="explicitObservation"
          size="small"
          type="primary"
          link
          :disabled="saving || loading"
          @click="showLatest"
        >
          切回最新观察
        </el-button>
      </div>
      <div
        v-else-if="explicitObservation && coverage.state !== 'NO_OBSERVATION'"
        class="replay-banner"
        role="status"
      >
        <span>
          当前固定回看观察 <code>{{ coverage.observationId }}</code>（观察于
          {{ time(coverage.observedAt) }}）。回看模式下仅供核查与自愿提交同刻独立清单，重核归属需回到最新观察。
        </span>
        <el-button size="small" type="primary" link :disabled="saving || loading" @click="showLatest">
          切回最新观察
        </el-button>
      </div>

      <div v-if="coverage.state === 'NO_OBSERVATION'" class="empty-surface">
        <el-empty description="未找到对应的官方观察，暂无当次观察清单" :image-size="56" />
        <el-alert
          v-if="hasPostDrawAnomaly"
          :type="auditConflicts.length ? 'error' : 'warning'"
          show-icon
          :closable="false"
          class="mt-10px"
          title="开奖旁证发现异常场次，请人工核查（不改动当时核对结论）"
        >
          <div class="scope-alert-body">
            <span>
              <template v-if="auditConflicts.length">
                <strong>场号冲突（{{ auditConflicts.length }} 场）：</strong>{{ auditConflicts.join('、') }}。
              </template>
              <template v-if="auditOnlyResults.length">
                <strong>仅结果留存（{{ auditOnlyResults.length }} 场）：</strong>{{ auditOnlyResults.join('、') }}。
              </template>
              后到开奖旁证不改变当时自动核对或独立核准，日期候选不按漏场处理。
            </span>
            <div class="scope-alert-actions">
              <el-button size="small" plain @click="scrollToAuditReconciliation">
                查看开奖对照
              </el-button>
            </div>
          </div>
        </el-alert>
      </div>

      <template v-else>
        <!-- Independent Veto / Auto-Check Exception Callout -->
        <el-alert
          v-if="isIndependentVeto"
          type="error"
          show-icon
          :closable="false"
          class="mb-10px"
          title="独立清单核对不一致，已阻断当前分母与发布"
        >
          <div class="scope-alert-body">
            <span>
              独立核对否决优先级高于自动核对。
              <template v-if="coverage.review">
                凭证 {{ coverage.review.evidenceRef }} · 独立清单 {{ coverage.review.total }} 场 ·
                {{ time(coverage.review.comparedAt) }}。
              </template>
              请核对官方清单差异后再重核归属或重新提交独立清单。
            </span>
            <div class="scope-alert-actions">
              <el-button
                v-if="canReconcileNow"
                size="small"
                type="danger"
                plain
                :loading="reconciling"
                @click="reconcile"
              >
                重核当日归属
              </el-button>
              <el-button
                v-if="canReviewNow"
                size="small"
                type="danger"
                @click="startReview"
              >
                重新提交独立清单
              </el-button>
              <span v-else-if="coverage.archiveOnly" class="gap-meta">
                历史归档原件只读，不提供写操作入口
              </span>
              <span v-else-if="!canCorrect" class="gap-meta">
                只读权限，需 caiyi:ops:update 权限处理
              </span>
            </div>
          </div>
        </el-alert>

        <el-alert
          v-else-if="needsManualReview"
          type="warning"
          show-icon
          :closable="false"
          class="mb-10px"
          title="自动核对异常，需人工复核确认范围"
        >
          <div class="scope-alert-body">
            <span>
              原因：{{ coverage.autoCheck?.reason ? label(coverage.autoCheck.reason) : saleScopeLabel(coverage.scope) }}。
              <template v-if="coverage.autoCheck?.observedAt || coverage.autoCheck?.total != null">
                最近自动核对
                <template v-if="coverage.autoCheck?.total != null"> {{ coverage.autoCheck.total }} 场</template>
                <template v-if="coverage.autoCheck?.observedAt">（{{ time(coverage.autoCheck.observedAt) }}）</template>。
              </template>
              请查看下方官方双源在售比对与快照自检明细，确认无误后按权限重核或提交独立清单。
            </span>
            <div class="scope-alert-actions">
              <el-button
                v-if="canReconcileNow"
                size="small"
                type="warning"
                plain
                :loading="reconciling"
                @click="reconcile"
              >
                重核当日归属
              </el-button>
              <el-button
                v-if="canReviewNow"
                size="small"
                type="warning"
                @click="startReview"
              >
                提交独立清单核对
              </el-button>
              <span v-else-if="coverage.archiveOnly" class="gap-meta">
                历史归档原件只读，不提供写操作入口
              </span>
              <span v-else-if="!canCorrect" class="gap-meta">
                只读权限，需 caiyi:ops:update 权限处理
              </span>
            </div>
          </div>
        </el-alert>

        <el-alert
          v-else-if="isAutoCheckPending"
          type="info"
          show-icon
          :closable="false"
          class="mb-10px"
          title="自动核对等待中，分母尚未确认"
        >
          <div class="scope-alert-body">
            <span>
              {{ coverage.autoCheck?.reason ? `原因：${label(coverage.autoCheck.reason)}。` : '等待官方双源自动核对完成，正常日完成后将自动按自动核对范围生效。' }}
            </span>
            <div class="scope-alert-actions">
              <el-button size="small" plain :disabled="saving || loading" @click="load">
                刷新观察
              </el-button>
              <el-button
                v-if="canReviewNow"
                size="small"
                type="primary"
                plain
                @click="startReview"
              >
                自愿提交独立清单
              </el-button>
            </div>
          </div>
        </el-alert>

        <!-- 4-Card KPI Overview -->
        <div class="sales-kpi-grid" role="status">
          <div class="kpi-card" :class="{ 'kpi-card-danger': isIndependentVeto }">
            <div class="kpi-head">
              <span>核对范围与核准方式</span>
              <el-tag size="small" :type="scopeTagType(coverage.scope)">
                {{ saleScopeLabel(coverage.scope) }}
              </el-tag>
            </div>
            <strong class="kpi-value">{{ saleScopeLabel(coverage.scope) }}</strong>
            <small v-if="coverage.autoCheck" class="kpi-sub">
              <el-tag
                size="small"
                :type="autoCheckTagType(coverage.autoCheck.state)"
                effect="plain"
                class="mr-4px"
              >
                自动核对
              </el-tag>
              {{ autoCheckSummary }}
            </small>
            <small v-if="coverage.review" class="kpi-sub">
              独立核对：{{ coverage.review.verdict === 'MISMATCH' ? '不一致（已阻断）' : coverage.review.verdict === 'MATCHED' ? '全日核准一致' : label(coverage.review.verdict) }}
              · 凭证 {{ coverage.review.evidenceRef }} · {{ coverage.review.total }} 场 ·
              {{ time(coverage.review.comparedAt) }}
            </small>
            <small v-else-if="coverage.archiveOnly" class="kpi-sub">
              历史归档原件只读，不参与自动核对生效，不可提交独立清单核对
            </small>
            <small v-else-if="isAutoVerified" class="kpi-sub">
              正常日默认按自动核对范围生效（非独立全日核准），无需强制人工；如需独立全日核准可自愿提交独立清单
            </small>
            <small v-else class="kpi-sub">
              未提交独立官方清单（正常日无需强制，异常时或需全日核准可按权限提交）
            </small>
          </div>

          <div class="kpi-card">
            <div class="kpi-head">
              <span>在售分母与场次</span>
              <span class="kpi-badge">观察 {{ coverage.observedCount ?? 0 }} 场</span>
            </div>
            <strong class="kpi-value">
              {{
                isIndependentVeto
                  ? '分母已阻断'
                  : coverage.denominator == null
                    ? '分母待确认'
                    : `在售分母 ${coverage.denominator} 场`
              }}
            </strong>
            <small class="kpi-sub">
              明确在售 <b>{{ coverage.observedOnSale ?? 0 }}</b> 场
              <template v-if="filterCounts.suspended">
                · 明确暂停 <b>{{ filterCounts.suspended }}</b> 场
              </template>
              <template v-if="filterCounts.notListed">
                · 本次未列为在售 <b>{{ filterCounts.notListed }}</b> 场
              </template>
              <template v-if="filterCounts.unconfirmed">
                · 待确认 <b>{{ filterCounts.unconfirmed }}</b> 场
              </template>
              · 当前已核准 <b>{{ coverage.boundOnSale ?? 0 }}</b> 场
              <template v-if="isIndependentApproved"> · 依据：独立全日核准</template>
              <template v-else-if="isAutoVerified"> · 依据：自动核对范围</template>
              <template v-else-if="isIndependentVeto"> · 独立核对不一致阻断</template>
              <template v-if="(filterCounts.suspended || filterCounts.notListed) && !isIndependentVeto">
                （仅明确在售计入分母）
              </template>
            </small>
          </div>

          <div class="kpi-card" :class="{ 'kpi-card-pass': passMetric.ready, 'kpi-card-danger': passMetric.blocked }">
            <div class="kpi-head">
              <span>四栏正式通过率</span>
              <el-tag
                size="small"
                :type="passMetric.blocked ? 'danger' : passMetric.ready ? 'success' : 'info'"
                effect="plain"
              >
                {{
                  passMetric.blocked
                    ? '已阻断'
                    : passMetric.ready
                      ? `${passMetric.passed} / ${passMetric.count} 场`
                      : '暂不计率'
                }}
              </el-tag>
            </div>
            <strong class="kpi-value">
              {{ passMetric.blocked ? '已阻断' : passMetric.ready ? `${passMetric.percent}%` : '暂不计算' }}
            </strong>
            <small class="kpi-sub">{{ passSummary }}</small>
          </div>

          <div class="kpi-card">
            <div class="kpi-head">
              <span>观察快照时点</span>
              <span class="kpi-badge">快照 {{ coverage.snapshotId }}</span>
            </div>
            <strong class="kpi-value kpi-time">{{ time(coverage.observedAt) }}</strong>
            <small class="kpi-sub">
              北京时间 ·
              <template v-if="coverage.archiveOnly">未发布（归档原件）</template>
              <template v-else-if="coverage.publishedAt">发布于 {{ time(coverage.publishedAt) }}</template>
              <template v-else>尚未发布</template>
              · 观察号 {{ coverage.observationId }}
            </small>
          </div>
        </div>

        <!-- Post-Draw Reconciliation Anomaly Notice (only when conflicts or onlyResults exist) -->
        <el-alert
          v-if="hasPostDrawAnomaly"
          :type="auditConflicts.length ? 'error' : 'warning'"
          show-icon
          :closable="false"
          class="mb-12px"
          title="开奖旁证发现异常场次，请人工核查（不改动当时核对结论）"
        >
          <div class="scope-alert-body">
            <span>
              <template v-if="auditConflicts.length">
                <strong>场号冲突（{{ auditConflicts.length }} 场）：</strong>{{ auditConflicts.join('、') }}。
              </template>
              <template v-if="auditOnlyResults.length">
                <strong>仅结果留存（{{ auditOnlyResults.length }} 场）：</strong>{{ auditOnlyResults.join('、') }}。
              </template>
              后到开奖旁证不改变当时自动核对或独立核准，日期候选不按漏场处理。
            </span>
            <div class="scope-alert-actions">
              <el-button size="small" plain @click="scrollToAuditReconciliation">
                查看开奖对照
              </el-button>
              <el-button
                v-if="canReconcileNow"
                size="small"
                :type="auditConflicts.length ? 'danger' : 'warning'"
                plain
                :loading="reconciling"
                @click="reconcile"
              >
                重核当日归属
              </el-button>
              <el-button
                v-if="canReviewNow"
                size="small"
                :type="auditConflicts.length ? 'danger' : 'warning'"
                @click="startReview"
              >
                独立清单核对
              </el-button>
              <span v-else-if="coverage.archiveOnly" class="gap-meta">
                历史归档原件只读，不提供写操作入口
              </span>
              <span v-else-if="!canCorrect" class="gap-meta">
                只读权限，需 caiyi:ops:update 权限处理
              </span>
            </div>
          </div>
        </el-alert>

        <!-- View Filter Bar -->
        <div class="view-toolbar">
          <el-radio-group v-model="view" size="small" aria-label="销售场次筛选">
            <el-radio-button value="GAPS">真实缺口 {{ filterCounts.gaps }}</el-radio-button>
            <el-radio-button value="IDENTITY">待核身份 {{ filterCounts.identity }}</el-radio-button>
            <el-radio-button value="LATE">超期 {{ filterCounts.late }}</el-radio-button>
            <el-radio-button value="INCOMPLETE">未完整发布 {{ filterCounts.incomplete }}</el-radio-button>
            <el-radio-button value="ALL">全部 {{ filterCounts.all }}</el-radio-button>
          </el-radio-group>
          <span class="view-note">
            当前有效 {{ filterCounts.current }} 场（在售 {{ filterCounts.onSale }}
            <template v-if="filterCounts.suspended"> · 暂停 {{ filterCounts.suspended }}</template>
            <template v-if="filterCounts.notListed"> · 未列在售 {{ filterCounts.notListed }}</template>
            <template v-if="filterCounts.unconfirmed"> · 待核 {{ filterCounts.unconfirmed }}</template>）·
            历史归属 {{ filterCounts.history }} 场 · 列表显示 {{ visibleRows.length }} 场 ·
            筛选不改变在售分母
          </span>
        </div>

        <!-- Sales Coverage Table -->
        <el-table :data="visibleRows" max-height="520" row-key="saleId" stripe class="sales-table">
          <template #empty>
            <div class="table-empty-box">
              <span>{{ emptyText }}</span>
              <el-button
                v-if="coverage.list.length > 0 && view !== 'ALL'"
                link
                type="primary"
                @click="view = 'ALL'"
              >
                切换到“全部（{{ filterCounts.all }}）”
              </el-button>
            </div>
          </template>

          <el-table-column type="expand">
            <template #default="{ row }">
              <div class="proof-panel">
                <!-- Priority Action Callout / Historical or Non-On-Sale Notice -->
                <template v-if="!row.gap.historical && !row.gap.suspended && !row.gap.notListed && !isArchiveOnly">
                  <div v-if="row.gap.hasGap && row.gap.primary" class="priority-callout">
                    <div class="priority-main">
                      <div class="priority-title">
                        <el-tag size="small" type="warning">优先处理</el-tag>
                        <strong>{{ row.gap.primary.cause }}</strong>
                        <span v-if="row.gap.primary.reason">· {{ row.gap.primary.reason }}</span>
                      </div>
                      <div class="priority-guidance">{{ row.gap.primary.guidance }}</div>
                      <div class="priority-meta">
                        <span>影响面：{{ row.gap.primary.impact }}</span>
                        <span>预计费用待核，缺少计价凭据。</span>
                      </div>
                    </div>
                    <el-button
                      v-if="row.fixtureId"
                      size="small"
                      type="primary"
                      plain
                      @click="emit('plans', row.fixtureId)"
                    >
                      按比赛查看计划 ({{ row.fixtureId }})
                    </el-button>
                  </div>

                  <!-- 4-Column De-duplicated Readiness Grid -->
                  <div class="gap-section">
                    <div class="sub-head">
                      <strong>五项应采 · 四栏去重状态</strong>
                      <el-tag v-if="!row.gap.hasGap" size="small" type="success">
                        {{ row.gap.allPublished ? '四栏均有正式发布' : '状态齐备（含已核无记录）' }}
                      </el-tag>
                    </div>
                    <div class="gap-grid">
                      <div
                        v-for="col in row.gap.columns"
                        :key="col.key"
                        class="gap-cell"
                        :class="col.gap ? 'gap-cell-open' : 'gap-cell-ok'"
                      >
                        <div class="gap-cell-head">
                          <strong>{{ col.label }}</strong>
                          <span class="gap-state-badge" :class="col.gap ? 'is-gap' : 'is-ok'">
                            {{ col.stateText }}
                          </span>
                        </div>
                        <div class="gap-meta">口径：{{ col.scopeText }} · 影响 {{ col.impact }}</div>
                        <div v-if="col.detailText" class="gap-reason">{{ col.detailText }}</div>
                        <div class="gap-meta">
                          截止 {{ time(col.deadline) }} · 最近发布
                          {{
                            col.publicationRevision != null || col.publishedAt
                              ? `版本 ${col.publicationRevision ?? '待核'} · ${time(col.publishedAt)}`
                              : '无'
                          }}
                        </div>
                      </div>
                    </div>
                  </div>
                </template>
                <div v-else class="gap-history-banner">
                  {{
                    isArchiveOnly
                      ? '历史归档原件不生成归属评估，仅保留原件清单供查阅，不计入当前缺口和通过率，不可核准、纠正或改绑。'
                      : row.gap.suspended
                        ? '本场官方售态为明确暂停（sellStatus=2），保留在全名单中供查阅，不计入在售分母、分子和当前缺口。'
                        : row.gap.notListed
                          ? '本场本次未列为在售（官方赛程未标注开售且同批在售核对未列入，不推断后续售态），保留在全名单中供查阅，不计入在售分母、分子和当前缺口。'
                          : '历史应采项与评估仅供查阅，不计入当前缺口和通过率。'
                  }}
                </div>

                <!-- Match & Binding Lifecycle Metadata -->
                <div class="binding-meta-box">
                  <div class="binding-meta-row">
                    <span><strong>赛事与来源：</strong>{{ row.league }} · {{ row.sourceSpan }}</span>
                    <span><strong>已确认在售玩法：</strong>{{ row.openMarkets.join('、') || '未确认' }}</span>
                  </div>
                  <div class="binding-meta-row">
                    <span><strong>当前归属版本：</strong>{{ row.bindingRevision ?? '—' }}</span>
                    <span><strong>本次重核：</strong>{{ time(row.assessedAt) }}</span>
                    <span><strong>记录于：</strong>{{ time(row.boundAt) }}</span>
                    <span><strong>业务生效：</strong>{{ time(row.effectiveAt) }}</span>
                    <span v-if="row.supersededAt" class="text-warn">
                      <strong>已失效于：</strong>{{ time(row.supersededAt) }}
                    </span>
                    <span v-else-if="isArchiveOnly" class="text-muted">
                      历史归档原件，只读不可纠正
                    </span>
                    <span v-else-if="row.currentObservation !== true" class="text-muted">
                      非最新观察，不可纠正
                    </span>
                  </div>

                  <div v-if="row.correction" class="correction-audit-card">
                    <div class="correction-audit-head">
                      <el-tag size="small" type="warning">归属纠正 #{{ row.correction.id }}</el-tag>
                      <strong>{{ label(row.correction.action) }}</strong>
                      <span>原归属版本 {{ row.correction.previousRevision }} → 目标比赛 {{ row.correction.targetFixtureId || '—' }}</span>
                      <span>操作人 {{ row.correction.operatorId }}</span>
                    </div>
                    <div class="correction-audit-detail">
                      <span>生效起点 {{ time(row.correction.effectiveAt) }} · 记录于 {{ time(row.correction.appliedAt) }}</span>
                      <span>依据：{{ row.correction.evidenceRef }}</span>
                      <span>原因：{{ row.correction.reason }}</span>
                      <span>影响：{{ formatImpact(row.correction.impact) }}</span>
                    </div>
                  </div>

                  <details v-if="row.evidence" class="sub-fold mt-6px">
                    <summary class="sub-fold-summary">查看原始身份匹配依据（JSON）</summary>
                    <pre class="evidence-pre">{{ JSON.stringify(row.evidence, null, 2) }}</pre>
                  </details>
                </div>

                <!-- 5 Requirements Table -->
                <div class="sub-table-block">
                  <div class="sub-head">
                    <strong>五项应采明细</strong>
                    <span class="gap-meta">共 {{ (row.requirements || []).length }} 项</span>
                  </div>
                  <el-table :data="row.requirements" size="small" border empty-text="尚未生成应采明细">
                    <el-table-column label="应采项" min-width="135">
                      <template #default="{ row: r }">
                        <strong>{{ label(r.subject) }} · {{ label(r.side) }}</strong>
                        <div class="gap-meta">{{ label(r.scope) }}</div>
                      </template>
                    </el-table-column>
                    <el-table-column label="状态与原因" min-width="205">
                      <template #default="{ row: r }">
                        <el-tag size="small" :type="reqTagType(r.state)">{{ label(r.state) }}</el-tag>
                        <template v-if="r.reason">
                          <div class="mt-2px">{{ label(r.reason) }}</div>
                          <div v-if="saleGuidance(r.reason)" class="reason-guide">
                            处理：{{ saleGuidance(r.reason) }}
                          </div>
                        </template>
                      </template>
                    </el-table-column>
                    <el-table-column label="北京时间窗口" min-width="180">
                      <template #default="{ row: r }">
                        <span class="tabular">{{ time(r.opensAt) }}</span>
                        <div class="gap-meta tabular">至 {{ time(r.deadline) }}</div>
                      </template>
                    </el-table-column>
                    <el-table-column label="关联计划与策略" min-width="178">
                      <template #default="{ row: r }">
                        <span class="tabular">{{ r.planId || '—' }}</span>
                        <div class="gap-meta tabular">
                          版本 {{ r.planRevision ?? '—' }} · {{ r.policyVersion }}
                        </div>
                      </template>
                    </el-table-column>
                    <el-table-column label="发布版本与原件" min-width="195">
                      <template #default="{ row: r }">
                        <span class="tabular">版本 {{ r.publicationRevision ?? '—' }} · {{ time(r.publishedAt) }}</span>
                        <div class="gap-meta tabular">{{ r.evidenceRawId || '—' }}</div>
                      </template>
                    </el-table-column>
                  </el-table>
                </div>

                <!-- Draw & Odds Coverage Table -->
                <div class="sub-table-block">
                  <div class="sub-head">
                    <strong>已开售玩法核对</strong>
                    <span class="gap-meta">彩果、开奖奖金和固定奖金历史分别核对</span>
                  </div>
                  <el-table :data="row.drawCoverage" size="small" border empty-text="尚无确认开售的玩法">
                    <el-table-column label="玩法" min-width="115">
                      <template #default="{ row: r }">
                        <strong>{{ label(r.market) }}</strong>
                      </template>
                    </el-table-column>
                    <el-table-column label="彩果" min-width="160">
                      <template #default="{ row: r }">
                        <div>{{ label(r.draw) }}</div>
                        <div v-if="r.revision" class="gap-meta tabular">{{ r.revision }}</div>
                      </template>
                    </el-table-column>
                    <el-table-column label="开奖奖金" min-width="160">
                      <template #default="{ row: r }">{{ label(r.prize) }}</template>
                    </el-table-column>
                    <el-table-column label="固定奖金历史" min-width="195">
                      <template #default="{ row: r }">
                        <div>{{ label(r.historyState) }}</div>
                        <div v-if="historyCountText(r)" class="gap-meta tabular">
                          {{ historyCountText(r) }}
                        </div>
                      </template>
                    </el-table-column>
                  </el-table>
                </div>

                <!-- Collapsible Binding Assessments History -->
                <details class="sub-fold" :open="(row.assessments?.length || 0) > 1">
                  <summary class="sub-fold-summary">
                    <span>归属评估记录（共 {{ (row.assessments || []).length }} 个版本）</span>
                    <span class="gap-meta">仅限当前观察版本，历史版本不可操作</span>
                  </summary>
                  <div class="sub-fold-body">
                    <el-table
                      :data="row.assessments || []"
                      size="small"
                      border
                      empty-text="尚无归属评估记录"
                    >
                      <el-table-column type="expand">
                        <template #default="{ row: a }">
                          <div class="nested-assessment">
                            <template v-if="isCurrentAssessment(row, a)">
                              <span class="gap-meta">当前生效评估版本的应采明细见上方“五项应采明细”表，不重复展开。</span>
                            </template>
                            <template v-else>
                              <p class="gap-meta mb-6px">
                                历史评估 · 归属版本 {{ a.bindingRevision }} · 不可操作，仅供查阅当时应采项
                              </p>
                              <el-table
                                :data="a.requirements || []"
                                size="small"
                                border
                                empty-text="该版本尚未生成应采明细"
                              >
                                <el-table-column label="应采项" min-width="130">
                                  <template #default="{ row: r }">
                                    {{ label(r.subject) }} · {{ label(r.side) }}
                                    <div class="gap-meta">{{ label(r.scope) }}</div>
                                  </template>
                                </el-table-column>
                                <el-table-column label="状态与原因" min-width="190">
                                  <template #default="{ row: r }">
                                    <div>{{ label(r.state) }}</div>
                                    <template v-if="r.reason">
                                      <div>{{ label(r.reason) }}</div>
                                      <div v-if="saleGuidance(r.reason)" class="reason-guide">
                                        处理：{{ saleGuidance(r.reason) }}
                                      </div>
                                    </template>
                                  </template>
                                </el-table-column>
                                <el-table-column label="北京时间窗口" min-width="180">
                                  <template #default="{ row: r }">
                                    {{ time(r.opensAt) }}
                                    <div class="gap-meta">至 {{ time(r.deadline) }}</div>
                                  </template>
                                </el-table-column>
                                <el-table-column label="计划与策略" min-width="178">
                                  <template #default="{ row: r }">
                                    {{ r.planId || '—' }}
                                    <div class="gap-meta">
                                      版本 {{ r.planRevision ?? '—' }} · {{ r.policyVersion }}
                                    </div>
                                  </template>
                                </el-table-column>
                                <el-table-column label="发布与原件" min-width="190">
                                  <template #default="{ row: r }">
                                    {{ r.publicationRevision ?? '—' }} · {{ time(r.publishedAt) }}
                                    <div class="gap-meta">{{ r.evidenceRawId }}</div>
                                  </template>
                                </el-table-column>
                              </el-table>
                            </template>
                          </div>
                        </template>
                      </el-table-column>
                      <el-table-column label="版本与状态" min-width="155">
                        <template #default="{ row: a }">
                          <el-tag :type="isCurrentAssessment(row, a) ? 'success' : 'info'" size="small">
                            {{ isCurrentAssessment(row, a) ? '当前' : '历史' }}
                          </el-tag>
                          <div class="mt-2px tabular">
                            版本 {{ a.bindingRevision }} · {{ label(a.bindingState) }}
                          </div>
                        </template>
                      </el-table-column>
                      <el-table-column label="关联比赛" min-width="135">
                        <template #default="{ row: a }">
                          <span class="tabular">{{ a.fixtureId || '—' }}</span>
                        </template>
                      </el-table-column>
                      <el-table-column label="本次重核与记录时间" min-width="210">
                        <template #default="{ row: a }">
                          <div class="tabular">重核 {{ time(a.assessedAt) }}</div>
                          <div class="gap-meta tabular">记录于 {{ time(a.boundAt) }}</div>
                        </template>
                      </el-table-column>
                      <el-table-column label="业务生效与失效" min-width="210">
                        <template #default="{ row: a }">
                          <div class="tabular">生效 {{ time(a.effectiveAt) }}</div>
                          <div class="gap-meta tabular">
                            {{ a.supersededAt ? '失效于 ' + time(a.supersededAt) : '未失效' }}
                          </div>
                        </template>
                      </el-table-column>
                      <el-table-column label="纠正单号" min-width="105">
                        <template #default="{ row: a }">
                          <span class="tabular">{{ a.correctionId != null ? '#' + a.correctionId : '—' }}</span>
                        </template>
                      </el-table-column>
                    </el-table>
                  </div>
                </details>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="场次编号" min-width="120">
            <template #default="{ row }">
              <div class="cell-num-line">
                <strong class="tabular">{{ row.number }}</strong>
                <el-tag v-if="isArchiveOnly" size="small" type="info">归档</el-tag>
                <el-tag v-else-if="row.gap.historical" size="small" type="info">历史</el-tag>
              </div>
              <div class="gap-meta tabular">{{ row.saleId }}</div>
            </template>
          </el-table-column>

          <el-table-column label="比赛与开赛" min-width="235">
            <template #default="{ row }">
              <div class="match-teams">{{ row.home }} <span class="vs-text">对</span> {{ row.away }}</div>
              <div class="gap-meta tabular">{{ row.league }} · {{ time(row.kickoff) }}</div>
            </template>
          </el-table-column>

          <el-table-column label="销售状态" min-width="135">
            <template #default="{ row }">
              <el-tag
                size="small"
                :type="saleStateTagType(row.saleState)"
                effect="plain"
              >
                {{ saleStateText(row.saleState) }}
              </el-tag>
              <div class="gap-meta mt-2px">官方日程：{{ sellStatusText(row.sellStatus) }}</div>
            </template>
          </el-table-column>

          <el-table-column label="四栏就绪与缺口定位" min-width="275">
            <template #default="{ row }">
              <template v-if="!row.gap.historical && !row.gap.suspended && !row.gap.notListed && !isArchiveOnly">
                <div class="col-pills" aria-label="四栏状态概览">
                  <span
                    v-for="col in row.gap.columns"
                    :key="col.key"
                    class="col-pill"
                    :class="col.gap ? 'col-pill-gap' : 'col-pill-ok'"
                    :title="`${col.label}：${col.stateText}`"
                  >
                    {{ shortColName[col.key] || col.label }}
                  </span>
                </div>
                <div v-if="row.gap.hasGap" class="gap-primary-line">
                  <strong>{{ row.gap.primary?.cause || '缺口' }}</strong>
                  <span v-if="row.gap.primary?.reason"> · {{ row.gap.primary.reason }}</span>
                </div>
                <div v-else class="gap-ok-line">
                  {{ row.gap.allPublished ? '四栏均已正式发布' : '状态齐备（含已核无记录）' }}
                </div>
              </template>
              <span v-else class="gap-meta">
                {{
                  isArchiveOnly
                    ? '归档原件无归属评估'
                    : row.gap.suspended
                      ? '明确暂停，不计入在售分母与缺口'
                      : row.gap.notListed
                        ? '本次未列为在售，不计入在售分母与缺口'
                        : '历史记录不计当前缺口'
                }}
              </span>
            </template>
          </el-table-column>

          <el-table-column label="归属与关联比赛" min-width="175">
            <template #default="{ row }">
              <div class="binding-cell-top">
                <el-tag size="small" :type="bindingTagType(row.bindingState, row.gap.historical || isArchiveOnly)">
                  {{ isArchiveOnly ? '归档只读' : row.gap.historical ? '历史归属' : label(row.bindingState) }}
                </el-tag>
                <span v-if="row.bindingRevision != null" class="gap-meta tabular">
                  v{{ row.bindingRevision }}
                </span>
              </div>
              <div v-if="row.gap.historical || isArchiveOnly" class="gap-meta mt-2px">
                {{ label(row.bindingState) }}
              </div>
              <div class="mt-2px">
                <el-button
                  v-if="row.fixtureId && !row.gap.historical && !isArchiveOnly"
                  link
                  type="primary"
                  size="small"
                  @click="emit('plans', row.fixtureId)"
                >
                  {{ row.fixtureId }} · 查看计划
                </el-button>
                <span v-else class="gap-meta">{{ row.fixtureId || '未关联比赛' }}</span>
              </div>
            </template>
          </el-table-column>

          <el-table-column label="归属纠正" min-width="155">
            <template #default="{ row }">
              <div v-if="row.correction" class="gap-meta tabular mb-2px">
                {{ label(row.correction.action) }} · #{{ row.correction.id }}
                <div>{{ time(row.correction.appliedAt) }}</div>
              </div>
              <el-button
                v-if="
                  !isArchiveOnly &&
                  row.currentObservation === true &&
                  !row.supersededAt &&
                  typeof row.bindingRevision === 'number' &&
                  row.bindingRevision > 0
                "
                v-hasPermi="['caiyi:ops:update']"
                link
                type="primary"
                size="small"
                :disabled="submitting"
                @click="openCorrection(row)"
              >
                {{ row.correction ? '重新纠正' : '纠正归属' }}
              </el-button>
              <span v-else-if="!row.correction" class="gap-meta">
                {{ isArchiveOnly ? '归档只读' : '—' }}
              </span>
            </template>
          </el-table-column>
        </el-table>
      </template>

      <!-- Embedded Daily Self-Check & Replay Panel -->
      <SaleDailyAudit
        :audit="coverage.audit"
        :selected-id="coverage.observationId || ''"
        :explicit="explicitObservation"
        :archive-only="coverage.archiveOnly"
        :published-at="coverage.publishedAt ?? null"
        :disabled="saving"
        :loading="loading"
        @select="selectObservation"
        @latest="showLatest"
      />
    </template>

    <!-- Dialog 1: Independent Official List Review -->
    <el-dialog
      title="核对同一时点的独立官方清单"
      v-model="reviewing"
      width="620"
      class="sales-dialog"
      :close-on-click-modal="false"
      :show-close="!saving"
      :close-on-press-escape="!saving"
    >
      <div class="dialog-context-card">
        <div class="dialog-context-row">
          <span><strong>销售日：</strong>{{ coverage?.businessDate }}</span>
          <span><strong>观察时间：</strong>{{ time(coverage?.observedAt) }}</span>
        </div>
        <div class="dialog-context-row">
          <span><strong>观察号：</strong><code>{{ coverage?.observationId }}</code></span>
        </div>
        <p class="dialog-context-note">
          正常日默认按自动核对范围生效；此处为自愿独立全日核准或异常复核入口。请使用该观察时点留存的另一份官方记录，须包含全部场次（含暂停与待核场次），核对结果永久留档；若独立核对不一致将阻断当前分母与发布。
        </p>
      </div>

      <el-form label-position="top" :disabled="saving">
        <div class="dialog-two-col">
          <el-form-item label="独立官方凭证编号">
            <el-input
              v-model="inventory.evidenceRef"
              placeholder="如 OFFICIAL_LIST/20261215-01"
            />
          </el-form-item>
          <el-form-item label="独立清单总场次数">
            <el-input-number
              v-model="inventory.total"
              class="!w-full"
              :min="0"
              :max="999"
              :precision="0"
              placeholder="总场次"
            />
          </el-form-item>
        </div>

        <el-form-item>
          <template #label>
            <div class="label-split">
              <span>逐行粘贴“官方比赛号 场次编号”（空格或逗号分隔）</span>
              <span class="parse-hint" :class="{
                'is-err': inventoryStats.invalidLines.length || inventoryStats.hasDuplicate,
                'is-ok': inventoryStats.count > 0 && !inventoryStats.invalidLines.length && !inventoryStats.hasDuplicate && inventoryStats.countMatches
              }">
                已识别 {{ inventoryStats.count }} 行
                <template v-if="inventory.total != null"> / 目标 {{ inventory.total }} 场</template>
                <template v-if="inventoryStats.invalidLines.length">
                  · 第 {{ inventoryStats.invalidLines.slice(0, 4).join('、') }} 行格式待核
                </template>
                <template v-else-if="inventoryStats.hasDuplicate"> · 存在重复编号</template>
              </span>
            </div>
          </template>
          <el-input
            type="textarea"
            :rows="7"
            v-model="inventory.text"
            placeholder="示例：&#10;203948 周一001&#10;203949 周一002"
          />
        </el-form-item>
      </el-form>

      <template #footer>
        <el-button :disabled="saving" @click="reviewing = false">取消</el-button>
        <el-button type="primary" :loading="saving" @click="review">提交核对留档</el-button>
      </template>
    </el-dialog>

    <!-- Dialog 2: Sale Binding Correction -->
    <el-dialog
      title="纠正销售归属"
      v-model="correction.visible"
      width="640"
      class="sales-dialog"
      :close-on-click-modal="false"
      :show-close="!submitting"
      :close-on-press-escape="!submitting"
    >
      <template v-if="correction.row">
        <div class="dialog-context-card">
          <div class="dialog-context-row">
            <strong>{{ correction.row.number }} · {{ correction.row.home }} 对 {{ correction.row.away }}</strong>
            <code>销售号 {{ correction.row.saleId }}</code>
          </div>
          <div class="dialog-context-row">
            <span>当前归属版本：<b>v{{ correction.row.bindingRevision }}</b></span>
            <span>当前关联比赛：<b>{{ correction.row.fixtureId || '未关联比赛' }}</b></span>
          </div>
          <div class="dialog-context-row">
            <span>基准观察：{{ time(correction.observedAt) }} · <code>{{ correction.observationId }}</code></span>
          </div>
        </div>

        <el-alert
          type="info"
          :closable="false"
          class="mb-12px"
          title="纠正将生成新的归属版本并停用旧归属；已冻结方案、结算和报告保持原记录。仅可对当前最新观察中的有效归属执行。"
        />

        <el-form label-position="top" :disabled="submitting">
          <el-form-item label="选择纠正动作">
            <el-radio-group v-model="correction.action" class="action-radio-cards">
              <el-radio value="DISABLE" border>停用当前错误归属</el-radio>
              <el-radio value="REBIND" border>改绑到已核实比赛</el-radio>
            </el-radio-group>
          </el-form-item>

          <el-form-item v-if="correction.action === 'REBIND'" label="目标比赛编号（须为已建档核实的 f500- 比赛号）">
            <el-input
              v-model="correction.targetFixtureId"
              maxlength="40"
              placeholder="例如 f500-1234567"
            />
          </el-form-item>

          <el-form-item>
            <template #label>
              <div class="label-split">
                <span>生效起点（北京时间，不早于观察时间 {{ time(correction.observedAt) }} 且不晚于当前）</span>
                <el-button
                  link
                  type="primary"
                  size="small"
                  :disabled="submitting"
                  @click="resetEffectiveToObserved"
                >
                  设为观察时间
                </el-button>
              </div>
            </template>
            <el-date-picker
              :model-value="correction.effectiveAt"
              type="datetime"
              class="!w-full"
              value-format="YYYY-MM-DD HH:mm:ss"
              :clearable="false"
              @update:model-value="onEffectiveAtChange"
            />
            <div class="parse-hint mt-2px">
              <template v-if="correction.useObservedAt">
                当前使用销售观察时刻原值，提交时精确传递 <code>{{ correction.observedAt }}</code>（北京时间 {{ time(correction.observedAt) }}）。
              </template>
              <template v-else>
                当前使用手选北京时间（精确到秒）；如需与观察时刻完全一致，可点击“设为观察时间”。
              </template>
            </div>
          </el-form-item>

          <el-form-item label="纠正依据（可核实的官方凭证或原件定位）">
            <el-input
              v-model="correction.evidenceRef"
              maxlength="200"
              placeholder="填写可追溯核验的凭证编号或原件位置"
            />
          </el-form-item>

          <el-form-item label="纠正原因">
            <el-input
              type="textarea"
              :rows="2"
              v-model="correction.reason"
              maxlength="400"
              show-word-limit
              placeholder="说明原归属错误原因及核实结论"
            />
          </el-form-item>
        </el-form>

        <el-alert
          type="warning"
          :closable="false"
          :title="'影响预览：' + correctionPreview"
        />
        <el-alert
          v-if="submitError"
          class="mt-10px"
          type="error"
          show-icon
          :closable="false"
          :title="submitError"
        />
      </template>

      <template #footer>
        <el-button :disabled="submitting" @click="correction.visible = false">取消</el-button>
        <el-button
          type="danger"
          :loading="submitting"
          :disabled="submitting"
          @click="submitCorrection"
        >
          提交纠正并复核确认
        </el-button>
      </template>
    </el-dialog>
  </section>
</template>

<style scoped>
.tabular {
  font-variant-numeric: tabular-nums;
}
.sales-workspace {
  margin-block-end: 24px;
  padding-bottom: 20px;
  border-bottom: 1px solid var(--el-border-color-light);
  font-variant-numeric: tabular-nums;
}
.sales-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  margin-bottom: 12px;
}
.sales-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.sales-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.sales-query-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}
.sales-action-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.replay-banner {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 8px 12px;
  margin-bottom: 12px;
  border-radius: 6px;
  background: var(--el-color-warning-light-9);
  border: 1px solid var(--el-color-warning-light-7);
  font-size: 12px;
  color: var(--el-text-color-regular);
}
.replay-banner code {
  padding: 1px 6px;
  background: var(--el-bg-color);
  border-radius: 3px;
  color: var(--el-text-color-primary);
}
.replay-banner-archive {
  background: var(--el-fill-color-light);
  border-color: var(--el-border-color);
}
.replay-banner-archive strong {
  color: var(--el-text-color-primary);
}
.empty-surface {
  padding: 16px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}

/* 4-Card KPI Strip */
.sales-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 1px;
  background: var(--el-border-color-light);
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  overflow: hidden;
  margin-bottom: 12px;
}
.kpi-card {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 12px 14px;
  background: var(--el-bg-color);
  min-width: 0;
}
.kpi-card-pass {
  background: var(--el-color-success-light-9);
}
.kpi-card-danger {
  background: var(--el-color-danger-light-9);
}
.kpi-card-danger .kpi-value {
  color: var(--el-color-danger);
}
.scope-alert-body {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  font-size: 12px;
  line-height: 1.5;
}
.scope-alert-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.mr-4px {
  margin-right: 4px;
}
.kpi-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.kpi-badge {
  padding: 1px 6px;
  border-radius: 3px;
  background: var(--el-fill-color-light);
  color: var(--el-text-color-regular);
  font-size: 12px;
}
.kpi-value {
  font-size: 17px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}
.kpi-card-pass .kpi-value {
  color: var(--el-color-success);
}
.kpi-time {
  font-size: 15px;
}
.kpi-sub {
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}

/* Filter Bar */
.view-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 8px 12px;
  margin-bottom: 10px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}
.view-note,
.gap-meta {
  overflow-wrap: anywhere;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}
.table-empty-box {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: 16px 8px;
}

/* Table Cell Micro-layouts */
.cell-num-line,
.binding-cell-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}
.match-teams {
  font-weight: 500;
  color: var(--el-text-color-primary);
}
.vs-text {
  color: var(--el-text-color-secondary);
  font-weight: 400;
  margin-inline: 2px;
}
.col-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
  margin-bottom: 4px;
}
.col-pill {
  display: inline-block;
  padding: 0 6px;
  border-radius: 3px;
  font-size: 11px;
  line-height: 18px;
  border: 1px solid transparent;
}
.col-pill-ok {
  background: var(--el-color-success-light-9);
  border-color: var(--el-color-success-light-5);
  color: var(--el-color-success);
}
.col-pill-gap {
  background: var(--el-color-warning-light-9);
  border-color: var(--el-color-warning-light-5);
  color: var(--el-color-warning);
  font-weight: 500;
}
.gap-primary-line {
  font-size: 12px;
  line-height: 1.45;
  overflow-wrap: anywhere;
}
.gap-ok-line {
  font-size: 12px;
  color: var(--el-color-success);
}

/* Expanded Row Inspector */
.proof-panel {
  display: flex;
  flex-direction: column;
  gap: 12px;
  padding: 12px 18px 16px;
  background: var(--el-fill-color-lighter);
  border-top: 1px solid var(--el-border-color-lighter);
}
.priority-callout {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px 16px;
  padding: 10px 14px;
  border-radius: 6px;
  background: var(--el-color-warning-light-9);
  border: 1px solid var(--el-color-warning-light-5);
}
.priority-main {
  display: flex;
  flex-direction: column;
  gap: 4px;
  flex: 1 1 360px;
  min-width: 0;
}
.priority-title {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 13px;
}
.priority-guidance {
  font-size: 13px;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}
.priority-meta {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.gap-history-banner {
  padding: 8px 12px;
  border-radius: 5px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-secondary);
  font-size: 12px;
}
.gap-section,
.sub-table-block {
  padding: 10px 12px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}
.sub-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  margin-bottom: 8px;
  font-size: 13px;
}
.gap-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 8px;
}
.gap-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 8px 10px;
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 5px;
  font-size: 12px;
  line-height: 1.45;
  overflow-wrap: anywhere;
  background: var(--el-fill-color-blank, var(--el-bg-color));
}
.gap-cell-open {
  border-color: var(--el-color-warning-light-5);
  background: var(--el-color-warning-light-9);
}
.gap-cell-ok {
  border-color: var(--el-color-success-light-7);
}
.gap-cell-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 6px;
}
.gap-state-badge {
  padding: 1px 6px;
  border-radius: 3px;
  font-size: 11px;
  font-weight: 500;
}
.gap-state-badge.is-gap {
  background: var(--el-bg-color);
  color: var(--el-color-warning);
}
.gap-state-badge.is-ok {
  background: var(--el-color-success-light-9);
  color: var(--el-color-success);
}
.gap-reason {
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}
.binding-meta-box {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 10px 12px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  font-size: 12px;
}
.binding-meta-row {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 18px;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}
.text-warn {
  color: var(--el-color-warning);
}
.text-muted {
  color: var(--el-text-color-secondary);
}
.correction-audit-card {
  margin-top: 4px;
  padding: 8px 10px;
  border-radius: 4px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-light);
}
.correction-audit-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 12px;
  margin-bottom: 4px;
}
.correction-audit-detail {
  display: flex;
  flex-wrap: wrap;
  gap: 4px 16px;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}
.sub-fold {
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  background: var(--el-bg-color);
  overflow: hidden;
}
.sub-fold-summary {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  padding: 8px 12px;
  cursor: pointer;
  user-select: none;
  font-size: 13px;
  font-weight: 500;
  list-style: none;
  background: var(--el-fill-color-blank, var(--el-bg-color));
}
.sub-fold-summary::-webkit-details-marker {
  display: none;
}
.sub-fold-summary::before {
  content: '▸ ';
  color: var(--el-text-color-secondary);
}
.sub-fold[open] > .sub-fold-summary::before {
  content: '▾ ';
}
.sub-fold-summary:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: -2px;
}
.sub-fold-body {
  padding: 8px 12px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}
.nested-assessment {
  padding: 8px 12px;
}
.evidence-pre {
  margin: 0;
  padding: 10px 12px;
  border-top: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 260px;
  overflow: auto;
  font-size: 12px;
}
.reason-guide {
  overflow-wrap: anywhere;
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
}

/* Dialog Helpers */
.dialog-context-card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 12px;
  margin-bottom: 12px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  font-size: 12px;
  font-variant-numeric: tabular-nums;
}
.dialog-context-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 14px;
}
.dialog-context-row code {
  padding: 1px 6px;
  background: var(--el-bg-color);
  border-radius: 3px;
}
.dialog-context-note {
  margin: 4px 0 0;
  color: var(--el-text-color-secondary);
  line-height: 1.5;
}
.dialog-two-col {
  display: grid;
  grid-template-columns: 1.4fr 1fr;
  gap: 12px;
}
.label-split {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
}
.parse-hint {
  font-size: 12px;
  font-weight: 400;
  color: var(--el-text-color-secondary);
}
.parse-hint.is-err {
  color: var(--el-color-danger);
}
.parse-hint.is-ok {
  color: var(--el-color-success);
}
.action-radio-cards {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}
.mt-2px {
  margin-top: 2px;
}
.mt-6px {
  margin-top: 6px;
}
.mt-10px {
  margin-top: 10px;
}
.mb-2px {
  margin-bottom: 2px;
}
.mb-6px {
  margin-bottom: 6px;
}
.mb-10px {
  margin-bottom: 10px;
}
.mb-12px {
  margin-bottom: 12px;
}

@media (max-width: 1100px) {
  .sales-kpi-grid,
  .gap-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}
@media (max-width: 640px) {
  .sales-kpi-grid,
  .gap-grid,
  .dialog-two-col {
    grid-template-columns: 1fr;
  }
  .proof-panel {
    padding-inline: 10px;
  }
}
</style>

<style>
.sales-dialog {
  max-width: 94vw !important;
}
</style>
