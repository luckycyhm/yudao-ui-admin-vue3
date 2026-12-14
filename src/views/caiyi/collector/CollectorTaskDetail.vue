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
  <el-dialog v-model="visible" title="采集任务" width="90%" append-to-body>
    <div v-loading="loading">
      <el-alert v-if="error" type="error" :title="error" :closable="false" />
      <template v-if="task">
        <el-alert
          v-if="task.checkpoint === 'SOURCE_EMPTY'"
          title="该来源本次返回的比赛列表为空。"
          type="info"
          :closable="false"
          class="mb-12px"
        />
        <el-descriptions :column="2" border>
          <el-descriptions-item label="任务">{{ task.id }}</el-descriptions-item>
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
          <el-descriptions-item label="执行版本">{{ task.generation }}</el-descriptions-item>
          <el-descriptions-item v-if="task.scheduleBinding?.dueAt" label="列表刷新计划">
            {{ fmt(task.scheduleBinding.dueAt) }} · 间隔
            {{ task.scheduleBinding.intervalMs / 1000 }} 秒
          </el-descriptions-item>
          <el-descriptions-item label="解析版本">{{ task.parser_version }}</el-descriptions-item>
          <el-descriptions-item v-if="task.source === '500-SP-HISTORY'" label="本次来源请求时限">{{
            task.fetch_timeout_seconds == null ? '未记录' : `${task.fetch_timeout_seconds} 秒`
          }}</el-descriptions-item>
          <el-descriptions-item label="创建时间">{{ fmt(task.created_at) }}</el-descriptions-item>
          <el-descriptions-item label="最近更新">{{ fmt(task.updated_at) }}</el-descriptions-item>
          <el-descriptions-item label="本次开始">{{ fmt(task.started_at) }}</el-descriptions-item>
          <el-descriptions-item label="本次结束">{{ fmt(task.finished_at) }}</el-descriptions-item>
          <el-descriptions-item label="已记录执行耗时">{{
            task.elapsedMs == null ? '未记录' : `${task.elapsedMs} 毫秒`
          }}</el-descriptions-item>
          <el-descriptions-item label="暂停原因">{{
            pauseReason(task.pause_reason)
          }}</el-descriptions-item>
          <el-descriptions-item label="比赛 / 市场"
            >{{ task.fixture_id || '—' }} / {{ task.market || '—' }}</el-descriptions-item
          >
          <el-descriptions-item label="请求主机" :span="2">{{
            task.request_url || '—'
          }}</el-descriptions-item>
        </el-descriptions>
        <el-alert
          v-if="task.error || task.failure_code"
          class="mt-12px"
          type="error"
          :title="task.error || '该任务未完成，请查看失败分类'"
          :description="task.failure_code || ''"
          :closable="false"
        />
        <div class="my-12px">
          <el-button :disabled="busy" @click="read(task.id)">刷新记录</el-button>
          <el-button
            v-if="task.allowedActions?.includes('PAUSE')"
            v-hasPermi="['caiyi:collector:update']"
            :disabled="busy"
            @click="pause"
            >暂停任务</el-button
          >
          <el-button
            v-if="task.allowedActions?.includes('RESUME')"
            v-hasPermi="['caiyi:collector:update']"
            type="primary"
            :disabled="busy"
            @click="resume"
            >从此检查点恢复</el-button
          >
        </div>

        <template v-if="task.externalBatch">
          <el-divider content-position="left">来源数据</el-divider>
          <el-table :data="task.externalBatch.sourcePublications || []" empty-text="等待来源返回">
            <el-table-column label="来源" prop="source" min-width="180" />
            <el-table-column label="结果" width="120"
              ><template #default="{ row }">{{
                row.ok ? '已生成' : stateLabel(row.state)
              }}</template></el-table-column
            >
            <el-table-column label="版本" prop="revision" width="80" />
            <el-table-column label="原件" prop="rawRef" min-width="230" show-overflow-tooltip />
            <el-table-column label="详情" prop="reason" min-width="200" show-overflow-tooltip />
          </el-table>
        </template>
        <el-divider content-position="left">原始对象</el-divider>
        <el-table :data="task.raws || []" row-key="id" empty-text="此任务尚无已保存原件">
          <el-table-column type="expand">
            <template #default="{ row }">
              <el-descriptions :column="1" border>
                <el-descriptions-item label="存储位置">
                  <template v-if="row.body_state === 'PRESENT'">{{ row.bucket }}/{{ row.object_key }}</template>
                  <template v-else>正文未留存</template>
                </el-descriptions-item>
                <el-descriptions-item label="SHA256">{{ row.sha256 }}</el-descriptions-item>
                <el-descriptions-item v-if="row.scoreRawRef" label="已绑定的比分原件">
                  {{ row.scoreRawRef }}
                </el-descriptions-item>
                <el-descriptions-item v-if="row.reprocessFixtureId" label="原件关联比赛">
                  {{ row.reprocessFixtureId }}
                </el-descriptions-item>
                <el-descriptions-item label="来源主机">{{ row.request_url || '—' }}</el-descriptions-item>
                <el-descriptions-item label="字节数 / 类型"
                  >{{ row.bytes }} / {{ row.content_type }}</el-descriptions-item
                >
                <el-descriptions-item label="原采集任务"
                  ><el-button link type="primary" @click="open(row.run_id)">{{
                    row.run_id
                  }}</el-button></el-descriptions-item
                >
              </el-descriptions>
            </template>
          </el-table-column>
          <el-table-column label="原件ID" prop="id" min-width="210" show-overflow-tooltip />
          <el-table-column label="原件类型" prop="byte_basis" min-width="180" />
          <el-table-column label="来源状态" width="90"
            ><template #default="{ row }">{{
              row.http_status > 0 ? row.http_status : '未记录'
            }}</template></el-table-column
          >
          <el-table-column label="原件取得时间" width="175"
            ><template #default="{ row }">{{ fmt(row.collected_at) }}</template></el-table-column
          >
          <el-table-column label="解析版本" min-width="220">
            <template #default="{ row }">
              <el-select
                v-if="row.reprocessVersions?.length"
                v-model="versions[row.id]"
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
          <el-table-column label="操作" width="175">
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
              <span v-else-if="row.body_state !== 'PRESENT'">正文未留存，请从原业务入口重新采集</span>
              <span v-else-if="row.http_status !== 200">未取得成功响应</span>
              <span v-else-if="row.source === '500-H5-FOOTBALL:events_statistics' && !row.scoreRawRef">
                缺少可用的配套比分原件
              </span>
              <span v-else>暂无对应重处理入口</span>
            </template>
          </el-table-column>
        </el-table>

        <template v-if="task.linkedRuns?.length">
          <el-divider content-position="left">复用这些原件的任务</el-divider>
          <el-table :data="task.linkedRuns" row-key="id">
            <el-table-column label="任务" min-width="240">
              <template #default="{ row }">
                <el-button link type="primary" @click="open(row.id)">{{ row.id }}</el-button>
              </template>
            </el-table-column>
            <el-table-column prop="state" label="状态" width="110" />
            <el-table-column prop="raw_id" label="输入原件" min-width="220" />
            <el-table-column prop="parser_version" label="解析版本" min-width="160" />
          </el-table>
        </template>

        <el-divider content-position="left">阶段与发布</el-divider>
        <el-collapse v-if="task.sourceCaptures?.length" class="mb-12px">
          <el-collapse-item title="来源解析记录">
            <el-table :data="task.sourceCaptures">
              <el-table-column type="expand"
                ><template #default="{ row }">
                  <pre class="output-json">{{ JSON.stringify(row.context, null, 2) }}</pre>
                </template></el-table-column
              >
              <el-table-column label="原件" prop="raw_id" min-width="220" show-overflow-tooltip />
              <el-table-column label="比赛" prop="fixture_id" width="145" /><el-table-column
                label="公司"
                prop="company_id"
                width="115"
              />
              <el-table-column label="来源部分" prop="part" min-width="170" /><el-table-column
                label="原记录行数"
                prop="row_count"
                width="105"
              />
              <el-table-column label="来源最早时间" width="180"
                ><template #default="{ row }">{{
                  fmt(row.source_time_min)
                }}</template></el-table-column
              >
              <el-table-column label="来源最晚时间" width="180"
                ><template #default="{ row }">{{
                  fmt(row.source_time_max)
                }}</template></el-table-column
              >
              <el-table-column
                label="关联发布"
                prop="publication_id"
                min-width="220"
                show-overflow-tooltip
              />
            </el-table>
          </el-collapse-item>
        </el-collapse>
        <el-table :data="task.stages || []" empty-text="此任务无单独阶段记录">
          <el-table-column label="阶段" prop="part" /><el-table-column
            label="原件"
            prop="raw_id"
            min-width="260"
          />
          <el-table-column label="记录数" prop="row_count" /><el-table-column
            label="执行版本"
            prop="generation"
          />
          <el-table-column label="保存时间"
            ><template #default="{ row }">{{ fmt(row.staged_at) }}</template></el-table-column
          >
          <el-table-column label="失败分类"><template #default="{ row }">{{ row.failure_code || '—' }}</template></el-table-column>
        </el-table>
        <el-table
          class="mt-12px"
          :data="task.publications || []"
          empty-text="此任务无独立发布批次记录"
        >
          <el-table-column label="发布ID" prop="id" /><el-table-column label="原件" prop="raw_id" />
          <el-table-column label="发布时间"
            ><template #default="{ row }">{{ fmt(row.published_at) }}</template></el-table-column
          >
        </el-table>
        <el-descriptions v-if="task.batch" class="mt-12px" :column="2" border>
          <el-descriptions-item label="来源批次">{{ task.batch.id }}</el-descriptions-item
          ><el-descriptions-item label="批次状态">{{ task.batch.state }}</el-descriptions-item>
          <el-descriptions-item label="批次发布">{{
            task.batch.publication_id || '—'
          }}</el-descriptions-item
          ><el-descriptions-item label="批次错误">{{
            task.batch.error || '—'
          }}</el-descriptions-item>
        </el-descriptions>

        <el-divider content-position="left">关联业务结果</el-divider>
        <el-form :inline="true"
          ><el-form-item label="类型"
            ><el-select
              v-model="outputQuery.kind"
              clearable
              style="width: 210px"
              @change="searchOutputs"
              ><el-option
                v-for="kind in outputKinds"
                :key="kind.value"
                :value="kind.value"
                :label="kind.label" /></el-select></el-form-item
        ></el-form>
        <el-alert v-if="outputError" :title="outputError" type="error" :closable="false" />
        <el-table
          :data="outputs"
          v-loading="outputsLoading"
          empty-text="未取得关联业务结果；可查看已保存原件"
        >
          <el-table-column type="expand"
            ><template #default="{ row }">
              <el-descriptions :column="1" border>
                <el-descriptions-item label="本次输入原件">{{
                  inputRefs(row).join('、')
                }}</el-descriptions-item>
                <el-descriptions-item label="结果原始来源">{{
                  row.originalRawId
                }}</el-descriptions-item>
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
              >
                <el-table-column
                  prop="rawId"
                  label="本次原件"
                  min-width="210"
                  show-overflow-tooltip
                />
                <el-table-column label="源行序号（从0起）" width="160"
                  ><template #default="{ row: origin }">{{
                    origin.sourceRowIndex ?? '未定位'
                  }}</template></el-table-column
                >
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
            </template></el-table-column
          >
          <el-table-column label="类型" prop="kindLabel" min-width="170" /><el-table-column
            label="结果ID"
            prop="id"
            min-width="180"
            show-overflow-tooltip
          />
          <el-table-column label="比赛ID" prop="fixtureId" width="145" /><el-table-column
            label="彩种"
            prop="lotteryType"
            width="95"
          />
          <el-table-column label="结果采集时间" width="180"
            ><template #default="{ row }">{{ fmt(row.capturedAt) }}</template></el-table-column
          >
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

        <el-divider content-position="left">恢复前的执行记录</el-divider>
        <el-table :data="task.executionHistory || []" empty-text="此任务尚无恢复前记录">
          <el-table-column label="执行版本" prop="generation" width="90" /><el-table-column
            label="原状态"
            prop="state"
            width="105"
          />
          <el-table-column label="检查点" min-width="140" show-overflow-tooltip>
            <template #default="{ row }">{{ checkpointLabel(row.checkpoint) }}</template>
          </el-table-column><el-table-column
            label="原件"
            prop="rawId"
            min-width="200"
            show-overflow-tooltip
          />
          <el-table-column label="原刷新计划" min-width="180">
            <template #default="{ row }">{{
              row.scheduleBinding ? fmt(row.scheduleBinding.dueAt) : '—'
            }}</template>
          </el-table-column>
          <el-table-column label="失败说明" prop="error" min-width="240" />
          <el-table-column v-if="task.source === '500-SP-HISTORY'" label="原请求时限" width="120">
            <template #default="{ row }">{{
              row.fetchTimeoutSeconds == null ? '未记录' : `${row.fetchTimeoutSeconds} 秒`
            }}</template>
          </el-table-column>
          <el-table-column label="原执行开始" width="180"
            ><template #default="{ row }">{{ fmt(row.startedAt) }}</template></el-table-column
          >
          <el-table-column label="原执行结束" width="180"
            ><template #default="{ row }">{{ fmt(row.finishedAt) }}</template></el-table-column
          >
          <el-table-column label="恢复时间" width="180"
            ><template #default="{ row }">{{ fmt(row.resumedAt) }}</template></el-table-column
          >
        </el-table>
      </template>
    </div>
  </el-dialog>
</template>
<style scoped>
.output-json {
  max-height: 460px;
  overflow: auto;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
