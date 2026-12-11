<template>
  <ContentWrap>
    <el-row :gutter="12" class="mb-10px">
      <el-col :span="6">
        <el-card shadow="never">
          <div style="font-size: 12px; color: #888">已发布比赛</div>
          <div style="font-size: 22px; font-weight: 700">{{
            status.published?.fixtureCount ?? '-'
          }}</div>
        </el-card>
      </el-col>
      <el-col :span="10">
        <el-card shadow="never">
          <div style="font-size: 12px; color: #888">最近发布</div>
          <div style="font-size: 13px">{{ fmt(status.published?.publishedAt) }}</div>
          <div style="font-size: 11px; color: #aaa">{{
            status.published?.publicationId || '—'
          }}</div>
        </el-card>
      </el-col>
      <el-col :span="8">
        <el-card shadow="never">
          <div style="font-size: 12px; color: #888">数据服务</div>
          <div style="font-size: 13px"
            >{{ status.health?.status || '不可用' }} · 解析器
            {{ status.health?.parserVersion || '—' }}</div
          >
        </el-card>
      </el-col>
    </el-row>

    <div v-if="resources" class="mb-10px">
      <span>列表刷新间隔 {{ resources.listRefreshIntervalMs / 1000 }} 秒</span>
      <span v-if="resources.listRefreshUsesDefault">（默认）</span>
      <el-button
        link
        type="primary"
        v-hasPermi="['caiyi:collector:update']"
        @click="editResource('list')"
        >调整间隔</el-button
      >
      <span v-if="!resources.listScheduleEnabled">未启用</span>
      <span v-else-if="resources.paused">已暂停</span>
      <span v-else-if="resources.nextListRefreshAt"
        >下次 {{ fmt(resources.nextListRefreshAt) }}</span
      >
    </div>
    <div v-if="resources" class="mb-10px">
      <span class="mr-12px">采集队列并发 {{ resources.workerThreads }}</span>
      历史回填请求时限 {{ resources.historyFetchTimeoutSeconds }} 秒
      <el-button
        link
        type="primary"
        v-hasPermi="['caiyi:collector:update']"
        @click="editResource('history')"
        >调整时限</el-button
      >
    </div>
    <div v-if="capacity" class="mb-10px">
      计算并发上限 {{ capacity.limit }}，使用中 {{ capacity.inUse }}
      <el-button
        link
        type="primary"
        v-hasPermi="['caiyi:collector:update']"
        @click="editResource('calculation')"
        >调整上限</el-button
      >
    </div>
    <el-alert
      v-if="resourceError"
      type="error"
      :title="resourceError"
      :closable="false"
      class="mb-10px"
    />
    <el-alert
      v-if="capacityError"
      type="error"
      :title="capacityError"
      :closable="false"
      class="mb-10px"
    />
    <el-dialog v-model="resourceDialog" :title="resourceTitles[editingResource]" width="360px">
      <el-input-number
        v-model="resourceValue"
        :min="editingResource === 'list' ? 0.001 : 1"
        :precision="editingResource === 'list' ? 3 : 0"
        :max="2147483647"
      />
      {{ editingResource === 'calculation' ? '个' : '秒' }}
      <template #footer>
        <el-button @click="resourceDialog = false">取消</el-button>
        <el-button
          v-if="editingResource === 'list'"
          :disabled="savingResource || resources?.listRefreshUsesDefault"
          @click="saveResource(true)"
          >恢复默认</el-button
        >
        <el-button
          type="primary"
          :loading="savingResource"
          :disabled="!resourceValue"
          @click="saveResource()"
          >保存</el-button
        >
      </template>
    </el-dialog>

    <div class="mb-10px">
      <el-button v-hasPermi="['caiyi:collector:update']" @click="handlePauseAll"
        >暂停队列与定时采集</el-button
      >
      <el-button type="primary" v-hasPermi="['caiyi:collector:update']" @click="handleResumeAll"
        >恢复队列与定时采集</el-button
      >
      <el-button @click="load">刷新</el-button>
    </div>

    <el-form :inline="true" @submit.prevent="startExternalBatch">
      <el-form-item label="来源批次">
        <el-select v-model="externalBatch" style="width: 240px" :disabled="!externalStatus">
          <el-option
            v-for="batch in externalStatus?.batches || []"
            :key="batch"
            :value="batch"
            :label="batchLabels[batch] || batch"
          />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button
          type="primary"
          native-type="submit"
          :loading="startingExternal"
          :disabled="!externalStatus"
          v-hasPermi="['caiyi:collector:update']"
          >开始采集</el-button
        >
      </el-form-item>
    </el-form>
    <el-alert
      v-if="externalError"
      :title="externalError"
      type="error"
      :closable="false"
      class="mb-10px"
    />

    <el-form :inline="true" @submit.prevent="search">
      <el-form-item label="来源"
        ><el-select v-model="query.source" clearable filterable style="width: 260px"
          ><el-option
            v-for="source in sources"
            :key="source"
            :label="source"
            :value="source" /></el-select
      ></el-form-item>
      <el-form-item label="状态"
        ><el-select v-model="query.state" clearable style="width: 160px"
          ><el-option
            v-for="state in states"
            :key="state"
            :label="state"
            :value="state" /></el-select
      ></el-form-item>
      <el-form-item label="盘口 / 玩法">
        <el-select v-model="query.market" clearable filterable style="width: 160px">
          <el-option v-for="market in markets" :key="market" :label="market" :value="market" />
        </el-select>
      </el-form-item>
      <el-form-item label="比赛 ID">
        <el-input v-model.trim="query.fixtureId" clearable placeholder="例如 f500-1428063" style="width: 160px" />
      </el-form-item>
      <el-form-item label="创建时间（北京时间）">
        <el-date-picker
          v-model="createdRange"
          type="datetimerange"
          value-format="YYYY-MM-DD HH:mm:ss"
          start-placeholder="起点（含）"
          end-placeholder="终点（不含）"
        />
      </el-form-item>
      <el-form-item><el-button type="primary" native-type="submit">查询</el-button></el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="tasks" :stripe="true" max-height="520">
      <el-table-column label="任务ID" prop="id" min-width="260" show-overflow-tooltip />
      <el-table-column label="来源" prop="source" width="90" />
      <el-table-column label="状态" prop="state" width="120" />
      <el-table-column label="比赛 ID" prop="fixture_id" width="140" />
      <el-table-column label="盘口 / 玩法" prop="market" width="135" />
      <el-table-column label="进度" width="160" show-overflow-tooltip>
        <template #default="{ row }">{{
          row.externalBatch
            ? `已生成 ${row.externalBatch.sourcePublishedCount || 0} 份来源数据`
            : row.checkpoint
        }}</template>
      </el-table-column>
      <el-table-column label="比赛数" prop="fixtures_count" width="90" />
      <el-table-column label="解析版本" prop="parser_version" width="150" />
      <el-table-column label="创建时间" width="170">
        <template #default="{ row }">{{ fmt(row.created_at) }}</template>
      </el-table-column>
      <el-table-column label="错误" prop="error" min-width="160" show-overflow-tooltip />
      <el-table-column label="操作" width="200" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" @click="detailRef?.open(row.id)">详情</el-button>
          <el-button
            v-if="row.allowedActions?.includes('PAUSE')"
            link
            type="warning"
            v-hasPermi="['caiyi:collector:update']"
            @click="handlePause(row)"
            >暂停</el-button
          >
          <el-button
            v-if="row.allowedActions?.includes('RESUME')"
            link
            type="primary"
            v-hasPermi="['caiyi:collector:update']"
            @click="handleResume(row)"
            >恢复</el-button
          >
        </template>
      </el-table-column>
    </el-table>
    <Pagination
      v-model:page="query.pageNo"
      v-model:limit="query.pageSize"
      :total="total"
      @pagination="loadTasks"
    />
    <CollectorTaskDetail ref="detailRef" @changed="load" />

    <el-divider content-position="left">按来源最近成功</el-divider>
    <el-table v-if="perSource.length" :data="perSource" size="small" border max-height="240">
      <el-table-column prop="source" label="来源" min-width="260" />
      <el-table-column prop="finishedAt" label="最近成功时间" width="220">
        <template #default="{ row }">{{ fmt(row.finishedAt) }}</template>
      </el-table-column>
    </el-table>
    <div v-else style="color: #999; font-size: 12px">暂无成功运行记录</div>
    <el-divider content-position="left">数据缺口</el-divider>
    <div v-if="(status.published?.gapLinks || []).length === 0" style="color: #999; font-size: 12px"
      >无缺口记录</div
    >
    <el-table v-else :data="status.published?.gapLinks || []" size="small" border max-height="320">
      <el-table-column prop="scope" label="范围" min-width="220" />
      <el-table-column prop="reason" label="原因" min-width="320" show-overflow-tooltip />
      <el-table-column prop="sourceTimeMin" label="来源时间起" width="180">
        <template #default="{ row }">{{ row.sourceTimeMin ? fmt(row.sourceTimeMin) : '—' }}</template>
      </el-table-column>
      <el-table-column label="任务" width="260">
        <template #default="{ row }">
          <span v-if="!row.taskId" style="color: #bbb">来源缺口未绑定运行</span>
          <template v-else>
            <el-button link type="primary" @click="openGapTask(row.taskId)">{{
              row.taskId
            }}</el-button>
            <span v-if="row.taskState" style="color: #888"> · {{ row.taskState }}</span>
          </template>
        </template>
      </el-table-column>
    </el-table>
  </ContentWrap>
  <DerivedMetrics />
