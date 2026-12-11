<script setup lang="ts">
import * as DiscussionApi from '@/api/caiyi/discussion'
import * as IntelApi from '@/api/caiyi/intel'
const corrections = shallowRef<IntelApi.ReportCorrection[]>([])
const correctionId = ref<number>()

const message = useMessage()
const labels: Record<string, string> = {
  PENDING: '待处理',
  PROCESSING: '处理中',
  RESOLVED: '已处理'
}
const rows = shallowRef<DiscussionApi.FeedbackVO[]>([])
const filters = reactive({ id: '', state: undefined as DiscussionApi.FeedbackVO['state'] | undefined })
const detail = shallowRef<DiscussionApi.FeedbackDetail>()
const pageNo = ref(1),
  pageSize = ref(20),
  total = ref(0)
const loading = ref(false),
  saving = ref(false),
  visible = ref(false)
const state = ref<'PROCESSING' | 'RESOLVED'>('PROCESSING'),
  reply = ref('')
const load = async () => {
  loading.value = true
  try {
    const data = await DiscussionApi.feedbackPage({
      pageNo: pageNo.value,
      pageSize: pageSize.value,
      id: filters.id.trim() || undefined,
      state: filters.state || undefined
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
const open = async (id: string) => {
  detail.value = await DiscussionApi.feedbackDetail(id)
  correctionId.value = detail.value.correctionId || undefined
  corrections.value =
    detail.value.reportId && detail.value.reportVersion
      ? (await IntelApi.getReport(detail.value.reportId, detail.value.reportVersion)).corrections
      : []
  reply.value = detail.value.reply
  state.value = detail.value.state === 'RESOLVED' ? 'RESOLVED' : 'PROCESSING'
  visible.value = true
}
const save = async () => {
  if (!detail.value || !reply.value.trim()) {
    message.error('请填写用户可以读取的处理回复')
    return
  }
  saving.value = true
  try {
    detail.value = await DiscussionApi.handleFeedback({
      id: detail.value.id,
      correctionId: correctionId.value,
      state: state.value,
      reply: reply.value
    })
    message.success('回复已保存，会员可读取处理记录')
    await load()
  } finally {
    saving.value = false
  }
}
onMounted(load)
</script>

<template>
  <ContentWrap>
    <el-alert
      title="处理回复会回到提交人的反馈记录；更正事实或报告须另做相应操作。"
      type="info"
      :closable="false"
      class="mb-15px"
    />
    <el-form inline @submit.prevent="search">
      <el-form-item label="反馈 ID"><el-input v-model="filters.id" clearable placeholder="输入完整反馈 ID" /></el-form-item>
      <el-form-item label="处理状态">
        <el-select v-model="filters.state" clearable class="!w-130px" placeholder="全部状态">
          <el-option v-for="(label, value) in labels" :key="value" :label="label" :value="value" />
        </el-select>
      </el-form-item>
      <el-form-item><el-button type="primary" native-type="submit">查询反馈</el-button></el-form-item>
    </el-form>
    <el-table v-loading="loading" :data="rows" stripe>
      <el-table-column label="会员" prop="ownerId" width="150" />
      <el-table-column label="反馈内容" prop="body" min-width="280" />
      <el-table-column label="关联比赛" prop="fixtureId" width="160" />
      <el-table-column label="报告版本" prop="reportVersion" width="100" />
      <el-table-column label="状态" width="100"
        ><template #default="{ row }">{{ labels[row.state] }}</template></el-table-column
      >
      <el-table-column label="处理回复" prop="reply" min-width="240" />
      <el-table-column label="操作" width="100"
        ><template #default="{ row }"
          ><el-button type="primary" link @click="open(row.id)">查看与处理</el-button></template
        ></el-table-column
      >
    </el-table>
    <Pagination v-model:page="pageNo" v-model:limit="pageSize" :total="total" @pagination="load" />
  </ContentWrap>
  <Dialog v-model="visible" title="反馈原文与处理" width="760">
    <template v-if="detail">
      <p>反馈 {{ detail.id }} · {{ detail.ownerId }}</p
      ><p style="white-space: pre-wrap">{{ detail.body }}</p>
      <p v-if="detail.reportId"
        >报告 {{ detail.reportId }} / 第 {{ detail.reportVersion }} 版 · {{ detail.fixtureId }}</p
      >
      <p v-else-if="detail.fixtureId">比赛 {{ detail.fixtureId }}</p>
      <el-form v-hasPermi="['caiyi:ops:update']" label-width="90px">
        <el-form-item label="处理状态"
          ><el-select v-model="state"
            ><el-option label="处理中" value="PROCESSING" /><el-option
              label="已处理"
              value="RESOLVED" /></el-select
        ></el-form-item>
        <el-form-item v-if="corrections.length" label="关联更正"
          ><el-select v-model="correctionId" placeholder="选择已保存的报告更正"
            ><el-option
              v-for="item in corrections"
              :key="item.id"
              :label="'更正 ' + item.id + '：' + item.explanation"
              :value="item.id" /></el-select
        ></el-form-item>
        <el-form-item label="回复会员"
          ><el-input
            v-model="reply"
            type="textarea"
            :rows="4"
            maxlength="1000"
            show-word-limit
            placeholder="填写处理结果或当前进展"
        /></el-form-item>
      </el-form>
      <el-divider>不可覆盖的处理历史</el-divider>
      <section v-for="item in detail.history" :key="item.revision" class="mb-15px">
        <p
          >第 {{ item.revision }} 次记录 · {{ labels[item.snapshot.state] }} ·
          {{ item.createdAt }}</p
        >
        <p style="white-space: pre-wrap">{{ item.snapshot.reply || '会员提交，等待处理' }}</p
        ><small>{{ item.ref }}</small>
      </section>
    </template>
    <template #footer
      ><el-button @click="visible = false">关闭</el-button
      ><el-button v-hasPermi="['caiyi:ops:update']" type="primary" :loading="saving" @click="save"
        >保存处理回复</el-button
      ></template
    >
  </Dialog>
</template>
