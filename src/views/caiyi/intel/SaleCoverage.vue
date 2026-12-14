<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { checkPermi } from '@/utils/permission'
import { beijingTime as time } from '../beijingTime'
import { contextReasonGuidance, contextReasonLabel } from './contextReasons'

const emit = defineEmits<{ plans: [fixtureId: string]; reconciled: [] }>()
const message = useMessage()
const day = ref(time(Date.now()).slice(0, 10))
const observation = ref('')
const coverage = shallowRef<IntelApi.SaleCoverage>()
const loading = ref(false)
const failed = ref(false)
const saving = ref(false)
const reviewing = ref(false)
const inventory = reactive({ evidenceRef: '', total: undefined as number | undefined, text: '' })
const canCorrect = checkPermi(['caiyi:ops:update'])
const correction = reactive({
  visible: false,
  row: null as IntelApi.SaleItem | null,
  observationId: '',
  observedAt: '',
  action: '' as '' | 'DISABLE' | 'REBIND',
  targetFixtureId: '',
  effectiveAt: '',
  evidenceRef: '',
  reason: ''
})
const submitting = ref(false)
const submitError = ref('')
const labels: Record<string, string> = {
  SPF: '胜平负', RQSPF: '让球胜平负', JQS: '总进球', BF: '比分', BQC: '半全场',
  IDENTITY_PENDING: '身份待核', VOID: '无效场次', SCORE_CONFLICT: '比分冲突', SINGLE: '单次存档',
  NOT_OBSERVED: '未取得公布证据', PUBLISHED_NOT_INGESTED: '官方已公布，彩果未取得',
  NOT_RELEASED: '已有原件，未核准发布', PENDING_RESULT: '待开奖', INITIAL_KNOWN: '已核初始',
  INITIAL_UNKNOWN: '初始待核',
  UNKNOWN: '清单范围未知', GROUPS_UNAVAILABLE: '缺少官方分组，无法确认清单范围',
  INDEPENDENT_CHECK_REQUIRED: '等待独立清单核对', MATCHED: '清单一致', MISMATCH: '清单不一致',
  VERIFIED: '已核准', NOT_ASSESSED: '尚未核对', NOT_REOBSERVED: '后续清单未出现',
  PENDING: '待处理', BLOCKED: '受阻', PUBLISHED: '已发布', LATE: '逾期',
  PARTIAL: '部分取得', WAITING: '等待后续执行', PAUSED: '已暂停',
  SUPERSEDED: '已失效', UNCONFIRMED: '在售状态未确认', NEWS_APPROVAL_REQUIRED: '需授权报道',
  DISABLE: '停用归属', DISABLED: '已停用', REBIND: '改绑比赛',
  requirements: '应采项', plans: '计划', publications: '发布记录', fixtures: '比赛',
  MISSING_IDENTITY: '缺少比赛身份', PENDING_CATALOG: '待建档', UNPUBLISHED_FIXTURE: '比赛未发布',
  INACTIVE_MAPPING: '映射失效', CONFLICTING_IDENTITIES: '比赛身份冲突', SALE_ID_MISMATCH: '销售身份不符',
  SALE_DAY_MISMATCH: '销售日或编号不符', KICKOFF_CHANGED: '开球时间变更', INCOMPLETE_SIDES: '双方身份不完整',
  UNVERIFIED_SIDE_OR_LEAGUE: '球队或赛事未核', BINDING_CHANGED: '归属已变化',
  HOME: '主队', AWAY: '客队', BOTH: '双方', RANK: '积分', FORM: '近况', NEWS: '新闻',
  MEETINGS: '交锋', MISSING: '未取得', EMPTY: '已核空', REJECTED: '未核准',
  NO_VALID_OUTPUT_BEFORE_DEADLINE: '截止前未取得有效资料'
}
const label = (key: string) => labels[key] || key || '—'
const requirementReasonLabel = (key?: string | null) => contextReasonLabel(key, key ? label(key) : '')
const requirementReasonGuide = (key?: string | null) => contextReasonGuidance(key)
let generation = 0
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
    if (result.businessDate !== date || (id && result.observationId && result.observationId !== id))
      throw new Error('销售日或观察号不符')
    coverage.value = result
  } catch {
    if (serial === generation) failed.value = true
  } finally {
    if (serial === generation) loading.value = false
  }
}
async function reconcile() {
  if (saving.value || !coverage.value || observation.value.trim()) return
  saving.value = true
  try {
    await IntelApi.reconcileSales(coverage.value.businessDate)
    emit('reconciled')
    await load()
  } finally {
    saving.value = false
  }
}
function startReview() {
  Object.assign(inventory, { evidenceRef: '', total: undefined, text: '' })
  reviewing.value = true
}
async function review() {
  const sale = coverage.value
  if (saving.value || !sale?.observationId || !sale.observedAt || sale.groupCount == null) return
  const evidenceRef = inventory.evidenceRef.trim()
  if (!/^(OFFICIAL_LIST|OFFICIAL_RECORD)\/[A-Za-z0-9_-]{4,128}$/.test(evidenceRef))
    return message.error('请用 OFFICIAL_LIST/ 或 OFFICIAL_RECORD/ 加 4 到 128 位凭证编号')
  const items = inventory.text.trim().split(/\r?\n/).filter(line => line.trim()).map(line => {
    const [saleId, number, ...other] = line.trim().split(/[\s,，]+/)
    return { saleId, number: other.length ? '' : number }
  })
  if (items.length !== inventory.total || items.some(i => !/^[1-9]\d{0,15}$/.test(i.saleId) || !/^周[一二三四五六日]\d{3}$/.test(i.number)))
    return message.error('核对总数，每行只填官方比赛号和场次编号，以空格分隔')
  if (new Set(items.map(i => i.saleId)).size !== items.length || new Set(items.map(i => i.number)).size !== items.length)
    return message.error('独立清单有重复比赛号或场次编号')
  saving.value = true
  try {
    await IntelApi.reviewSales({ businessDate: sale.businessDate, observationId: sale.observationId,
      asOf: sale.observedAt, evidenceRef, total: items.length, items })
    reviewing.value = false
    observation.value = sale.observationId
    await load()
  } finally {
    saving.value = false
  }
}
function canCorrectRow(row: IntelApi.SaleItem) {
  return canCorrect && !!coverage.value?.observationId && !!coverage.value?.observedAt
    && row.currentObservation === true && !row.supersededAt
    && typeof row.bindingRevision === 'number' && row.bindingRevision > 0
}
function isCurrentAssessment(row: IntelApi.SaleItem, assessment: IntelApi.SaleAssessment) {
  return typeof row.bindingRevision === 'number' && assessment.bindingRevision === row.bindingRevision
}
function formatImpact(impact?: Record<string, number> | null) {
  const parts = Object.entries(impact || {})
    .filter(([, count]) => typeof count === 'number')
    .map(([key, count]) => `${label(key)} ${count}`)
  return parts.join('；') || '—'
}
function openCorrection(row: IntelApi.SaleItem) {
  const sale = coverage.value
  if (submitting.value || !sale?.observationId || !sale.observedAt || !canCorrectRow(row)) return
  Object.assign(correction, {
    visible: true,
    row,
    observationId: sale.observationId,
    observedAt: sale.observedAt,
    action: '',
    targetFixtureId: '',
    effectiveAt: time(sale.observedAt),
    evidenceRef: '',
    reason: ''
  })
  submitError.value = ''
}
const correctionPreview = computed(() => {
  const row = correction.row
  if (!row) return ''
  const activeRequirements = (row.requirements || []).filter(r => r.state !== 'SUPERSEDED').length
  const target = correction.targetFixtureId.trim() || '待填写的新比赛'
  const actionText = correction.action === 'DISABLE'
    ? '停用当前错误归属'
    : correction.action === 'REBIND'
      ? `将当前归属改绑至已核实比赛 ${target}`
      : '请选择停用归属或改绑比赛'
  return `${actionText}（原归属版本 ${row.bindingRevision ?? '—'} · 当前比赛 ${row.fixtureId || '未关联比赛'}，有效应采项 ${activeRequirements} 项、已开售玩法核对 ${(row.drawCoverage || []).length} 项）。纠正生效后旧归属停用并生成新映射版本，相关应采项、计划、页面跳转、榜单样本与报告引用重算，已冻结方案、结算和报告保持原记录。`
})
function buildCorrectionPayload() {
  const sale = coverage.value
  const row = correction.row
  if (!sale?.observationId || !row || !canCorrectRow(row) || correction.observationId !== sale.observationId) {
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
  const effectiveMs = Date.parse(correction.effectiveAt.trim().replace(' ', 'T') + '+08:00')
  if (!Number.isFinite(effectiveMs)) {
    message.error('请填写有效的生效起点（北京时间）')
    return
  }
  const observedMs = Date.parse(correction.observedAt)
  if (!Number.isFinite(observedMs) || effectiveMs < observedMs) {
    message.error('生效起点不得早于销售观察时间 ' + time(correction.observedAt))
    return
  }
  if (effectiveMs > Date.now()) {
    message.error('生效起点不能晚于当前时间')
    return
  }
  return {
    saleId: row.saleId,
    observationId: correction.observationId,
    baseRevision,
    action,
    ...(action === 'REBIND' ? { targetFixtureId } : {}),
    effectiveAt: new Date(effectiveMs).toISOString(),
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
  const actionSummary = payload.action === 'DISABLE'
    ? '停用当前错误归属'
    : `改绑至已核实比赛 ${payload.targetFixtureId}`
  submitting.value = true
  submitError.value = ''
  try {
    const consent = await ElMessageBox.confirm(
      `销售行 ${row.number}（${row.saleId}）${row.home} 对 ${row.away}：${actionSummary}，基于归属版本 ${payload.baseRevision}，生效起点 ${time(payload.effectiveAt)}。影响：${correctionPreview.value} 依据 ${payload.evidenceRef}；原因 ${payload.reason}。提交后生成新归属版本，请核对无误后确认。`,
      '确认纠正销售归属',
      { type: 'warning', confirmButtonText: '确认纠正', cancelButtonText: '取消' }
    ).then(() => true, () => false)
    if (!consent) return
    if (coverage.value !== sale || correction.row !== row || !canCorrectRow(row)
        || correction.observationId !== sale.observationId) {
      submitError.value = '当前观察或归属已变化，本次未提交，请关闭后重新读取当前观察。'
      return
    }
    let result: IntelApi.SaleCorrectionResult
    try {
      result = await IntelApi.correctSale(payload)
    } catch {
      submitError.value = '提交失败或结果未确认，草稿已保留。如原归属或观察状态已变化，请关闭后重新读取当前观察再核对提交。'
      return
    }
    correction.visible = false
    message.success(`已记录归属纠正 #${result.correctionId} · 新归属版本 ${result.bindingRevision}${result.fixtureId ? ' · 当前比赛 ' + result.fixtureId : ''} · 影响 ${formatImpact(result.impact)}`)
    await load()
  } finally {
    submitting.value = false
  }
}
onMounted(load)
</script>

<template>
  <section class="sales" aria-label="赛前资料覆盖" v-loading="loading">
    <h3>赛前资料覆盖</h3>
    <el-form inline @submit.prevent="load">
      <el-form-item label="销售日">
        <el-date-picker v-model="day" value-format="YYYY-MM-DD" :clearable="false" :disabled="saving" @change="observation = ''; load()" />
      </el-form-item>
      <el-form-item label="观察号">
        <el-input v-model="observation" clearable maxlength="120" :disabled="saving" placeholder="留空读取最近一次" @input="coverage = undefined; generation++; loading = false" @clear="load" />
      </el-form-item>
      <el-form-item>
        <el-button native-type="submit" :disabled="saving">读取</el-button>
        <el-button v-hasPermi="['caiyi:ops:update']" :disabled="saving || !coverage?.observationId || !!observation.trim()" @click="reconcile">重核当日归属</el-button>
        <el-button v-hasPermi="['caiyi:ops:update']" :disabled="saving || coverage?.groupCount == null" @click="startReview">核对独立清单</el-button>
      </el-form-item>
    </el-form>
    <el-alert v-if="failed" type="error" :closable="false" title="读取失败，请核对日期和观察号后重试" />
    <template v-if="coverage">
      <el-alert v-if="coverage.paused" type="warning" :closable="false" title="采集已暂停，保留已有记录，暂停期间不派发新任务" />
      <el-empty v-if="coverage.state === 'NO_OBSERVATION'" description="未找到对应的官方观察，无法计算覆盖率" :image-size="56" />
      <template v-else>
        <p>观察时间 {{ time(coverage.observedAt) }} 北京时间 · {{ coverage.observationId }} · 快照 {{ coverage.snapshotId }}</p>
        <p><strong>{{ label(coverage.scope) }}</strong> · 观察到 {{ coverage.observedCount }} 场，明确在售 {{ coverage.observedOnSale }} 场，当前已核准 {{ coverage.boundOnSale }} 场
          · 在售分母 {{ coverage.denominator == null ? '待确认' : coverage.denominator + ' 场' }}</p>
        <p v-if="coverage.review">最近凭证 {{ coverage.review.evidenceRef }} · 独立清单 {{ coverage.review.total }} 场 · {{ time(coverage.review.comparedAt) }}</p>
        <el-table :data="coverage.list" max-height="480" row-key="saleId" empty-text="本次观察的官方清单为空">
          <el-table-column type="expand">
            <template #default="{row}">
              <div class="proof">
                <p>{{ row.league }} · {{ row.sourceSpan }} · 在售玩法 {{ row.openMarkets.join('、') || '未确认' }}</p>
                <p>当前归属版本 {{ row.bindingRevision ?? '—' }} · 本次重核 {{ time(row.assessedAt) }} · 记录于 {{ time(row.boundAt) }} · 业务生效 {{ time(row.effectiveAt) }}<span v-if="row.supersededAt"> · 已于 {{ time(row.supersededAt) }} 失效</span><span v-else-if="row.currentObservation !== true"> · 非最新观察，不可纠正</span></p>
                <template v-if="row.correction">
                  <p>归属纠正 #{{ row.correction.id }} · {{ label(row.correction.action) }} · 起点 {{ time(row.correction.effectiveAt) }} · 记录于 {{ time(row.correction.appliedAt) }}</p>
                  <p>原归属版本 {{ row.correction.previousRevision }} · 目标比赛 {{ row.correction.targetFixtureId || '—' }} · 操作人 {{ row.correction.operatorId }}</p>
                  <p>依据 {{ row.correction.evidenceRef }} · 原因 {{ row.correction.reason }} · 影响 {{ formatImpact(row.correction.impact) }}</p>
                </template>
                <details v-if="row.evidence"><summary>查看匹配依据</summary><pre>{{ JSON.stringify(row.evidence, null, 2) }}</pre></details>
                <el-table :data="row.requirements" empty-text="尚未生成应采明细">
                  <el-table-column label="应采项" min-width="130"><template #default="{row: r}">{{ label(r.subject) }} · {{ label(r.side) }}<div>{{ r.scope }}</div></template></el-table-column>
                  <el-table-column label="状态与原因" min-width="190"><template #default="{row: r}">
                    <div>{{ label(r.state) }}</div>
                    <template v-if="r.reason">
                      <div>{{ requirementReasonLabel(r.reason) }}</div>
                      <div v-if="requirementReasonGuide(r.reason)" class="reason-guide">处理：{{ requirementReasonGuide(r.reason) }}</div>
                    </template>
                  </template></el-table-column>
                  <el-table-column label="北京时间窗口" min-width="180"><template #default="{row: r}">{{ time(r.opensAt) }}<div>至 {{ time(r.deadline) }}</div></template></el-table-column>
                  <el-table-column label="计划与策略" min-width="178"><template #default="{row: r}">{{ r.planId || '—' }}<div>版本 {{ r.planRevision ?? '—' }} · {{ r.policyVersion }}</div></template></el-table-column>
                  <el-table-column label="发布与原件" min-width="190"><template #default="{row: r}">{{ r.publicationRevision ?? '—' }} · {{ time(r.publishedAt) }}<div>{{ r.evidenceRawId }}</div></template></el-table-column>
                </el-table>
                <p>归属评估记录（当前与历史，仅该观察版本，历史不可操作）</p>
                <el-table :data="row.assessments || []" empty-text="尚无归属评估记录">
                  <el-table-column type="expand">
                    <template #default="{ row: a }">
                      <template v-if="isCurrentAssessment(row, a)">
                        <p>当前评估详情见上，不重复展示。</p>
                      </template>
                      <template v-else>
                        <p>历史评估 · 归属版本 {{ a.bindingRevision }} · 不可操作，仅供查阅应采项</p>
                        <el-table :data="a.requirements || []" empty-text="该版本尚未生成应采明细">
                          <el-table-column label="应采项" min-width="130"><template #default="{row: r}">{{ label(r.subject) }} · {{ label(r.side) }}<div>{{ r.scope }}</div></template></el-table-column>
                          <el-table-column label="状态与原因" min-width="190"><template #default="{row: r}">
                            <div>{{ label(r.state) }}</div>
                            <template v-if="r.reason">
                              <div>{{ requirementReasonLabel(r.reason) }}</div>
                              <div v-if="requirementReasonGuide(r.reason)" class="reason-guide">处理：{{ requirementReasonGuide(r.reason) }}</div>
                            </template>
                          </template></el-table-column>
                          <el-table-column label="北京时间窗口" min-width="180"><template #default="{row: r}">{{ time(r.opensAt) }}<div>至 {{ time(r.deadline) }}</div></template></el-table-column>
                          <el-table-column label="计划与策略" min-width="178"><template #default="{row: r}">{{ r.planId || '—' }}<div>版本 {{ r.planRevision ?? '—' }} · {{ r.policyVersion }}</div></template></el-table-column>
                          <el-table-column label="发布与原件" min-width="190"><template #default="{row: r}">{{ r.publicationRevision ?? '—' }} · {{ time(r.publishedAt) }}<div>{{ r.evidenceRawId }}</div></template></el-table-column>
                        </el-table>
                      </template>
                    </template>
                  </el-table-column>
                  <el-table-column label="版本与状态" min-width="150">
                    <template #default="{ row: a }">
                      <el-tag :type="isCurrentAssessment(row, a) ? 'success' : 'info'" size="small">{{ isCurrentAssessment(row, a) ? '当前' : '历史' }}</el-tag>
                      <div>版本 {{ a.bindingRevision }} · {{ label(a.bindingState) }}</div>
                    </template>
                  </el-table-column>
                  <el-table-column label="比赛" min-width="130"><template #default="{ row: a }">{{ a.fixtureId || '—' }}</template></el-table-column>
                  <el-table-column label="本次重核与记录时间" min-width="220">
                    <template #default="{ row: a }">重核 {{ time(a.assessedAt) }}<div>记录于 {{ time(a.boundAt) }}</div></template>
                  </el-table-column>
                  <el-table-column label="业务生效与失效" min-width="220">
                    <template #default="{ row: a }">生效 {{ time(a.effectiveAt) }}<div>{{ a.supersededAt ? '失效于 ' + time(a.supersededAt) : '未失效' }}</div></template>
                  </el-table-column>
                  <el-table-column label="纠正记录" min-width="110"><template #default="{ row: a }">{{ a.correctionId != null ? '#' + a.correctionId : '—' }}</template></el-table-column>
                </el-table>
                <p>已开售玩法 · 当前彩果与开奖奖金单独核对，存档报价不代替实奖。</p>
                <el-table :data="row.drawCoverage" empty-text="尚无确认开售的玩法">
                  <el-table-column label="玩法" min-width="108"><template #default="{row: r}">{{ label(r.market) }}</template></el-table-column>
                  <el-table-column label="彩果" min-width="155"><template #default="{row: r}">{{ label(r.draw) }}<div>{{ r.revision }}</div></template></el-table-column>
                  <el-table-column label="开奖奖金" min-width="160"><template #default="{row: r}">{{ label(r.prize) }}</template></el-table-column>
                  <el-table-column label="固定奖金历史" min-width="195"><template #default="{row: r}">{{ label(r.historyState) }}<div v-if="r.historyRevision">修订 {{ r.historyRevision }} · {{ r.historyCount }} 笔</div></template></el-table-column>
                </el-table>
              </div>
            </template>
          </el-table-column>
          <el-table-column label="编号" min-width="110"><template #default="{row}">{{ row.number }}<div>{{ row.saleId }}</div></template></el-table-column>
          <el-table-column label="比赛" min-width="245"><template #default="{row}">{{ row.home }} 对 {{ row.away }}<div>{{ time(row.kickoff) }}</div></template></el-table-column>
          <el-table-column label="销售状态" min-width="120"><template #default="{row}">{{ row.saleState === 'ON_SALE' ? '在售' : '待确认' }}</template></el-table-column>
          <el-table-column label="归属" min-width="136"><template #default="{row}">{{ row.supersededAt ? '历史记录' : label(row.bindingState) }}</template></el-table-column>
          <el-table-column label="当前比赛" min-width="138"><template #default="{row}"><el-button v-if="row.fixtureId && !row.supersededAt" link type="primary" @click="emit('plans', row.fixtureId)">{{ row.fixtureId }} · 计划</el-button><span v-else>—</span></template></el-table-column>
          <el-table-column label="归属纠正" min-width="160">
            <template #default="{row}">
              <div v-if="row.correction">{{ label(row.correction.action) }} · {{ time(row.correction.appliedAt) }}</div>
              <el-button v-if="row.currentObservation === true && !row.supersededAt && row.bindingRevision > 0"
                v-hasPermi="['caiyi:ops:update']" link type="primary" :disabled="submitting"
                @click="openCorrection(row)">{{ row.correction ? '重新纠正' : '纠正归属' }}</el-button>
              <span v-else-if="!row.correction">—</span>
            </template>
          </el-table-column>
        </el-table>
      </template>
    </template>
    <el-dialog title="核对同一时点的独立官方清单" v-model="reviewing" width="600" :close-on-click-modal="false" :show-close="!saving" :close-on-press-escape="!saving">
      <p>{{ coverage?.businessDate }} · {{ coverage?.observedAt }} · {{ coverage?.observationId }}</p>
      <p>请使用该观察时点留存的另一份官方记录。须包含全部场次，包括暂停和待核场次。核对结果将留档。</p>
      <el-form label-position="top">
        <el-form-item label="独立凭证"><el-input v-model="inventory.evidenceRef" placeholder="OFFICIAL_LIST/凭证编号" /></el-form-item>
        <el-form-item label="清单总数"><el-input-number v-model="inventory.total" :min="0" :max="999" :precision="0" /></el-form-item>
        <el-form-item label="逐行粘贴官方比赛号与场次编号"><el-input type="textarea" :rows="6" v-model="inventory.text" placeholder="比赛号 周一001" /></el-form-item>
      </el-form>
      <template #footer><el-button :disabled="saving" @click="reviewing = false">取消</el-button><el-button type="primary" :loading="saving" @click="review">提交核对</el-button></template>
    </el-dialog>
    <el-dialog title="纠正销售归属" v-model="correction.visible" width="620" :close-on-click-modal="false" :show-close="!submitting" :close-on-press-escape="!submitting">
      <template v-if="correction.row">
        <p>{{ correction.row.number }} · {{ correction.row.saleId }} · {{ correction.row.home }} 对 {{ correction.row.away }}</p>
        <p>当前归属版本 {{ correction.row.bindingRevision }} · 当前比赛 {{ correction.row.fixtureId || '未关联比赛' }} · 观察 {{ time(correction.observedAt) }} · {{ correction.observationId }}</p>
        <el-alert type="info" :closable="false" title="纠正生成新的归属版本并停用旧归属，已冻结方案、结算和报告保持原记录。仅可对当前最新观察中的有效归属操作。" />
        <el-form label-position="top" :disabled="submitting">
          <el-form-item label="纠正动作">
            <el-radio-group v-model="correction.action">
              <el-radio value="DISABLE">停用当前错误归属</el-radio>
              <el-radio value="REBIND">改绑到已核实比赛</el-radio>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="correction.action === 'REBIND'" label="目标比赛编号">
            <el-input v-model="correction.targetFixtureId" maxlength="40" placeholder="已核实的目标比赛，如 f500-1234567" />
          </el-form-item>
          <el-form-item label="生效起点（北京时间，不得早于销售观察且不能晚于当前时间）">
            <el-date-picker v-model="correction.effectiveAt" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" :clearable="false" />
          </el-form-item>
          <el-form-item label="纠正依据"><el-input v-model="correction.evidenceRef" maxlength="200" placeholder="可核实的凭证或原件位置" /></el-form-item>
          <el-form-item label="纠正原因"><el-input type="textarea" :rows="2" v-model="correction.reason" maxlength="400" show-word-limit /></el-form-item>
        </el-form>
        <el-alert type="warning" :closable="false" :title="'影响预览：' + correctionPreview" />
        <el-alert v-if="submitError" class="mt-10px" type="error" :closable="false" :title="submitError" />
      </template>
      <template #footer>
        <el-button :disabled="submitting" @click="correction.visible = false">取消</el-button>
        <el-button type="danger" :loading="submitting" :disabled="submitting" @click="submitCorrection">提交纠正</el-button>
      </template>
    </el-dialog>
  </section>
</template>
<style scoped>
.sales { margin-block-end: 24px; }
.proof { padding: 0 20px 12px; }
.proof pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 260px; overflow: auto; }
.proof summary { cursor: pointer; }
.reason-guide { overflow-wrap: anywhere; color: var(--el-text-color-secondary); font-size: 12px; line-height: 1.5; }
</style>
