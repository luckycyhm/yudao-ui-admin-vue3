<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { beijingTime as time } from '../beijingTime'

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
  SUPERSEDED: '已失效', UNCONFIRMED: '在售状态未确认', NEWS_APPROVAL_REQUIRED: '需授权报道',
  HOME: '主队', AWAY: '客队', BOTH: '双方', RANK: '积分', FORM: '近况', NEWS: '新闻',
  MEETINGS: '交锋', MISSING: '未取得', EMPTY: '已核空', REJECTED: '未核准',
  NO_VALID_OUTPUT_BEFORE_DEADLINE: '截止前未取得有效资料'
}
const label = (key: string) => labels[key] || key || '—'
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
                <p>核准版本 {{ row.bindingRevision ?? '—' }} · 评估于 {{ time(row.assessedAt) }} <span v-if="row.supersededAt"> · 已于 {{ time(row.supersededAt) }} 失效</span></p>
                <details v-if="row.evidence"><summary>查看匹配依据</summary><pre>{{ JSON.stringify(row.evidence, null, 2) }}</pre></details>
                <el-table :data="row.requirements" empty-text="尚未生成应采明细">
                  <el-table-column label="应采项" min-width="130"><template #default="{row: r}">{{ label(r.subject) }} · {{ label(r.side) }}<div>{{ r.scope }}</div></template></el-table-column>
                  <el-table-column label="状态与原因" min-width="145"><template #default="{row: r}">{{ label(r.state) }}<div v-if="r.reason">{{ label(r.reason) }}</div></template></el-table-column>
                  <el-table-column label="北京时间窗口" min-width="180"><template #default="{row: r}">{{ time(r.opensAt) }}<div>至 {{ time(r.deadline) }}</div></template></el-table-column>
                  <el-table-column label="计划与策略" min-width="178"><template #default="{row: r}">{{ r.planId || '—' }}<div>版本 {{ r.planRevision ?? '—' }} · {{ r.policyVersion }}</div></template></el-table-column>
                  <el-table-column label="发布与原件" min-width="190"><template #default="{row: r}">{{ r.publicationRevision ?? '—' }} · {{ time(r.publishedAt) }}<div>{{ r.evidenceRawId }}</div></template></el-table-column>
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
  </section>
</template>
<style scoped>
.sales { margin-block-end: 24px; }
.proof { padding: 0 20px 12px; }
.proof pre { white-space: pre-wrap; overflow-wrap: anywhere; max-height: 260px; overflow: auto; }
.proof summary { cursor: pointer; }
</style>
