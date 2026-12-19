<script setup lang="ts">
import { beijingTime } from '../beijingTime'
import { usePageResults } from '../usePageResults'
import * as DiscussionApi from '@/api/caiyi/discussion'
import FeedbackPanel from './FeedbackPanel.vue'
import { checkPermi } from '@/utils/permission'
import { useAppStore } from '@/store/modules/app'
const canReadFeedback = checkPermi(['caiyi:ops:query'])
const contentTab = shallowRef('discussion')
const route = useRoute()
watch(
  () => [route.name, route.query.tab],
  ([name, tab]) => {
    if (name === 'CaiyiDiscussion') {
      contentTab.value = tab === 'feedback' && canReadFeedback ? 'feedback' : 'discussion'
    }
  },
  { immediate: true }
)
const reasonRequired = shallowRef(false)

defineOptions({ name: 'CaiyiDiscussion' })
const appStore = useAppStore()

const message = useMessage()
const stateLabel = (state: string) =>
  (({ PUBLISHED: '公开中', HIDDEN: '已下架', WITHDRAWN: '本人已撤回' }) as Record<string, string>)[
    state
  ] || state
const stateTagType = (state: string): 'success' | 'danger' | 'info' =>
  state === 'PUBLISHED' ? 'success' : state === 'HIDDEN' ? 'danger' : 'info'
const moderationVisible = shallowRef(false),
  restore = shallowRef(false),
  reason = shallowRef(''),
  saving = shallowRef(false)
const target = shallowRef<DiscussionApi.DiscussionVO>()
const historyVisible = shallowRef(false),
  history = shallowRef<DiscussionApi.DiscussionRevision[]>([])
const openModeration = (row: DiscussionApi.DiscussionVO, isRestore: boolean) => {
  target.value = row
  restore.value = isRestore
  reason.value = ''
  reasonRequired.value = false
  moderationVisible.value = true
}
const openHistory = async (row: DiscussionApi.DiscussionVO) => {
  history.value = await DiscussionApi.discussionHistory(row.id)
  historyVisible.value = true
}
const submitModeration = async () => {
  if (!target.value || saving.value) return
  reasonRequired.value = true
  if (!reason.value.trim()) return
  saving.value = true
  try {
    await DiscussionApi.moderateDiscussion({
      id: target.value.id,
      action: restore.value ? 'RESTORE' : 'HIDE',
      reason: reason.value
    })
    moderationVisible.value = false
    message.success('状态已保存，原文和记录已保留')
    await getList()
  } finally {
    saving.value = false
  }
}

const queryParams = reactive({
  pageNo: 1,
  pageSize: 10,
  fixtureId: '',
  author: ''
})

const { rows: list, total, loading, load: getList, readError, previousResults } =
  usePageResults<DiscussionApi.DiscussionVO, typeof queryParams>(
    () => ({ ...queryParams }),
    DiscussionApi.getDiscussionPage,
    q => `比赛 ${q.fixtureId || '全部'}，发布人 ${q.author || '全部'}`
  )
const handleQuery = () => {
  queryParams.pageNo = 1
  getList()
}

const resetQuery = () => {
  queryParams.fixtureId = ''
  queryParams.author = ''
  handleQuery()
}

onMounted(() => {
  getList()
})
</script>