</template>

<script setup lang="ts">
import * as CollectorApi from '@/api/caiyi/collector'
import DerivedMetrics from './DerivedMetrics.vue'
import CollectorTaskDetail from './CollectorTaskDetail.vue'

defineOptions({ name: 'CaiyiCollector' })
const message = useMessage()
const externalStatus = ref<CollectorApi.ExternalSourceStatus>()
const externalBatch = ref('epl-history')
const externalError = ref('')
const startingExternal = ref(false)
const batchLabels: Record<string, string> = {
  baseline: '基础来源',
  supplement: '补充来源',
  'epl-history': '英超历史',
  'epl-current': '英超当前',
  'official-clock': '竞彩官方时钟',
  'italy-current': '意甲当前',
  'spain-current': '西甲当前'
}
const loadExternalStatus = async () => {
  try {
    externalStatus.value = await CollectorApi.getExternalSourceStatus()
    externalError.value = ''
  } catch (error: any) {
    externalError.value = error?.message || '读取来源批次失败'
  }
}
const startExternalBatch = async () => {
  if (startingExternal.value) return
  startingExternal.value = true
  try {
    const task = await CollectorApi.enqueueExternalBatch(externalBatch.value)
    message.success('已加入采集队列')
    await load()
    await detailRef.value?.open(task.id)
  } catch (error: any) {
    message.error(error?.message || '创建采集任务失败')
  } finally {
    startingExternal.value = false
  }
}
/** AD-01.c：缺口与来源成功时间都按后端已保存的身份读取，界面只做展示与跳转。 */
const perSource = computed(() =>
  Object.entries(status.value?.published?.sourceLastSuccess || {}).map(([source, finishedAt]) => ({
    source,
    finishedAt
  }))
)
const openGapTask = (taskId: string) => {
  void detailRef.value?.open(taskId)
}
const loading = ref(false)
const status = ref<any>({})
const tasks = ref<any[]>([])
const total = ref(0)
const sources = ref<string[]>([])
const states = ref<string[]>([])
const markets = ref<string[]>([])
const createdRange = ref<[string, string] | null>(null)
const query = reactive({ state: '', source: '', market: '', fixtureId: '', pageNo: 1, pageSize: 20 })
const detailRef = ref<InstanceType<typeof CollectorTaskDetail>>()
const resources = ref<CollectorApi.CollectorResources>()
const resourceError = ref('')
const resourceDialog = ref(false)
const savingResource = ref(false)
const capacity = ref<CollectorApi.CalculationCapacity>()
const capacityError = ref('')
const resourceTitles = {
  list: '调整列表刷新间隔',
  history: '调整回填请求时限',
  calculation: '调整计算并发上限'
}
type ResourceKind = keyof typeof resourceTitles
const editingResource = ref<ResourceKind>('history')
const resourceValue = ref<number>()

