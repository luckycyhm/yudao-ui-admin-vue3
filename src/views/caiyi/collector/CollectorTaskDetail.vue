<script setup lang="ts">
import { isAxiosError } from 'axios'
import * as CollectorApi from '@/api/caiyi/collector'
import { stateLabel, sourceLabel, checkpointLabel, collectorTime as fmt } from './collectorLabels'
import SourceTransferRows from './SourceTransferRows.vue'

const emit = defineEmits<{ changed: [] }>()
const message = useMessage()
const visible = ref(false)
const loading = ref(false)
const busy = ref(false)
const error = ref('')
const task = ref<any>()
const versions = ref<Record<string, string>>({})
const outputs = ref<CollectorApi.CollectionOutput[]>([])
const outputKinds = ref<{ value: string; label: string }[]>([])
const outputTotal = ref(0)
const outputsLoading = ref(false)
const outputError = ref('')
const outputQuery = reactive({ kind: '', pageNo: 1, pageSize: 20 })
const dateRanges = (ranges: CollectorApi.CollectorScoreWindowDates['unlistedRanges']) =>
  ranges.map(({ from, through }) => (from === through ? from : from + ' 至 ' + through)).join('、')
const inputRefs = (row: CollectorApi.CollectionOutput) =>
  row.inputRawRefs.length ? row.inputRawRefs : row.directInput ? [row.originalRawId] : []
const readOutputs = async () => {
  if (!task.value) return
  outputsLoading.value = true
  outputError.value = ''
  try {
    const page = await CollectorApi.getCollectorOutputs(task.value.id, outputQuery)
    outputs.value = page.list
    outputTotal.value = page.total
    outputKinds.value = page.kinds
  } catch (cause: any) {
    outputError.value = cause?.message || '读取业务结果失败'
  } finally {
    outputsLoading.value = false
  }
}
const searchOutputs = async () => {
  outputQuery.pageNo = 1
  await readOutputs()
}
const pauseReasons: Record<string, string> = {
  USER: '人工暂停',
  GLOBAL: '全局暂停',
  SERVICE_RESTART: '服务重启中断',
  AFTER_RAW: '按请求在保存原件后暂停'
}
const pauseReason = (value?: string) => pauseReasons[value || ''] || value || '未记录'