<template>
  <ContentWrap class="caiyi-discussion-page">
    <header class="page-header">
      <div class="page-title-area">
        <h2 class="page-title">讨论与用户反馈</h2>
      </div>
    </header>

    <el-tabs v-model="contentTab" class="workspace-tabs">
      <el-tab-pane label="讨论" name="discussion">
        <div class="filter-toolbar">
          <el-form :inline="true" :model="queryParams" class="query-form" @submit.prevent="handleQuery">
            <el-form-item label="比赛编号" prop="fixtureId">
              <el-input
                v-model="queryParams.fixtureId"
                placeholder="请输入比赛编号"
                clearable
                class="!w-200px"
              />
            </el-form-item>
            <el-form-item label="发布人" prop="author">
              <el-input
                v-model="queryParams.author"
                placeholder="请输入发布人"
                clearable
                class="!w-200px"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" native-type="submit"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
              <el-button @click="resetQuery"><Icon icon="ep:refresh" class="mr-5px" />重置</el-button>
            </el-form-item>
          </el-form>
          <span class="toolbar-meta">共 {{ total }} 条讨论</span>
        </div>

        <el-alert v-if="readError" class="mb-12px" type="error" show-icon :closable="false" :title="readError">
          <el-button link type="primary" @click="getList">重新读取</el-button>
        </el-alert>
        <el-alert v-else-if="previousResults" class="mb-12px" type="warning" show-icon :closable="false" :title="previousResults">
          <el-button link type="primary" @click="handleQuery">按当前条件查询</el-button>
        </el-alert>

        <el-table
          v-if="!readError"
          v-loading="loading"
          :data="list"
          border
          :stripe="true"
          :show-overflow-tooltip="true"
          class="discussion-table"
        >
          <el-table-column label="比赛编号" prop="fixtureId" min-width="150" />
          <el-table-column label="发布人" prop="author" width="140" />
          <el-table-column label="内容" prop="body" min-width="320" />
          <el-table-column label="发布时间（北京时间）" width="200">
            <template #default="{ row }">{{ beijingTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="120">
            <template #default="{ row }">
              <el-tag size="small" :type="stateTagType(row.state)">{{ stateLabel(row.state) }}</el-tag>
            </template>
          </el-table-column>
          <el-table-column label="原因" prop="reason" min-width="180" />
          <!-- @vue-generic {DiscussionApi.DiscussionVO} -->
          <el-table-column label="操作" width="200" :fixed="appStore.getMobile ? false : 'right'">
            <template #default="{ row }">
              <el-button
                v-hasPermi="['caiyi:discussion:delete']"
                type="danger"
                link
                v-if="row.state === 'PUBLISHED'"
                @click="openModeration(row, false)"
              >
                下架
              </el-button>
              <el-button
                v-if="row.state === 'HIDDEN'"
                v-hasPermi="['caiyi:discussion:delete']"
                link
                type="success"
                @click="openModeration(row, true)"
              >
                恢复公开
              </el-button>
              <el-button link @click="openHistory(row)">历史</el-button>
            </template>
          </el-table-column>
          <template #empty>
            <div class="table-empty">
              <span>{{
                loading
                  ? '正在读取讨论记录…'
                  : queryParams.fixtureId || queryParams.author
                    ? '没有符合当前筛选条件的讨论'
                    : '暂无讨论记录'
              }}</span>
              <el-button
                v-if="(queryParams.fixtureId || queryParams.author) && !loading"
                link
                type="primary"
                @click="resetQuery"
              >
                重置筛选
              </el-button>
            </div>
          </template>
        </el-table>

        <div v-if="total" class="pager-row">
          <Pagination
            :total="total"
            v-model:page="queryParams.pageNo"
            v-model:limit="queryParams.pageSize"
            @pagination="getList"
          />
        </div>

        <Dialog v-model="moderationVisible" :title="restore ? '恢复讨论' : '下架讨论'" width="600">
          <div class="dialog-context-card">
            <div class="context-card-label">讨论原文</div>
            <p class="context-card-body break-all">{{ target?.body }}</p>
          </div>
          <div class="moderation-field">
            <label class="field-label" for="moderation-reason">操作原因（必填，最多 1000 字）</label>
            <el-input
              id="moderation-reason"
              v-model="reason"
              type="textarea"
              :rows="3"
              maxlength="1000"
              :disabled="saving"
              :aria-invalid="reasonRequired && !reason.trim()"
              aria-describedby="moderation-reason-help"
              show-word-limit
            />
            <div id="moderation-reason-help" class="field-help" aria-live="polite">
              发布人可以看到这条说明。
              <span v-if="reasonRequired && !reason.trim()" class="form-error">请填写操作原因。</span>
            </div>
          </div>
          <template #footer>
            <el-button @click="moderationVisible = false">取消</el-button>
            <el-button type="primary" :loading="saving" @click="submitModeration">保存</el-button>
          </template>
        </Dialog>

        <Dialog v-model="historyVisible" title="讨论原文与操作记录" width="720">
          <div class="history-list">
            <section v-for="item in history" :key="item.revision" class="history-card break-all">
              <div class="history-card-head">
                <div class="history-card-title">
                  <strong>第 {{ item.revision }} 次记录</strong>
                  <el-tag size="small" :type="stateTagType(item.snapshot.state)">
                    {{ stateLabel(item.snapshot.state) }}
                  </el-tag>
                </div>
                <span class="history-card-time">{{ beijingTime(item.createdAt) }}（北京时间）</span>
              </div>
              <p class="history-body">{{ item.snapshot.body }}</p>
              <p v-if="item.reason" class="history-reason">原因：{{ item.reason }}</p>
              <small class="history-meta">
                {{
                  item.actorType === 'BASELINE'
                    ? '原记录迁移'
                    : (item.actorType === 'ADMIN' ? '管理员 ' : '会员 ') + (item.actorId || '')
                }}
                · {{ item.ref }}
              </small>
            </section>
          </div>
          <template #footer>
            <el-button @click="historyVisible = false">关闭</el-button>
          </template>
        </Dialog>
      </el-tab-pane>

      <el-tab-pane v-if="canReadFeedback" label="用户反馈" name="feedback" lazy>
        <FeedbackPanel />
      </el-tab-pane>
    </el-tabs>
  </ContentWrap>
</template>

<style scoped>
.caiyi-discussion-page {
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
  gap: 6px 12px;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}

.workspace-tabs :deep(.el-tabs__header) {
  margin-bottom: 14px;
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

.toolbar-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.discussion-table {
  font-variant-numeric: tabular-nums;
}

.pager-row {
  display: flex;
  margin-top: 12px;
  justify-content: flex-end;
}

.dialog-context-card {
  padding: 12px 16px;
  margin-bottom: 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.context-card-label {
  margin-bottom: 4px;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.context-card-body {
  margin: 0;
  line-height: 1.6;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
}

.moderation-field {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field-label {
  font-size: 13px;
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.field-help {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.form-error {
  color: var(--el-color-danger);
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.history-card {
  padding: 14px 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
}

.history-card-head {
  display: flex;
  margin-bottom: 8px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
}

.history-card-title {
  display: flex;
  font-size: 13px;
  color: var(--el-text-color-primary);
  align-items: center;
  gap: 8px;
}

.history-card-time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
}

.history-body {
  padding: 10px 12px;
  margin: 0 0 8px;
  line-height: 1.6;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.history-reason {
  margin: 0 0 6px;
  font-size: 13px;
  color: var(--el-text-color-regular);
}

.history-meta {
  display: block;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
