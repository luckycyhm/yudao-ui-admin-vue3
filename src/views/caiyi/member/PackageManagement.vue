<script setup lang="ts">
import * as MemberApi from '@/api/caiyi/member'
const message = useMessage()
const rows = ref<any[]>([]),
  total = ref(0),
  loading = ref(false),
  busy = ref(false)
const query = reactive({ pageNo: 1, pageSize: 10 })
const load = async () => {
  loading.value = true
  try {
    const data = await MemberApi.getPackagePage(query)
    rows.value = data.list
    total.value = data.total
  } finally {
    loading.value = false
  }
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
const edit = async (row?: any) => {
  if (row) {
    const data = await MemberApi.getPackageDetail(row.id)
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
    await load()
    await openPreview(data.package.id, data.draft.version)
    message.success('草稿已保存，在售目录保持原版本')
  } finally {
    busy.value = false
  }
}
const openPreview = async (id: number, version?: number) => {
  detail.value = await MemberApi.getPackageDetail(id)
  preview.value = await MemberApi.previewPackage(id, version ?? detail.value.draft.version)
  stateReason.value = ''
  previewVisible.value = true
}
const selectVersion = async (version: number) => {
  preview.value = await MemberApi.previewPackage(detail.value.package.id, version)
  stateReason.value = ''
}
const change = async (action: 'PUBLISH' | 'DISABLE' | 'ARCHIVE') => {
  if (!stateReason.value.trim()) {
    message.error('请填写发布或停用的原因')
    return
  }
  if (action === 'ARCHIVE')
    await message.delConfirm('确认归档该套餐？归档后不能重新发布，历史订单与权益保留。')
  busy.value = true
  try {
    const id = detail.value.package.id
    const version =
      action === 'PUBLISH'
        ? preview.value.content.version
        : (detail.value.package.publishedVersion ?? detail.value.draft.version)
    await MemberApi.changePackage({
      id,
      version,
      action,
      reason: stateReason.value
    })
    await load()
    detail.value = await MemberApi.getPackageDetail(id)
    preview.value = await MemberApi.previewPackage(id, preview.value.content.version)
    message.success(
      action === 'PUBLISH'
        ? '指定版本已发布'
        : action === 'DISABLE'
          ? '套餐已停止销售，历史订单与权益保留'
          : '套餐已归档，历史记录保留'
    )
    stateReason.value = ''
  } finally {
    busy.value = false
  }
}
const time = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '未记录'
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
  <el-button v-hasPermi="['caiyi:member:update']" type="primary" @click="edit()"
    >新增套餐草稿</el-button
  >
  <el-button @click="load">刷新套餐</el-button>
  <el-table v-loading="loading" :data="rows" stripe class="mt-12px">
    <el-table-column prop="code" label="编码" width="110" /><el-table-column
      prop="name"
      label="正式名称 / 未发布初稿"
      min-width="180"
    />
    <el-table-column prop="price" label="价格（元）" width="105" /><el-table-column
      prop="durationDays"
      label="天数"
      width="70"
    /><el-table-column prop="quotaTotal" label="次数" width="75" />
    <el-table-column label="发布状态" min-width="160"
      ><template #default="{ row }"
        >{{
          row.archived
            ? '已归档'
            : row.status === 'ON_SALE'
              ? `在售 · 第${row.publishedVersion}版`
              : '未在售'
        }}<br />最新草稿：第{{ row.version }}版</template
      ></el-table-column
    >
    <el-table-column label="操作" width="210" fixed="right"
      ><template #default="{ row }"
        ><el-button
          v-hasPermi="['caiyi:member:update']"
          link
          type="primary"
          :disabled="row.archived"
          @click="edit(row)"
          >编辑草稿</el-button
        ><el-button link type="primary" @click="openPreview(row.id)"
          >预览与发布</el-button
        ></template
      ></el-table-column
    >
  </el-table>
  <Pagination
    :total="total"
    v-model:page="query.pageNo"
    v-model:limit="query.pageSize"
    @pagination="load"
  />
  <Dialog v-model="editVisible" :title="form.id ? '编辑套餐草稿' : '新增套餐草稿'" width="620">
    <el-form label-width="110px">
      <el-form-item label="套餐编码"><el-input v-model="form.code" /></el-form-item
      ><el-form-item label="套餐名称"><el-input v-model="form.name" /></el-form-item>
      <el-form-item label="价格（元）"
        ><el-input v-model="form.price" placeholder="填写已确定的价格"
      /></el-form-item>
      <el-form-item label="有效天数"
        ><el-input-number v-model="form.durationDays" :min="1" :precision="0"
      /></el-form-item>
      <el-form-item label="共用次数"
        ><el-input-number v-model="form.quotaTotal" :min="0" :precision="0" /><span
          >0为0次，历史读取不扣次</span
        ></el-form-item
      >
      <el-form-item label="权益说明"
        ><el-input
          v-model="form.featuresText"
          type="textarea"
          :rows="4"
          placeholder="每行一项，描述已确定的软件权益"
      /></el-form-item>
      <el-form-item label="排序"
        ><el-input-number v-model="form.sort" :precision="0"
      /></el-form-item>
      <el-form-item label="变更说明"
        ><el-input v-model="form.reason" type="textarea" maxlength="1000"
      /></el-form-item> </el-form
    ><template #footer
      ><el-button @click="editVisible = false">取消</el-button
      ><el-button type="primary" :loading="busy" @click="save">保存草稿并预览</el-button></template
    >
  </Dialog>
  <Dialog v-model="previewVisible" title="套餐预览与发布" width="960">
    <template v-if="preview && detail">
      <el-form inline
        ><el-form-item label="预览版本"
          ><el-select
            :model-value="preview.content.version"
            aria-label="预览版本"
            style="width: 300px; max-width: 100%"
            @change="selectVersion"
            ><el-option
              v-for="v in detail.versions"
              :key="v.version"
              :value="v.version"
              :label="`第${v.version}版 · ${v.snapshot.name}`" /></el-select></el-form-item
      ></el-form>
      <el-alert
        :closable="false"
        :type="preview.visible ? 'success' : 'info'"
        :title="preview.visible ? '此版本当前在售' : '此版本当前未在售；预览不会改变公开目录'"
      />
      <div class="p-16px border-solid border-1 border-#ddd mt-12px">
        <h3>{{ preview.content.name }} · 第{{ preview.content.version }}版</h3
        ><p
          >{{ preview.content.price }}元 · {{ preview.content.durationDays }}天 ·
          {{ preview.content.quotaTotal }}次</p
        >
        <p v-for="(feature, index) in preview.content.features" :key="index">{{ feature }}</p>
      </div>
      <template v-if="!detail.package.archived">
        <el-input
          v-model="stateReason"
          type="textarea"
          maxlength="1000"
          placeholder="填写本次发布或停用的原因"
          class="my-12px"
        />
        <el-button
          v-hasPermi="['caiyi:member:update']"
          type="primary"
          :loading="busy"
          @click="change('PUBLISH')"
          >发布此版本</el-button
        >
        <el-button
          v-hasPermi="['caiyi:member:update']"
          :loading="busy"
          :disabled="detail.package.status !== 'ON_SALE'"
          @click="change('DISABLE')"
          >停止销售</el-button
        >
        <el-button
          v-hasPermi="['caiyi:member:update']"
          type="danger"
          :loading="busy"
          @click="change('ARCHIVE')"
          >归档套餐</el-button
        >
      </template>
      <h4>配置内容版本</h4
      ><el-table :data="detail.versions" size="small"
        ><el-table-column prop="version" label="版本" width="75" /><el-table-column label="内容"
          ><template #default="{ row }"
            >{{ row.snapshot.name }} · {{ row.snapshot.price }}元 ·
            {{ row.snapshot.durationDays }}天 · {{ row.snapshot.quotaTotal }}次</template
          ></el-table-column
        ><el-table-column prop="reason" label="变更说明" /><el-table-column
          label="记录时间"
          width="180"
          ><template #default="{ row }">{{ time(row.createdAt) }}</template></el-table-column
        ></el-table
      >
      <h4>管理操作记录（北京时间）</h4
      ><el-table :data="detail.history" size="small"
        ><el-table-column label="动作" width="150"
          ><template #default="{ row }"
            >{{ operation[row.operation] ?? row.operation }} · 修订{{ row.revision }}</template
          ></el-table-column
        ><el-table-column label="前后状态"
          ><template #default="{ row }"
            >{{
              row.beforeSnapshot
                ? `${row.beforeSnapshot.status}/草稿${row.beforeSnapshot.version}/正式${row.beforeSnapshot.published_version ?? '无'}`
                : '无'
            }}
            → {{ row.snapshot.status }}/草稿{{ row.snapshot.version }}/正式{{
              row.snapshot.published_version ?? '无'
            }}</template
          ></el-table-column
        ><el-table-column prop="reason" label="原因" /><el-table-column
          label="操作者 / 时间"
          width="200"
          ><template #default="{ row }"
            >{{ row.actorId ?? '未记录' }} / {{ time(row.createdAt) }}</template
          ></el-table-column
        ></el-table
      >
    </template>
  </Dialog>
</template>
