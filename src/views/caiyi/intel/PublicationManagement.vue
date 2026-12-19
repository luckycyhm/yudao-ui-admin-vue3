<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { useAppStore } from '@/store/modules/app'
import { beijingTime } from '../beijingTime'
import { usePageResults } from '../usePageResults'
const appStore = useAppStore()
const message = useMessage()
const detail = shallowRef<IntelApi.ReportPublication>()
const pageNo = ref(1),
  pageSize = ref(20),
  visible = ref(false),
  saving = ref(false),
  reason = ref('')
const labels: Record<string, string> = {
  ACTIVE: '有效',
  HIDDEN: '管理下架',
  EXPIRED: '已到期',
  REVOKED: '本人已撤销'
}
const linkStateTagType = (state?: string): 'success' | 'danger' | 'warning' | 'info' => {
  if (state === 'ACTIVE') return 'success'
  if (state === 'HIDDEN') return 'danger'
  if (state === 'EXPIRED') return 'warning'
  return 'info'
}
const { rows, total, loading, load, readError } = usePageResults(
  () => ({ pageNo: pageNo.value, pageSize: pageSize.value }),
  IntelApi.getPublications
)
const open = async (id: string) => {
  detail.value = await IntelApi.getPublication(id)
  reason.value = ''
  visible.value = true
}
const save = async () => {
  if (!detail.value || !reason.value.trim()) {
    message.error('请填写本次操作原因')
    return
  }
  saving.value = true
  try {
    detail.value = await IntelApi.moderatePublication({
      id: detail.value.id,
      action: detail.value.state === 'HIDDEN' ? 'RESTORE' : 'HIDE',
      reason: reason.value
    })
    reason.value = ''
    message.success('公开状态已保存，历史报告和记录保留')
    await load()
  } finally {
    saving.value = false
  }
}
onMounted(load)
</script>

<template>
  <section class="publication-mgmt" aria-label="公开报告摘要管理">
    <el-alert
      title="下架作用于同一报告版本的所有链接及封面；用户不能靠新建链接绕过。已撤销或到期的链接不会因恢复公开而重新有效。"
      type="info"
      :closable="false"
      class="mb-12px"
    />
    <div class="toolbar">
      <h4 class="section-heading">公开报告摘要</h4>
      <el-button :loading="loading" @click="load">刷新公开内容</el-button>
    </div>
    <el-alert v-if="readError" type="error" :closable="false" :title="readError" class="mb-12px">
      <el-button link type="primary" @click="load">重新读取</el-button>
    </el-alert>
    <el-table v-else v-loading="loading" :data="rows" size="small" border stripe>
      <el-table-column label="标题" min-width="280">
        <template #default="{ row }">
          <span class="pub-title">{{ row.snapshot.title }}</span>
        </template>
      </el-table-column>
      <el-table-column label="报告版本" prop="reportVersion" width="96" align="center" />
      <el-table-column label="会员" prop="ownerId" width="145" />
      <el-table-column label="公开状态" width="110" align="center">
        <template #default="{ row }">
          <el-tag size="small" :type="row.state === 'HIDDEN' ? 'danger' : 'success'">
            {{ row.state === 'HIDDEN' ? '已下架' : '允许公开' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column label="有效链接" width="96" align="right">
        <template #default="{ row }">{{
          row.links.filter((link) => link.state === 'ACTIVE').length
        }}</template>
      </el-table-column>
      <el-table-column
        label="操作"
        width="128"
        :fixed="appStore.getMobile ? false : 'right'"
        align="center"
      >
        <template #default="{ row }">
          <el-button type="primary" link @click="open(row.id)">查看与管理</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <div class="table-empty">
          <span>{{ loading ? '正在读取发布记录…' : '暂无发布记录' }}</span>
        </div>
      </template>
    </el-table>
    <div v-if="total" class="pager-row">
      <Pagination
        v-model:page="pageNo"
        v-model:limit="pageSize"
        :total="total"
        @pagination="load"
      />
    </div>
  </section>

  <Dialog v-model="visible" title="公开摘要与发布历史" width="900">
    <section v-if="detail" class="publication-body">
      <div class="pub-header-card">
        <div class="pub-header-top">
          <h3>{{ detail.snapshot.title }}</h3>
          <el-tag size="small" :type="detail.state === 'HIDDEN' ? 'danger' : 'success'">
            {{ detail.state === 'HIDDEN' ? '已下架' : '允许公开' }}
          </el-tag>
        </div>
        <div class="pub-meta">
          <span>报告 <code>{{ detail.reportId }}</code> / 第 {{ detail.reportVersion }} 版</span>
          <span>比赛 <code>{{ detail.snapshot.fixtureId }}</code></span>
          <span>第 {{ detail.revision }} 次发布记录</span>
        </div>
        <p class="pub-summary">{{ detail.snapshot.summary }}</p>
        <p v-if="detail.reason" class="pub-reason">原因：{{ detail.reason }}</p>
      </div>

      <el-form v-hasPermi="['caiyi:ops:update']" label-position="top" class="moderate-form">
        <el-form-item label="本次原因">
          <el-input
            v-model="reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="填写下架或恢复公开的原因"
          />
        </el-form-item>
      </el-form>

      <h4 class="section-heading mt-16px">已创建链接（{{ detail.links.length }}）</h4>
      <el-scrollbar max-height="230px" class="scroll-list">
        <div v-if="!detail.links.length" class="empty-note">暂无已创建链接</div>
        <section v-for="link in detail.links" :key="link.token" class="list-card">
          <div class="list-card-head">
            <el-tag size="small" :type="linkStateTagType(link.state)">
              {{ labels[link.state] || link.state }}
            </el-tag>
            <span class="list-card-time">
              {{ link.expiresAt ? '到期 ' + beijingTime(link.expiresAt) + '（北京时间）' : '不设到期' }}
            </span>
          </div>
          <a :href="link.url" target="_blank" rel="noopener" class="link-url">{{ link.url }}</a>
        </section>
      </el-scrollbar>

      <h4 class="section-heading mt-16px">发布状态历史（{{ detail.history.length }}）</h4>
      <el-scrollbar max-height="250px" class="scroll-list">
        <div v-if="!detail.history.length" class="empty-note">暂无发布状态历史</div>
        <section v-for="item in detail.history" :key="item.revision" class="list-card">
          <div class="list-card-head">
            <strong>第 {{ item.revision }} 次记录 · {{ item.snapshot.state }}</strong>
            <span class="list-card-time">{{ beijingTime(item.createdAt) }}（北京时间）</span>
          </div>
          <p class="history-reason">{{ item.reason }}</p>
          <small class="history-actor">
            {{ item.actorType === 'ADMIN' ? '管理员' : '会员' }} {{ item.actorId }} · {{ item.ref }}
          </small>
        </section>
      </el-scrollbar>
    </section>
    <template #footer>
      <el-button @click="visible = false">关闭</el-button>
      <el-button
        v-hasPermi="['caiyi:ops:update']"
        :type="detail?.state === 'HIDDEN' ? 'primary' : 'danger'"
        :loading="saving"
        @click="save"
      >
        {{ detail?.state === 'HIDDEN' ? '恢复本版公开' : '下架本版全部链接' }}
      </el-button>
    </template>
  </Dialog>
