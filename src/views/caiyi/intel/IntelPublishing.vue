<script setup lang="ts">
import * as PublishingApi from '@/api/caiyi/intel/publishing'
import type { DailyEditorialMove, DailyPreview, MatchAccess, MatchPhase, MatchPreview } from '@/api/caiyi/intel/publishing'
import { checkPermi } from '@/utils/permission'
import { beijingTime as time } from '../beijingTime'

const message = useMessage()
const canPreview = checkPermi(['caiyi:ops:query'])
const canManage = checkPermi(['caiyi:ops:update'])
const activeTab = ref<'daily' | 'match'>('daily')

const labels: Record<string, string> = {
  OBSERVING: '观察中', READY: '就绪', BLOCKED: '受阻', PUBLISHED: '满足发布条件',
  NO_SALES: '当日无销售场次', LIST_UNAVAILABLE: '销售清单不可用', WITHDRAWN: '已撤回',
  SELECTED: '入选', OBSERVE: '观察', REJECTED: '未纳入',
  REJECTED_IDENTITY_NOT_VERIFIED: '销售身份尚未核实',
  REJECTED_MATCH_NOT_BOUND: '尚未绑定到已核准比赛',
  REJECTED_NOT_ON_SALE: '当前售态非在售（暂停、本次未列为在售或待确认）',
  REJECTED_MISSING_KICKOFF: '开球时间待核',
  REJECTED_ALREADY_STARTED: '已开赛，不再纳入本期',
  REJECTED_NO_PUBLICATION_RIGHT: '单场内容暂未获展示许可或已更正撤回',
  OBSERVE_REPORT_PENDING: '单场情报尚未就绪',
  OBSERVE_REPORT_NOT_REVIEWABLE: '单场版本缺少固定标识',
  OBSERVE_REPORT_NOT_APPROVED: '单场情报尚未审核通过',
  OBSERVE_REPORT_AFTER_CUTOFF: '单场冻结时间晚于本期截止',
  OBSERVE_INSUFFICIENT_FACTS: '支持事实不足',
  OBSERVE_COUNTER_EVIDENCE_MISSING: '反证核查尚未完成',
  OBSERVE_EDITORIAL_FIELDS_MISSING: '标题、关注理由或前瞻待补齐',
  OBSERVE_DUPLICATE_MATCH: '同场已有主条目',
  OBSERVE_OUTSIDE_EDITION_CAP: '本期排序未进入精选',
  SELECTED_SUBSTANTIVE_CHANGE: '实质变化优先',
  SELECTED_INDEPENDENT_DISAGREEMENT: '独立分歧优先',
  SELECTED_UPCOMING_CHECKPOINT: '临近节点优先',
  SELECTED_ELIGIBLE: '符合基本条件',
  SUBSTANTIVE_CHANGE: '实质变化', INDEPENDENT_DISAGREEMENT: '独立分歧',
  UPCOMING_CHECKPOINT: '临近节点', ELIGIBLE_ONLY: '仅合规',
  COMPETITION_DIVERSITY: '赛事多样性', KICKOFF_ASC: '开球升序',
  OFFICIAL_NUMBER_ASC: '官方编号升序', EDITORIAL_REORDER: '编辑调序',
  ON_SALE: '在售', SUSPENDED: '明确暂停', NOT_LISTED: '本次未列为在售', UNCONFIRMED: '待确认', VERIFIED: '已核准',
  AUTO_VERIFIED: '自动核对范围', MATCHED: '独立全日核准', MISMATCH: '独立核对不一致（已阻断）',
  INDEPENDENT_CHECK_REQUIRED: '需人工独立核对', GROUPS_UNAVAILABLE: '缺少官方分组，无法确认范围',
  UNKNOWN: '清单范围未知', OBSERVED: '已观察', NO_OBSERVATION: '无可用观察', OBSERVED_EMPTY: '空清单观察',
  DIFFERENT: '官方赛程与计算器在售清单存在差异', NO_OPEN_ROWS: '无明确在售行',
  INCOMPLETE: '双源比对凭据不完整', INCOMPLETE_EVIDENCE: '快照证据不完整',
  OPEN: '公开全文', SUMMARY: '仅摘要', PREMATCH: '赛前', REVIEW: '赛后复盘',
  HOME: '主队', AWAY: '客队', CONFIRMED: '正式名单', EXPECTED: '预计名单',
  EVIDENCE: '证据', LINEUP: '阵容', SCHEDULE: '赛程', STATUS: '状态'
}
const autoCheckLabels: Record<string, string> = {
  PASSED: '自动核对通过',
  REVIEW_REQUIRED: '自动核对异常，需人工复核',
  PENDING: '自动核对等待中'
}
const label = (key?: string | null) => (key == null ? '—' : labels[key] || key)
const autoCheckLabel = (state?: string | null) => (state ? autoCheckLabels[state] || state : '暂无自动核对')
const labelList = (keys?: string[] | null) => (keys || []).map(k => label(k)).join('、') || '—'
const beijing = (value?: string | null) => value ? `${time(value)}（北京时间）` : '—'
const baseState = (revision: number, withdrawn: boolean) =>
  withdrawn ? '已撤回' : revision > 0 ? '未撤回' : '尚无已发布版本'

const dailyDay = ref(time(Date.now()).slice(0, 10))
const dailyMoves = ref<DailyEditorialMove[]>([])
const dailyPreview = shallowRef<DailyPreview | null>(null)
const dailyReason = ref('')
const dailyError = ref('')
const dailyOutcome = ref('')
const dailyPreviewing = ref(false)
const dailySubmitting = ref(false)
let dailySerial = 0