const loadResources = async () => {
  const [collector, calculation] = await Promise.allSettled([
    CollectorApi.getCollectorResources(),
    CollectorApi.getCalculationCapacity()
  ])
  resources.value = collector.status === 'fulfilled' ? collector.value : undefined
  resourceError.value =
    collector.status === 'rejected' ? collector.reason?.message || '读取采集资源失败' : ''
  capacity.value = calculation.status === 'fulfilled' ? calculation.value : undefined
  capacityError.value =
    calculation.status === 'rejected' ? calculation.reason?.message || '读取计算并发上限失败' : ''
}
const editResource = (kind: ResourceKind) => {
  editingResource.value = kind
  if (kind === 'calculation') resourceValue.value = capacity.value?.limit
  if (kind === 'history') resourceValue.value = resources.value?.historyFetchTimeoutSeconds
  if (kind === 'list' && resources.value)
    resourceValue.value = resources.value.listRefreshIntervalMs / 1000
  resourceDialog.value = true
}
const saveResource = async (listDefault = false) => {
  const value = resourceValue.value
  if ((!listDefault && !value) || savingResource.value) return
  savingResource.value = true
  try {
    if (listDefault) await CollectorApi.setListRefreshInterval(null)
    else
      switch (editingResource.value) {
        case 'calculation':
          await CollectorApi.setCalculationCapacity(value!)
          break
        case 'history':
          await CollectorApi.setHistoryFetchTimeout(value!)
          break
        case 'list':
          await CollectorApi.setListRefreshInterval(Math.round(value! * 1000))
          break
      }
    resourceDialog.value = false
    await loadResources()
    if (editingResource.value === 'calculation' ? capacity.value : resources.value)
      message.success('设置已保存')
  } catch (error: any) {
    message.error(error?.message || '保存资源设置失败')
  } finally {
    savingResource.value = false
  }
}

