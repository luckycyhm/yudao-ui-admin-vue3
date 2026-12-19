<script setup lang="ts">
import * as DiscussionApi from '@/api/caiyi/discussion'
import { useAppStore } from '@/store/modules/app'
import { checkPermi } from '@/utils/permission'
import { beijingTime } from '../beijingTime'
import FeedbackReplyDialog from './FeedbackReplyDialog.vue'

const appStore = useAppStore()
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
  <section class="feedback-panel" aria-label="用户反馈">
    <div class="filter-toolbar">
      <el-form inline class="query-form" @submit.prevent="search">
        <el-form-item label="反馈编号">
          <el-input v-model="filters.id" clearable placeholder="输入完整反馈编号" class="feedback-id" />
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
      <span class="toolbar-meta">共 {{ total }} 条记录</span>
    </div>

    <el-alert
      v-if="failed"
      class="mb-12px"
      type="warning"
      show-icon
      :closable="false"
      title="未能刷新反馈，原有结果可能已变更"
    >
      <el-button link type="primary" @click="load">重新加载</el-button>
    </el-alert>

    <el-table
      v-loading="loading"
      :data="rows"
      row-key="id"
      border
      stripe
      class="feedback-table"
      :empty-text="failed ? '加载失败' : '没有符合条件的反馈'"
    >
      <el-table-column label="状态" width="104">
        <template #default="{ row }">
          <el-tag
            size="small"
            :type="row.state === 'PENDING' ? 'warning' : row.state === 'RESOLVED' ? 'success' : 'primary'"
          >
            {{ labels[row.state] }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="分类" width="124">
        <template #default="{ row }">
          <span class="category-chip">{{ row.category || '未分类' }}</span>
        </template>
      </el-table-column>
      <el-table-column label="反馈内容" min-width="280">
        <template #default="{ row }">
          <div class="feedback-summary">{{ row.body.split('\n联系方式：')[0] }}</div>
          <div class="feedback-meta">
            <span>{{ row.ownerId }}</span>
            <span>· {{ beijingTime(row.createdAt).slice(0, 16) }}</span>
            <span v-if="row.attachment" class="meta-pill">附链接</span>
            <span v-if="row.reportVersion" class="meta-pill">报告第 {{ row.reportVersion }} 版</span>
          </div>
        </template>
      </el-table-column>
      <el-table-column label="最近回复" min-width="190">
        <template #default="{ row }">
          <div class="feedback-summary" :class="{ 'is-empty': !row.reply }">
            {{ row.reply || '尚未回复' }}
          </div>
        </template>
      </el-table-column>
      <el-table-column label="更新于（北京时间）" width="176">
        <template #default="{ row }">{{ beijingTime(row.updatedAt).slice(0, 16) }}</template>
      </el-table-column>
      <el-table-column label="操作" width="116" :fixed="appStore.getMobile ? false : 'right'">
        <template #default="{ row }">
          <el-button type="primary" link @click="selected = row.id">
            {{ checkPermi(['caiyi:ops:update']) ? '查看与处理' : '查看记录' }}
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="pager-row">
      <Pagination v-model:page="pageNo" v-model:limit="pageSize" :total="total" @pagination="load" />
    </div>
  </section>
  <FeedbackReplyDialog
    v-if="selected" :feedback-id="selected" :labels="labels"
    @saved="load" @close="selected = undefined"
  />
</template>

<style scoped>
.feedback-panel {
  font-variant-numeric: tabular-nums;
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
  min-width: 0;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.query-form :deep(.el-form-item) {
  max-width: 100%;
  margin-right: 0;
  margin-bottom: 0;
}

.query-form .feedback-id {
  width: 280px;
  max-width: 100%;
}

@media (width <= 600px) {
  .query-form :deep(.el-form-item) {
    width: 100%;
  }

  .query-form :deep(.el-form-item__content) {
    min-width: 0;
  }
}

.toolbar-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.feedback-table {
  font-variant-numeric: tabular-nums;
}

.category-chip {
  display: inline-block;
  padding: 2px 9px;
  font-size: 12px;
  font-weight: 500;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}

.feedback-summary {
  display: -webkit-box;
  overflow: hidden;
  line-height: 1.55;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
  -webkit-line-clamp: 2;
  -webkit-box-orient: vertical;
}

.feedback-summary.is-empty {
  color: var(--el-text-color-secondary);
}

.feedback-meta {
  display: flex;
  margin-top: 4px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 6px;
}

.meta-pill {
  padding: 1px 7px;
  font-size: 11px;
  font-weight: 500;
  line-height: 18px;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-section);
  border-radius: 6px;
}

.pager-row {
  display: flex;
  margin-top: 12px;
  justify-content: flex-end;
}
</style>
