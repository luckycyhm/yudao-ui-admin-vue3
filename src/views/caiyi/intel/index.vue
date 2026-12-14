<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { beijingTime as sourceTime } from '../beijingTime'
import ReportManagement from './ReportManagement.vue'
import PublicationManagement from './PublicationManagement.vue'
import ModelUsagePanel from './ModelUsagePanel.vue'
import ResearchCosts from './ResearchCosts.vue'
import IntelPublishing from './IntelPublishing.vue'
import ReportNotifications from './ReportNotifications.vue'
import ContextPlans from './ContextPlans.vue'
import FactCorrections from './FactCorrections.vue'
import NewsArticleBinding from './NewsArticleBinding.vue'
import { checkPermi } from '@/utils/permission'

defineOptions({ name: 'CaiyiIntel' })
const message = useMessage()
const activeTab = ref('venue')

const venues = ref<any[]>([])
const venueTotal = ref(0)
const venueLoading = ref(false)
const venueQuery = reactive({ pageNo: 1, pageSize: 10 })
const venueForm = reactive({ teamId: '', city: '', venueName: '', note: '' })
const getVenues = async () => {
  venueLoading.value = true
  try {
    const data = await IntelApi.getVenuePage(venueQuery)
    venues.value = data.list
    venueTotal.value = data.total
  } finally {
    venueLoading.value = false
  }
}
const submitVenue = async () => {
  if (!venueForm.teamId || !venueForm.city) {
    message.error('球队ID与城市必填')
    return
  }
  await IntelApi.saveVenue({ ...venueForm })
  message.success('已保存')
  await getVenues()
}
const editVenue = (row: any) => {
  Object.assign(venueForm, {
    teamId: row.teamId,
    city: row.city,
    venueName: row.venueName,
    note: row.note
  })
}

const collectForm = reactive({ fixtureId: '' })
const fixtureVenue = reactive({ entityId: '', reason: '', rawRef: '' })
const venueArticle = reactive({ url: '', reason: '', rawRef: '' })
const fixtureId = computed(() => collectForm.fixtureId.trim())
const collectResult = shallowRef<{ fixtureId: string; action: string; ok: boolean; reason?: string }>()
const contextError = shallowRef('')
const context = ref<any>(null)
const contextHistory = computed<IntelApi.ContextRevision[]>(() => context.value?.history ?? [])
const lineups = computed(() => contextHistory.value.filter(item => item.kind === 'CONTEXT_LINEUPNEW'))
const newsRevision = shallowRef<number>()
const contextLoading = ref(false)
const contextRevision = ref<number | undefined>()
const contextSourceEndpoint = ref('')
const contextSourceState = ref('')
const contextAttemptState = ref('')
const source = shallowRef<IntelApi.ContextSource | null>(null)
const sourceVisible = ref(false)
interface SourceStatusRow {
  endpoint?: string
  state?: string
  lastAttempt?: { state?: string; checkpoint?: string; error?: string; at?: string }
}
const contextSources = computed<SourceStatusRow[]>(() => context.value?.sources ?? [])
const sourceOptions = (values: (string | undefined)[]) =>
  [...new Set(values.filter((value): value is string => typeof value === 'string' && value.length > 0))].sort()
const contextSourceEndpoints = computed(() => sourceOptions(contextSources.value.map((item) => item.endpoint)))
const contextSourceStates = computed(() => sourceOptions(contextSources.value.map((item) => item.state)))
const contextAttemptStates = computed(() => sourceOptions(contextSources.value.map((item) => item.lastAttempt?.state)))
const filteredContextSources = computed(() => contextSources.value
  .filter((item) => (!contextSourceEndpoint.value || item.endpoint === contextSourceEndpoint.value)
    && (!contextSourceState.value || item.state === contextSourceState.value)
    && (!contextAttemptState.value || item.lastAttempt?.state === contextAttemptState.value)))
