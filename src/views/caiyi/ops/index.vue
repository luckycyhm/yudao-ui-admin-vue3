<script setup lang="ts">
import * as OpsApi from '@/api/caiyi/ops'
import CalculationRecords from './CalculationRecords.vue'
import ChannelConversion from './ChannelConversion.vue'
import OpsClientPreview from './OpsClientPreview.vue'

defineOptions({ name: 'CaiyiOps' })

const TYPE_OPTIONS = [
  { label: '公告', value: 'ANNOUNCEMENT' },
  { label: '活动', value: 'ACTIVITY' },
  { label: '工具入口', value: 'TOOL_ENTRY' },
  { label: '推广', value: 'PROMOTION' },
  { label: '帮助', value: 'HELP' },
  { label: '联系方式', value: 'SUPPORT' }
]
const typeLabel = (v: string) => TYPE_OPTIONS.find((x) => x.value === v)?.label || v
const statusLabel = (v: string) =>
  (
    ({ DRAFT: '草稿', PUBLISHED: '已发布', DISABLED: '已停用', DELETED: '已归档' }) as Record<
      string,
      string
    >
  )[v] || v

const targets = ref<OpsApi.OpsTarget[]>([])
const availableTargets = computed(() =>
  targets.value.filter((t) => formData.type !== 'TOOL_ENTRY' || t.tool)
)
const beijingInput = (value: string) =>
  value
    ? new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'Asia/Shanghai',
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false
      })
        .format(new Date(value))
        .replace(' ', 'T')
    : ''
const message = useMessage()
const saving = shallowRef(false)
const loading = ref(false)
const list = ref<OpsApi.OpsVO[]>([])
const total = ref(0)
const queryParams = reactive({ pageNo: 1, pageSize: 10, type: '', status: '' })

