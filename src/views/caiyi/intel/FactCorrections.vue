<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'

const props = defineProps<{
  fixtureId: string
  revision: number
  documentId: string
  canEdit: boolean
  evidence: { sourceSpan: string; label: string; value: unknown }[]
}>()
const span = shallowRef<string>()
const history = shallowRef<IntelApi.FactRevision[]>([])
const reports = shallowRef<IntelApi.FactReport[]>([])
const total = shallowRef(0)
const page = shallowRef(1)
const value = shallowRef('')
const reason = shallowRef('')
const loading = shallowRef(false)
const ready = shallowRef(false)
const message = useMessage()
const facts = computed(() => props.evidence.filter(
  (fact) => props.evidence.filter((item) => item.sourceSpan === fact.sourceSpan).length === 1
))
const selected = computed(() => facts.value.find((item) => item.sourceSpan === span.value))
const locator = computed<IntelApi.FactLocator | undefined>(() => selected.value && ({
  fixtureId: props.fixtureId, revision: props.revision, documentId: props.documentId, sourceSpan: selected.value.sourceSpan
}))
const show = (input: unknown) => JSON.stringify(input, null, 2) ?? ''

async function load(reset = false) {
  const key = locator.value
  if (!key) return
  if (reset) {
    page.value = 1
    reason.value = ''
  }
  if (reset) ready.value = false
  loading.value = true
  try {
    const [versions, affected] = await Promise.all([
      reset ? IntelApi.factHistory(key) : Promise.resolve(undefined),
      IntelApi.factReports({ ...key, pageNo: page.value })
    ])
    reports.value = affected.list
    total.value = affected.total
    if (versions) {
      history.value = versions
      value.value = show(versions.length ? versions[0].corrected_value : selected.value?.value)
      ready.value = true
    }
  } finally {
    loading.value = false
  }
}

async function save() {
  const key = locator.value
  if (!key || !props.canEdit || loading.value || !ready.value) return
  let correctedValue: unknown
  try {
    correctedValue = JSON.parse(value.value)
  } catch {
    message.error('更正值须为有效 JSON')
    return
  }
  loading.value = true
  try {
    await IntelApi.correctFact({ ...key, expectedVersion: history.value[0]?.version ?? 0,
      correctedValue, reason: reason.value.trim() })
    message.success('事实更正已保存')
    await load(true)
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section v-if="facts.length" class="mb-4">
    <h3>固定事实更正</h3>
    <el-select v-model="span" :disabled="loading" placeholder="选择证据片段" @change="load(true)">
      <el-option v-for="fact in facts" :key="fact.sourceSpan" :value="fact.sourceSpan"
        :label="fact.label + ' · ' + fact.sourceSpan" />
    </el-select>
    <el-button v-if="selected" :disabled="loading" @click="load(true)">重新读取</el-button>
    <div v-if="selected && ready" v-loading="loading">
      <p>原件值</p>
      <pre class="whitespace-pre-wrap">{{ show(selected.value) }}</pre>
      <el-table v-if="history.length" :data="history" row-key="id">
        <el-table-column prop="version" label="版本" width="70" />
        <el-table-column label="更正前"><template #default="{ row }">{{ show(row.previous_value) }}</template></el-table-column>
        <el-table-column label="更正后"><template #default="{ row }">{{ show(row.corrected_value) }}</template></el-table-column>
        <el-table-column prop="reason" label="理由" />
      </el-table>
      <template v-if="canEdit">
        <el-input v-model="value" type="textarea" aria-label="更正值（JSON）" placeholder="更正值（JSON）" />
        <el-input v-model="reason" maxlength="128" aria-label="更正理由" placeholder="更正理由" />
        <el-button type="primary" :disabled="loading || !reason.trim()" @click="save">保存更正</el-button>
      </template>
      <h4>受影响报告（{{ total }}）</h4>
      <el-table v-if="total" :data="reports">
        <el-table-column prop="reportId" label="报告 ID" />
        <el-table-column prop="version" label="固定版本" />
        <el-table-column label="当前版本"><template #default="{ row }">{{ row.current ? '是' : '否' }}</template></el-table-column>
      </el-table>
      <el-pagination v-if="total > 20" v-model:current-page="page" :page-size="20" :total="total"
        :disabled="loading" layout="prev, pager, next" @current-change="load()" />
    </div>
  </section>
</template>
