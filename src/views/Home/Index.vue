<script setup lang="ts">
import type { Ref } from 'vue'
import { feedbackPage } from '@/api/caiyi/discussion'
import { getMonitorOverview } from '@/api/caiyi/monitor'
import { usePermissionStore } from '@/store/modules/permission'
import { useUserStore } from '@/store/modules/user'
import { checkPermi } from '@/utils/permission'
import { pathResolve } from '@/utils/routerHelper'
import { createRouteLocation } from '@/utils/routeParams'
import { beijingTime } from '@/views/caiyi/beijingTime'

defineOptions({ name: 'Index' })

const userStore = useUserStore()
const permissionStore = usePermissionStore()
const shortcuts = computed(() => {
  const root = permissionStore.addRouters.find((route) => route.path === '/caiyi')
  if (!root || root.meta?.hidden || !userStore.getIsSetUser) return []
  return (root.children || [])
    .filter(({ meta, component }) => component && !meta?.hidden && !meta?.link && !meta?.iframeSrc)
    .map(({ path, meta, name }) => ({
      name,
      title: meta?.title,
      to: createRouteLocation(pathResolve(root.path, path), meta, name)
    }))
})

const canReadFeedback = computed(
  () => checkPermi(['caiyi:ops:query']) && shortcuts.value.some((item) => item.name === 'CaiyiDiscussion')
)
const canReadMonitor = computed(
  () => checkPermi(['caiyi:monitor:query']) && shortcuts.value.some((item) => item.name === 'CaiyiMonitor')
)

const active = shallowRef(true)
onActivated(() => (active.value = true))
onDeactivated(() => (active.value = false))

interface Summary {
  count: number
  time: string
}

function useSummary(allowed: Ref<boolean>, read: () => Promise<Summary>) {
  const status = shallowRef<'loading' | 'ready' | 'error'>('loading')
  const result = shallowRef<Summary>()
  const refresh = shallowRef(0)
  watch(
    [() => userStore.getUser.id, allowed, active, refresh],
    async ([userId, permitted, visible], _, onCleanup) => {
      result.value = undefined
      if (!userId || !permitted || !visible) return
      let current = true
      onCleanup(() => (current = false))
      status.value = 'loading'
      try {
        const data = await read()
        if (!current) return
        if (!Number.isSafeInteger(data.count) || data.count < 0) {
          status.value = 'error'
          return
        }
        result.value = data
        status.value = 'ready'
      } catch {
        if (current) status.value = 'error'
      }
    },
    { immediate: true }
  )
  return reactive({ status, result, reload: () => refresh.value++ })
}

const feedback = useSummary(canReadFeedback, async () => {
  const { total } = await feedbackPage({ pageNo: 1, pageSize: 1, state: 'PENDING' })
  return { count: total, time: beijingTime(Date.now()) }
})
const monitor = useSummary(canReadMonitor, async () => {
  const { channelRows, generatedAt } = await getMonitorOverview()
  const count = channelRows.filter(({ status }) => status === 'FAILING' || status === 'DEGRADED').length
  return { count, time: beijingTime(generatedAt) }
})
</script>

<template>
  <div class="workplace">
    <header>
      <h1>运营工作台</h1>
      <span v-if="userStore.getUser.nickname">{{ userStore.getUser.nickname }}</span>
    </header>
    <div v-if="canReadFeedback || canReadMonitor" class="summaries" aria-live="polite">
      <el-card v-if="canReadFeedback" shadow="never">
        <header>
          <h2>待处理反馈</h2>
          <el-button text type="primary" :loading="feedback.status === 'loading'" @click="feedback.reload">
            {{ feedback.status === 'error' ? '重试' : '刷新' }}
          </el-button>
        </header>
        <template v-if="feedback.result">
          <p v-if="feedback.result.count"><strong>{{ feedback.result.count }}</strong> 条待处理</p>
          <p v-else>暂无待处理反馈</p>
          <small>读取于 {{ feedback.result.time }}（北京时间）</small>
        </template>
        <p v-else>{{ feedback.status === 'error' ? '反馈读取失败，请重试' : '正在读取反馈…' }}</p>
        <router-link :to="{ name: 'CaiyiDiscussion', query: { tab: 'feedback' } }">查看用户反馈</router-link>
      </el-card>
      <el-card v-if="canReadMonitor" shadow="never">
        <header>
          <h2>近 24 小时采集异常</h2>
          <el-button text type="primary" :loading="monitor.status === 'loading'" @click="monitor.reload">
            {{ monitor.status === 'error' ? '重试' : '刷新' }}
          </el-button>
        </header>
        <template v-if="monitor.result">
          <p v-if="monitor.result.count"><strong>{{ monitor.result.count }}</strong> 个渠道出现失败</p>
          <p v-else>暂无失败或部分异常的渠道</p>
          <small>概览更新于 {{ monitor.result.time }}（北京时间）</small>
        </template>
        <p v-else>{{ monitor.status === 'error' ? '监控概览读取失败，请重试' : '正在读取监控概览…' }}</p>
        <router-link :to="{ name: 'CaiyiMonitor' }">查看运行监控</router-link>
      </el-card>
    </div>
    <el-card shadow="never">
      <h2>快捷入口</h2>
      <nav v-if="shortcuts.length" aria-label="快捷入口">
        <router-link v-for="item in shortcuts" :key="item.name" :to="item.to">{{ item.title }}</router-link>
      </nav>
      <p v-else>当前账号暂无可用的运营菜单</p>
    </el-card>
  </div>
</template>

<style scoped>
.workplace,
.summaries,
nav {
  display: grid;
  gap: 16px;
}

.summaries {
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
}

header {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  align-items: center;
  justify-content: space-between;
  overflow-wrap: anywhere;
}

h1,
h2 {
  margin: 0;
  font-size: 18px;
  font-weight: 600;
}

h2 {
  font-size: 16px;
}

strong {
  font-size: 24px;
}

small,
header span {
  color: var(--el-text-color-regular);
}

a {
  display: block;
  width: fit-content;
  margin-top: 16px;
  color: var(--el-color-primary);
}

nav {
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 140px), 1fr));
  margin-top: 16px;
}

nav a {
  width: auto;
  padding: 12px;
  margin: 0;
  text-align: center;
  background: var(--el-fill-color-light);
  border-radius: var(--el-border-radius-base);
}

nav a:hover,
nav a:focus-visible {
  background: var(--el-color-primary-light-9);
}
</style>