</template>

<style scoped>
.publication-mgmt {
  color: var(--caiyi-ink-secondary);
  font-variant-numeric: tabular-nums;
}

.toolbar {
  display: flex;
  margin-bottom: 12px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.section-heading {
  display: flex;
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--caiyi-ink);
  align-items: center;
  gap: 8px;
}

.section-heading::before {
  display: inline-block;
  width: 3px;
  height: 14px;
  background: var(--el-color-primary);
  border-radius: 999px;
  content: '';
  flex-shrink: 0;
}

.publication-mgmt :deep(.el-table) {
  overflow: hidden;
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  font-variant-numeric: tabular-nums;
}

.publication-mgmt :deep(.el-table th.el-table__cell) {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.01em;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-surface-muted);
}

.pub-title {
  font-weight: 500;
  color: var(--caiyi-ink);
}

.pager-row {
  display: flex;
  margin-top: 12px;
  justify-content: flex-end;
}

.publication-body {
  color: var(--caiyi-ink-secondary);
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}

.pub-header-card {
  padding: 16px 18px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.pub-header-top {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.pub-header-top h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--caiyi-ink);
}

.pub-meta {
  display: flex;
  margin-top: 8px;
  font-size: 12.5px;
  color: var(--caiyi-ink-muted);
  flex-wrap: wrap;
  gap: 6px 14px;
}

.pub-meta code {
  padding: 1px 6px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  color: var(--caiyi-ink);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.pub-summary {
  padding: 12px 14px;
  margin: 10px 0 0;
  font-size: 13px;
  line-height: 1.6;
  color: var(--caiyi-ink);
  white-space: pre-wrap;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.pub-reason {
  margin: 8px 0 0;
  font-size: 12.5px;
  color: var(--caiyi-ink-muted);
}

.moderate-form {
  padding: 14px 16px;
  margin-top: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.moderate-form :deep(.el-form-item:last-of-type) {
  margin-bottom: 0;
}

.scroll-list {
  margin-top: 8px;
}

.list-card {
  padding: 12px 14px;
  margin-bottom: 8px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
}

.list-card-head {
  display: flex;
  font-size: 12.5px;
  color: var(--caiyi-ink);
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
}

.list-card-time {
  font-size: 12px;
  color: var(--caiyi-ink-muted);
}

.link-url {
  display: inline-block;
  margin-top: 6px;
  font-size: 12.5px;
  color: var(--el-color-primary);
  word-break: break-all;
}

.history-reason {
  margin: 6px 0 4px;
  font-size: 13px;
  line-height: 1.55;
  color: var(--caiyi-ink-secondary);
}

.history-actor {
  font-size: 12px;
  color: var(--caiyi-ink-muted);
}

.empty-note {
  padding: 8px 4px;
  font-size: 12.5px;
  color: var(--caiyi-ink-muted);
}

.mb-12px {
  margin-bottom: 12px;
}

.mt-16px {
  margin-top: 16px;
}
</style>
