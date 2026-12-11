<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
const message = useMessage()
const rows = shallowRef<IntelApi.ManagedReport[]>([]),
  detail = shallowRef<IntelApi.ManagedReportDetail>()
const pageNo = ref(1),
  pageSize = ref(20),
  total = ref(0),
  version = ref(1)
const visible = ref(false),
  loading = ref(false),
  saving = ref(false)
const paths = ref<string[]>([]),
  explanation = ref('')
const questionId = shallowRef('')
const filters = reactive({ id: '', fixtureId: '' })
const selectedQuestion = computed(() => detail.value?.questions.find(item => item.businessRequestId === questionId.value))
const shownCorrections = computed(() => selectedQuestion.value?.corrections ?? detail.value?.corrections ?? [])
const resetSelection = () => { paths.value = []; explanation.value = '' }
const sections: Record<string, string> = {
  summary: '摘要',
  facts: '事实',
  impacts: '可能影响',
  views: '观点',
  gaps: '资料缺口'
}
const claims = computed(() =>
  selectedQuestion.value
    ? [{ path: 'answer', label: '问答原文', text: selectedQuestion.value.answer }]
    : detail.value
    ? Object.entries(sections).flatMap(([section, label]) => {
        const items = detail.value!.payload[section]
        if (section === 'summary')
          return typeof items === 'string' && items.trim()
            ? [{ path: 'summary', label, text: items }]
            : []
        return Array.isArray(items)
          ? items
              .map((item, index) => ({
                path: section + '/' + index,
                label,
                text: typeof item === 'string' ? item : String(item.text || '')
              }))
              .filter((item) => item.text)
          : []
      })
    : []
)
const load = async () => {
  loading.value = true
  try {
    const data = await IntelApi.getReports({
      pageNo: pageNo.value,
      pageSize: pageSize.value,
      id: filters.id.trim() || undefined,
      fixtureId: filters.fixtureId.trim() || undefined
    })
    rows.value = data.list
    total.value = data.total
  } finally {
    loading.value = false
  }
}
const search = () => {
  pageNo.value = 1
  return load()
}
const open = async (row: IntelApi.ManagedReport) => {
  questionId.value = ''
  version.value = row.version
  detail.value = await IntelApi.getReport(row.id, row.version)
  paths.value = []
  explanation.value = ''
  visible.value = true
}
const selectVersion = async () => {
  if (!detail.value) return
  questionId.value = ''
  detail.value = await IntelApi.getReport(detail.value.id, version.value)
  paths.value = []
  explanation.value = ''
}
const save = async () => {
  if (!detail.value || !paths.value.length || !explanation.value.trim()) {
    message.error('请选择原句并填写更正说明')
    return
  }
  saving.value = true
  try {
    const saved = await IntelApi.correctReport({
      reportId: detail.value.id,
      version: detail.value.version,
      paths: paths.value,
      explanation: explanation.value,
      questionId: questionId.value || undefined
    })
    detail.value = await IntelApi.getReport(detail.value.id, detail.value.version)
    paths.value = []
    explanation.value = ''
    message.success('更正记录 ' + saved.id + ' 已保存，原稿保持不变')
  } finally {
    saving.value = false
  }
}
onMounted(load)
</script>

<template>
  <el-form inline @submit.prevent="search">
    <el-form-item label="报告 ID"><el-input v-model="filters.id" clearable placeholder="输入完整报告 ID" /></el-form-item>
    <el-form-item label="比赛 ID"><el-input v-model="filters.fixtureId" clearable placeholder="输入比赛 ID" /></el-form-item>
    <el-form-item><el-button type="primary" native-type="submit">查询报告</el-button></el-form-item>
  </el-form>
  <el-table v-loading="loading" :data="rows" stripe>
    <el-table-column label="报告" prop="id" min-width="270" />
    <el-table-column label="标题" prop="title" min-width="260" />
    <el-table-column label="会员" prop="ownerId" width="150" />
    <el-table-column label="比赛" prop="fixtureId" width="160" />
    <el-table-column label="当前版本" prop="version" width="95" />
    <el-table-column label="操作" width="130"
      ><template #default="{ row }"
        ><el-button type="primary" link :disabled="!row.version" @click="open(row)"
          >原文与更正</el-button
        ></template
      ></el-table-column
    >
  </el-table>
  <Pagination v-model:page="pageNo" v-model:limit="pageSize" :total="total" @pagination="load" />
  <Dialog v-model="visible" title="固定报告原文与更正" width="900">
    <template v-if="detail">
      <p>{{ detail.id }} · {{ detail.fixtureId }} · {{ detail.ownerId }}</p>
      <el-select v-model="version" aria-label="报告版本" @change="selectVersion"
        ><el-option
          v-for="item in detail.versions"
          :key="item"
          :label="'第 ' + item + ' 版'"
          :value="item"
      /></el-select>
      <el-select v-model="questionId" aria-label="更正对象" class="ml-10px !w-500px" @change="resetSelection">
        <el-option label="报告正文" value="" />
        <el-option v-for="item in detail.questions" :key="item.businessRequestId" :label="'追问：' + item.question" :value="item.businessRequestId" />
      </el-select>
      <p v-if="selectedQuestion">追问：{{ selectedQuestion.question }}</p>
      <p>{{ detail.payload.summary }}</p>
      <el-alert
        title="选择需要更正的原句。更正单独留存，原模型正文与引用保持不变。"
        type="info"
        :closable="false"
      />
      <el-scrollbar max-height="320px" class="mt-10px mb-15px">
        <el-checkbox-group v-model="paths"
          ><el-checkbox v-for="item in claims" :key="item.path" :value="item.path" class="claim"
            >{{ item.label }}：{{ item.text }}</el-checkbox
          ></el-checkbox-group
        >
      </el-scrollbar>
      <el-input
        v-hasPermi="['caiyi:ops:update']"
        v-model="explanation"
        type="textarea"
        :rows="4"
        maxlength="1000"
        show-word-limit
        placeholder="说明原句的问题、依据和更正后的理解"
      />
      <el-divider>已保存的更正</el-divider>
      <section v-for="item in shownCorrections" :key="item.id" class="mb-15px">
        <p>更正 {{ item.id }} · {{ item.createdAt }} · 管理员 {{ item.operatorId }}</p>
        <p v-for="claim in item.originalClaims" :key="claim.path">原句：{{ claim.text }}</p>
        <p style="white-space: pre-wrap">{{ item.explanation }}</p
        ><small>原引用：{{ item.citationIds.join('、') || '原句未单列引用' }}</small>
      </section>
    </template>
    <template #footer
      ><el-button @click="visible = false">关闭</el-button
      ><el-button v-hasPermi="['caiyi:ops:update']" type="primary" :loading="saving" @click="save"
        >保存更正说明</el-button
      ></template
    >
  </Dialog>
</template>

<style scoped>
.claim {
  display: flex;
  height: auto;
  margin: 10px 0;
  align-items: flex-start;
}
.claim :deep(.el-checkbox__label) {
  white-space: normal;
}
</style>