const sourceLocator = ref<{ fixtureId: string; revision: number }>()
const canBindNews = checkPermi(['caiyi:entity:query']) && checkPermi(['caiyi:entity:update'])
const canReadFactCorrections = checkPermi(['caiyi:entity:query']) && checkPermi(['caiyi:ops:query'])
const canEditFactCorrections = checkPermi(['caiyi:entity:update']) && checkPermi(['caiyi:ops:update'])
const richSourceText = (value: any): string => {
  if (value?.nodeType === 'text') return typeof value.value === 'string' ? value.value : ''
  if (value?.nodeType?.startsWith('embedded-')) return '（来源内嵌内容，未转写）\n'
  return (Array.isArray(value?.content) ? value.content.map(richSourceText).join('') : '') + (value?.nodeType === 'paragraph' ? '\n\n' : '')
}
const pretty = (value: any) => value?.nodeType ? richSourceText(value).trim() : typeof value === 'string' ? value : JSON.stringify(value, null, 2)
let contextRequest = 0
let sourceRequest = 0
const clearContext = () => {
  sourceRequest++
  sourceVisible.value = false
  sourceLocator.value = undefined
  source.value = null
  context.value = null
  contextError.value = ''
  contextRevision.value = undefined
  contextSourceEndpoint.value = ''
  contextSourceState.value = ''
  contextAttemptState.value = ''
}
watch(fixtureId, () => {
  contextRequest++
  contextLoading.value = false
  collectResult.value = undefined
  newsRevision.value = undefined
  clearContext()
  Object.assign(fixtureVenue, { entityId: '', reason: '', rawRef: '' })
  Object.assign(venueArticle, { url: '', reason: '', rawRef: '' })
})

type ContextAction = {
  label: string
  submit: (id: string) => Promise<{ fixtureId?: string; ok: boolean; reason?: string }>
}
const readContext = async (revision?: number, action?: ContextAction) => {
  const id = fixtureId.value
  if (contextLoading.value) return
  if (!id) return message.error('比赛 ID 必填')
  const request = ++contextRequest
  const current = () => request === contextRequest && id === fixtureId.value
  clearContext()
  contextLoading.value = true
  contextRevision.value = revision
  if (action) collectResult.value = undefined
  try {
    if (action) {
      const result = await action.submit(id)
      if (!current()) return
      if (result.fixtureId && result.fixtureId !== id) throw new Error('回执与操作比赛不一致')
      collectResult.value = { fixtureId: id, action: action.label, ok: result.ok, reason: result.reason }
    }
    const data = await IntelApi.getContext(id, revision)
    if (!current()) return
    if (data.fixtureId !== id || (revision != null && (data.records?.length !== 1 || data.records[0].revision !== revision))) {
      throw new Error('比赛情报与查询对象或版本不一致')
    }
    context.value = data
  } catch {
    if (current()) {
      contextError.value = action && !collectResult.value
        ? `比赛 ${id} 的${action.label}未获确认，请先读取已存情报。`
        : `比赛 ${id} 的${revision == null ? '最新' : '第 ' + revision + ' 版'}情报读取失败，请重新读取。`
    }
  } finally {
    if (current()) contextLoading.value = false
  }
}
const doCollect = () => readContext(undefined, { label: '情报采集', submit: IntelApi.collectContext })
const collectForecast = () => readContext(undefined, { label: '预报采集', submit: IntelApi.collectVenueWeather })
const bindVenue = () => {
  const { entityId, reason, rawRef } = fixtureVenue
  if (!entityId.trim() || !reason.trim()) return message.error('球场来源条目和关联依据必填')
  return readContext(undefined, {
    label: '球场关联',
    submit: id => IntelApi.bindFixtureVenue({
      fixtureId: id, entityId: entityId.trim(), reason: reason.trim(), rawRef: rawRef.trim() || undefined
    })
  })
}
const bindArticle = () => {
  const { url, reason, rawRef } = venueArticle
  if (!url.trim() || !reason.trim()) return message.error('填写报道地址和关联依据')
  return readContext(undefined, {
    label: '报道关联',
    submit: id => IntelApi.bindVenueArticle({
      fixtureId: id, url: url.trim(), reason: reason.trim(), rawRef: rawRef.trim() || undefined
    })
  })
}
const bindNews = (input: IntelApi.FootballArticleBinding, entityRef: string) => {
  if (!canBindNews || input.fixtureId !== fixtureId.value) return
  return readContext(undefined, {
    label: `新闻关联（${input.alias} · 来源编号 ${input.sourcePlayerId}）`,
    submit: async id => {
      const request = contextRequest
      const result = await IntelApi.bindFootballArticle(input)
      const player = result.playerAssociations?.[0]
      if (result.ok !== true || !Number.isSafeInteger(result.revision) || result.revision <= 0
        || result.playerAssociations?.length !== 1 || player?.entityRef !== entityRef
        || player.sourcePlayerId !== input.sourcePlayerId || player.sourceName !== input.alias) {
        throw new Error('未能核实新闻关联回执')
      }
      if (request === contextRequest && id === fixtureId.value) newsRevision.value = result.revision
      return result
    }
  })
}
const openSource = async (revision: number) => {
  const id = context.value.fixtureId
  const request = ++sourceRequest
  let data: IntelApi.ContextSource
  try {
    data = await IntelApi.getContextSource(id, revision)
  } catch {
    if (request === sourceRequest && id === fixtureId.value) message.error('固定版本原文读取失败，请重试。')
    return
  }
  if (request !== sourceRequest || id !== fixtureId.value) return
  if (data.fixtureId !== id || data.revision !== revision) {
    return message.error('原文与当前比赛或版本不一致，请重新读取情报。')
  }
  source.value = data
  sourceLocator.value = { fixtureId: id, revision }
  sourceVisible.value = true
}
const canReadTasks = checkPermi(['caiyi:ops:query'])
const facts = ref<any[]>([])
const factTotal = ref(0)
const factLoading = ref(false)
const factQuery = reactive({ pageNo: 1, pageSize: 10, fixtureId: '' })
const getFacts = async () => {
  factLoading.value = true
  try {
    const data = await IntelApi.getFactPage(factQuery)
    facts.value = data.list
    factTotal.value = data.total
  } finally {
    factLoading.value = false
  }
}

