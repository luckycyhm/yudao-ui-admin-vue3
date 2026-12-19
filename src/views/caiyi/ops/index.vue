<script setup lang="ts">
import { ElMessageBox } from 'element-plus'
import * as OpsApi from '@/api/caiyi/ops'
import { useAppStore } from '@/store/modules/app'
import { checkPermi } from '@/utils/permission'
import { beijingTime } from '../beijingTime'
import { usePageResults } from '../usePageResults'
import CalculationRecords from './CalculationRecords.vue'
import ChannelConversion from './ChannelConversion.vue'
import OpsClientPreview from './OpsClientPreview.vue'

defineOptions({ name: 'CaiyiOps' })
const appStore = useAppStore()

const TYPE_OPTIONS = [
  { label: '公告', value: 'ANNOUNCEMENT' },
  { label: '活动', value: 'ACTIVITY' },
  { label: '工具入口', value: 'TOOL_ENTRY' },
  { label: '推广', value: 'PROMOTION' },
  { label: '帮助', value: 'HELP' },
  { label: '联系方式', value: 'SUPPORT' }
]
const typeLabel = (v: string) => TYPE_OPTIONS.find((x) => x.value === v)?.label || v
const toolVisibility = '此处只控制工具入口的展示。停用入口后，直接访问仍由业务服务核验权限和会员权益。'
const statusLabel = (v: string) =>
  (
    ({ DRAFT: '草稿', PUBLISHED: '已发布', DISABLED: '已停用', DELETED: '已归档' }) as Record<
      string,
      string
    >
  )[v] || v

const targets = ref<OpsApi.OpsTarget[]>([])
const targetsFor = (type: string) => targets.value.filter((t) => type !== 'TOOL_ENTRY' || t.tool)
const availableTargets = computed(() =>
  targetsFor(formData.type)
)
const beijingInput = (value: string) => value ? beijingTime(value).replace(' ', 'T') : ''
const message = useMessage()
const saving = shallowRef(false)
const queryParams = reactive({ pageNo: 1, pageSize: 10, type: '', status: '' })
const { rows: list, total, loading, load: getList, readError, previousResults } =
  usePageResults<OpsApi.OpsVO, typeof queryParams>(
    () => ({ ...queryParams }),
    OpsApi.getOpsPage,
    q => `类型 ${typeLabel(q.type) || '全部'}，状态 ${statusLabel(q.status) || '全部'}`
  )
const handleQuery = () => {
  queryParams.pageNo = 1
  getList()
}
const hasQueryFilter = computed(() => Boolean(queryParams.type || queryParams.status))
const resetQuery = () => {
  queryParams.type = ''
  queryParams.status = ''
  handleQuery()
}

const formVisible = ref(false)
const formData = reactive<any>({
  id: null,
  type: 'ANNOUNCEMENT',
  title: '',
  body: '',
  linkUrl: '',
  sort: 0,
  startAt: '',
  endAt: '',
  reason: ''
})
let previewRequest = 0
const openForm = (row?: OpsApi.OpsVO) => {
  previewRequest++
  if (row) {
    Object.assign(formData, {
      ...row,
      reason: '',
      startAt: beijingInput(row.startAt),
      endAt: beijingInput(row.endAt)
    })
  } else {
    Object.assign(formData, {
      id: null,
      type: 'ANNOUNCEMENT',
      title: '',
      body: '',
      linkUrl: '',
      sort: 0,
      startAt: '',
      endAt: '',
      reason: '',
      publicEnabled: false,
      publishedVersion: null,
      version: undefined
    })
  }
  formVisible.value = true
}
const submitForm = async () => {
  if (!formData.title || !formData.reason?.trim()) {
    message.error('标题与操作原因必填')
    return
  }
  saving.value = true
  try {
    await OpsApi.saveOps({ ...formData })
    message.success('已保存为草稿')
    formVisible.value = false
    await getList()
  } finally {
    saving.value = false
  }
}