function clearDailyPreview() {
  dailySerial++
  dailyPreview.value = null
  dailyError.value = ''
  dailyOutcome.value = ''
  dailyPreviewing.value = false
}
watch(dailyDay, () => {
  dailyMoves.value = []
  dailyReason.value = ''
  clearDailyPreview()
})
watch(dailyMoves, clearDailyPreview, { deep: true })
function addMove() {
  if (dailySubmitting.value) return
  dailyMoves.value.push({ salesIdentityId: '', newPosition: dailyMoves.value.length + 1, reason: '' })
}
function removeMove(index: number) {
  if (dailySubmitting.value) return
  dailyMoves.value.splice(index, 1)
}
function buildDailyMoves(): DailyEditorialMove[] | null {
  const moves: DailyEditorialMove[] = []
  const seen = new Set<string>()
  for (const move of dailyMoves.value) {
    const salesIdentityId = move.salesIdentityId.trim()
    const reason = move.reason.trim()
    if (!salesIdentityId) {
      message.error('请填写调序的销售身份')
      return null
    }
    if (!Number.isInteger(move.newPosition) || move.newPosition < 1) {
      message.error('调序位置须为正整数')
      return null
    }
    if (!reason) {
      message.error('调序必须说明理由')
      return null
    }
    if (seen.has(salesIdentityId)) {
      message.error('同一销售身份不能重复调序')
      return null
    }
    seen.add(salesIdentityId)
    moves.push({ salesIdentityId, newPosition: move.newPosition, reason })
  }
  return moves
}
function buildDailyInput() {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dailyDay.value)) {
    message.error('请选择销售日')
    return
  }
  const editorialMoves = buildDailyMoves()
  if (!editorialMoves) return
  return { businessDate: dailyDay.value, editorialMoves }
}
async function previewDaily() {
  if (dailyPreviewing.value || dailySubmitting.value || !canPreview) return
  const input = buildDailyInput()
  if (!input) return
  const serial = ++dailySerial
  dailyPreviewing.value = true
  dailyError.value = ''
  dailyOutcome.value = ''
  try {
    const result = await PublishingApi.previewDaily(input)
    if (serial !== dailySerial) return
    if (result.businessDate !== input.businessDate) {
      dailyPreview.value = null
      dailyError.value = '预览销售日与原请求不一致，请重新读取'
      return
    }
    dailyPreview.value = result
  } catch {
    if (serial !== dailySerial) return
    dailyPreview.value = null
    dailyError.value = '预览失败，已保留当前输入，请核对后重试'
  } finally {
    if (serial === dailySerial) dailyPreviewing.value = false
  }
}
async function publishDaily() {
  if (dailySubmitting.value || !canManage) return
  const preview = dailyPreview.value
  if (!preview) {
    message.error('请先预览当日情报')
    return
  }
  const input = buildDailyInput()
  if (!input) return
  const signature = preview.signature
  if (!preview.publishable || !signature) {
    message.warning('本次预览未达到发布条件，不能发布；请按预览原因补齐后重新预览')
    return
  }
  const reason = dailyReason.value.trim()
  if (!reason) {
    message.error('请填写发布理由')
    return
  }
  const serial = dailySerial
  dailySubmitting.value = true
  dailyError.value = ''
  try {
    const consent = await ElMessageBox.confirm(
      `确认发布 ${preview.businessDate} 每日情报（基版 ${preview.baseRevision}，入选 ${preview.items.length} 项，调序 ${preview.editorialChanges.length} 项，截止 ${time(preview.cutoff)}）？发布将冻结本期内容并按新版本公开。理由：${reason}`,
      '确认发布每日情报',
      { type: 'warning', confirmButtonText: '确认发布', cancelButtonText: '取消' }
    ).then(() => true, () => false)
    if (!consent) return
    if (dailySerial !== serial || dailyPreview.value !== preview || dailyDay.value !== preview.businessDate) {
      dailyError.value = '预览对象已变化，本次未提交，请重新预览'
      return
    }
    let result: PublishingApi.DailyEditionResult
    try {
      result = await PublishingApi.publishDaily({
        businessDate: preview.businessDate,
        editorialMoves: input.editorialMoves,
        baseRevision: preview.baseRevision,
        signature,
        reason
      })
    } catch {
      dailyError.value = '发布失败或结果未确认，已保留输入与预览；如提示预览过期或版本冲突，请重新预览后再提交'
      return
    }
    clearDailyPreview()
    dailyReason.value = ''
    dailyOutcome.value = `已发布 ${preview.businessDate} · 版本 ${result.revision} · 状态 ${label(result.state)}`
    message.success('已发布每日情报')
  } finally {
    dailySubmitting.value = false
  }
}
async function withdrawDaily() {
  if (dailySubmitting.value || !canManage) return
  const preview = dailyPreview.value
  if (!preview) {
    message.error('请先预览当日版本再撤回')
    return
  }
  if (preview.withdrawn) {
    message.error('当前基版已撤回，不能再次撤回')
    return
  }
  if (!Number.isInteger(preview.baseRevision) || preview.baseRevision < 1) {
    message.error('当日尚无已发布版本可撤回')
    return
  }
  const reason = dailyReason.value.trim()
  if (!reason) {
    message.error('请填写撤回理由')
    return
  }
  const serial = dailySerial
  dailySubmitting.value = true
  dailyError.value = ''
  try {
    const consent = await ElMessageBox.confirm(
      `确认撤回 ${preview.businessDate} 每日情报当前版本 ${preview.baseRevision}？撤回将生成新版本并停止公开展示。理由：${reason}`,
      '确认撤回每日情报',
      { type: 'warning', confirmButtonText: '确认撤回', cancelButtonText: '取消' }
    ).then(() => true, () => false)
    if (!consent) return
    if (dailySerial !== serial || dailyPreview.value !== preview || dailyDay.value !== preview.businessDate) {
      dailyError.value = '预览对象已变化，本次未提交，请重新预览'
      return
    }
    let result: PublishingApi.DailyEditionResult
    try {
      result = await PublishingApi.withdrawDaily({
        businessDate: preview.businessDate,
        baseRevision: preview.baseRevision,
        reason
      })
    } catch {
      dailyError.value = '撤回失败或结果未确认，已保留输入与预览；如提示版本已更新，请重新预览后再核对'
      return
    }
    clearDailyPreview()
    dailyReason.value = ''
    dailyOutcome.value = `已撤回 ${preview.businessDate} · 当前版本 ${result.currentRevision} · 状态 ${label(result.state)}`
    message.success('已撤回每日情报')
  } finally {
    dailySubmitting.value = false
  }
}

