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
    <header class="workplace-header">
      <div class="workplace-heading">
        <h1>运营工作台</h1>
        <p v-if="userStore.getUser.nickname" class="workplace-welcome">
          当前登录：<span>{{ userStore.getUser.nickname }}</span>
        </p>
      </div>
    </header>

    <section v-if="canReadFeedback || canReadMonitor" class="summaries" aria-live="polite">
      <el-card v-if="canReadFeedback" class="summary-card" shadow="never">
        <header class="card-header">
          <h2>待处理反馈</h2>
          <el-button text type="primary" size="small" :loading="feedback.status === 'loading'" @click="feedback.reload">
            {{ feedback.status === 'error' ? '重试' : '刷新' }}
          </el-button>
        </header>
        <div class="summary-body">
          <template v-if="feedback.result">
            <p v-if="feedback.result.count" class="metric-line">
              <strong class="metric-value metric-value--warning">{{ feedback.result.count }}</strong>
              <span class="metric-unit">条待处理</span>
            </p>
            <p v-else class="metric-empty">暂无待处理反馈</p>
            <small class="metric-time">读取于 {{ feedback.result.time }}（北京时间）</small>
          </template>
          <p v-else class="metric-status" :class="{ 'is-error': feedback.status === 'error' }">
            {{ feedback.status === 'error' ? '反馈读取失败，请重试' : '正在读取反馈…' }}
          </p>
        </div>
        <footer class="card-footer">
          <router-link class="card-link" :to="{ name: 'CaiyiDiscussion', query: { tab: 'feedback' } }">
            查看用户反馈
          </router-link>
        </footer>
      </el-card>

      <el-card v-if="canReadMonitor" class="summary-card" shadow="never">
        <header class="card-header">
          <h2>近 24 小时采集异常</h2>
          <el-button text type="primary" size="small" :loading="monitor.status === 'loading'" @click="monitor.reload">
            {{ monitor.status === 'error' ? '重试' : '刷新' }}
          </el-button>
        </header>
        <div class="summary-body">
          <template v-if="monitor.result">
            <p v-if="monitor.result.count" class="metric-line">
              <strong class="metric-value metric-value--danger">{{ monitor.result.count }}</strong>
              <span class="metric-unit">个渠道出现失败</span>
            </p>
            <p v-else class="metric-empty">暂无失败或部分异常的渠道</p>
            <small class="metric-time">概览更新于 {{ monitor.result.time }}（北京时间）</small>
          </template>
          <p v-else class="metric-status" :class="{ 'is-error': monitor.status === 'error' }">
            {{ monitor.status === 'error' ? '监控概览读取失败，请重试' : '正在读取监控概览…' }}
          </p>
        </div>
        <footer class="card-footer">
          <router-link class="card-link" :to="{ name: 'CaiyiMonitor' }">查看运行监控</router-link>
        </footer>
      </el-card>
    </section>

    <el-card class="shortcuts-card" shadow="never">
      <header class="card-header shortcuts-header">
        <h2>快捷入口</h2>
        <span v-if="shortcuts.length" class="shortcuts-count">{{ shortcuts.length }} 项可用</span>
      </header>
      <nav v-if="shortcuts.length" class="shortcuts-grid" aria-label="快捷入口">
        <router-link v-for="item in shortcuts" :key="item.name" class="shortcut-item" :to="item.to">
          <span class="shortcut-title">{{ item.title }}</span>
        </router-link>
      </nav>
      <p v-else class="shortcuts-empty">当前账号暂无可用的运营菜单</p>
    </el-card>
  </div>
</template>

<style scoped>
.workplace {
  display: grid;
  gap: 16px;
}

.workplace-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  padding: 18px 20px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.workplace-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 8px 16px;
  min-width: 0;
}

h1 {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.workplace-welcome {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.workplace-welcome span {
  font-weight: 500;
  color: var(--el-text-color-primary);
}

.summaries {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 320px), 1fr));
  gap: 16px;
}

.summary-card,
.shortcuts-card {
  border-color: var(--el-border-color-lighter);
  border-radius: 8px;
}

.summary-card :deep(.el-card__body),
.shortcuts-card :deep(.el-card__body) {
  display: flex;
  flex-direction: column;
  gap: 14px;
  height: 100%;
  padding: 20px;
  box-sizing: border-box;
}

.card-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  overflow-wrap: anywhere;
}

h2 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.summary-body {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
}

.metric-line {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px;
  margin: 0;
}

.metric-value {
  font-size: 28px;
  font-weight: 700;
  line-height: 1.2;
  font-variant-numeric: tabular-nums;
  color: var(--el-text-color-primary);
}

.metric-value--warning {
  color: var(--el-color-warning);
}

.metric-value--danger {
  color: var(--el-color-danger);
}

.metric-unit {
  font-size: 14px;
  color: var(--el-text-color-regular);
}

.metric-empty,
.metric-status,
.shortcuts-empty {
  margin: 0;
  font-size: 14px;
  line-height: 1.6;
  color: var(--el-text-color-regular);
}

.metric-status.is-error {
  color: var(--el-color-danger);
}

.metric-time {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.card-footer {
  padding-top: 12px;
  border-top: 1px solid var(--el-border-color-extra-light);
}

.card-link {
  display: inline-flex;
  align-items: center;
  font-size: 13px;
  font-weight: 500;
  color: var(--el-color-primary);
  text-decoration: none;
  transition: color 0.15s ease;
}

.card-link:hover,
.card-link:focus-visible {
  color: var(--el-color-primary-light-3);
  text-decoration: underline;
  outline: none;
}

.shortcuts-count {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.shortcuts-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(min(100%, 160px), 1fr));
  gap: 12px;
}

.shortcut-item {
  display: flex;
  align-items: center;
  justify-content: center;
  min-height: 48px;
  padding: 12px 14px;
  font-size: 14px;
  font-weight: 500;
  text-align: center;
  color: var(--el-text-color-primary);
  text-decoration: none;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    border-color 0.15s ease;
}

.shortcut-title {
  overflow-wrap: anywhere;
}

.shortcut-item:hover,
.shortcut-item:focus-visible {
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-color: var(--el-color-primary-light-7);
  outline: none;
}
</style>