const previewVisible = ref(false)
const previewData = ref<any>({})
const openPreview = async (row: OpsApi.OpsVO) => {
  const request = ++previewRequest
  const data = await OpsApi.previewOps(row.id)
  if (request !== previewRequest) return
  if (data.id !== row.id || data.version !== row.draftVersion) {
    return message.error('内容或版本已变化，请重新查询。')
  }
  previewData.value = data
  previewVisible.value = true
}

const operationVisible = shallowRef(false),
  operation = shallowRef<'publish' | 'disable' | 'archive'>('publish'),
  operationReason = shallowRef('')
const operationRow = shallowRef<OpsApi.OpsVO>()
const operationNotice = shallowRef('')
const operationTitle = computed(
  () => ({ publish: '发布内容', disable: '停用内容', archive: '归档内容' })[operation.value]
)
const canOperate = (row: OpsApi.OpsVO, action: typeof operation.value) =>
  row.status !== 'DELETED' && !(action === 'archive' && row.publicEnabled) &&
  !(action === 'publish' && row.status === 'PUBLISHED' && row.publicEnabled) &&
  !(action === 'disable' && row.status === 'DISABLED')
const openOperation = async (row: OpsApi.OpsVO, action: typeof operation.value) => {
  if (!canOperate(row, action)) return
  const request = ++previewRequest
  if (action === 'publish') {
    const data = await OpsApi.previewOps(row.id, row.draftVersion)
    if (request !== previewRequest) return
    if (data.id !== row.id || data.version !== row.draftVersion) {
      message.error('预览与所选内容版本不一致，请重新查询。')
      return
    }
    previewData.value = data
  }
  operationRow.value = row
  operation.value = action
  operationReason.value = ''
  operationNotice.value = ''
  operationVisible.value = true
}
const reloadOperation = async () => {
  if (saving.value || !operationRow.value) return
  const id = operationRow.value.id
  saving.value = true
  try {
    if (!(await getList())) {
      operationNotice.value = '最新内容读取失败，请重新读取。操作原因已保留。'
      return
    }
    const latest = list.value.find((row) => row.id === id)
    if (!latest || !canOperate(latest, operation.value)) {
      operationNotice.value = '当前列表已无可执行该操作的内容，请关闭窗口后核对状态和历史记录。'
      return
    }
    if (operation.value === 'publish') {
      const data = await OpsApi.previewOps(id, latest.draftVersion)
      if (data.id !== id || data.version !== latest.draftVersion) {
        operationNotice.value = '预览与所选内容版本不一致，请重新读取。'
        return
      }
      previewData.value = data
    }
    operationRow.value = latest
    operationNotice.value = ''
  } catch {
    operationNotice.value = '未能读取最新内容。操作原因已保留，请重新读取。'
  } finally {
    saving.value = false
  }
}
const submitOperation = async () => {
  const row = operationRow.value
  if (saving.value || !row || operationNotice.value) return
  if (!operationReason.value.trim()) {
    message.error('请填写操作原因')
    return
  }
  saving.value = true
  try {
    if (operation.value === 'publish') {
      await OpsApi.publishOps(row.id, operationReason.value, previewData.value.version, row.version)
    } else if (operation.value === 'disable') {
      await OpsApi.disableOps(row.id, operationReason.value, row.version)
    } else {
      await OpsApi.deleteOps(row.id, operationReason.value, row.version)
    }
    operationVisible.value = false
    message.success('操作已保存，历史版本可读')
    if (!(await getList())) message.warning('操作已保存，列表暂未刷新，请重新查询。')
  } catch (error: any) {
    operationNotice.value = error?.response?.status === 409
      ? '内容或状态已变更，本次操作未执行。操作原因已保留，请重新核对。'
      : '未确认操作结果，请先核对最新状态和历史记录。操作原因已保留。'
  } finally {
    saving.value = false
  }
}
type RevisionPreview = Omit<OpsApi.OpsVO, 'publishedAt' | 'updatedAt' | 'startAt' | 'endAt'> & {
  startAt: string | null
  endAt: string | null
  withinTime: boolean
  visible: boolean
}
const historyVisible = shallowRef(false)
const historyLoading = shallowRef(false)
const history = shallowRef<OpsApi.OpsRevision[]>([])
const historyId = shallowRef<number>()
const comparison = shallowRef<{ source: RevisionPreview; latest: RevisionPreview }>()
const restoreReason = shallowRef('')
const restoreNotice = shallowRef('')
const restorePrefix = computed(() => `从第 ${comparison.value?.source.version} 版生成回退草稿。`)
const differences = computed(() => {
  if (!comparison.value) return []
  const { source, latest } = comparison.value
  return [
    ['类型', typeLabel(latest.type), typeLabel(source.type)],
    ['标题', latest.title, source.title],
    ['正文', latest.body, source.body],
    ['目标功能', latest.linkUrl, source.linkUrl],
    ['排序', String(latest.sort), String(source.sort)],
    ['开始时间', beijingTime(latest.startAt), beijingTime(source.startAt)],
    ['结束时间', beijingTime(latest.endAt), beijingTime(source.endAt)]
  ].filter(([, current, selected]) => current !== selected)
})
const restoreBlocked = computed(() => {
  if (!comparison.value) return ''
  const { source, latest } = comparison.value
  if (latest.status === 'DELETED') return '此内容已归档，仅供查阅。'
  if (!differences.value.length) return '所选内容与当前草稿相同，无需生成新草稿。'
  if (!TYPE_OPTIONS.some((item) => item.value === source.type)) return '当前不支持此内容类型，仅供查阅。'
  if (source.linkUrl || source.type === 'TOOL_ENTRY') {
    if (!targets.value.length) return '尚未取得可用的目标功能，请刷新页面后重新核对。'
    if (!targetsFor(source.type).some((target) => target.path === source.linkUrl)) {
      return '原目标功能已不可选，请返回列表编辑，重新选择目标功能。'
    }
  }
  return ''
})
const canRestore = computed(() =>
  !!comparison.value && !restoreBlocked.value && checkPermi(['caiyi:ops:update'])
)

