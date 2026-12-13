<script setup lang="ts">
import * as DiscussionApi from '@/api/caiyi/discussion'
import { checkPermi } from '@/utils/permission'
import { beijingTime } from '../beijingTime'
import FeedbackReplyDialog from './FeedbackReplyDialog.vue'

const labels = { PENDING: '待处理', PROCESSING: '处理中', RESOLVED: '已处理' }
const rows = shallowRef<DiscussionApi.FeedbackVO[]>([])
const filters = reactive({ id: '', state: undefined as DiscussionApi.FeedbackVO['state'] | undefined })
const selected = ref<string>()
const pageNo = ref(1)
const pageSize = ref(20)
const total = ref(0)
const loading = ref(false)
const failed = ref(false)
let loadSequence = 0

async function load() {
  const request = ++loadSequence
  loading.value = true
  failed.value = false
  try {
    const data = await DiscussionApi.feedbackPage({
      pageNo: pageNo.value, pageSize: pageSize.value,
      id: filters.id.trim() || undefined, state: filters.state
    })
    if (request !== loadSequence) return
    const last = Math.max(1, Math.ceil(data.total / pageSize.value))
    if (pageNo.value > last) {
      pageNo.value = last
      return await load()
    }
    rows.value = data.list
    total.value = data.total
  } catch {
    if (request === loadSequence) failed.value = true
  } finally {
    if (request === loadSequence) loading.value = false
  }
}
function search() {
  pageNo.value = 1
  return load()
}
function reset() {
  filters.id = ''
  filters.state = undefined
  return search()
}
onMounted(load)
</script>

<template>
  <ContentWrap>
    <el-form inline @submit.prevent="search">
      <el-form-item label="反馈编号">
        <el-input v-model="filters.id" clearable placeholder="输入完整反馈编号" class="!w-300px" />
      </el-form-item>
      <el-form-item label="处理状态">
        <el-select v-model="filters.state" clearable class="!w-130px" placeholder="全部状态">
          <el-option v-for="(label, value) in labels" :key="value" :label="label" :value="value" />
        </el-select>
      </el-form-item>
      <el-form-item>
        <el-button type="primary" native-type="submit">查询反馈</el-button>
        <el-button @click="reset">重置</el-button>
      </el-form-item>
    </el-form>
    <el-alert v-if="failed" type="warning" :closable="false" title="未能刷新反馈，原有结果可能已变更">
      <el-button link type="primary" @click="load">重新加载</el-button>
    </el-alert>
    <el-table v-loading="loading" :data="rows" row-key="id" :empty-text="failed ? '加载失败' : '没有符合条件的反馈'">
      <el-table-column label="状态" width="100">
        <template #default="{ row }">
          <el-tag :type="row.state === 'PENDING' ? 'warning' : row.state === 'RESOLVED' ? 'success' : 'primary'">
            {{ labels[row.state] }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="分类" width="120">
        <template #default="{ row }">{{ row.category || '未分类' }}</template>
      </el-table-column>
      <el-table-column label="反馈内容" min-width="265">
        <template #default="{ row }">
          <div class="feedback-summary">{{ row.body.split('\n联系方式：')[0] }}</div>
          <div class="feedback-meta">
            {{ row.ownerId }} · {{ beijingTime(row.createdAt).slice(0, 16) }}
            <span v-if="row.attachment"> · 附链接</span>
            <span v-if="row.reportVersion"> · 报告第 {{ row.reportVersion }} 版</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="最近回复" min-width="180">
        <template #default="{ row }"><div class="feedback-summary">{{ row.reply || '尚未回复' }}</div></template>
      </el-table-column>
      <el-table-column label="更新于（北京时间）" width="176">
        <template #default="{ row }">{{ beijingTime(row.updatedAt).slice(0, 16) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="108" fixed="right">
        <template #default="{ row }">
          <el-button type="primary" link @click="selected = row.id">
            {{ checkPermi(['caiyi:ops:update']) ? '查看与处理' : '查看记录' }}
          </el-button>
        </template>
      </el-table-column>
    </el-table>
    <Pagination v-model:page="pageNo" v-model:limit="pageSize" :total="total" @pagination="load" />
  </ContentWrap>
  <FeedbackReplyDialog
    v-if="selected" :feedback-id="selected" :labels="labels"
    @saved="load" @close="selected = undefined"
  />
</template>

<style scoped>
.feedback-summary {
  display: -webkit-box;
  overflow: hidden;
  word-break: break-word;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}
.feedback-meta { margin-top: 4px; font-size: 12px; color: var(--el-text-color-secondary); }
</style>