const read = async (id: string) => {
  loading.value = true
  error.value = ''
  task.value = undefined
  outputs.value = []
  outputTotal.value = 0
  outputQuery.pageNo = 1
  outputQuery.kind = ''
  outputError.value = ''
  try {
    task.value = await CollectorApi.getCollectorTask(id)
    versions.value = Object.fromEntries(
      (task.value.raws || []).map((raw: CollectorApi.CollectorRaw) => {
        const preferred =
          task.value.raw_id === raw.id ? task.value.parser_version : raw.parser_version
        const supported = raw.reprocessVersions || []
        return [raw.id, supported.includes(preferred) ? preferred : supported[0] || '']
      })
    )
    await readOutputs()
    return true
  } catch (cause: any) {
    error.value = cause?.message || '读取任务失败'
    return false
  } finally {
    loading.value = false
  }
}
const open = async (id: string) => {
  visible.value = true
  await read(id)
}
const operate = async (action: () => Promise<any>) => {
  busy.value = true
  const originalId = task.value.id
  try {
    const result = await action()
    emit('changed')
    const updated = await read(result.id || result.runId || originalId)
    if (result.ok === false) message.warning(result.reason || '原件未处理成功，请查看任务记录')
    else if (updated) message.success('操作已提交，运行记录已更新')
    else message.warning('操作已提交，记录读取失败，请刷新')
  } catch (cause) {
    const response = isAxiosError<{ message?: unknown; msg?: unknown }>(cause)
      ? cause.response
      : undefined
    const reason = response?.data?.message || response?.data?.msg
    if (
      response &&
      response.status >= 400 &&
      response.status < 500 &&
      typeof reason === 'string' &&
      reason
    ) {
      error.value = reason
    } else {
      error.value = (cause instanceof Error && cause.message) || '任务操作失败'
    }
  } finally {
    busy.value = false
  }
}
const pause = () => operate(() => CollectorApi.pauseTask(task.value.id))
const resume = async () => {
  const row = task.value
  await message.confirm(`继续执行「${sourceLabel(row.source)}」的第 ${row.generation} 版任务？恢复后可能请求外部数据。`)
  if (row === task.value && visible.value) await operate(() => CollectorApi.resumeTask(row.id, {
    checkpoint: row.checkpoint,
    generation: row.generation
  }))
}
const reprocess = async (raw: CollectorApi.CollectorRaw) => {
  const row = task.value
  const parserVersion = versions.value[raw.id]
  if (busy.value || !raw.reprocessVersions.includes(parserVersion)) return
  const { id: rawId, reprocessFixtureId: fixtureId, scoreRawRef } = raw
  const target = [
    `原件 ${rawId}`,
    fixtureId && `比赛 ${fixtureId}`,
    scoreRawRef && `已绑定的比分原件 ${scoreRawRef}`
  ]
    .filter(Boolean)
    .join('，')
  const confirmed = await message.confirm(`确认按 ${parserVersion} 重处理${target}？`).then(
    () => true,
    () => false
  )
  if (
    !confirmed ||
    busy.value ||
    !visible.value ||
    row !== task.value ||
    versions.value[rawId] !== parserVersion
  ) return
  await operate(() => CollectorApi.reprocessRaw({ rawId, parserVersion, fixtureId }))
}
defineExpose({ open })
</script>
<template>
  <el-dialog v-model="visible" title="采集任务" width="min(1180px, 92vw)" append-to-body>
    <div v-loading="loading" class="task-detail">
      <el-alert v-if="error" type="error" show-icon :title="error" :closable="false" class="mb-12px" />
      <template v-if="task">
        <header class="detail-topbar">
          <div class="detail-title-group">
            <strong class="detail-task-id tabular">{{ task.id }}</strong>
            <el-tag
              size="small"
              :type="
                ['PUBLISHED', 'COMPLETED', 'SUCCESS'].includes(task.state)
                  ? 'success'
                  : task.state === 'FAILED'
                    ? 'danger'
                    : ['PAUSED', 'PARTIAL'].includes(task.state)
                      ? 'warning'
                      : 'info'
              "
            >
              {{ stateLabel(task.state) }}
            </el-tag>
            <el-tag size="small" type="info" effect="plain">
              {{ sourceLabel(task.source) }}
            </el-tag>
            <el-tag size="small" type="info" effect="plain">
              第 {{ task.generation }} 版
            </el-tag>
          </div>
          <div class="detail-actions">
            <el-button size="small" :disabled="busy" @click="read(task.id)">刷新记录</el-button>
            <el-button
              v-if="task.allowedActions?.includes('PAUSE')"
              v-hasPermi="['caiyi:collector:update']"
              size="small"
              type="warning"
              plain
              :disabled="busy"
              @click="pause"
              >暂停任务</el-button
            >
            <el-button
              v-if="task.allowedActions?.includes('RESUME')"
              v-hasPermi="['caiyi:collector:update']"
              size="small"
              type="primary"
              :disabled="busy"
              @click="resume"
              >从此检查点恢复</el-button
            >
          </div>
        </header>

        <el-alert
          v-if="task.checkpoint === 'SOURCE_EMPTY'"
          title="该来源本次返回的比赛列表为空。"
          type="info"
          show-icon
          :closable="false"
          class="mb-12px"
        />
        <el-alert
          v-if="task.error || task.failure_code"
          class="mb-12px"
          type="error"
          show-icon
          :title="task.error || '该任务未完成，请查看失败分类'"
          :description="task.failure_code || ''"
          :closable="false"
        />

        <section class="detail-section" aria-label="任务概况">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="任务">
              <span class="tabular break-all">{{ task.id }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="来源">{{ sourceLabel(task.source) }}</el-descriptions-item>
            <el-descriptions-item
              v-if="task.source === '500-H5-FOOTBALL:events_statistics' && task.parent_task_id"
              label="配套比分任务"
            >
              <el-button link type="primary" @click="open(task.parent_task_id)">
                {{ task.parent_task_id }}
              </el-button>
            </el-descriptions-item>
            <el-descriptions-item label="状态">{{ stateLabel(task.state) }}</el-descriptions-item>
            <el-descriptions-item v-if="!task.externalBatch" label="检查点">{{
              checkpointLabel(task.checkpoint)
            }}</el-descriptions-item>
            <el-descriptions-item v-else label="来源批次"
              >{{ task.externalBatch.batch }} ·
              {{ task.externalBatch.collectionDate }}</el-descriptions-item
            >
            <template v-if="task.scoreWindowDates">
              <el-descriptions-item label="比分请求日期">
                {{ task.scoreWindowDates.from }} 至 {{ task.scoreWindowDates.through }}
              </el-descriptions-item>
              <el-descriptions-item label="已处理的目录日期">
                {{ task.scoreWindowDates.processedDates.join('、') || '尚未处理' }}
              </el-descriptions-item>
              <el-descriptions-item
                v-if="task.scoreWindowDates.unlistedRanges.length"
                label="来源未列（未覆盖）"
              >
                {{ dateRanges(task.scoreWindowDates.unlistedRanges) }}
              </el-descriptions-item>
              <el-descriptions-item
                v-if="task.scoreWindowDates.uncoveredDates.length"
                label="已列但本次未核覆盖"
              >
                {{ task.scoreWindowDates.uncoveredDates.join('、') }}
              </el-descriptions-item>
              <el-descriptions-item
                v-if="task.scoreWindowDates.confirmedEmptyDates.length"
                label="已核实本次回执为空"
              >
                {{ task.scoreWindowDates.confirmedEmptyDates.join('、') }}
              </el-descriptions-item>
            </template>
            <el-descriptions-item label="执行版本">
              <span class="tabular">{{ task.generation }}</span>
            </el-descriptions-item>
            <el-descriptions-item v-if="task.scheduleBinding?.dueAt" label="列表刷新计划">
              <span class="tabular">
                {{ fmt(task.scheduleBinding.dueAt) }} · 间隔
                {{ task.scheduleBinding.intervalMs / 1000 }} 秒
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="解析版本">{{ task.parser_version }}</el-descriptions-item>
            <el-descriptions-item v-if="task.source === '500-SP-HISTORY'" label="本次来源请求时限">{{
              task.fetch_timeout_seconds == null ? '未记录' : `${task.fetch_timeout_seconds} 秒`
            }}</el-descriptions-item>
            <el-descriptions-item label="创建时间">
              <span class="tabular">{{ fmt(task.created_at) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="最近更新">
              <span class="tabular">{{ fmt(task.updated_at) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="本次开始">
              <span class="tabular">{{ fmt(task.started_at) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="本次结束">
              <span class="tabular">{{ fmt(task.finished_at) }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="已记录执行耗时">
              <span class="tabular">
                {{ task.elapsedMs == null ? '未记录' : `${task.elapsedMs} 毫秒` }}
              </span>
            </el-descriptions-item>
            <el-descriptions-item label="暂停原因">{{
              pauseReason(task.pause_reason)
            }}</el-descriptions-item>
            <el-descriptions-item label="比赛 / 市场"
              ><span class="tabular">{{ task.fixture_id || '—' }} / {{ task.market || '—' }}</span></el-descriptions-item
            >
            <el-descriptions-item label="请求主机" :span="2">
              <span class="break-all">{{ task.request_url || '—' }}</span>
            </el-descriptions-item>
          </el-descriptions>
        </section>

        <section v-if="task.externalBatch" class="detail-section" aria-label="来源数据">
          <div class="detail-section-head">
            <h4 class="detail-section-title">来源数据</h4>
            <span class="detail-count">{{ (task.externalBatch.sourcePublications || []).length }} 条</span>
          </div>
          <el-table
            :data="task.externalBatch.sourcePublications || []"
            size="small"
            border
            stripe
            empty-text="等待来源返回"
          >
            <el-table-column label="来源" prop="source" min-width="180" />
            <el-table-column label="结果" width="120">
              <template #default="{ row }">
                <el-tag size="small" :type="row.ok ? 'success' : 'warning'">
                  {{ row.ok ? '已生成' : stateLabel(row.state) }}
                </el-tag>
              </template>
            </el-table-column>
            <el-table-column label="版本" prop="revision" width="80" align="right" />
            <el-table-column label="原件" prop="rawRef" min-width="230" show-overflow-tooltip />
            <el-table-column label="详情" prop="reason" min-width="200" show-overflow-tooltip />
          </el-table>
        </section>

        <section class="detail-section" aria-label="原始对象">
          <div class="detail-section-head">
            <h4 class="detail-section-title">原始对象</h4>
            <span class="detail-count">{{ (task.raws || []).length }} 份</span>
          </div>
          <el-table
            :data="task.raws || []"
            row-key="id"
            size="small"
            border
            stripe
            empty-text="此任务尚无已保存原件"
          >
            <el-table-column type="expand">
              <template #default="{ row }">
                <div class="expand-box">
                  <el-descriptions :column="1" border size="small">
                    <el-descriptions-item label="存储位置">
                      <template v-if="row.body_state === 'PRESENT'">
                        <span class="break-all">{{ row.bucket }}/{{ row.object_key }}</span>
                      </template>
                      <template v-else>正文未留存</template>
                    </el-descriptions-item>
                    <el-descriptions-item label="SHA256">
                      <span class="tabular break-all">{{ row.sha256 }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item v-if="row.scoreRawRef" label="已绑定的比分原件">
                      <span class="tabular break-all">{{ row.scoreRawRef }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item v-if="row.reprocessFixtureId" label="原件关联比赛">
                      <span class="tabular">{{ row.reprocessFixtureId }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item label="来源主机">
                      <span class="break-all">{{ row.request_url || '—' }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item label="字节数 / 类型">
                      <span class="tabular">{{ row.bytes }} / {{ row.content_type }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item label="原采集任务">
                      <el-button link type="primary" @click="open(row.run_id)">{{
                        row.run_id
                      }}</el-button>
                    </el-descriptions-item>
                  </el-descriptions>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="原件ID" prop="id" min-width="210" show-overflow-tooltip />
            <el-table-column label="原件类型" prop="byte_basis" min-width="180" />
            <el-table-column label="来源状态" width="90" align="right">
              <template #default="{ row }">
                <span class="tabular">{{ row.http_status > 0 ? row.http_status : '未记录' }}</span>
              </template>
            </el-table-column>
            <el-table-column label="原件取得时间" width="175">
              <template #default="{ row }">
                <span class="tabular">{{ fmt(row.collected_at) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="解析版本" min-width="220">
              <template #default="{ row }">
                <el-select
                  v-if="row.reprocessVersions?.length"
                  v-model="versions[row.id]"
                  size="small"
                  :disabled="busy"
                  aria-label="重处理解析版本"
                >
                  <el-option
                    v-for="version in row.reprocessVersions"
                    :key="version"
                    :value="version"
                    :label="version"
                  />
                </el-select>
                <span v-else>{{ row.parser_version }}</span>
              </template>
            </el-table-column>
            <el-table-column label="操作" width="185">
              <template #default="{ row }">
                <el-button
                  v-if="row.reprocessVersions?.length"
                  v-hasPermi="['caiyi:collector:update']"
                  link
                  type="primary"
                  :disabled="busy || !versions[row.id]"
                  @click="reprocess(row)"
                  >重处理此原件</el-button
                >
                <span v-else-if="row.body_state !== 'PRESENT'" class="muted-note">
                  正文未留存，请从原业务入口重新采集
                </span>
                <span v-else-if="row.http_status !== 200" class="muted-note">未取得成功响应</span>
                <span v-else-if="row.source === '500-H5-FOOTBALL:events_statistics' && !row.scoreRawRef" class="muted-note">
                  缺少可用的配套比分原件
                </span>
                <span v-else class="muted-note">暂无对应重处理入口</span>
              </template>
            </el-table-column>
          </el-table>
        </section>

        <section v-if="task.linkedRuns?.length" class="detail-section" aria-label="复用这些原件的任务">
          <div class="detail-section-head">
            <h4 class="detail-section-title">复用这些原件的任务</h4>
            <span class="detail-count">{{ task.linkedRuns.length }} 条</span>
          </div>
          <el-table :data="task.linkedRuns" row-key="id" size="small" border stripe>
            <el-table-column label="任务" min-width="240">
              <template #default="{ row }">
                <el-button link type="primary" @click="open(row.id)">{{ row.id }}</el-button>
              </template>
            </el-table-column>
            <el-table-column prop="state" label="状态" width="110" />
            <el-table-column prop="raw_id" label="输入原件" min-width="220" show-overflow-tooltip />
            <el-table-column prop="parser_version" label="解析版本" min-width="160" />
          </el-table>
        </section>

        <section class="detail-section" aria-label="阶段与发布">
          <div class="detail-section-head">
            <h4 class="detail-section-title">阶段与发布</h4>
            <span class="detail-count">
              阶段 {{ (task.stages || []).length }} · 发布 {{ (task.publications || []).length }}
            </span>
          </div>
          <el-collapse v-if="task.sourceCaptures?.length" class="mb-12px">
            <el-collapse-item title="来源解析记录">
              <el-table :data="task.sourceCaptures" size="small" border stripe>
                <el-table-column type="expand">
                  <template #default="{ row }">
                    <div class="expand-box">
                      <pre class="output-json">{{ JSON.stringify(row.context, null, 2) }}</pre>
                    </div>
                  </template>
                </el-table-column>
                <el-table-column label="原件" prop="raw_id" min-width="220" show-overflow-tooltip />
                <el-table-column label="比赛" prop="fixture_id" width="145" />
                <el-table-column label="公司" prop="company_id" width="115" />
                <el-table-column label="来源部分" prop="part" min-width="170" />
                <el-table-column label="原记录行数" prop="row_count" width="105" align="right" />
                <el-table-column label="来源最早时间" width="180">
                  <template #default="{ row }">
                    <span class="tabular">{{ fmt(row.source_time_min) }}</span>
                  </template>
                </el-table-column>
                <el-table-column label="来源最晚时间" width="180">
                  <template #default="{ row }">
                    <span class="tabular">{{ fmt(row.source_time_max) }}</span>
                  </template>
                </el-table-column>
                <el-table-column
                  label="关联发布"
                  prop="publication_id"
                  min-width="220"
                  show-overflow-tooltip
                />
              </el-table>
            </el-collapse-item>
          </el-collapse>
          <el-table
            :data="task.stages || []"
            size="small"
            border
            stripe
            empty-text="此任务无单独阶段记录"
          >
            <el-table-column label="阶段" prop="part" min-width="140" />
            <el-table-column label="原件" prop="raw_id" min-width="260" show-overflow-tooltip />
            <el-table-column label="记录数" prop="row_count" width="95" align="right" />
            <el-table-column label="执行版本" prop="generation" width="95" align="right" />
            <el-table-column label="保存时间" width="180">
              <template #default="{ row }">
                <span class="tabular">{{ fmt(row.staged_at) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="失败分类" min-width="140">
              <template #default="{ row }">{{ row.failure_code || '—' }}</template>
            </el-table-column>
          </el-table>
          <el-table
            class="mt-12px"
            :data="task.publications || []"
            size="small"
            border
            stripe
            empty-text="此任务无独立发布批次记录"
          >
            <el-table-column label="发布ID" prop="id" min-width="220" show-overflow-tooltip />
            <el-table-column label="原件" prop="raw_id" min-width="220" show-overflow-tooltip />
            <el-table-column label="发布时间" width="180">
              <template #default="{ row }">
                <span class="tabular">{{ fmt(row.published_at) }}</span>
              </template>
            </el-table-column>
          </el-table>
          <el-descriptions v-if="task.batch" class="mt-12px" :column="2" border size="small">
            <el-descriptions-item label="来源批次">{{ task.batch.id }}</el-descriptions-item>
            <el-descriptions-item label="批次状态">{{ task.batch.state }}</el-descriptions-item>
            <el-descriptions-item label="批次发布">{{
              task.batch.publication_id || '—'
            }}</el-descriptions-item>
            <el-descriptions-item label="批次错误">{{
              task.batch.error || '—'
            }}</el-descriptions-item>
          </el-descriptions>
        </section>

        <section class="detail-section" aria-label="关联业务结果">
          <div class="detail-section-head">
            <h4 class="detail-section-title">关联业务结果</h4>
            <span class="detail-count">共 {{ outputTotal }} 条</span>
          </div>
          <div class="detail-filter-bar">
            <el-form :inline="true" class="query-form">
              <el-form-item label="类型">
                <el-select
                  v-model="outputQuery.kind"
                  clearable
                  placeholder="全部类型"
                  style="width: 210px"
                  @change="searchOutputs"
                >
                  <el-option
                    v-for="kind in outputKinds"
                    :key="kind.value"
                    :value="kind.value"
                    :label="kind.label"
                  />
                </el-select>
              </el-form-item>
            </el-form>
          </div>
          <el-alert v-if="outputError" :title="outputError" type="error" show-icon :closable="false" class="mb-12px" />
          <el-table
            :data="outputs"
            v-loading="outputsLoading"
            size="small"
            border
            stripe
            empty-text="未取得关联业务结果；可查看已保存原件"
          >
            <el-table-column type="expand">
              <template #default="{ row }">
                <div class="expand-box">
                  <el-descriptions :column="1" border size="small" class="mb-10px">
                    <el-descriptions-item label="本次输入原件">
                      <span class="tabular break-all">{{ inputRefs(row).join('、') }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item label="结果原始来源">
                      <span class="tabular break-all">{{ row.originalRawId }}</span>
                    </el-descriptions-item>
                    <el-descriptions-item label="原件登记解析版本">{{
                      row.rawParserVersion
                    }}</el-descriptions-item>
                    <el-descriptions-item label="结果记录解析版本">{{
                      row.resultParserVersion || '结果未单独记录'
                    }}</el-descriptions-item>
                    <el-descriptions-item label="保存形式">{{
                      row.retention === 'CURRENT_PROJECTION' ? '当前记录' : '已保存记录'
                    }}</el-descriptions-item>
                  </el-descriptions>
                  <el-table
                    v-if="row.kind === 'COMPANY_QUOTE' && row.payload?.sourceRows?.length"
                    :data="row.payload.sourceRows"
                    size="small"
                    border
                    stripe
                    class="mb-10px"
                  >
                    <el-table-column
                      prop="rawId"
                      label="本次原件"
                      min-width="210"
                      show-overflow-tooltip
                    />
                    <el-table-column label="源行序号（从0起）" width="160" align="right">
                      <template #default="{ row: origin }">
                        <span class="tabular">{{ origin.sourceRowIndex ?? '未定位' }}</span>
                      </template>
                    </el-table-column>
                    <el-table-column prop="parserVersion" label="解析版本" min-width="150" />
                    <el-table-column label="数值依据" min-width="190" show-overflow-tooltip>
                      <template #default="{ row: origin }">{{
                        origin.sourceValues?.basis === 'RETAINED_PRICE'
                          ? `沿用报价 ${origin.sourceValues.previousQuoteId}`
                          : origin.sourceRowIndex == null
                            ? '待定位'
                            : '本行报价'
                      }}</template>
                    </el-table-column>
                  </el-table>
                  <SourceTransferRows
                    v-if="
                      row.kind === 'EXTERNAL_FOOTBALL_SNAPSHOT' &&
                      row.payload?.provider === 'qiumibao' &&
                      row.payload?.payload?.recordKind === 'TRANSFER'
                    "
                    :key="row.id"
                    :snapshot="row.payload"
                  />
                  <pre v-else class="output-json">{{ JSON.stringify(row.payload, null, 2) }}</pre>
                </div>
              </template>
            </el-table-column>
            <el-table-column label="类型" prop="kindLabel" min-width="170" />
            <el-table-column label="结果ID" prop="id" min-width="180" show-overflow-tooltip />
            <el-table-column label="比赛ID" prop="fixtureId" width="145" />
            <el-table-column label="彩种" prop="lotteryType" width="95" />
            <el-table-column label="结果采集时间" width="180">
              <template #default="{ row }">
                <span class="tabular">{{ fmt(row.capturedAt) }}</span>
              </template>
            </el-table-column>
            <el-table-column
              label="结果来源原件"
              prop="originalRawId"
              min-width="230"
              show-overflow-tooltip
            />
          </el-table>
          <Pagination
            v-model:page="outputQuery.pageNo"
            v-model:limit="outputQuery.pageSize"
            :total="outputTotal"
            @pagination="readOutputs"
          />
        </section>

        <section class="detail-section" aria-label="恢复前的执行记录">
          <div class="detail-section-head">
            <h4 class="detail-section-title">恢复前的执行记录</h4>
            <span class="detail-count">{{ (task.executionHistory || []).length }} 条</span>
          </div>
          <el-table
            :data="task.executionHistory || []"
            size="small"
            border
            stripe
            empty-text="此任务尚无恢复前记录"
          >
            <el-table-column label="执行版本" prop="generation" width="90" align="right" />
            <el-table-column label="原状态" prop="state" width="105" />
            <el-table-column label="检查点" min-width="140" show-overflow-tooltip>
              <template #default="{ row }">{{ checkpointLabel(row.checkpoint) }}</template>
            </el-table-column>
            <el-table-column label="原件" prop="rawId" min-width="200" show-overflow-tooltip />
            <el-table-column label="原刷新计划" min-width="180">
              <template #default="{ row }">
                <span class="tabular">
                  {{ row.scheduleBinding ? fmt(row.scheduleBinding.dueAt) : '—' }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="失败说明" prop="error" min-width="240" show-overflow-tooltip />
            <el-table-column v-if="task.source === '500-SP-HISTORY'" label="原请求时限" width="120" align="right">
              <template #default="{ row }">
                <span class="tabular">
                  {{ row.fetchTimeoutSeconds == null ? '未记录' : `${row.fetchTimeoutSeconds} 秒` }}
                </span>
              </template>
            </el-table-column>
            <el-table-column label="原执行开始" width="180">
              <template #default="{ row }">
                <span class="tabular">{{ fmt(row.startedAt) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="原执行结束" width="180">
              <template #default="{ row }">
                <span class="tabular">{{ fmt(row.finishedAt) }}</span>
              </template>
            </el-table-column>
            <el-table-column label="恢复时间" width="180">
              <template #default="{ row }">
                <span class="tabular">{{ fmt(row.resumedAt) }}</span>
              </template>
            </el-table-column>
          </el-table>
        </section>
      </template>
    </div>
  </el-dialog>
</template>
<style scoped>
.tabular {
  font-variant-numeric: tabular-nums;
}
.task-detail {
  font-variant-numeric: tabular-nums;
}
.detail-topbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  padding: 10px 14px;
  margin-bottom: 12px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}
.detail-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  min-width: 0;
}
.detail-task-id {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}
.detail-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}
.detail-section {
  margin-top: 16px;
}
.detail-section:first-of-type {
  margin-top: 0;
}
.detail-section-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 10px;
}
.detail-section-title {
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.detail-count {
  padding: 1px 8px;
  border-radius: 10px;
  font-size: 12px;
  background: var(--el-fill-color);
  color: var(--el-text-color-regular);
}
.detail-filter-bar {
  padding: 10px 14px;
  margin-bottom: 10px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}
.query-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}
.query-form :deep(.el-form-item) {
  margin-right: 0;
  margin-bottom: 0;
}
.expand-box {
  padding: 8px 12px;
}
.muted-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.output-json {
  margin: 0;
  padding: 10px 12px;
  max-height: 460px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  border-radius: 4px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-primary);
}
</style>