const closeHistory = (done: () => void) => {
  if (!saving.value && !historyLoading.value) done()
}
const backFromHistory = () => {
  if (!comparison.value) historyVisible.value = false
  comparison.value = undefined
  restoreNotice.value = ''
}
const openHistory = async (row: OpsApi.OpsVO) => {
  if (historyLoading.value) return
  previewRequest++
  historyId.value = row.id
  history.value = []
  comparison.value = undefined
  restoreNotice.value = ''
  historyVisible.value = true
  await readHistory()
}
const readHistory = async (version?: number) => {
  const id = historyId.value
  if (!id || historyLoading.value) return
  historyLoading.value = true
  restoreNotice.value = ''
  try {
    if (version == null || comparison.value) history.value = await OpsApi.opsHistory(id)
    const head = history.value[0]
    if (version == null) return
    if (!head) {
      comparison.value = undefined
      return
    }
    // 历史按管理修订号倒序。发布和停用也会推进修订号，不能用草稿号提交保存。
    const sourceRequest = OpsApi.previewOps(id, version)
    const [source, latest] = await Promise.all([
      sourceRequest,
      head.version === version ? sourceRequest : OpsApi.previewOps(id, head.version)
    ])
    if (source.id !== id || latest.id !== id || source.version !== version ||
        latest.version !== head.version || latest.draftVersion > head.version ||
        latest.publicEnabled !== head.snapshot.public_enabled ||
        latest.publishedVersion !== head.snapshot.published_version) {
      restoreNotice.value = '预览的内容或版本不一致，请重新读取历史。'
      return
    }
    if (!comparison.value) restoreReason.value = ''
    comparison.value = { source, latest }
  } catch {
    restoreNotice.value = '未能读取版本，暂时无法核对，请重新加载。'
  } finally {
    historyLoading.value = false
  }
}
const restoreDraft = async () => {
  const review = comparison.value
  const reason = restoreReason.value.trim()
  if (!review || !canRestore.value || !reason || saving.value ||
      historyLoading.value || restoreNotice.value) return
  const { source, latest } = review
  saving.value = true
  try {
    try {
      await ElMessageBox.confirm(
        `将第 ${source.version} 版内容保存为新草稿。原草稿保留在历史中，当前公开状态不变。发布时需要另行确认。`,
        '确认生成回退草稿？',
        { confirmButtonText: '确认生成草稿', cancelButtonText: '继续核对', type: 'warning' }
      )
    } catch {
      return
    }
    try {
      const saved = await OpsApi.saveOps({
        id: latest.id, version: latest.version, reason: restorePrefix.value + reason,
        type: source.type, title: source.title, body: source.body, linkUrl: source.linkUrl,
        sort: source.sort, startAt: source.startAt, endAt: source.endAt
      })
      if (saved?.id !== latest.id || saved.status !== 'DRAFT' || saved.version !== latest.version + 1) {
        restoreNotice.value = '保存回执与预期版本不符，请先核对最新版本和操作记录。'
        return
      }
      message.success(`已保存第 ${saved.version} 版草稿。请在列表中预览后单独发布。`)
      historyVisible.value = false
    } catch (error: any) {
      restoreNotice.value = error?.response?.status === 409
        ? '内容已变更，回退草稿未保存。请重新核对最新版本，操作原因已保留。'
        : '未确认保存结果，请先重新核对最新版本和操作记录。'
      return
    }
    if (!(await getList())) message.warning('草稿已保存，列表暂未刷新，请重新查询。')
  } finally {
    saving.value = false
  }
}

