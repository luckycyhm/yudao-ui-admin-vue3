<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { beijingTime as time } from '../beijingTime'

const props = defineProps<{ fixtureId: string }>()
const message = useMessage()
const visible = ref(false)
const busy = ref(false)
const list = shallowRef<IntelApi.NewsGrant[]>([])
const form = reactive({ revision: undefined as number | undefined, until: '', reason: '' })

const selected = computed(() => list.value.find(item => item.revision === form.revision))
const authorizedCount = computed(() => list.value.filter(item => item.authorized).length)
const canUseMaxDeadline = computed(() => {
  const deadline = selected.value?.deadline
  if (!deadline || !selected.value?.canApprove) return false
  const formatted = time(deadline)
  const parsed = Date.parse(formatted.replace(' ', 'T') + '+08:00')
  return Number.isFinite(parsed) && parsed > Date.now() && parsed <= Date.parse(deadline)
})

function reset() {
  form.until = ''
  form.reason = ''
}

function applyMaxDeadline() {
  if (!selected.value?.deadline || busy.value) return
  form.until = time(selected.value.deadline)
}

async function open() {
  if (busy.value) return
  busy.value = true
  try {
    const data = await IntelApi.reviewableNews(props.fixtureId)
    if (data.fixtureId !== props.fixtureId)
      return message.error('报道与当前比赛不符，请重新读取')
    list.value = data.list
    form.revision = data.list.length === 1 ? data.list[0].revision : undefined
    reset()
    visible.value = true
  } finally {
    busy.value = false
  }
}