const matchFixtureId = ref('')
const matchPhase = ref<MatchPhase>('PREMATCH')
const matchAccess = ref<MatchAccess>('OPEN')
const matchCorrection = ref(false)
const matchPreview = shallowRef<MatchPreview | null>(null)
const visibleLineups = computed(() =>
  (matchPreview.value?.lineups ?? []).filter(lineup => lineup.starters.length > 0 || lineup.bench.length > 0)
)
const matchReason = ref('')
const matchError = ref('')
const matchOutcome = ref('')
const matchPreviewing = ref(false)
const matchSubmitting = ref(false)
let matchSerial = 0

function clearMatchPreview() {
  matchSerial++
  matchPreview.value = null
  matchError.value = ''
  matchOutcome.value = ''
  matchPreviewing.value = false
}
watch([matchFixtureId, matchPhase], () => {
  matchCorrection.value = false
  matchReason.value = ''
  clearMatchPreview()
})
watch([matchAccess, matchCorrection], clearMatchPreview, { flush: 'sync' })
function buildMatchInput() {
  const fixtureId = matchFixtureId.value.trim()
  if (!fixtureId) {
    message.error('请填写比赛编号')
    return
  }
  if (matchPhase.value !== 'PREMATCH' && matchPhase.value !== 'REVIEW') {
    message.error('请选择赛前或赛后阶段')
    return
  }
  if (matchAccess.value !== 'OPEN' && matchAccess.value !== 'SUMMARY') {
    message.error('请选择公开发布范围')
    return
  }
  return { fixtureId, phase: matchPhase.value, access: matchAccess.value, correction: matchCorrection.value }
}
async function loadMatchPreview() {
  if (matchPreviewing.value || matchSubmitting.value || !canPreview) return
  const input = buildMatchInput()
  if (!input) return
  const serial = ++matchSerial
  matchPreviewing.value = true
  matchError.value = ''
  matchOutcome.value = ''
  try {
    const result = await PublishingApi.previewMatch(input)
    if (serial !== matchSerial) return
    if (result.fixtureId !== input.fixtureId || result.phase !== input.phase ||
      result.access !== input.access || result.correction !== input.correction) {
      matchPreview.value = null
      matchError.value = '预览的比赛、阶段、公开范围或发布方式与原请求不一致，请重新读取'
      return
    }
    matchPreview.value = result
  } catch {
    if (serial !== matchSerial) return
    matchPreview.value = null
    matchError.value = '预览失败，已保留当前输入，请核对后重试'
  } finally {
    if (serial === matchSerial) matchPreviewing.value = false
  }
}
async function publishMatch() {
  if (matchSubmitting.value || !canManage) return
  const preview = matchPreview.value
  if (!preview) {
    message.error('请先预览单场内容')
    return
  }
  const signature = preview.signature
  if (preview.state !== 'READY' || !preview.publishable || !signature) {
    message.warning('本次单场预览未达到发布条件，不能发布；请按预览原因补齐后重新预览')
    return
  }
  const correction = preview.correction
  if (correction && (preview.withdrawn || preview.baseRevision < 1)) {
    message.warning('当前基版为初发或已撤回，不能纠错；请取消纠错后重新预览')
    return
  }
  const reason = matchReason.value.trim()
  if (!reason) {
    message.error('请填写发布理由')
    return
  }
  if (reason.length > 400) {
    message.error('单场发布理由最多 400 字')
    return
  }
  const serial = matchSerial
  matchSubmitting.value = true
  matchError.value = ''
  try {
    const accessText = preview.access === 'OPEN'
      ? '公开全文'
      : '仅公开摘要，不公开全文；若该场此前公开全文，本版发布后停用该场此前公开全文'
    const modeText = correction ? '纠错发布：停用上个版本' : `修订发布（基版 ${preview.baseRevision}）`
    const consent = await ElMessageBox.confirm(
      `确认发布 ${preview.fixtureId} ${label(preview.phase)}（${label(preview.access)}）？${accessText}，${modeText}，截止 ${time(preview.cutoff)}。理由：${reason}`,
      correction ? '确认纠错发布单场内容' : '确认发布单场内容',
      { type: 'warning', confirmButtonText: '确认发布', cancelButtonText: '取消' }
    ).then(() => true, () => false)
    if (!consent) return
    if (matchSerial !== serial || matchPreview.value !== preview) {
      matchError.value = '预览对象已变化，本次未提交，请重新预览'
      return
    }
    let result: PublishingApi.MatchPublishResult
    try {
      result = await PublishingApi.publishMatch({
        fixtureId: preview.fixtureId,
        phase: preview.phase,
        access: preview.access,
        baseRevision: preview.baseRevision,
        signature,
        reason,
        correction
      })
    } catch {
      matchError.value = '发布失败或结果未确认，已保留输入与预览；如提示预览过期或版本冲突，请重新预览后再提交'
      return
    }
    clearMatchPreview()
    matchReason.value = ''
    matchCorrection.value = false
    matchOutcome.value = `已${correction ? '纠错' : ''}发布 ${preview.fixtureId} · 报告 ${result.reportId} · 版本 ${result.version} · 状态 ${label(result.state)}`
    message.success(correction ? '已纠错发布单场内容' : '已发布单场内容')
  } finally {
    matchSubmitting.value = false
  }
}
async function withdrawMatch() {
  if (matchSubmitting.value || !canManage) return
  const preview = matchPreview.value
  if (!preview) {
    message.error('请先预览单场内容再撤回')
    return
  }
  if (preview.withdrawn) {
    message.error('当前基版已撤回，不能再次撤回')
    return
  }
  if (!Number.isInteger(preview.baseRevision) || preview.baseRevision < 1) {
    message.error('当前比赛尚无已发布版本可撤回')
    return
  }
  const reason = matchReason.value.trim()
  if (!reason) {
    message.error('请填写撤回理由')
    return
  }
  if (reason.length > 400) {
    message.error('单场撤回理由最多 400 字')
    return
  }
  const serial = matchSerial
  matchSubmitting.value = true
  matchError.value = ''
  try {
    const consent = await ElMessageBox.confirm(
      `确认撤回 ${preview.fixtureId} 当前已发布版本 ${preview.baseRevision}（${label(preview.phase)} · ${label(preview.access)}）？撤回后停止公开展示。理由：${reason}`,
      '确认撤回单场内容',
      { type: 'warning', confirmButtonText: '确认撤回', cancelButtonText: '取消' }
    ).then(() => true, () => false)
    if (!consent) return
    if (matchSerial !== serial || matchPreview.value !== preview) {
      matchError.value = '预览对象已变化，本次未提交，请重新预览'
      return
    }
    let result: PublishingApi.MatchPublishResult
    try {
      result = await PublishingApi.withdrawMatch({
        fixtureId: preview.fixtureId,
        baseRevision: preview.baseRevision,
        reason
      })
    } catch {
      matchError.value = '撤回失败或结果未确认，已保留输入与预览；如提示版本已更新，请重新预览后再核对'
      return
    }
    clearMatchPreview()
    matchReason.value = ''
    matchCorrection.value = false
    matchOutcome.value = `已撤回 ${preview.fixtureId} · 报告 ${result.reportId} · 版本 ${result.version} · 状态 ${label(result.state)}`
    message.success('已撤回单场内容')
  } finally {
    matchSubmitting.value = false
  }
}
</script>