onMounted(() => {
  getList()
  OpsApi.opsTargets().then((value) => {
    targets.value = value
  }).catch(() => message.warning('目标功能读取失败，请刷新页面后重新核对。'))
})
</script>

<template>
  <ContentWrap class="caiyi-ops-page">
    <header class="page-header">
      <div class="page-title-area">
        <h2 class="page-title">运营内容与配置</h2>
      </div>
      <el-button type="primary" v-hasPermi="['caiyi:ops:update']" @click="openForm()">
        新增内容
      </el-button>
    </header>

    <div class="filter-toolbar">
      <el-form :inline="true" :model="queryParams" class="query-form" @submit.prevent="handleQuery">
        <el-form-item label="类型">
          <el-select v-model="queryParams.type" clearable placeholder="全部" class="!w-160px">
            <el-option
              v-for="item in TYPE_OPTIONS"
              :key="item.value"
              :label="item.label"
              :value="item.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="状态">
          <el-select v-model="queryParams.status" clearable placeholder="全部" class="!w-140px">
            <el-option label="草稿" value="DRAFT" />
            <el-option label="已发布" value="PUBLISHED" />
            <el-option label="已停用" value="DISABLED" /><el-option label="已归档" value="DELETED" />
          </el-select>
        </el-form-item>
        <el-form-item>
          <el-button type="primary" native-type="submit">
            <Icon icon="ep:search" class="mr-5px" />搜索
          </el-button>
        </el-form-item>
      </el-form>
    </div>

    <el-alert v-if="readError" type="error" :closable="false" :title="readError" class="mb-12px">
      <el-button link type="primary" @click="getList">重新读取</el-button>
    </el-alert>
    <el-alert
      v-else-if="previousResults"
      type="warning"
      :closable="false"
      :title="previousResults"
      class="mb-12px"
    >
      <el-button link type="primary" @click="handleQuery">按当前条件查询</el-button>
    </el-alert>
    <el-table v-if="!readError" v-loading="loading" :data="list" :stripe="true" border>
      <el-table-column label="类型" width="96">
        <template #default="{ row }">{{ typeLabel(row.type) }}</template>
      </el-table-column>
      <el-table-column label="标题" prop="title" min-width="180" />
      <el-table-column label="状态" width="92">
        <template #default="{ row }">
          <el-tag
            size="small"
            :type="
              row.status === 'PUBLISHED' ? 'success' : row.status === 'DRAFT' ? 'info' : 'danger'
            "
          >
            {{ statusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="内容版本" min-width="168">
        <template #default="{ row }">
          <div class="version-cell">
            <span>当前草稿第 {{ row.draftVersion }} 版</span>
            <span class="version-sub">
              {{
                row.publicEnabled
                  ? '公开第 ' + row.publishedVersion + ' 版（按有效期展示）'
                  : '未对外展示'
              }}
            </span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="排序" prop="sort" width="68" />
      <el-table-column label="有效期（北京时间）" min-width="212">
        <template #default="{ row }">
          <div class="time-cell">
            <div>起 {{ row.startAt ? beijingTime(row.startAt) : '不限' }}</div>
            <div>止 {{ row.endAt ? beijingTime(row.endAt) : '不限' }}</div>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="发布时间（北京时间）" min-width="192">
        <template #default="{ row }">{{ beijingTime(row.publishedAt) }}</template>
      </el-table-column>
      <!-- @vue-generic {OpsApi.OpsVO} -->
      <el-table-column
        label="操作"
        width="196"
        :fixed="appStore.getMobile ? false : 'right'"
        class-name="content-actions"
      >
        <template #default="{ row }">
          <el-button link type="primary" @click="openPreview(row)">预览</el-button>
          <el-button
            link
            type="primary"
            v-hasPermi="['caiyi:ops:update']"
            :disabled="row.status === 'DELETED'"
            @click="openForm(row)"
            >编辑</el-button
          >
          <el-button
            link
            type="success"
            v-hasPermi="['caiyi:ops:update']"
            :disabled="!canOperate(row, 'publish')"
            @click="openOperation(row, 'publish')"
            >发布</el-button
          >
          <el-button
            link
            type="primary"
            v-if="!checkPermi(['caiyi:ops:update'])"
            @click="openHistory(row)"
          >历史</el-button>
          <el-dropdown v-else trigger="click">
            <el-button link type="primary" :aria-label="'更多操作 · ' + row.title">更多<Icon icon="ep:arrow-down" /></el-button>
            <template #dropdown>
              <el-dropdown-menu>
                <el-dropdown-item @click="openHistory(row)">历史</el-dropdown-item>
                <el-dropdown-item :disabled="!canOperate(row, 'disable')" @click="openOperation(row, 'disable')">停用</el-dropdown-item>
                <el-dropdown-item :disabled="!canOperate(row, 'archive')" @click="openOperation(row, 'archive')">归档</el-dropdown-item>
              </el-dropdown-menu>
            </template>
          </el-dropdown>
        </template>
      </el-table-column>
      <template #empty>
        <div class="table-empty">
          <span>{{
            loading
              ? '正在读取运营配置…'
              : hasQueryFilter
                ? '没有符合当前筛选条件的运营配置'
                : '暂无运营配置记录'
          }}</span>
          <el-button v-if="hasQueryFilter && !loading" link type="primary" @click="resetQuery">
            重置筛选
          </el-button>
        </div>
      </template>
    </el-table>
    <Pagination
v-if="total"
      :total="total"
      v-model:page="queryParams.pageNo"
      v-model:limit="queryParams.pageSize"
      @pagination="getList"
    />
  </ContentWrap>
  <ChannelConversion />
  <CalculationRecords />

  <Dialog v-model="formVisible" :title="formData.id ? '编辑内容' : '新增内容'" width="600">
    <el-form :model="formData" label-width="100px" class="content-form">
      <el-form-item label="类型">
        <el-select v-model="formData.type" class="w-full">
          <el-option
            v-for="item in TYPE_OPTIONS"
            :key="item.value"
            :label="item.label"
            :value="item.value"
          />
        </el-select>
      </el-form-item>
      <el-alert
        v-if="formData.publicEnabled"
        type="info"
        :closable="false"
        class="mb-14px"
        :title="
          '正在编辑新草稿；公开第' + formData.publishedVersion + '版保持原内容，发布后才切换。'
        "
      />
      <el-form-item label="标题"
        ><el-input v-model="formData.title" maxlength="120" show-word-limit
      /></el-form-item>
      <el-form-item label="正文"
        ><el-input v-model="formData.body" type="textarea" :rows="3"
      /></el-form-item>
      <el-form-item label="目标功能">
        <el-select
          v-model="formData.linkUrl"
          clearable
          placeholder="选择已有功能；纯文字内容可留空"
          style="width: 100%"
        >
          <el-option
            v-for="target in availableTargets"
            :key="target.path"
            :value="target.path"
            :label="target.label"
          />
        </el-select>
      </el-form-item>
      <p v-if="formData.type === 'TOOL_ENTRY'" class="ops-callout">{{ toolVisibility }}</p>
      <el-form-item label="排序"><el-input-number v-model="formData.sort" :min="0" /></el-form-item>
      <el-form-item label="开始时间">
        <div class="time-input-row">
          <span class="time-zone-tag">北京时间</span>
          <el-date-picker
            v-model="formData.startAt"
            type="datetime"
            format="YYYY-MM-DD HH:mm:ss"
            value-format="YYYY-MM-DDTHH:mm:ss"
            placeholder="不填表示立即"
          />
        </div>
      </el-form-item>
      <el-form-item label="结束时间">
        <div class="time-input-row">
          <span class="time-zone-tag">北京时间</span>
          <el-date-picker
            v-model="formData.endAt"
            type="datetime"
            format="YYYY-MM-DD HH:mm:ss"
            value-format="YYYY-MM-DDTHH:mm:ss"
            placeholder="不填表示长期"
          />
        </div>
      </el-form-item>
      <el-form-item label="操作原因"
        ><el-input v-model="formData.reason" type="textarea" maxlength="1000" show-word-limit
      /></el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="formVisible = false">取消</el-button>
      <el-button type="primary" :loading="saving" @click="submitForm">保存为草稿</el-button>
    </template>
  </Dialog>

  <Dialog v-model="previewVisible" title="内容预览" width="600">
    <div class="ops-dialog-stack">
      <el-alert
        type="info"
        :closable="false"
        :title="
          '预览第' +
          previewData.version +
          '版 · ' +
          statusLabel(previewData.status) +
          '；本版当前对外展示：' +
          (previewData.visible ? '是' : '否') +
          '；已发布版本：' +
          (previewData.publishedVersion || '无')
        "
      />
      <OpsClientPreview :item="previewData" />
    </div>
    <template #footer><el-button @click="previewVisible = false">关闭</el-button></template>
  </Dialog>
  <Dialog v-model="operationVisible" :title="operationTitle" width="600">
    <div class="ops-dialog-stack">
      <div v-if="operationRow" class="ops-meta-strip">
        <strong class="break-all">{{ operationRow.title }}</strong>
        <el-tag size="small" :type="operationRow.status === 'DISABLED' ? 'warning' : 'info'">
          {{ operationNotice ? '上次读取 · ' : '' }}{{ statusLabel(operationRow.status) }}
        </el-tag>
        <span class="ops-meta-chip">第 {{ operationRow.draftVersion }} 版</span>
        <span v-if="operationRow.publicEnabled" class="ops-meta-chip">
          {{ operationNotice ? '上次公开' : '当前公开' }}第 {{ operationRow.publishedVersion }} 版
        </span>
      </div>
      <section v-if="operation === 'publish'" class="ops-dialog-stack">
        <OpsClientPreview :item="previewData" />
        <p class="ops-note">
          {{ previewData.withinTime ? '在有效期内，确认发布后对外展示。' : '不在有效期内，发布后仅在设定时段展示。' }}
        </p>
      </section>
      <p v-if="operation !== 'publish'" class="ops-callout">
        {{ operation === 'disable'
          ? '停用后停止展示，历史内容和操作记录仍保留。'
          : '归档后只能查看历史，不能再编辑或发布。' }}
      </p>
      <p v-if="operationRow?.type === 'TOOL_ENTRY'" class="ops-callout">{{ toolVisibility }}</p>
      <div class="reason-field">
        <label for="ops-operation-reason" class="reason-label">操作原因（必填，最多 1000 字）</label>
        <el-input
          id="ops-operation-reason"
          v-model="operationReason"
          aria-label="操作原因"
          type="textarea"
          :rows="3"
          maxlength="1000"
          show-word-limit
          placeholder="填写操作原因"
        />
      </div>
      <el-alert v-if="operationNotice" type="warning" :closable="false" :title="operationNotice" />
    </div>
    <template #footer>
      <el-button :disabled="saving" @click="operationVisible = false">取消</el-button>
      <el-button v-if="operationNotice" type="primary" :loading="saving" @click="reloadOperation">
        重新读取并核对
      </el-button>
      <el-button v-else type="primary" :loading="saving" @click="submitOperation">
        {{ operation === 'publish' && operationRow?.status === 'DISABLED' ? '确认重新发布' : '确定' }}
      </el-button>
    </template>
  </Dialog>
  <Dialog
    v-model="historyVisible" :title="comparison ? '预览版本与核对差异' : '内容版本与操作记录'"
    width="min(820px, 94vw)" :before-close="closeHistory"
  >
    <div :key="restoreNotice || comparison?.source.version || 'history'" v-loading="historyLoading" class="ops-history">
      <el-alert v-if="restoreNotice" type="warning" :closable="false" :title="restoreNotice" class="mb-12px">
        <el-button link type="primary" @click="readHistory(comparison?.source.version)">
          重新核对最新版本
        </el-button>
      </el-alert>
      <template v-if="comparison">
        <p class="ops-meta-strip">
          预览第 {{ comparison.source.version }} 版 · {{ statusLabel(comparison.source.status) }}
          · {{ comparison.source.visible ? '本版正在展示' : '本版未展示' }}
          · 最新修订第 {{ comparison.latest.version }} 版
          · {{ comparison.latest.publicEnabled ? '公开第 ' + comparison.latest.publishedVersion + ' 版（按有效期展示）' : '未对外展示' }}
        </p>
        <OpsClientPreview :item="comparison.source" />
        <p
          v-if="comparison.source.type === 'TOOL_ENTRY' || comparison.latest.type === 'TOOL_ENTRY'"
          class="ops-callout"
        >
          {{ toolVisibility }}
        </p>
        <p v-if="!comparison.source.withinTime" class="ops-callout">
          所选版本目前不在有效期内，发布后仍按原有效期展示。
        </p>
        <div v-if="differences.length" class="diff-scroll" role="region" aria-label="版本差异" tabindex="0">
        <table class="ops-diff">
          <caption>仅列出变化的内容，时间为北京时间</caption>
          <thead>
            <tr>
              <th scope="col">字段</th>
              <th scope="col">当前草稿第 {{ comparison.latest.draftVersion }} 版</th>
              <th scope="col">所选第 {{ comparison.source.version }} 版</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="[label, current, selected] in differences" :key="label">
              <th scope="row">{{ label }}</th>
              <td>{{ current || '未填写' }}</td>
              <td>{{ selected || '未填写' }}</td>
            </tr>
          </tbody>
        </table>
        </div>
        <p v-if="restoreBlocked" class="ops-callout">{{ restoreBlocked }}</p>
        <el-form v-if="canRestore" label-position="top" class="restore-form">
          <el-form-item label="回退原因" required>
            <el-input
              v-model="restoreReason" type="textarea" :rows="2" :disabled="saving"
              :maxlength="1000 - restorePrefix.length" show-word-limit
              placeholder="请说明回退原因，系统将一并记录来源版本"
            />
          </el-form-item>
        </el-form>
      </template>
      <template v-else>
        <el-empty v-if="!history.length && !historyLoading && !restoreNotice" description="暂无历史版本" />
        <div v-else class="history-list">
          <section v-for="item in history" :key="item.version" class="history-item">
            <div class="history-item-head">
              <div class="history-item-meta">
                <el-tag size="small" :type="item.snapshot.status === 'PUBLISHED' ? 'success' : item.snapshot.status === 'DRAFT' ? 'info' : 'danger'">
                  第 {{ item.version }} 版 · {{ statusLabel(item.snapshot.status) }}
                </el-tag>
                <span class="history-time">{{ beijingTime(item.createdAt) }}（北京时间）</span>
              </div>
              <el-button link type="primary" @click="readHistory(item.version)">预览此版并比较</el-button>
            </div>
            <strong class="history-title">{{ item.snapshot.title }}</strong>
            <p v-if="item.snapshot.body" class="history-body">{{ item.snapshot.body }}</p>
            <p v-if="item.reason" class="history-reason">{{ item.reason }}</p>
            <small class="history-operator">操作者 {{ item.operator || '原记录未提供' }} · {{ item.ref }}</small>
          </section>
        </div>
      </template>
    </div>
    <template #footer>
      <el-button :disabled="saving || historyLoading" @click="backFromHistory">
        {{ comparison ? '返回历史' : '关闭' }}
      </el-button>
      <el-button
        v-if="canRestore" type="primary" :loading="saving"
        :disabled="!restoreReason.trim() || historyLoading || !!restoreNotice" @click="restoreDraft"
      >生成回退草稿</el-button>
    </template>
  </Dialog>
</template>

<style scoped>
.caiyi-ops-page {
  font-variant-numeric: tabular-nums;
}

.page-header {
  display: flex;
  margin-bottom: 14px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}

.page-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}

.filter-toolbar {
  display: flex;
  padding: 12px 16px;
  margin-bottom: 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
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

.version-cell,
.time-cell {
  display: flex;
  font-size: 12px;
  line-height: 1.45;
  flex-direction: column;
  gap: 2px;
}

.version-sub {
  color: var(--el-text-color-secondary);
}

:deep(td.content-actions .cell) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

:deep(td.content-actions .el-button + .el-button) {
  margin-left: 0;
}

.content-form :deep(.el-date-editor),
.content-form :deep(.el-input-number) {
  max-width: 100%;
}

.time-input-row {
  display: flex;
  width: 100%;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.time-zone-tag {
  padding: 2px 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--caiyi-ink-secondary);
  white-space: nowrap;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}

@media (width <= 520px) {
  .content-form :deep(.el-form-item) {
    display: block;
  }

  .content-form :deep(.el-form-item__label) {
    justify-content: flex-start;
  }
}

.ops-dialog-stack {
  display: flex;
  flex-direction: column;
  gap: 12px;
  font-variant-numeric: tabular-nums;
}

.ops-meta-strip {
  display: flex;
  padding: 10px 14px;
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-primary);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 10px;
}

.ops-meta-chip {
  font-size: 12px;
  color: var(--el-text-color-regular);
}

.ops-callout {
  padding: 10px 14px;
  margin: 0 0 12px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--caiyi-amber);
  background: var(--caiyi-amber-soft);
  border: 1px solid var(--el-color-warning-light-7);
  border-radius: 10px;
}

