<script setup lang="ts">
import { beijingTime } from '../beijingTime'
import { usePageResults } from '../usePageResults'
import * as DiscussionApi from '@/api/caiyi/discussion'
import FeedbackPanel from './FeedbackPanel.vue'
import { checkPermi } from '@/utils/permission'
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

const message = useMessage()
const stateLabel = (state: string) =>
  (({ PUBLISHED: '公开中', HIDDEN: '已下架', WITHDRAWN: '本人已撤回' }) as Record<string, string>)[
    state
  ] || state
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
  <el-tabs v-model="contentTab"
    ><el-tab-pane label="讨论" name="discussion">
      <ContentWrap>
        <el-form :inline="true" :model="queryParams" class="-mb-15px">
          <el-form-item label="比赛编号" prop="fixtureId">
            <el-input
              v-model="queryParams.fixtureId"
              placeholder="请输入比赛编号"
              clearable
              class="!w-200px"
              @keyup.enter="handleQuery"
            />
          </el-form-item>
          <el-form-item label="发布人" prop="author">
            <el-input
              v-model="queryParams.author"
              placeholder="请输入发布人"
              clearable
              class="!w-200px"
              @keyup.enter="handleQuery"
            />
          </el-form-item>
          <el-form-item>
            <el-button @click="handleQuery"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
            <el-button @click="resetQuery"><Icon icon="ep:refresh" class="mr-5px" />重置</el-button>
          </el-form-item>
        </el-form>
      </ContentWrap>

      <ContentWrap>
        <el-alert v-if="readError" type="error" :closable="false" :title="readError">
          <el-button link type="primary" @click="getList">重新读取</el-button>
        </el-alert>
        <el-alert v-else-if="previousResults" type="warning" :closable="false" :title="previousResults">
          <el-button link type="primary" @click="handleQuery">按当前条件查询</el-button>
        </el-alert>
        <el-table v-if="!readError" v-loading="loading" :data="list" :stripe="true" :show-overflow-tooltip="true">
          <el-table-column label="比赛编号" prop="fixtureId" min-width="150" />
          <el-table-column label="发布人" prop="author" width="140" />
          <el-table-column label="内容" prop="body" min-width="320" />
          <el-table-column
            label="发布时间（北京时间）" width="200"
          >
            <template #default="{ row }">{{ beijingTime(row.createdAt) }}</template>
          </el-table-column>
          <el-table-column label="状态" width="120"
            ><template #default="{ row }">{{ stateLabel(row.state) }}</template></el-table-column
          >
          <el-table-column label="原因" prop="reason" min-width="180" />
          <el-table-column label="操作" width="200" fixed="right">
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
                >恢复公开</el-button
              >
              <el-button link @click="openHistory(row)">历史</el-button>
            </template>
          </el-table-column>
        </el-table>
        <Pagination v-if="total"
          :total="total"
          v-model:page="queryParams.pageNo"
          v-model:limit="queryParams.pageSize"
          @pagination="getList"
        />
      </ContentWrap>
      <Dialog v-model="moderationVisible" :title="restore ? '恢复讨论' : '下架讨论'" width="600">
        <p class="break-all">{{ target?.body }}</p>
        <label for="moderation-reason">操作原因（必填，最多 1000 字）</label>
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
        <div id="moderation-reason-help" aria-live="polite">
          发布人可以看到这条说明。
          <span v-if="reasonRequired && !reason.trim()" class="form-error">请填写操作原因。</span>
        </div>
        <template #footer
          ><el-button @click="moderationVisible = false">取消</el-button
          ><el-button type="primary" :loading="saving" @click="submitModeration"
            >保存</el-button
          ></template
        >
      </Dialog>
      <Dialog v-model="historyVisible" title="讨论原文与操作记录" width="720">
        <section v-for="item in history" :key="item.revision" class="mb-15px break-all">
          <p
            >第 {{ item.revision }} 次记录 · {{ stateLabel(item.snapshot.state) }} ·
            {{ beijingTime(item.createdAt) }}（北京时间）</p
          >
          <p style="white-space: pre-wrap">{{ item.snapshot.body }}</p
          ><p>{{ item.reason }}</p>
          <small
            >{{
              item.actorType === 'BASELINE'
                ? '原记录迁移'
                : (item.actorType === 'ADMIN' ? '管理员 ' : '会员 ') + (item.actorId || '')
            }}
            · {{ item.ref }}</small
          >
        </section>
        <template #footer><el-button @click="historyVisible = false">关闭</el-button></template>
      </Dialog> </el-tab-pane
    ><el-tab-pane v-if="canReadFeedback" label="用户反馈" name="feedback" lazy
      ><FeedbackPanel /></el-tab-pane
  ></el-tabs>
</template>

<style scoped>
.form-error { color: var(--el-color-danger); }
</style>
