<script setup lang="ts">
import * as MemberApi from '@/api/caiyi/member'
import { useAppStore } from '@/store/modules/app'
import { beijingTime as time } from '../beijingTime'
import { usePageResults } from '../usePageResults'

const appStore = useAppStore()
const message = useMessage()
const busy = shallowRef(false)
const query = reactive({ pageNo: 1, pageSize: 10 })
const { rows, total, loading, load, readError } = usePageResults(
  () => ({ ...query }), MemberApi.getPackagePage
)
const receipt = shallowRef('')
const previewError = shallowRef('')
const previewLoading = shallowRef(false)
const previewTarget = shallowRef<{ id: number; version?: number; revision?: number }>()
const reasonRequired = shallowRef(false)
let packageRequest = 0
const closeWhenIdle = (done: () => void) => {
  if (!busy.value) done()
}
const editVisible = ref(false),
  detail = ref<any>(),
  preview = ref<any>(),
  previewVisible = ref(false),
  stateReason = ref('')
const form = reactive({
  id: null as number | null,
  version: null as number | null,
  code: '',
  name: '',
  price: '',
  durationDays: 30,
  quotaTotal: 0,
  featuresText: '',
  sort: 0,
  reason: ''
})
const edit = async (row?: MemberApi.PackageRow) => {
  if (busy.value) return
  const request = ++packageRequest
  if (row) {
    const data = await MemberApi.getPackageDetail(row.id)
    if (request !== packageRequest || data.package.id !== row.id) return
    const draft = data.draft
    Object.assign(form, {
      id: row.id,
      version: draft.version,
      code: draft.code,
      name: draft.name,
      price: draft.price,
      durationDays: draft.durationDays,
      quotaTotal: draft.quotaTotal,
      featuresText: draft.features.join('\n'),
      sort: draft.sort,
      reason: ''
    })
  } else
    Object.assign(form, {
      id: null,
      version: null,
      code: '',
      name: '',
      price: '',
      durationDays: 30,
      quotaTotal: 0,
      featuresText: '',
      sort: 0,
      reason: ''
    })
  editVisible.value = true
}
const save = async () => {
  if (busy.value) return
  if (!form.code.trim() || !form.name.trim() || !form.price.trim() || !form.reason.trim()) {
    message.error('请填写编码、名称、价格和变更说明')
    return
  }
  busy.value = true
  try {
    const { featuresText, ...fields } = form
    const data = await MemberApi.savePackage({
      ...fields,
      features: JSON.stringify(
        featuresText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean)
      )
    })
    editVisible.value = false
    await refreshWrittenPackage(data.package, data.draft.version, '草稿已保存，在售目录保持原版本')
  } finally {
    busy.value = false
  }
}
const readPreview = async () => {
  if (!previewTarget.value) return
  const { id, version, revision } = previewTarget.value
  const request = ++packageRequest
  previewLoading.value = true
  previewVisible.value = true
  previewError.value = ''
  stateReason.value = ''
  reasonRequired.value = false
  preview.value = undefined
  detail.value = undefined
  try {
    const data = await MemberApi.getPackageDetail(id)
    if (request !== packageRequest) return
    if (data.package.id !== id || (revision != null && !(data.package.revision >= revision))) {
      throw new Error('套餐信息与已保存的修订不一致')
    }
    const selected = version ?? data.draft.version
    const result = await MemberApi.previewPackage(id, selected)
    if (request !== packageRequest) return
    if (result.content.id !== id || result.content.version !== selected) {
      throw new Error('套餐预览与请求的版本不一致')
    }
    detail.value = data
    preview.value = result
  } catch {
    if (request === packageRequest) {
      previewError.value = `套餐 ${id}${version ? ' 第 ' + version + ' 版' : ''}预览读取失败。`
    }
  } finally {
    if (request === packageRequest) previewLoading.value = false
  }
}
const openPreview = (id: number, version?: number) => {
  if (busy.value) return
  receipt.value = ''
  previewTarget.value = { id, version }
  return readPreview()
}
const selectVersion = (version: number) => openPreview(detail.value.package.id, version)
const refreshWrittenPackage = async (
  written: { id: number; revision: number },
  version: number,
  result: string
) => {
  const { id, revision } = written
  receipt.value = `套餐 ${id} 第 ${version} 版 · 修订 ${revision} · ${result}。`
  message.success(receipt.value)
  previewTarget.value = { id, version, revision }
  await Promise.all([load(), readPreview()])
}
const retryReads = async () => {
  await Promise.all([readError.value && load(), previewError.value && readPreview()])
}
const change = async (action: 'PUBLISH' | 'DISABLE' | 'ARCHIVE') => {
  if (busy.value || !detail.value || !preview.value || readError.value || previewError.value) return
  reasonRequired.value = true
  const reason = stateReason.value.trim()
  if (!reason) return
  const { id, publishedVersion } = detail.value.package
  const version = action === 'PUBLISH'
    ? preview.value.content.version
    : (publishedVersion ?? detail.value.draft.version)
  busy.value = true
  try {
    if (action === 'ARCHIVE') {
      const confirmed = await message.delConfirm('确认归档该套餐？归档后不能重新发布，历史订单与权益保留。')
        .then(() => true, () => false)
      if (!confirmed) return
    }
    const data = await MemberApi.changePackage({ id, version, action, reason })
    const result = {
      PUBLISH: '指定版本已发布',
      DISABLE: '套餐已停止销售，历史订单与权益保留',
      ARCHIVE: '套餐已归档，历史记录保留'
    }
    await refreshWrittenPackage(data.package, version, result[action])
  } finally {
    busy.value = false
  }
}
const operation: Record<string, string> = {
  OBSERVE: '现有配置接续观察',
  SAVE_DRAFT: '保存草稿',
  PUBLISH: '发布',
  DISABLE: '停用',
  ARCHIVE: '归档'
}
onMounted(load)
</script>
<template>
  <section class="package-panel" aria-label="套餐配置">
    <div class="action-toolbar">
      <div class="action-group">
        <el-button v-hasPermi="['caiyi:member:update']" type="primary" @click="edit()">
          新增套餐草稿
        </el-button>
        <el-button @click="load">刷新套餐</el-button>
      </div>
      <span class="toolbar-meta">共 {{ total }} 个套餐</span>
    </div>

    <el-alert v-if="receipt && !previewVisible" class="mb-12px" type="success" show-icon :closable="false" :title="receipt" />
    <el-alert v-if="readError" class="mb-12px" type="error" show-icon :closable="false" :title="readError">
      <el-button link type="primary" @click="load">重新读取套餐列表</el-button>
    </el-alert>

    <el-table v-else v-loading="loading" :data="rows" border stripe class="package-table">
      <el-table-column prop="code" label="编码" width="120" />
      <el-table-column prop="name" label="正式名称 / 未发布初稿" min-width="190" />
      <el-table-column prop="price" label="价格（元）" width="110" align="right" />
      <el-table-column prop="durationDays" label="天数" width="76" align="right" />
      <el-table-column prop="quotaTotal" label="次数" width="80" align="right" />
      <el-table-column label="发布状态" min-width="180">
        <template #default="{ row }">
          <div class="publish-cell">
            <el-tag
              size="small"
              :type="row.archived ? 'info' : row.status === 'ON_SALE' ? 'success' : 'warning'"
            >
              {{
                row.archived
                  ? '已归档'
                  : row.status === 'ON_SALE'
                    ? `在售 · 第${row.publishedVersion}版`
                    : '未在售'
              }}
            </el-tag>
            <small class="draft-note">最新草稿：第{{ row.version }}版</small>
          </div>
        </template>
      </el-table-column>
      <!-- @vue-generic {MemberApi.PackageRow} -->
      <el-table-column label="操作" width="210" :fixed="appStore.getMobile ? false : 'right'">
        <template #default="{ row }">
          <el-button
            v-hasPermi="['caiyi:member:update']"
            link
            type="primary"
            :disabled="row.archived"
            @click="edit(row)"
          >
            编辑草稿
          </el-button>
          <el-button link type="primary" @click="openPreview(row.id)">预览与发布</el-button>
        </template>
      </el-table-column>
    </el-table>

    <div v-if="total" class="pager-row">
      <Pagination
        :total="total"
        v-model:page="query.pageNo"
        v-model:limit="query.pageSize"
        @pagination="load"
      />
    </div>
  </section>

  <Dialog v-model="editVisible" :title="form.id ? '编辑套餐草稿' : '新增套餐草稿'" width="620" :before-close="closeWhenIdle">
    <el-form label-width="110px" class="package-form" :disabled="busy">
      <el-form-item label="套餐编码"><el-input v-model="form.code" /></el-form-item>
      <el-form-item label="套餐名称"><el-input v-model="form.name" /></el-form-item>
      <el-form-item label="价格（元）">
        <el-input v-model="form.price" placeholder="填写已确定的价格" />
      </el-form-item>
      <el-form-item label="有效天数">
        <el-input-number v-model="form.durationDays" :min="1" :precision="0" />
      </el-form-item>
      <el-form-item label="共用次数">
        <div class="form-field-stack">
          <el-input-number v-model="form.quotaTotal" :min="0" :precision="0" />
          <span class="field-hint">0为0次，历史读取不扣次</span>
        </div>
      </el-form-item>
      <el-form-item label="权益说明">
        <el-input
          v-model="form.featuresText"
          type="textarea"
          :rows="4"
          placeholder="每行一项，描述已确定的软件权益"
        />
      </el-form-item>
      <el-form-item label="排序">
        <el-input-number v-model="form.sort" :precision="0" />
      </el-form-item>
      <el-form-item label="变更说明">
        <el-input v-model="form.reason" type="textarea" maxlength="1000" show-word-limit />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button :disabled="busy" @click="editVisible = false">取消</el-button>
      <el-button type="primary" :loading="busy" @click="save">保存草稿并预览</el-button>
    </template>
  </Dialog>

  <Dialog v-model="previewVisible" title="套餐预览与发布" width="960" :before-close="closeWhenIdle">
    <el-alert v-if="receipt" class="mb-12px" type="success" show-icon :closable="false" :title="receipt" />
    <p v-if="previewLoading || loading" class="status-note" role="status">正在读取套餐…</p>
    <el-alert
      v-else-if="previewError || readError"
      type="error"
      show-icon
      :closable="false"
      :title="[previewError, readError && '套餐列表刷新失败。', receipt && '无需再次提交。'].filter(Boolean).join('')"
    >
      <el-button link type="primary" @click="retryReads">重新读取</el-button>
    </el-alert>
    <section v-else-if="preview && detail" class="package-detail">
      <div class="preview-toolbar">
        <el-form label-position="top" class="version-form">
          <el-form-item label="预览版本">
            <el-select
              :model-value="preview.content.version"
              :disabled="busy"
              aria-label="预览版本"
              style="width: 300px; max-width: 100%"
              @change="selectVersion"
            >
              <el-option
                v-for="v in detail.versions"
                :key="v.version"
                :value="v.version"
                :label="`第${v.version}版 · ${v.snapshot.name}`"
              />
            </el-select>
          </el-form-item>
        </el-form>
        <el-alert
          class="version-alert"
          :closable="false"
          show-icon
          :type="preview.visible ? 'success' : 'info'"
          :title="preview.visible ? '此版本当前在售' : '此版本当前未在售；预览不会改变公开目录'"
        />
      </div>

      <div class="preview-card">
        <div class="preview-card-head">
          <h3 class="preview-title">{{ preview.content.name }} · 第{{ preview.content.version }}版</h3>
          <span class="preview-metrics">
            {{ preview.content.price }}元 · {{ preview.content.durationDays }}天 · {{ preview.content.quotaTotal }}次
          </span>
        </div>
        <ul v-if="preview.content.features?.length" class="feature-list">
          <li v-for="(feature, index) in preview.content.features" :key="index">{{ feature }}</li>
        </ul>
      </div>

      <div v-if="!detail.package.archived" class="state-box">
        <label class="field-label" for="package-state-reason">发布、停用或归档原因（必填，最多 1000 字）</label>
        <el-input
          v-model="stateReason"
          id="package-state-reason"
          type="textarea"
          maxlength="1000"
          show-word-limit
          :disabled="busy"
          :aria-invalid="reasonRequired && !stateReason.trim()"
          aria-describedby="package-state-error"
        />
        <div id="package-state-error" aria-live="polite" class="reason-error">
          {{ reasonRequired && !stateReason.trim() ? '请填写本次操作的原因。' : '' }}
        </div>
        <div class="state-actions">
          <el-button
            v-hasPermi="['caiyi:member:update']"
            type="primary"
            :loading="busy"
            @click="change('PUBLISH')"
          >
            发布此版本
          </el-button>
          <el-button
            v-hasPermi="['caiyi:member:update']"
            :loading="busy"
            :disabled="detail.package.status !== 'ON_SALE'"
            @click="change('DISABLE')"
          >
            停止销售
          </el-button>
          <el-button
            v-hasPermi="['caiyi:member:update']"
            type="danger"
            :loading="busy"
            @click="change('ARCHIVE')"
          >
            归档套餐
          </el-button>
        </div>
      </div>

      <div class="sub-block">
        <h4 class="sub-title">配置内容版本</h4>
        <el-table :data="detail.versions" size="small" border stripe>
          <el-table-column prop="version" label="版本" width="75" />
          <el-table-column label="内容" min-width="220">
            <template #default="{ row }">
              {{ row.snapshot.name }} · {{ row.snapshot.price }}元 ·
              {{ row.snapshot.durationDays }}天 · {{ row.snapshot.quotaTotal }}次
            </template>
          </el-table-column>
          <el-table-column prop="reason" label="变更说明" min-width="160" />
          <el-table-column label="记录时间（北京时间）" width="180">
            <template #default="{ row }">{{ time(row.createdAt) }}</template>
          </el-table-column>
        </el-table>
      </div>

      <div class="sub-block">
        <h4 class="sub-title">管理操作记录（北京时间）</h4>
        <el-table :data="detail.history" size="small" border stripe>
          <el-table-column label="动作" width="150">
            <template #default="{ row }">
              {{ operation[row.operation] ?? row.operation }} · 修订{{ row.revision }}
            </template>
          </el-table-column>
          <el-table-column label="前后状态" min-width="240">
            <template #default="{ row }">
              {{
                row.beforeSnapshot
                  ? `${row.beforeSnapshot.status}/草稿${row.beforeSnapshot.version}/正式${row.beforeSnapshot.published_version ?? '无'}`
                  : '无'
              }}
              → {{ row.snapshot.status }}/草稿{{ row.snapshot.version }}/正式{{
                row.snapshot.published_version ?? '无'
              }}
            </template>
          </el-table-column>
          <el-table-column prop="reason" label="原因" min-width="150" />
          <el-table-column label="操作者 / 时间" width="200">
            <template #default="{ row }">{{ row.actorId ?? '未记录' }} / {{ time(row.createdAt) }}</template>
          </el-table-column>
        </el-table>
      </div>
    </section>
  </Dialog>