onMounted(async () => {
  await getVenues()
  await getFacts()
})
</script>

<template>
  <ContentWrap>
    <el-alert
      type="info"
      :closable="false"
      class="mb-10px"
      title="比赛情报按原件保存来源、采集时间和版本。球队场地档案仅作资料维护；不据主队城市推定比赛地点或天气。"
    />
    <el-tabs v-model="activeTab">
      <el-tab-pane v-if="canReadTasks" label="采集计划" name="plans" lazy><ContextPlans /></el-tab-pane>
      <el-tab-pane v-if="canReadTasks" label="情报出版" name="publishing" lazy><IntelPublishing /></el-tab-pane>
      <el-tab-pane v-if="canReadTasks" label="研究成本" name="research-costs" lazy><ResearchCosts /></el-tab-pane>
      <el-tab-pane v-if="canReadTasks" label="通知运行" name="notifications" lazy><ReportNotifications /></el-tab-pane>
      <el-tab-pane v-if="canReadTasks" label="公开报告摘要" name="publications" lazy
        ><PublicationManagement
      /></el-tab-pane>
      <el-tab-pane v-if="canReadTasks" label="报告原文与更正" name="reports" lazy
        ><ReportManagement
      /></el-tab-pane>
      <el-tab-pane label="场地档案" name="venue">
        <el-form :inline="true" :model="venueForm" class="mb-10px">
          <el-form-item label="球队ID"
            ><el-input v-model="venueForm.teamId" placeholder="如 t500-938" class="!w-180px"
          /></el-form-item>
          <el-form-item label="城市"
            ><el-input v-model="venueForm.city" placeholder="如 Cottbus" class="!w-160px"
          /></el-form-item>
          <el-form-item label="球场"
            ><el-input v-model="venueForm.venueName" class="!w-200px"
          /></el-form-item>
          <el-form-item label="备注"
            ><el-input v-model="venueForm.note" class="!w-200px"
          /></el-form-item>
          <el-form-item>
            <el-button type="primary" v-hasPermi="['caiyi:entity:update']" @click="submitVenue"
              >保存场地</el-button
            >
          </el-form-item>
        </el-form>
        <el-table v-loading="venueLoading" :data="venues" :stripe="true">
          <el-table-column label="球队ID" prop="teamId" width="160" />
          <el-table-column label="城市" prop="city" width="160" />
          <el-table-column label="球场" prop="venueName" min-width="200" />
          <el-table-column label="备注" prop="note" min-width="160" />
          <el-table-column label="更新时间（北京时间）" width="200">
            <template #default="{ row }">{{ sourceTime(row.updatedAt) }}</template>
          </el-table-column>
          <el-table-column label="操作" width="120" fixed="right">
            <template #default="{ row }">
              <el-button
                link
                type="primary"
                v-hasPermi="['caiyi:entity:update']"
                @click="editVenue(row)"
                >编辑</el-button
              >
            </template>
          </el-table-column>
        </el-table>
        <Pagination
          :total="venueTotal"
          v-model:page="venueQuery.pageNo"
          v-model:limit="venueQuery.pageSize"
          @pagination="getVenues"
        />
      </el-tab-pane>

      <el-tab-pane label="比赛情报" name="collect">
        <el-form :inline="true" :model="collectForm" class="mb-10px">
          <el-form-item label="比赛ID"
            ><el-input
              v-model="collectForm.fixtureId"
              :disabled="contextLoading"
              placeholder="如 f500-1362535"
              class="!w-220px"
          /></el-form-item>
          <el-form-item
            ><el-button :loading="contextLoading" @click="readContext()"
              >读取已存情报</el-button
            ></el-form-item
          >
          <el-form-item
            ><el-button
              type="primary"
              :loading="contextLoading"
              v-hasPermi="['caiyi:entity:update']"
              @click="doCollect"
              >采集本场情报</el-button
            ></el-form-item
          >
        </el-form>
        <el-alert
          type="info"
          :closable="false"
          title="先读取比赛自身的球场名称，再关联同名球场来源条目，按球场坐标与开赛时段取得预报。预报与来源未注明时点的天气分别保留。"
        />
        <el-alert
          v-if="collectResult && collectResult.fixtureId === fixtureId"
          class="mt-10px"
          :type="collectResult.ok ? 'success' : 'warning'"
          :closable="false"
          :title="`比赛 ${collectResult.fixtureId} · ${collectResult.action} · ${collectResult.ok
            ? '已保存，可继续展开原文与旧版本'
            : collectResult.reason || '本次来源未全部取得，保留已有版本'}`"
        />
        <el-alert v-if="contextError" class="mt-10px" type="error" :closable="false" :title="contextError">
          <el-button link type="primary" @click="readContext(contextRevision)">重新读取</el-button>
        </el-alert>
        <el-form inline class="mt-10px" label-width="auto" :disabled="contextLoading">
          <el-form-item label="球场条目"><el-input v-model="fixtureVenue.entityId" placeholder="Wikidata 条目编号" /></el-form-item>
          <el-form-item label="关联依据"><el-input v-model="fixtureVenue.reason" placeholder="本场球场与来源对应依据" /></el-form-item>
          <el-form-item label="已有原件"><el-input v-model="fixtureVenue.rawRef" placeholder="可选，复用已保存的来源原件" /></el-form-item>
          <el-form-item><el-button :loading="contextLoading" v-hasPermi="['caiyi:entity:update']" @click="bindVenue">取得并关联球场原件</el-button></el-form-item>
          <el-form-item><el-button :loading="contextLoading" v-hasPermi="['caiyi:entity:update']" @click="collectForecast">取得开赛时段预报</el-button></el-form-item>
        </el-form>
        <el-form inline class="mt-10px" label-width="auto" :disabled="contextLoading">
          <el-form-item label="报道地址"><el-input v-model="venueArticle.url" placeholder="已关联球场的官网文章地址" class="!w-320px" /></el-form-item>
          <el-form-item label="报道依据"><el-input v-model="venueArticle.reason" placeholder="文章与本场球场的关联依据" /></el-form-item>
          <el-form-item label="报道原件"><el-input v-model="venueArticle.rawRef" placeholder="可选，重新解析已保存的原件" /></el-form-item>
          <el-form-item><el-button :loading="contextLoading" v-hasPermi="['caiyi:entity:update']" @click="bindArticle">取得并关联球场报道</el-button></el-form-item>
        </el-form>
        <NewsArticleBinding
          v-if="canBindNews && fixtureId"
          :key="`${fixtureId}-${newsRevision}`"
          :fixture-id="fixtureId"
          :history="contextHistory"
          :lineups="lineups"
          :disabled="contextLoading || !context"
          @bind="bindNews"
        />
        <div v-if="context" class="mt-10px">
          <div>比赛 {{ context.fixtureId }}</div>
          <template v-if="contextRevision == null && context.sources?.length">
            <div class="mt-10px">来源覆盖与最近尝试</div>
            <el-form inline class="mt-10px">
              <el-form-item label="来源">
                <el-select v-model="contextSourceEndpoint" clearable placeholder="全部来源" class="!w-220px">
                  <el-option v-for="endpoint in contextSourceEndpoints" :key="endpoint" :label="endpoint" :value="endpoint" />
                </el-select>
              </el-form-item>
              <el-form-item label="来源状态">
                <el-select v-model="contextSourceState" clearable placeholder="全部状态" class="!w-220px">
                  <el-option v-for="state in contextSourceStates" :key="state" :label="state" :value="state" />
                </el-select>
              </el-form-item>
              <el-form-item label="最近尝试">
                <el-select v-model="contextAttemptState" clearable placeholder="全部状态" class="!w-220px">
                  <el-option v-for="state in contextAttemptStates" :key="state" :label="state" :value="state" />
                </el-select>
              </el-form-item>
            </el-form>
            <el-table :data="filteredContextSources" size="small" class="mb-10px">
              <el-table-column label="来源" prop="endpoint" min-width="150" />
              <el-table-column label="已保存结果" prop="state" width="150" />
              <el-table-column label="最近尝试" width="150">
                <template #default="{ row }">{{ row.lastAttempt?.state || '无记录' }}</template>
              </el-table-column>
              <el-table-column label="检查点" prop="lastAttempt.checkpoint" min-width="180" />
              <el-table-column label="尝试时间（北京时间）" min-width="200">
                <template #default="{ row }">{{ sourceTime(row.lastAttempt?.at) }}</template>
              </el-table-column>
              <el-table-column label="失败说明" min-width="220">
                <template #default="{ row }">{{ row.lastAttempt?.error || '—' }}</template>
              </el-table-column>
            </el-table>
          </template>
          <el-empty v-if="!context.records?.length" description="尚无可读取的情报原件" />
          <el-card v-for="record in context.records" :key="record.revision" class="mt-10px">
            <template #header>
              <span
                >{{ record.document?.title || '来源记录' }} · 版本 {{ record.revision }} ·
                采集 {{ sourceTime(record.document?.collectedAt) }}（北京时间）</span
              >
              <el-button link type="primary" class="ml-10px" @click="openSource(record.revision)"
                >展开固定原文</el-button
              >
            </template>
            <div v-if="record.document?.publishedAt" class="mb-10px">来源发布：{{ sourceTime(record.document.publishedAt) }}（北京时间）</div>
            <div v-if="record.lineupBinding?.association && record.playerAssociations?.length" class="mb-10px">
              阵容第 {{ record.lineupBinding.revision }} 版 · {{ record.lineupBinding.association.sourceName }}
              （来源编号 {{ record.lineupBinding.association.sourcePlayerId }}） · 报道姓名 {{ record.playerAssociations[0].sourceName }}
              <span v-if="record.document?.reprintOfRevision"> · 转载自第 {{ record.document.reprintOfRevision }} 版</span>
              <div>关联依据：{{ record.lineupBinding.reason }}</div>
            </div>
            <el-table :data="record.evidence">
              <el-table-column label="内容" prop="label" width="180" />
              <el-table-column label="原文值"
                ><template #default="{ row }">
                  <pre style="white-space: pre-wrap">{{ pretty(row.value) }}</pre>
                </template></el-table-column
              >
            </el-table>
            <el-alert v-if="record.validity?.state === 'STALE_BINDING'" type="warning" :closable="false" :title="record.validity.reasons.join('；')" />
            <div v-if="record.attribution"><a :href="record.attribution.url" target="_blank">{{ record.attribution.name }}</a> · <a :href="record.attribution.licenseUrl" target="_blank">CC BY 4.0</a> · {{ record.attribution.processing }}</div>
            <div v-for="limit in record.limitations" :key="limit" class="mt-10px">{{ limit }}</div>
          </el-card>
          <div class="mt-10px">已存版本</div>
          <el-button
            v-for="record in context.history"
            :key="record.revision"
            link
            type="primary"
            @click="readContext(record.revision)"
            >{{ record.sourceTitle || record.kind }} · {{ record.revision }}</el-button
          >
        </div>
      </el-tab-pane>
      <el-tab-pane label="模型与任务" name="model">
        <ModelUsagePanel :can-read-tasks="canReadTasks" />
      </el-tab-pane>
      <el-dialog v-model="sourceVisible" title="固定版本原文" width="80%">
        <div v-if="source">{{ source.document?.title || source.document?.sourceKey }} · 采集 {{ sourceTime(source.document?.collectedAt) }}（北京时间）</div>
        <div v-if="source?.document?.publishedAt">来源发布：{{ sourceTime(source.document.publishedAt) }}（北京时间）</div>
        <div v-if="source">来源地址：{{ source.document?.canonicalUrl || source.document?.url }}</div>
        <FactCorrections
          v-if="sourceVisible && sourceLocator && canReadFactCorrections && source?.digestVerified === true && source?.document?.id && source.document.revision"
          :key="JSON.stringify([sourceLocator.fixtureId, sourceLocator.revision, source.document.id])"
          :fixture-id="sourceLocator.fixtureId" :revision="sourceLocator.revision"
          :document-id="String(source.document.id)" :evidence="source.normalizedEvidence || []"
          :associations="source.entityAssociations || []" :lineups="lineups"
          :can-edit="canEditFactCorrections"
        />
        <el-scrollbar max-height="600px">
          <pre style="white-space: pre-wrap">{{ pretty(source?.body) }}</pre>
        </el-scrollbar>
      </el-dialog>

      <el-tab-pane label="历史采集记录" name="fact">
        <el-alert
          type="warning"
          :closable="false"
          title="以下旧记录保留原摘要。城市当前天气尚未核对比赛地点与适用时段，不作为比赛天气事实或模型输入。"
        />
        <el-form :inline="true" :model="factQuery" class="mb-10px">
          <el-form-item label="比赛ID"
            ><el-input v-model="factQuery.fixtureId" clearable class="!w-200px"
          /></el-form-item>
          <el-form-item><el-button @click="getFacts">查询</el-button></el-form-item>
        </el-form>
        <el-table v-loading="factLoading" :data="facts" :stripe="true">
          <el-table-column label="比赛ID" prop="fixtureId" width="180" />
          <el-table-column label="维度" prop="dimension" width="110" />
          <el-table-column label="来源" prop="source" width="110" />
          <el-table-column label="摘要" prop="summary" min-width="320" />
          <el-table-column label="采集时间（北京时间）" width="200">
            <template #default="{ row }">{{ sourceTime(row.capturedAt) }}</template>
          </el-table-column>
        </el-table>
        <Pagination
          :total="factTotal"
          v-model:page="factQuery.pageNo"
          v-model:limit="factQuery.pageSize"
          @pagination="getFacts"
        />
      </el-tab-pane>
    </el-tabs>
  </ContentWrap>
</template>