const fmt = (value?: string) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '—'

const loadTasks = async () => {
  loading.value = true
  try {
    const [since, before] = createdRange.value ?? []
    const beijingOffset = (value?: string) => value ? value.replace(' ', 'T') + '+08:00' : undefined
    const page = await CollectorApi.getCollectorTaskPage({
      ...query,
      since: beijingOffset(since),
      before: beijingOffset(before)
    })
    tasks.value = page.list
    total.value = Number(page.total)
    sources.value = page.sources
    states.value = page.states
    markets.value = page.markets ?? []
  } catch (error: any) {
    message.error(error?.message || '读取采集任务失败')
  } finally {
    loading.value = false
  }
}
const search = async () => {
  query.pageNo = 1
  await loadTasks()
}

const load = async () => {
  void loadResources()
  void loadExternalStatus()
  const overview = CollectorApi.getCollectorStatus()
    .then((data) => {
      status.value = data
    })
    .catch((error) => {
      message.error(error?.message || '读取采集概况失败')
    })
  await Promise.all([overview, loadTasks()])
}

const handlePauseAll = async () => {
  await message.confirm('暂停采集队列与定时刷新？实时连接有独立的运行记录。')
  await CollectorApi.pauseAll()
  message.success('已暂停')
  await load()
}
const handleResumeAll = async () => {
  await CollectorApi.resumeAll()
  message.success('已恢复全局暂停的队列与定时刷新；人工暂停仍保留')
  await load()
}
const handlePause = async (row: any) => {
  await CollectorApi.pauseTask(row.id)
  message.success('已暂停该任务')
  await load()
}
const handleResume = async (row: any) => {
  await CollectorApi.resumeTask(row.id, { checkpoint: row.checkpoint, generation: row.generation })
  message.success('已恢复该任务')
  await load()
}

onMounted(() => {
  load()
})
</script>
