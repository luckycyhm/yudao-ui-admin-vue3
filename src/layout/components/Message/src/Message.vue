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
          :title="unreadCount == null ? '我的站内信' : '我的站内信，未读 ' + unreadCount + ' 条'"
          :aria-label="unreadCount == null ? '我的站内信' : '我的站内信，未读 ' + unreadCount + ' 条'"
        >
          <ElBadge :value="unreadCount" :hidden="!unreadCount" :max="99">
            <ElIcon :size="18" :color="color" aria-hidden="true"><Bell /></ElIcon>
          </ElBadge>
        </button>
      </template>
      <div class="message-panel">
        <div class="message-header">
          <strong class="message-title">未读站内信</strong>
          <span v-if="unreadCount != null" class="message-count">{{ unreadCount }} 条</span>
        </div>
        <div v-if="countFailed || failed" role="alert" class="message-error">
          <span>{{ failed ? '未读列表读取失败' : '未读数更新失败' }}</span>
          <el-button type="primary" link @click="refresh">重试</el-button>
        </div>
        <p v-if="loading" role="status" class="message-state">正在读取站内信…</p>
        <template v-else-if="!failed">
          <p v-if="!list.length" class="message-state">暂无未读站内信</p>
          <el-scrollbar v-else max-height="min(400px, 55vh)">
            <div v-for="item in list" :key="item.id" class="message-item">
              <span class="message-item__content">
                {{ item.templateNickname }}：{{ item.templateContent }}
              </span>
              <small class="message-item__time">{{ formatDate(item.createTime) }}</small>
            </div>
          </el-scrollbar>
        </template>
        <div class="message-footer">
          <el-button type="primary" size="small" @click="goToInbox">查看全部</el-button>
        </div>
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

.message {
  height: 100%;
}

.message-trigger {
  justify-content: center;
  min-width: 32px;
  height: 32px;
  padding: 0 6px;
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 6px;
  transition: background-color 0.16s ease;
}

.message-trigger:hover,
.message-trigger:focus-visible {
  background-color: var(--top-header-hover-color);
}

.message-trigger:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}

.message-panel {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.message-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding-bottom: 8px;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.message-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.message-count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.message-state {
  margin: 12px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
}

.message-item {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 10px 4px;
  overflow-wrap: anywhere;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.message-item:last-child {
  border-bottom: 0;
}

.message-item__content {
  font-size: 13px;
  line-height: 1.5;
  color: var(--el-text-color-primary);
}

.message-item__time {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.message-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  padding: 8px 10px;
  font-size: 12px;
  color: var(--el-color-danger);
  background-color: var(--el-color-danger-light-9);
  border-radius: 6px;
}

.message-footer {
  padding-top: 8px;
  text-align: right;
  border-top: 1px solid var(--el-border-color-lighter);
}

@media (prefers-reduced-motion: reduce) {
  .message-trigger {
    transition: none;
  }
}
</style>