.ops-dialog-stack .ops-callout,
.ops-history .ops-callout {
  margin-bottom: 0;
}

.ops-note {
  margin: 0;
  font-size: 12px;
  line-height: 1.55;
  color: var(--el-text-color-secondary);
}

.reason-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.reason-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.diff-scroll {
  max-width: 100%;
  overflow-x: auto;
  border-radius: 10px;
}

.diff-scroll:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

.diff-scroll .ops-diff {
  min-width: 460px;
}

.ops-history {
  display: flex;
  min-height: 110px;
  flex-direction: column;
  gap: 12px;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}

.ops-diff {
  width: 100%;
  margin: 4px 0;
  font-size: 13px;
  border-collapse: collapse;
  table-layout: fixed;
}

.ops-diff caption {
  margin-bottom: 8px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  text-align: left;
}

.ops-diff th,
.ops-diff td {
  padding: 9px 12px;
  text-align: left;
  white-space: pre-wrap;
  vertical-align: top;
  border: 1px solid var(--el-border-color);
}

.ops-diff th {
  font-weight: 600;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-surface-muted);
}

.ops-diff th:first-child {
  width: 88px;
}

.restore-form :deep(.el-form-item) {
  margin-bottom: 0;
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.history-item {
  display: flex;
  padding: 14px 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-direction: column;
  gap: 8px;
}

.history-item-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
}

.history-item-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.history-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.history-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.history-body {
  margin: 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
}

.history-reason {
  padding: 8px 12px;
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 8px;
}

.history-operator {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