async function save(revoke: boolean) {
  const item = selected.value
  if (busy.value || !item || (revoke ? !item.authorized : !item.canApprove)) return
  const reason = form.reason.trim()
  if (!reason) return message.error('请填写本次操作依据')
  const expiresAt = revoke ? null : form.until?.replace(' ', 'T') + '+08:00'
  if (
    expiresAt &&
    (!Number.isFinite(Date.parse(expiresAt)) ||
      Date.parse(expiresAt) <= Date.now() ||
      !item.deadline ||
      Date.parse(expiresAt) > Date.parse(item.deadline))
  ) {
    return message.error('请填写当前时间之后、刷新截止之前的北京时间')
  }
  busy.value = true
  try {
    await IntelApi.setNewsGrant({
      fixtureId: props.fixtureId,
      revision: item.revision,
      expectedDecision: item.decisionId,
      reason,
      expiresAt
    })
    visible.value = false
    message.success(revoke ? '已撤销自动刷新' : '已保存刷新期限')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <div class="news-refresh-trigger">
    <el-button size="small" type="primary" plain :loading="busy" @click="open">
      管理本场报道自动刷新
    </el-button>

    <el-dialog
      v-model="visible"
      :title="`${fixtureId} · 报道自动刷新授权`"
      width="560"
      class="news-refresh-dialog"
      :close-on-click-modal="false"
      :close-on-press-escape="!busy"
      :show-close="!busy"
    >
      <el-empty
        v-if="!list.length"
        :image-size="64"
        description="暂无可刷新报道，请先在“比赛情报”页签中关联已核准新闻"
      />

      <div v-else class="news-grant-body">
        <div class="news-summary-bar" role="status">
          <span>比赛 <code>{{ fixtureId }}</code></span>
          <span>共关联 <strong>{{ list.length }}</strong> 篇报道，当前已授权 <strong>{{ authorizedCount }}</strong> 篇</span>
        </div>
        <p class="news-boundary-note">
          授权仅限本场原赛事、原阵容关联与原报道，截止不得晚于售止或开球；未获有效授权时不发起网络刷新，观点文章不纳入报道自动刷新。
        </p>

        <el-form label-position="top" :disabled="busy">
          <el-form-item label="选择同场已关联报道">
            <el-select
              v-model="form.revision"
              class="w-full"
              placeholder="请选择需要核定或撤销的报道版本"
              popper-class="news-grant-popper"
              @change="reset"
            >
              <el-option
                v-for="item in list"
                :key="item.revision"
                :value="item.revision"
                :label="`${item.title || '已关联报道'} · 版本 ${item.revision}${item.authorized ? ' · 已授权' : ''}`"
              >
                <div class="news-option">
                  <div class="news-option-main">
                    <span class="news-option-title">{{ item.title || '已关联报道' }}</span>
                    <el-tag size="small" :type="item.authorized ? 'success' : 'info'">
                      {{ item.authorized ? '已授权' : '未授权' }}
                    </el-tag>
                  </div>
                  <div class="news-option-sub">
                    版本 {{ item.revision }}
                    <template v-if="item.authorized && item.expiresAt"> · 有效期至 {{ time(item.expiresAt) }}</template>
                    <template v-else-if="item.deadline"> · 最晚可至 {{ time(item.deadline) }}</template>
                  </div>
                </div>
              </el-option>
            </el-select>
          </el-form-item>

          <template v-if="selected">
            <div class="news-selected-card" :class="{ 'is-authorized': selected.authorized }">
              <div class="news-card-head">
                <strong>{{ selected.title || '已关联报道' }}</strong>
                <el-tag size="small" :type="selected.authorized ? 'success' : 'info'">
                  {{ selected.authorized ? '自动刷新生效中' : '未授权自动刷新' }}
                </el-tag>
              </div>
              <div class="news-card-grid">
                <div>
                  <span>报道版本 / 决策号</span>
                  <strong>版本 {{ selected.revision }} · #{{ selected.decisionId }}</strong>
                </div>
                <div>
                  <span>当前授权至</span>
                  <strong>{{ selected.authorized ? time(selected.expiresAt) : '—' }}</strong>
                </div>
                <div>
                  <span>允许刷新上限</span>
                  <strong>{{ selected.deadline ? time(selected.deadline) : '—' }}</strong>
                </div>
                <div>
                  <span>最近核定时间</span>
                  <strong>{{ selected.recordedAt ? time(selected.recordedAt) : '尚无记录' }}</strong>
                </div>
              </div>
            </div>

            <el-form-item v-if="selected.canApprove" class="mt-12px">
              <template #label>
                <div class="news-label-row">
                  <span>新有效期至（北京时间，须晚于当前且不晚于 {{ time(selected.deadline) }}）</span>
                  <el-button
                    v-if="canUseMaxDeadline"
                    link
                    type="primary"
                    size="small"
                    :disabled="busy"
                    @click="applyMaxDeadline"
                  >
                    填入上限时间
                  </el-button>
                </div>
              </template>
              <el-date-picker
                v-model="form.until"
                type="datetime"
                class="!w-full"
                placeholder="选择授权截止的北京时间"
                value-format="YYYY-MM-DD HH:mm:ss"
              />
            </el-form-item>
            <el-alert
              v-else
              class="mt-12px"
              title="当前已过允许核准窗口或条件不满足，无法核准新的刷新时段"
              type="info"
              :closable="false"
            />

            <el-form-item
              v-if="selected.canApprove || selected.authorized"
              class="mt-12px"
              label="操作依据（必填，留存审计记录）"
            >
              <el-input
                v-model="form.reason"
                type="textarea"
                :rows="3"
                maxlength="500"
                show-word-limit
                placeholder="说明核准自动刷新或撤销授权的事实依据"
              />
            </el-form-item>
          </template>
        </el-form>
      </div>

      <template #footer>
        <div class="news-dialog-footer">
          <el-button :disabled="busy" @click="visible = false">关闭</el-button>
          <el-button
            v-if="selected?.authorized"
            type="danger"
            plain
            :loading="busy"
            :disabled="busy"
            @click="save(true)"
          >
            撤销授权
          </el-button>
          <el-button
            v-if="selected?.canApprove"
            type="primary"
            :disabled="busy || !form.until"
            :loading="busy"
            @click="save(false)"
          >
            {{ selected.authorized ? '更新授权期限' : '授权自动刷新' }}
          </el-button>
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<style scoped>
.news-refresh-trigger {
  display: inline-flex;
  align-items: center;
}
.w-full {
  width: 100%;
}
.mt-12px {
  margin-top: 12px;
}
.news-grant-body {
  font-variant-numeric: tabular-nums;
}
.news-summary-bar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  padding: 8px 12px;
  margin-bottom: 8px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 5px;
  font-size: 12px;
  color: var(--el-text-color-regular);
}
.news-boundary-note {
  margin: 0 0 12px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}
.news-summary-bar code {
  padding: 1px 6px;
  background: var(--el-bg-color);
  border-radius: 3px;
  color: var(--el-text-color-primary);
}
.news-selected-card {
  padding: 10px 12px;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  background: var(--el-fill-color-lighter);
}
.news-selected-card.is-authorized {
  border-color: var(--el-color-success-light-5);
  background: var(--el-color-success-light-9);
}
.news-card-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  margin-bottom: 8px;
  font-size: 13px;
}
.news-card-grid {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 8px 12px;
  padding: 8px 10px;
  background: var(--el-bg-color);
  border-radius: 4px;
  font-size: 12px;
}
.news-card-grid span {
  display: block;
  color: var(--el-text-color-secondary);
}
.news-card-grid strong {
  display: block;
  margin-top: 2px;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}
.news-label-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  width: 100%;
}
.news-dialog-footer {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 8px;
}
@media (max-width: 600px) {
  .news-card-grid {
    grid-template-columns: 1fr;
  }
}
</style>

<style>
.news-refresh-dialog {
  max-width: 94vw !important;
}
.news-grant-popper .el-select-dropdown__item {
  height: auto;
  padding-block: 6px;
  line-height: 1.45;
  white-space: normal;
}
.news-grant-popper .news-option {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-variant-numeric: tabular-nums;
}
.news-grant-popper .news-option-main {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
.news-grant-popper .news-option-title {
  font-weight: 500;
  overflow-wrap: anywhere;
}
.news-grant-popper .news-option-sub {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
</style>