<template>
  <div class="publishing">
    <el-alert
      type="info"
      :closable="false"
      class="mb-10px"
      title="先预览，再决定是否发布。预览不改变已发布内容，切换对象后需重新预览。发布和撤回均须填写理由并确认。"
    />
    <el-tabs v-model="activeTab">
      <el-tab-pane label="每日情报" name="daily">
        <el-form inline @submit.prevent="previewDaily">
          <el-form-item label="销售日">
            <el-date-picker v-model="dailyDay" value-format="YYYY-MM-DD" :clearable="false" :disabled="dailySubmitting" />
          </el-form-item>
          <el-form-item>
            <el-button v-hasPermi="['caiyi:ops:query']" native-type="submit" :loading="dailyPreviewing"
              :disabled="dailyPreviewing || dailySubmitting">预览本期</el-button>
          </el-form-item>
        </el-form>
        <section class="moves">
          <p class="section-title">编辑调序（仅调整已入选条目顺序，须逐项说明理由；修改后需重新预览）</p>
          <el-table :data="dailyMoves" size="small" empty-text="未设置调序，按规则默认排序">
            <el-table-column label="销售身份" min-width="150">
              <template #default="{ row }">
                <el-input v-model="row.salesIdentityId" :disabled="dailySubmitting" />
              </template>
            </el-table-column>
            <el-table-column label="新位置" width="140">
              <template #default="{ row }">
                <el-input-number v-model="row.newPosition" :min="1" :precision="0" :disabled="dailySubmitting" />
              </template>
            </el-table-column>
            <el-table-column label="调序理由" min-width="220">
              <template #default="{ row }">
                <el-input v-model="row.reason" maxlength="500" :disabled="dailySubmitting" />
              </template>
            </el-table-column>
            <el-table-column label="操作" width="80">
              <template #default="{ $index }">
                <el-button link type="danger" :disabled="dailySubmitting" @click="removeMove($index)">移除</el-button>
              </template>
            </el-table-column>
          </el-table>
          <el-button class="mt-6px" :disabled="dailySubmitting" @click="addMove">添加调序项</el-button>
        </section>
        <el-alert v-if="dailyError" class="mb-10px" type="error" :closable="false" :title="dailyError" />
        <el-alert v-if="dailyOutcome" class="mb-10px" type="success" :closable="false" :title="dailyOutcome" />
        <template v-if="dailyPreview">
          <div class="preview-head">
            <p><strong>{{ dailyPreview.businessDate }}</strong> · 状态 {{ label(dailyPreview.state) }} · 本次预览 {{ dailyPreview.publishable && dailyPreview.signature ? '可发布' : '不可发布' }}
              · 当前基版 {{ dailyPreview.baseRevision }}（{{ baseState(dailyPreview.baseRevision, !!dailyPreview.withdrawn) }}） · 截止 {{ beijing(dailyPreview.cutoff) }} · 下次更新 {{ beijing(dailyPreview.nextUpdateAt) }}</p>
            <p v-if="dailyPreview.signature">预览签名 {{ dailyPreview.signature }}</p>
            <el-alert v-if="dailyPreview.withdrawn" type="info" :closable="false"
              title="当前基版已撤回，不能再次撤回；如需恢复公开展示，请重新预览并发布新版本。" />
            <el-alert v-if="dailyPreview.reason" type="warning" :closable="false"
              :title="dailyPreview.publishable ? dailyPreview.reason : '本次预览不可发布：' + dailyPreview.reason" />
            <el-alert v-if="!dailyPreview.publishable || !dailyPreview.signature" type="warning" :closable="false"
              title="本次预览未达到发布条件，当前基版状态不变。" />
          </div>
          <h4>销售覆盖</h4>
          <el-alert
            v-if="dailyPreview.salesProof?.scope === 'MISMATCH' || dailyPreview.salesProof?.review?.verdict === 'MISMATCH'"
            type="error"
            :closable="false"
            class="mb-10px"
            title="独立清单核对不一致，已阻断本期分母与发布；请到「赛前资料覆盖」核实差异后重新提交独立核对。"
          />
          <el-alert
            v-else-if="dailyPreview.salesProof?.scope === 'AUTO_VERIFIED'"
            type="info"
            :closable="false"
            class="mb-10px"
            title="本期销售覆盖按自动核对范围确认分母（正常日默认生效，非独立全日核准；无需强制人工独立核对）。"
          />
          <el-alert
            v-else-if="dailyPreview.salesProof?.scope === 'MATCHED'"
            type="success"
            :closable="false"
            class="mb-10px"
            title="本期销售覆盖已通过独立全日核准确认分母。"
          />
          <el-alert
            v-else-if="dailyPreview.salesProof?.autoCheck?.state === 'REVIEW_REQUIRED' || dailyPreview.salesProof?.scope === 'INDEPENDENT_CHECK_REQUIRED' || dailyPreview.salesProof?.scope === 'GROUPS_UNAVAILABLE'"
            type="warning"
            :closable="false"
            class="mb-10px"
            :title="'自动核对异常，需到「赛前资料覆盖」复核或按权限提交独立清单核对' + (dailyPreview.salesProof?.autoCheck?.reason ? '：' + label(dailyPreview.salesProof.autoCheck.reason) : '。')"
          />
          <el-alert
            v-else-if="dailyPreview.salesProof?.autoCheck?.state === 'PENDING'"
            type="info"
            :closable="false"
            class="mb-10px"
            :title="'自动核对等待中，分母尚未确认' + (dailyPreview.salesProof?.autoCheck?.reason ? '：' + label(dailyPreview.salesProof.autoCheck.reason) : '。')"
          />
          <el-descriptions v-if="dailyPreview.salesProof" :column="3" border size="small">
            <el-descriptions-item label="销售日">{{ dailyPreview.salesProof.businessDate || '—' }}</el-descriptions-item>
            <el-descriptions-item label="观察号">{{ dailyPreview.salesProof.observationId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="快照">{{ dailyPreview.salesProof.snapshotId || '—' }}</el-descriptions-item>
            <el-descriptions-item label="观察时间">{{ time(dailyPreview.salesProof.observedAt) }}</el-descriptions-item>
            <el-descriptions-item label="清单状态">{{ label(dailyPreview.salesProof.state) }}</el-descriptions-item>
            <el-descriptions-item label="核对范围">{{ label(dailyPreview.salesProof.scope) }}</el-descriptions-item>
            <el-descriptions-item label="分组数">{{ dailyPreview.salesProof.groupCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="观察/声明">{{ dailyPreview.salesProof.observedCount ?? '—' }} / {{ dailyPreview.salesProof.declaredCount ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="在售分母">{{ dailyPreview.salesProof.scope === 'MISMATCH' || dailyPreview.salesProof.review?.verdict === 'MISMATCH' ? '已阻断' : (dailyPreview.salesProof.denominator ?? '待确认') }}</el-descriptions-item>
            <el-descriptions-item label="明确在售">{{ dailyPreview.salesProof.observedOnSale ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="已核准在售">{{ dailyPreview.salesProof.boundOnSale ?? '—' }}</el-descriptions-item>
            <el-descriptions-item label="全量核对">{{ dailyPreview.salesProof.inventoryCount ?? '—' }} 场</el-descriptions-item>
            <el-descriptions-item label="自动核对">
              <template v-if="dailyPreview.salesProof.autoCheck">
                {{ autoCheckLabel(dailyPreview.salesProof.autoCheck.state) }}<template v-if="dailyPreview.salesProof.autoCheck.total != null"> · {{ dailyPreview.salesProof.autoCheck.total }} 场</template><template v-if="dailyPreview.salesProof.autoCheck.observedAt"> · {{ time(dailyPreview.salesProof.autoCheck.observedAt) }}</template><template v-if="dailyPreview.salesProof.autoCheck.reason">（{{ label(dailyPreview.salesProof.autoCheck.reason) }}）</template>
              </template>
              <template v-else>—</template>
            </el-descriptions-item>
            <el-descriptions-item label="独立核对">
              <template v-if="dailyPreview.salesProof.review">
                {{ label(dailyPreview.salesProof.review.verdict) }} · {{ dailyPreview.salesProof.review.total ?? '—' }} 场
              </template>
              <template v-else>{{ dailyPreview.salesProof.scope === 'AUTO_VERIFIED' ? '未提交（正常日无需强制）' : '未提交' }}</template>
            </el-descriptions-item>
            <el-descriptions-item label="独立凭证">{{ dailyPreview.salesProof.review?.evidenceRef || '—' }}</el-descriptions-item>
            <el-descriptions-item label="采集暂停">{{ dailyPreview.salesProof.paused ? '是' : '否' }}</el-descriptions-item>
          </el-descriptions>
          <el-table v-if="dailyPreview.salesProof?.salesStates?.length" :data="dailyPreview.salesProof.salesStates"
            size="small" class="mt-6px" max-height="260">
            <el-table-column label="编号" min-width="120">
              <template #default="{ row }">{{ row.number }}<div>{{ row.saleId }}</div></template>
            </el-table-column>
            <el-table-column label="销售状态" min-width="100">
              <template #default="{ row }">{{ label(row.saleState) }}</template>
            </el-table-column>
            <el-table-column label="官方状态" min-width="100">
              <template #default="{ row }">{{ row.officialState || '—' }}</template>
            </el-table-column>
            <el-table-column label="归属" min-width="140">
              <template #default="{ row }">{{ label(row.bindingState) }} · 版本 {{ row.bindingRevision ?? '—' }}<div v-if="row.supersededAt">已于 {{ time(row.supersededAt) }} 失效</div></template>
            </el-table-column>
            <el-table-column label="比赛" min-width="120">
              <template #default="{ row }">{{ row.fixtureId || '—' }}</template>
            </el-table-column>
            <el-table-column label="开球" min-width="150">
              <template #default="{ row }">{{ time(row.kickoff) }}</template>
            </el-table-column>
          </el-table>

          <h4>全部处置（{{ dailyPreview.dispositions.length }}）</h4>
          <el-table :data="dailyPreview.dispositions" row-key="salesIdentityId" size="small" max-height="440">
            <el-table-column type="expand">
              <template #default="{ row }">
                <div class="detail">
                  <p>固定版本：{{ row.fixedVersion ? row.fixedVersion.reportId + ' · 修订 ' + row.fixedVersion.revision + ' · ' + row.fixedVersion.contentHash : '—' }}</p>
                  <p>排序依据：{{ labelList(row.rankingBases) }} · 编辑理由：{{ row.editorReason || '—' }}</p>
                  <p v-if="row.editorial">标题：{{ row.editorial.headline }}<br />关注理由：{{ row.editorial.watchReason }}<br />前瞻：{{ row.editorial.outlook }}</p>
                  <p>下一节点：{{ row.nextCheckpoint ? time(row.nextCheckpoint.at) + ' · ' + row.nextCheckpoint.description : '—' }}</p>
                  <h5>支持证据</h5>
                  <ul>
                    <li v-for="(e, ei) in row.supportingEvidence" :key="'sp' + ei">{{ e.claim }}（{{ e.sourceRef }} · {{ time(e.knownAt) }} · 组 {{ e.sourceGroupId }}）</li>
                    <li v-if="!row.supportingEvidence?.length">—</li>
                  </ul>
                  <h5>反向证据</h5>
                  <ul>
                    <li v-for="(e, ei) in row.counterEvidence" :key="'ct' + ei">{{ e.claim }}（{{ e.sourceRef }} · {{ time(e.knownAt) }} · 组 {{ e.sourceGroupId }}）</li>
                    <li v-if="!row.counterEvidence?.length">—</li>
                  </ul>
                  <template v-if="row.disagreements?.length">
                    <h5>独立分歧</h5>
                    <p v-for="(d, di) in row.disagreements" :key="'d' + di">{{ d.measure }}：
                      <span v-for="(j, ji) in d.judgments" :key="ji">{{ j.sourceGroupId }} {{ j.stance }}（{{ j.basis }} / {{ j.condition }}）；</span>
                    </p>
                  </template>
                  <template v-if="row.substantiveChanges?.length">
                    <h5>实质变化</h5>
                    <p v-for="(c, ci) in row.substantiveChanges" :key="'s' + ci">{{ label(c.kind) }} · {{ c.changedJudgment }} · {{ c.detail }}（{{ time(c.knownAt) }}）</p>
                  </template>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="销售身份" min-width="110">
              <template #default="{ row }">{{ row.salesIdentityId }}<div>{{ row.matchId || '—' }}</div></template>
            </el-table-column>
            <el-table-column label="处置与原因" min-width="200">
              <template #default="{ row }">{{ label(row.disposition) }} · {{ label(row.reason) }}</template>
            </el-table-column>
            <el-table-column label="序号" width="70">
              <template #default="{ row }">{{ row.rank }}</template>
            </el-table-column>
            <el-table-column label="标题" min-width="200">
              <template #default="{ row }">{{ row.editorial?.headline || '—' }}</template>
            </el-table-column>
            <el-table-column label="反向证据" min-width="200">
              <template #default="{ row }">
                <div class="proof-lines">{{ row.counterEvidence?.map(e => e.claim).join('\n') || '—' }}</div>
              </template>
            </el-table-column>
          </el-table>

          <h4>入选（{{ dailyPreview.items.length }}）</h4>
          <el-table :data="dailyPreview.items" size="small" empty-text="本期暂无入选条目">
            <el-table-column label="序号" width="70">
              <template #default="{ row }">{{ row.rank }}</template>
            </el-table-column>
            <el-table-column label="比赛" min-width="200">
              <template #default="{ row }">{{ row.number }} · {{ row.competition }}<div>{{ row.home }} 对 {{ row.away }}</div><div>开球：{{ beijing(row.kickoff) }} · {{ row.fixtureId }}</div></template>
            </el-table-column>
            <el-table-column label="报告版本" min-width="150">
              <template #default="{ row }">{{ row.reportId }}<div>固定修订 {{ row.reportVersion }} · 最新 {{ row.latestVersion }}</div></template>
            </el-table-column>
            <el-table-column label="刊发文案" min-width="260">
              <template #default="{ row }"><div>{{ row.headline }}</div><div>关注理由：{{ row.watchReason }}</div><div>前瞻：{{ row.outlook }}</div></template>
            </el-table-column>
            <el-table-column label="反向证据" min-width="200">
              <template #default="{ row }">
                <div class="proof-lines">{{ row.counterEvidence?.join('\n') || '—' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="下一节点与变化" min-width="220">
              <template #default="{ row }">
                <div>下一个观察点：{{ row.nextCheckpoint ? beijing(row.nextCheckpoint.at) + ' · ' + row.nextCheckpoint.description : '—' }}</div>
                <div>已核转跟踪时间：{{ beijing(row.trackingAt) }}</div>
                <div v-if="row.change">变化：{{ row.change }}</div>
              </template>
            </el-table-column>
          </el-table>

          <template v-if="dailyPreview.editorialChanges?.length">
            <h4>编辑调序记录</h4>
            <el-table :data="dailyPreview.editorialChanges" size="small">
              <el-table-column label="销售身份" prop="salesIdentityId" min-width="120" />
              <el-table-column label="原位置 → 新位置" min-width="130">
                <template #default="{ row }">{{ row.fromRank }} → {{ row.toRank }}</template>
              </el-table-column>
              <el-table-column label="调序理由" prop="reason" min-width="240" />
            </el-table>
          </template>

          <h4>观察</h4>
          <ul v-if="dailyPreview.observations?.length" class="observations">
            <li v-for="(o, oi) in dailyPreview.observations" :key="oi">{{ o }}</li>
          </ul>
          <p v-else>—</p>

          <el-form class="mt-10px" label-position="top">
            <el-form-item label="发布/撤回理由（必填）">
              <el-input type="textarea" :rows="2" v-model="dailyReason" maxlength="500" show-word-limit :disabled="dailySubmitting" />
            </el-form-item>
          </el-form>
          <div class="actions">
            <el-button type="primary" v-hasPermi="['caiyi:ops:update']" :loading="dailySubmitting"
              :disabled="dailySubmitting || dailyPreviewing || !canManage || !dailyPreview.publishable || !dailyPreview.signature || !dailyReason.trim()"
              @click="publishDaily">发布每日情报</el-button>
            <el-button type="danger" plain v-hasPermi="['caiyi:ops:update']" :loading="dailySubmitting"
              :disabled="dailySubmitting || dailyPreviewing || !canManage || dailyPreview.withdrawn || dailyPreview.baseRevision < 1 || !dailyReason.trim()"
              @click="withdrawDaily">撤回当前版本</el-button>
            <span class="hint">预览需 caiyi:ops:query，发布与撤回需 caiyi:ops:update。</span>
          </div>
        </template>
      </el-tab-pane>

      <el-tab-pane label="单场刊发" name="match">
        <el-alert type="info" :closable="false"
          title="公开范围对所有读者生效。改为仅摘要后，本场此前公开的全文也会停用。" />
        <el-form inline class="mt-10px" @submit.prevent="loadMatchPreview">
          <el-form-item label="比赛编号">
            <el-input v-model="matchFixtureId" maxlength="40" :disabled="matchSubmitting || matchPreviewing" />
          </el-form-item>
          <el-form-item label="阶段">
            <el-select v-model="matchPhase" class="match-option" :disabled="matchSubmitting || matchPreviewing">
              <el-option label="赛前（PREMATCH）" value="PREMATCH" />
              <el-option label="赛后复盘（REVIEW）" value="REVIEW" />
            </el-select>
          </el-form-item>
          <el-form-item label="公开范围">
            <el-select v-model="matchAccess" class="match-option" :disabled="matchSubmitting || matchPreviewing">
              <el-option label="公开全文（OPEN）" value="OPEN" />
              <el-option label="仅摘要（SUMMARY）" value="SUMMARY" />
            </el-select>
          </el-form-item>
          <el-form-item>
            <el-checkbox v-model="matchCorrection" :disabled="matchSubmitting || matchPreviewing">作为纠错发布</el-checkbox>
          </el-form-item>
          <el-form-item>
            <el-button v-hasPermi="['caiyi:ops:query']" native-type="submit" :loading="matchPreviewing"
              :disabled="matchPreviewing || matchSubmitting">预览单场</el-button>
          </el-form-item>
        </el-form>
        <p class="hint">更改选项后请重新预览。{{ matchCorrection
          ? '纠错会停用上个版本。首发和已撤回的版本无法纠错。'
          : '正常发布会保存新版本，只有更正原文时才勾选纠错。' }}</p>
        <el-alert v-if="matchError" class="mb-10px" type="error" :closable="false" :title="matchError" />
        <el-alert v-if="matchOutcome" class="mb-10px" type="success" :closable="false" :title="matchOutcome" />
        <template v-if="matchPreview">
          <div class="preview-head">
            <p><strong>{{ matchPreview.fixtureId }}</strong> · {{ label(matchPreview.phase) }} · {{ label(matchPreview.access) }}{{ matchPreview.correction ? ' · 纠错发布' : ' · 修订发布' }}
              · 状态 {{ label(matchPreview.state) }} · 本次预览 {{ matchPreview.state === 'READY' && matchPreview.publishable && matchPreview.signature ? '可发布' : '不可发布' }}
              · 当前基版 {{ matchPreview.baseRevision }}（{{ baseState(matchPreview.baseRevision, matchPreview.withdrawn) }}） · 截止 {{ beijing(matchPreview.cutoff) }}</p>
            <p v-if="matchPreview.signature">预览签名 {{ matchPreview.signature }}</p>
            <el-alert v-if="matchPreview.reason" :type="matchPreview.publishable ? 'info' : 'warning'" :closable="false"
              :title="matchPreview.publishable ? matchPreview.reason : '本次预览不可发布：' + matchPreview.reason" />
            <el-alert v-if="matchPreview.state !== 'READY' || !matchPreview.publishable || !matchPreview.signature" type="warning" :closable="false"
              title="本次预览未达到发布条件，当前基版状态不变。" />
            <el-alert v-if="matchPreview.withdrawn" type="info" :closable="false"
              title="当前基版已撤回，不能再次撤回，也不能纠错；如需恢复公开展示，请取消纠错后重新预览发布。" />
            <el-alert v-if="matchPreview.baseRevision < 1" type="info" :closable="false"
              title="当前尚无已发布版本：不能纠错，也不能撤回。" />
            <el-alert v-if="matchPreview.correction && (matchPreview.withdrawn || matchPreview.baseRevision < 1)" type="warning" :closable="false"
              title="当前基版为初发或已撤回，不能纠错；请取消纠错后重新预览。" />
            <el-alert v-if="matchPreview.access === 'OPEN'" type="info" :closable="false" title="公开范围 OPEN：发布后公开全文内容。" />
            <el-alert v-else type="info" :closable="false" title="公开范围 SUMMARY：发布后仅公开摘要；若该场此前公开全文，本版发布后停用该场此前公开全文。" />
          </div>
          <h4>刊发内容</h4>
          <p v-if="matchPreview.title"><strong>标题：</strong>{{ matchPreview.title }}</p>
          <p v-if="matchPreview.summary"><strong>摘要：</strong>{{ matchPreview.summary }}</p>
          <p v-if="matchPreview.change"><strong>变化：</strong>{{ matchPreview.change }}</p>
          <div v-if="visibleLineups.length" class="lineups">
            <h5>名单</h5>
            <div v-for="lineup in visibleLineups" :key="lineup.side" class="lineup-row">
              <div><strong>{{ label(lineup.side) }} · {{ label(lineup.status) }}</strong> · 名单时间：{{ beijing(lineup.at) }}</div>
              <div v-if="lineup.starters.length">首发：{{ lineup.starters.join('、') }}</div>
              <div v-if="lineup.bench.length">替补：{{ lineup.bench.join('、') }}</div>
            </div>
            <p class="hint">名单不能证明球员已出场。仅公开摘要时，读者看不到名单。</p>
          </div>
          <el-table :data="matchPreview.items" size="small" empty-text="暂无可刊发条目">
            <el-table-column label="判断" prop="claim" min-width="200" />
            <el-table-column label="证据" min-width="220">
              <template #default="{ row }">
                <div class="proof-lines">{{ row.evidence?.join('\n') || '—' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="反向证据" min-width="220">
              <template #default="{ row }">
                <div class="proof-lines">{{ row.counterEvidence?.join('\n') || '—' }}</div>
              </template>
            </el-table-column>
            <el-table-column label="局限" min-width="200">
              <template #default="{ row }">
                <div class="proof-lines">{{ row.limitations?.join('\n') || '—' }}</div>
              </template>
            </el-table-column>
          </el-table>
          <el-form class="mt-10px" label-position="top">
            <el-form-item label="发布/撤回理由（必填，最多 400 字）">
              <el-input type="textarea" :rows="2" v-model="matchReason" maxlength="400" show-word-limit :disabled="matchSubmitting" />
            </el-form-item>
          </el-form>
          <div class="actions">
            <el-button type="primary" v-hasPermi="['caiyi:ops:update']" :loading="matchSubmitting"
              :disabled="matchSubmitting || matchPreviewing || !canManage || matchPreview.state !== 'READY' || !matchPreview.publishable || !matchPreview.signature || (matchPreview.correction && (matchPreview.withdrawn || matchPreview.baseRevision < 1)) || !matchReason.trim()"
              @click="publishMatch">{{ matchPreview.correction ? '纠错发布' : '发布单场' }}</el-button>
            <el-button type="danger" plain v-hasPermi="['caiyi:ops:update']" :loading="matchSubmitting"
              :disabled="matchSubmitting || matchPreviewing || !canManage || matchPreview.withdrawn || matchPreview.baseRevision < 1 || !matchReason.trim()"
              @click="withdrawMatch">撤回当前版本</el-button>
            <span class="hint">预览需 caiyi:ops:query，发布与撤回需 caiyi:ops:update。</span>
          </div>
        </template>
      </el-tab-pane>
    </el-tabs>
  </div>
</template>

<style scoped>
.publishing {
  margin-block-end: 24px;
  color: var(--el-text-color-regular);
  font-variant-numeric: tabular-nums;
}

.publishing :deep(.el-tabs__header) {
  margin-bottom: 16px;
}

.publishing :deep(.el-tabs__item) {
  font-size: 14px;
  font-weight: 500;
}

.publishing :deep(.el-tabs__item.is-active) {
  font-weight: 600;
}

.publishing :deep(.el-alert) {
  border-radius: 6px;
}

.publishing :deep(.el-alert + .el-alert) {
  margin-top: 8px;
}

.publishing :deep(.el-form--inline) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 10px 12px;
  padding: 12px 14px;
  margin-bottom: 12px;
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-light);
}

.publishing :deep(.el-form--inline .el-form-item) {
  margin-right: 0;
  margin-bottom: 0;
}

.publishing :deep(.el-form--inline .el-form-item__label) {
  color: var(--el-text-color-regular);
  font-weight: 500;
}

.publishing :deep(.el-form--label-top) {
  padding: 14px 16px;
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-light);
}

.publishing :deep(.el-form--label-top .el-form-item:last-of-type) {
  margin-bottom: 0;
}

.publishing :deep(.el-form--label-top .el-form-item__label) {
  font-weight: 500;
  color: var(--el-text-color-primary);
  padding-bottom: 4px;
}

.publishing :deep(.el-table) {
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
  font-variant-numeric: tabular-nums;
}

.publishing :deep(.el-table th.el-table__cell) {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
  font-weight: 600;
}

.publishing :deep(.el-table .cell) {
  line-height: 1.5;
}

.publishing :deep(.el-table__empty-block) {
  min-height: 52px;
  height: auto !important;
  padding: 12px 16px;
  box-sizing: border-box;
}

.publishing :deep(.el-table__empty-text) {
  display: block;
  width: 100%;
  max-width: 100%;
  line-height: 1.6;
  white-space: normal;
  text-align: center;
}

.publishing :deep(.el-descriptions) {
  font-variant-numeric: tabular-nums;
}

.publishing :deep(.el-descriptions__body) {
  border-radius: 6px;
  overflow: hidden;
}

.publishing :deep(.el-descriptions__label) {
  font-weight: 500;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-light);
}

.publishing :deep(.el-descriptions__content) {
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.mb-10px {
  margin-bottom: 10px;
}

.mt-6px {
  margin-top: 6px;
}

.mt-10px {
  margin-top: 12px;
}

.match-option {
  width: 188px;
}

.proof-lines {
  white-space: pre-line;
  overflow-wrap: anywhere;
  line-height: 1.55;
  font-size: 12.5px;
  color: var(--el-text-color-regular);
}

.moves {
  margin-block: 12px 14px;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
}

.moves .mt-6px {
  margin-block-start: 10px;
}

.section-title {
  margin-block: 0 10px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.5;
  color: var(--el-text-color-primary);
}

.preview-head {
  display: flex;
  flex-direction: column;
  gap: 6px;
  margin-block: 14px;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-light);
}

.preview-head p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}

.preview-head code {
  padding: 1px 6px;
  border-radius: 3px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  color: var(--el-text-color-primary);
  font-size: 12px;
}

h4 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-block: 18px 8px;
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

h4::before {
  content: '';
  display: inline-block;
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: var(--el-color-primary);
  flex-shrink: 0;
}

.detail {
  margin: 4px 12px 8px;
  padding: 12px 16px;
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
}

.detail h5 {
  margin-block: 12px 6px;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.detail h5:first-child {
  margin-block-start: 0;
}

.detail ul {
  margin: 0;
  padding-inline-start: 18px;
  font-size: 12.5px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

.detail li + li {
  margin-top: 4px;
}

.observations {
  margin: 0;
  padding: 10px 14px 10px 30px;
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

.observations li + li {
  margin-top: 4px;
}

.lineups {
  margin-block: 8px 12px;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-light);
}

.lineups h5 {
  margin-block: 0 8px;
  font-size: 13px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.lineup-row {
  padding: 8px 10px;
  margin-block-end: 8px;
  border-radius: 6px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  font-size: 13px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}

.lineup-row div {
  margin-block: 3px 0;
}

.lineup-row div:first-child {
  margin-block-start: 0;
}

.lineups .hint {
  margin: 4px 0 0;
}

.actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
  margin-block-start: 12px;
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-lighter);
}

.hint {
  color: var(--el-text-color-secondary);
  font-size: 12px;
  line-height: 1.5;
  overflow-wrap: anywhere;
}

p.hint {
  margin-block: 6px 10px;
}

@media (max-width: 768px) {
  .publishing :deep(.el-form--inline) {
    flex-direction: column;
    align-items: stretch;
    padding: 10px 12px;
    gap: 8px;
  }

  .publishing :deep(.el-form--inline .el-form-item) {
    display: flex;
    flex-direction: column;
    align-items: stretch;
    width: 100%;
  }

  .publishing :deep(.el-form--inline .el-form-item__label) {
    justify-content: flex-start;
    padding-bottom: 4px;
    line-height: 1.4;
  }

  .publishing :deep(.el-form--inline .el-form-item__content) {
    width: 100%;
  }

  .publishing :deep(.el-form--inline .el-input),
  .publishing :deep(.el-form--inline .el-select),
  .publishing :deep(.el-form--inline .el-date-editor) {
    width: 100%;
  }

  .match-option {
    width: 100%;
  }

  .moves,
  .preview-head,
  .lineups,
  .publishing :deep(.el-form--label-top) {
    padding: 10px 12px;
  }

  .detail {
    margin: 4px 6px 6px;
    padding: 10px 12px;
  }

  .publishing :deep(.el-descriptions__body) {
    overflow-x: auto;
  }

  .actions .hint {
    flex-basis: 100%;
  }
}
</style>