</template>

<style scoped>
.package-panel {
  font-variant-numeric: tabular-nums;
}

.action-toolbar {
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

.action-group {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.action-group .el-button {
  margin-left: 0;
}

.toolbar-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.publish-cell {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 4px;
}

.draft-note {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.pager-row {
  display: flex;
  margin-top: 12px;
  justify-content: flex-end;
}

.status-note {
  padding: 12px 14px;
  margin: 0 0 12px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.package-detail {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 14px;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}

.preview-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: flex-end;
  gap: 10px 14px;
}

.version-form :deep(.el-form-item) {
  margin-bottom: 0;
}

.version-alert {
  flex: 1 1 280px;
}

.preview-card {
  padding: 16px 18px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.preview-card-head {
  display: flex;
  margin-bottom: 8px;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 6px 12px;
}

.preview-title {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.preview-metrics {
  font-size: 13px;
  font-weight: 700;
  color: var(--caiyi-accent);
  font-variant-numeric: tabular-nums;
}

.feature-list {
  padding-left: 18px;
  margin: 0;
  font-size: 13px;
  line-height: 1.65;
  color: var(--el-text-color-regular);
}

.state-box {
  display: flex;
  padding: 14px 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-direction: column;
  gap: 8px;
}

.field-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.reason-error {
  min-height: 18px;
  font-size: 12px;
  color: var(--el-color-danger);
}

.state-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.state-actions .el-button {
  margin-left: 0;
}

.sub-block {
  padding: 14px 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
}

.sub-title {
  margin: 0 0 10px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.form-field-stack {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.field-hint {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.package-form :deep(.el-input-number) {
  max-width: 100%;
}
</style>