const getList = async () => {
  loading.value = true
  try {
    const data = await OpsApi.getOpsPage(queryParams)
    list.value = data.list
    total.value = data.total
  } finally {
    loading.value = false
  }
}
const handleQuery = () => {
  queryParams.pageNo = 1
  getList()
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
const openForm = (row?: OpsApi.OpsVO) => {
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
  previewData.value = await OpsApi.previewOps(row.id)
  previewVisible.value = true
}

const operationVisible = shallowRef(false),
  operation = shallowRef<'publish' | 'disable' | 'archive'>('publish'),
  operationReason = shallowRef('')
const operationRow = shallowRef<OpsApi.OpsVO>()
const operationTitle = computed(
  () => ({ publish: '发布内容', disable: '停用内容', archive: '归档内容' })[operation.value]
)
const openOperation = async (row: OpsApi.OpsVO, action: 'publish' | 'disable' | 'archive') => {
  if (action === 'publish') previewData.value = await OpsApi.previewOps(row.id, row.draftVersion)
  operationRow.value = row
  operation.value = action
  operationReason.value = ''
  operationVisible.value = true
}
const submitOperation = async () => {
  if (!operationRow.value || !operationReason.value.trim()) {
    message.error('请填写操作原因')
    return
  }
  saving.value = true
  try {
    if (operation.value === 'publish')
      await OpsApi.publishOps(
        operationRow.value.id,
        operationReason.value,
        previewData.value.version
      )
    else if (operation.value === 'disable')
      await OpsApi.disableOps(operationRow.value.id, operationReason.value, operationRow.value.version)
    else await OpsApi.deleteOps(operationRow.value.id, operationReason.value, operationRow.value.version)
    operationVisible.value = false
    message.success('操作已保存，历史版本可读')
    await getList()
  } finally {
    saving.value = false
  }
}
const historyVisible = shallowRef(false),
  history = shallowRef<OpsApi.OpsRevision[]>([]),
  historyId = shallowRef<number>()
const openHistory = async (row: OpsApi.OpsVO) => {
  historyId.value = row.id
  history.value = await OpsApi.opsHistory(row.id)
  historyVisible.value = true
}
const previewVersion = async (version: number) => {
  if (historyId.value) {
    previewData.value = await OpsApi.previewOps(historyId.value, version)
    previewVisible.value = true
  }
}

onMounted(() => {
  getList()
  OpsApi.opsTargets().then((value) => {
    targets.value = value
  })
})
</script>

<template>
  <ContentWrap>
    <el-form :inline="true" :model="queryParams" class="-mb-15px">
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
        <el-button @click="handleQuery"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
        <el-button type="primary" v-hasPermi="['caiyi:ops:update']" @click="openForm()"
          >新增内容</el-button
        >
      </el-form-item>
    </el-form>

    <el-table v-loading="loading" :data="list" :stripe="true">
      <el-table-column label="类型" width="120">
        <template #default="{ row }">{{ typeLabel(row.type) }}</template>
      </el-table-column>
      <el-table-column label="标题" prop="title" min-width="220" />
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag
            :type="
              row.status === 'PUBLISHED' ? 'success' : row.status === 'DRAFT' ? 'info' : 'danger'
            "
          >
            {{ statusLabel(row.status) }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="内容版本" width="160"
        ><template #default="{ row }"
          >当前草稿第 {{ row.draftVersion }} 版<br />{{
            row.publicEnabled
              ? '公开第 ' + row.publishedVersion + ' 版（按有效期展示）'
              : '未对外展示'
          }}</template
        ></el-table-column
      >
      <el-table-column label="排序" prop="sort" width="80" />
      <el-table-column label="生效时间" min-width="220">
        <template #default="{ row }">
          {{ row.startAt ? row.startAt.slice(0, 16).replace('T', ' ') : '不限' }} ~
          {{ row.endAt ? row.endAt.slice(0, 16).replace('T', ' ') : '不限' }}
        </template>
      </el-table-column>
      <el-table-column label="发布时间" width="170">
        <template #default="{ row }">{{
          row.publishedAt ? row.publishedAt.slice(0, 16).replace('T', ' ') : '-'
        }}</template>
      </el-table-column>
      <el-table-column label="操作" width="330" fixed="right">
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
            :disabled="
              row.status === 'DELETED' || (row.status === 'PUBLISHED' && row.publicEnabled)
            "
            @click="openOperation(row, 'publish')"
            >发布</el-button
          >
          <el-button
            link
            type="warning"
            v-hasPermi="['caiyi:ops:update']"
            :disabled="row.status === 'DELETED' || row.status === 'DISABLED'"
            @click="openOperation(row, 'disable')"
            >停用</el-button
          >
          <el-button
            link
            type="danger"
            v-hasPermi="['caiyi:ops:update']"
            :disabled="row.publicEnabled || row.status === 'DELETED'"
            @click="openOperation(row, 'archive')"
            >归档</el-button
          >
          <el-button link @click="openHistory(row)">历史</el-button>
        </template>
      </el-table-column>
    </el-table>
    <Pagination
      :total="total"
      v-model:page="queryParams.pageNo"
      v-model:limit="queryParams.pageSize"
      @pagination="getList"
    />
  </ContentWrap>
  <ChannelConversion />
  <CalculationRecords />

  <Dialog v-model="formVisible" :title="formData.id ? '编辑内容' : '新增内容'" width="600">
    <el-form :model="formData" label-width="100px">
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
      <el-form-item label="排序"><el-input-number v-model="formData.sort" :min="0" /></el-form-item>
      <el-form-item label="开始时间"
        ><span>北京时间</span>
        <el-date-picker
          v-model="formData.startAt"
          type="datetime"
          value-format="YYYY-MM-DDTHH:mm:ss"
          placeholder="不填表示立即"
        />
      </el-form-item>
      <el-form-item label="结束时间"
        ><span>北京时间</span>
        <el-date-picker
          v-model="formData.endAt"
          type="datetime"
          value-format="YYYY-MM-DDTHH:mm:ss"
          placeholder="不填表示长期"
        />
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

  <Dialog v-model="previewVisible" title="前台预览" width="600">
    <el-alert
      type="info"
      :closable="false"
      class="mb-10px"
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
    <div style="max-width: 375px">
      <OpsClientPreview :item="previewData" />
    </div>
    <template #footer><el-button @click="previewVisible = false">关闭</el-button></template>
  </Dialog>
  <Dialog v-model="operationVisible" :title="operationTitle" width="600">
    <p>
      {{ operationRow?.title }} · 当前草稿第 {{ operationRow?.draftVersion }} 版
      <template v-if="operationRow?.publicEnabled">
        · 当前公开第 {{ operationRow.publishedVersion }} 版
      </template>
    </p>
    <section
      v-if="operation === 'publish'"
      style="white-space: pre-wrap; border: 1px solid #ddd; padding: 12px"
    >
      <OpsClientPreview :item="previewData" />
      <p
        >{{ previewData.withinTime ? '当前在有效期内' : '当前不在有效期内，按配置时间展示' }} ·
        将发布预览第{{ previewData.version }}版</p
      >
    </section>
    <p>{{
      operation === 'publish'
        ? '发布后公开读取切换到本次版本。'
        : operation === 'disable'
          ? '停用后公开入口停止展示；旧内容和操作记录仍保留。'
          : '归档后只保留历史读取，不删除旧版本。'
    }}</p>
    <el-input
      v-model="operationReason"
      type="textarea"
      :rows="3"
      maxlength="1000"
      show-word-limit
      placeholder="填写操作原因"
    />
    <template #footer
      ><el-button @click="operationVisible = false">取消</el-button
      ><el-button type="primary" :loading="saving" @click="submitOperation"
        >确定</el-button
      ></template
    >
  </Dialog>
  <Dialog v-model="historyVisible" title="内容版本与操作记录" width="720">
    <section v-for="item in history" :key="item.version" class="mb-15px">
      <p
        >第 {{ item.version }} 版 · {{ statusLabel(item.snapshot.status) }} ·
        {{ item.createdAt }}</p
      >
      <strong>{{ item.snapshot.title }}</strong
      ><p style="white-space: pre-wrap">{{ item.snapshot.body }}</p> <p>{{ item.reason }}</p
      ><small>操作者 {{ item.operator || '原记录未提供' }} · {{ item.ref }}</small>
      <el-button link @click="previewVersion(item.version)">预览此版</el-button>
    </section>
    <template #footer><el-button @click="historyVisible = false">关闭</el-button></template>
  </Dialog>
</template>
