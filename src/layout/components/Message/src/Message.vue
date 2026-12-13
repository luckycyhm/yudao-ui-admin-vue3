<script lang="ts" setup>
import { Bell } from '@element-plus/icons-vue'
import { formatDate } from '@/utils/formatTime'
import * as NotifyMessageApi from '@/api/system/notify/message'
import { useEmitt } from '@/hooks/web/useEmitt'
import { useUserStoreWithOut } from '@/store/modules/user'
import { propTypes } from '@/utils/propTypes'

defineOptions({ name: 'Message' })

defineProps({
  color: propTypes.string.def('')
})

const { push } = useRouter()
const userStore = useUserStoreWithOut()
const unreadCount = shallowRef<number>()
const countFailed = shallowRef(false)
const list = shallowRef<NotifyMessageApi.NotifyMessageVO[]>([])
const visible = shallowRef(false)
const loading = shallowRef(false)
const failed = shallowRef(false)
let countRequest = 0
let listRequest = 0
let unreadCountTimer: ReturnType<typeof setInterval> | undefined

async function getUnreadCount() {
  if (!userStore.getIsSetUser) return
  const current = ++countRequest
  try {
    const count = await NotifyMessageApi.getUnreadNotifyMessageCount()
    if (current !== countRequest) return
    if (!Number.isSafeInteger(count) || count < 0) {
      countFailed.value = true
      return
    }
    unreadCount.value = count
    countFailed.value = false
  } catch {
    if (current === countRequest) countFailed.value = true
  }
}

async function getList() {
  if (!userStore.getIsSetUser) return
  const current = ++listRequest
  loading.value = true
  failed.value = false
  try {
    const data = await NotifyMessageApi.getUnreadNotifyMessageList()
    if (current === listRequest) list.value = data
  } catch {
    if (current === listRequest) failed.value = true
  } finally {
    if (current === listRequest) loading.value = false
  }
}

function goToInbox() {
  visible.value = false
  push({ name: 'MyNotifyMessage' })
}

function refresh() {
  getUnreadCount()
  if (visible.value) getList()
}

useEmitt({ name: 'notify-message-read', callback: refresh })
watch(
  () => userStore.getUser.id,
  () => {
    ++countRequest
    ++listRequest
    unreadCount.value = undefined
    countFailed.value = false
    list.value = []
    failed.value = false
    loading.value = false
    refresh()
  },
  { immediate: true }
)
watch(visible, (open) => {
  if (open) refresh()
})
onMounted(() => {
  unreadCountTimer = setInterval(refresh, 1000 * 60 * 2)
})
onBeforeUnmount(() => clearInterval(unreadCountTimer))
</script>

<template>
  <div class="message">
    <ElPopover
      v-model:visible="visible"
      width="min(400px, 94vw)"
      placement="bottom-end"
      trigger="click"
    >
      <template #reference>
        <button
          class="message-trigger"
          type="button"
          :aria-label="unreadCount == null ? '我的站内信' : '我的站内信，未读 ' + unreadCount + ' 条'"
        >
          <ElBadge :value="unreadCount" :hidden="!unreadCount" :max="99">
            <ElIcon :size="18" :color="color" aria-hidden="true"><Bell /></ElIcon>
          </ElBadge>
        </button>
      </template>
      <strong>未读站内信</strong>
      <div v-if="countFailed || failed" role="alert" class="message-error">
        {{ failed ? '未读列表读取失败' : '未读数更新失败' }}
        <el-button type="primary" link @click="refresh">重试</el-button>
      </div>
      <p v-if="loading" role="status">正在读取站内信…</p>
      <template v-else-if="!failed">
        <p v-if="!list.length">暂无未读站内信</p>
        <el-scrollbar v-else max-height="min(400px, 55vh)">
          <div v-for="item in list" :key="item.id" class="message-item">
            <span>{{ item.templateNickname }}：{{ item.templateContent }}</span>
            <small>{{ formatDate(item.createTime) }}</small>
          </div>
        </el-scrollbar>
      </template>
      <div class="message-footer">
        <el-button type="primary" @click="goToInbox">查看全部</el-button>
      </div>
    </ElPopover>
  </div>
</template>

<style scoped>
.message,
.message-trigger,
.message-trigger :deep(.el-badge) {
  display: flex;
  align-items: center;
}

.message,
.message-trigger {
  height: 100%;
}

.message-trigger {
  padding: 0;
  cursor: pointer;
  background: transparent;
  border: none;
}

.message-item {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 14px 0;
  overflow-wrap: anywhere;
  border-bottom: 1px solid var(--el-border-color-light);
}

.message-item small {
  color: var(--el-text-color-regular);
}

.message-error {
  margin-top: 8px;
  color: var(--el-color-danger);
}

.message-footer {
  margin-top: 12px;
  text-align: right;
}
</style>
