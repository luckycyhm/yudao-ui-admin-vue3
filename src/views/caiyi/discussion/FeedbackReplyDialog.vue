<script setup lang="ts">
import { ElMessageBox } from 'element-plus'
import { checkPermi } from '@/utils/permission'
import * as DiscussionApi from '@/api/caiyi/discussion'
import * as IntelApi from '@/api/caiyi/intel'
import { beijingTime } from '../beijingTime'

const props = defineProps<{
  feedbackId: string
  labels: Record<string, string>
}>()
const emit = defineEmits<{ close: []; saved: [] }>()
const message = useMessage()
const canReply = checkPermi(['caiyi:ops:update'])
const detail = shallowRef<DiscussionApi.FeedbackDetail>()
const latest = shallowRef<DiscussionApi.FeedbackDetail>()
const corrections = shallowRef<IntelApi.ReportCorrection[]>([])
const correctionId = ref<number>()
const state = ref<'PROCESSING' | 'RESOLVED'>('PROCESSING')
const reply = ref('')
const loading = ref(false)
const saving = ref(false)
const warning = ref('')
const reportUnavailable = ref(false)
const changed = computed(() => {
  const value = detail.value
  if (!value) return false
  return reply.value.trim() !== (value.reply || '') ||
    state.value !== (value.state === 'RESOLVED' ? 'RESOLVED' : 'PROCESSING') ||
    correctionId.value !== (value.correctionId ?? undefined)
})

function sync(value: DiscussionApi.FeedbackDetail, keepReply = false) {
  detail.value = value
  latest.value = undefined
  warning.value = ''
  state.value = value.state === 'RESOLVED' ? 'RESOLVED' : 'PROCESSING'
  if (!keepReply) reply.value = value.reply || ''
  correctionId.value = value.correctionId ?? undefined
}

async function open() {
  loading.value = true
  try {
    const record = await DiscussionApi.feedbackDetail(props.feedbackId)
    sync(record)
    if (record.reportId && record.reportVersion && canReply && checkPermi(['caiyi:entity:query'])) {
      try {
        corrections.value = (await IntelApi.getReport(record.reportId, record.reportVersion)).corrections
      } catch {
        reportUnavailable.value = true
      }
    }
  } catch {
    warning.value = '暂时无法读取反馈，请重试。'
  } finally {
    loading.value = false
  }
}

async function close() {
  if (saving.value) return
  if (changed.value) {
    try {
      await ElMessageBox.confirm('关闭会丢弃本次编辑，已发布的回复不受影响。', '放弃本次编辑？', {
        confirmButtonText: '放弃编辑', cancelButtonText: '继续编辑', type: 'warning'
      })
    } catch { return }
  }
  emit('close')
}

async function save() {
  const current = detail.value
  const text = reply.value.trim()
  if (!current || !canReply || saving.value || latest.value || !changed.value || !text) return
  saving.value = true
  warning.value = ''
  try {
    const saved = await DiscussionApi.handleFeedback({
      id: current.id, expectedRevision: current.revision, correctionId: correctionId.value,
      state: state.value, reply: text
    })
    sync(saved)
    message.success('回复已保存，会员可以查看最新进展')
    emit('saved')
  } catch {
    warning.value = '未确认保存结果。已保留草稿，可再次保存。'
    // 保存结果不确定时按当前编号读回，断线和并发编辑都不自动重发。
    const readback = await DiscussionApi.feedbackDetail(current.id).catch(() => null)
    if (!readback || readback.revision <= current.revision) return
    if (readback.reply === text && readback.state === state.value &&
        (readback.correctionId ?? undefined) === correctionId.value) {
      sync(readback)
      message.success('已核对最新记录，回复已保存')
    } else {
      latest.value = readback
      warning.value = ''
    }
    emit('saved')
  } finally {
    saving.value = false
  }
}
onMounted(open)
</script>

<template>
  <el-dialog
    :model-value="true" :title="canReply ? '反馈处理' : '反馈记录'" width="min(760px, 94vw)"
    top="6vh" :close-on-click-modal="false" :before-close="close" :show-close="!saving" append-to-body
  >
    <div v-loading="loading" class="feedback-detail">
      <el-alert v-if="warning" type="warning" show-icon :closable="false" :title="warning">
        <el-button v-if="!detail" link type="primary" @click="open">重新加载</el-button>
      </el-alert>
      <template v-if="detail">
        <section class="dialog-context-card">
          <div class="feedback-title">
            <strong>{{ detail.category || '未分类' }}</strong>
            <el-tag
              size="small"
              :type="detail.state === 'PENDING' ? 'warning' : detail.state === 'RESOLVED' ? 'success' : 'primary'"
            >
              {{ labels[detail.state] }}
            </el-tag>
            <span class="feedback-owner">{{ detail.ownerId }} · {{ beijingTime(detail.createdAt) }}（北京时间）</span>
          </div>
          <p class="feedback-body">{{ detail.body }}</p>
          <div class="feedback-meta-grid">
            <span>反馈编号 {{ detail.id }}</span>
            <span v-if="detail.fixtureId">比赛 {{ detail.fixtureId }}</span>
            <span v-if="detail.reportId">报告 {{ detail.reportId }} · 第 {{ detail.reportVersion }} 版</span>
          </div>
          <div v-if="detail.attachment" class="feedback-attachment">
            <span>会员提供的链接 · {{ detail.attachment.name }}</span>
            <code>{{ detail.attachment.url }}</code>
          </div>
        </section>

        <el-alert v-if="reportUnavailable" :closable="false" type="warning" show-icon title="暂时无法读取更正记录，保存时会保留原关联。" />

        <section v-if="latest" class="feedback-conflict" role="alert">
          <div class="conflict-head">
            <strong>有新的处理记录，尚未覆盖你的草稿</strong>
            <span>第 {{ latest.revision }} 次 · {{ labels[latest.state] }} · {{ beijingTime(latest.updatedAt) }}</span>
          </div>
          <p class="feedback-reply">{{ latest.reply }}</p>
          <div class="conflict-actions">
            <el-button type="primary" plain size="small" @click="sync(latest, true)">沿用最新状态，保留我的回复</el-button>
            <el-button size="small" @click="sync(latest)">采用最新记录，放弃草稿</el-button>
          </div>
        </section>

        <el-form v-if="canReply" label-position="top" class="feedback-form" :disabled="saving || !!latest">
          <el-form-item label="处理状态">
            <el-radio-group v-model="state">
              <el-radio-button value="PROCESSING">处理中</el-radio-button>
              <el-radio-button value="RESOLVED">已处理</el-radio-button>
            </el-radio-group>
          </el-form-item>
          <el-form-item v-if="corrections.length" label="关联本版已有更正">
            <el-select v-model="correctionId" class="w-full" placeholder="选择已保存的报告更正">
              <el-option v-for="item in corrections" :key="item.id"
                :label="'更正 ' + item.id + ' · ' + item.explanation" :value="item.id" />
            </el-select>
          </el-form-item>
          <el-form-item label="回复会员">
            <el-input v-model="reply" type="textarea" :rows="3" maxlength="1000" show-word-limit
              placeholder="说明进展、处理结果和会员可以采取的下一步" />
          </el-form-item>
          <div class="feedback-ref">保存后会员可见。请勿填写内部备注。关联更正不会改写原报告。</div>
        </el-form>

        <section class="history-section">
          <h4 class="section-title">处理历史 · 共 {{ detail.history.length }} 次</h4>
          <div class="history-list">
            <section v-for="item in detail.history" :key="item.revision" class="feedback-history">
              <div class="history-head">
                <strong>第 {{ item.revision }} 次</strong>
                <el-tag
                  size="small"
                  :type="item.snapshot.state === 'PENDING' ? 'warning' : item.snapshot.state === 'RESOLVED' ? 'success' : 'primary'"
                >
                  {{ labels[item.snapshot.state] }}
                </el-tag>
                <span class="history-time">{{ beijingTime(item.createdAt) }}</span>
              </div>
              <p class="feedback-reply">{{ item.snapshot.reply || '会员已提交，等待处理' }}</p>
              <small v-if="item.snapshot.correctionId" class="history-ref">关联更正 {{ item.snapshot.correctionId }}</small>
            </section>
          </div>
        </section>
      </template>
    </div>
    <template #footer>
      <el-button :disabled="saving" @click="close">关闭</el-button>
      <el-button v-if="canReply" type="primary" :loading="saving"
        :disabled="loading || !!latest || !reply.trim() || !changed" @click="save">保存处理回复</el-button>
    </template>
  </el-dialog>
</template>

<style scoped>
.feedback-detail {
  display: flex;
  max-height: 68vh;
  min-height: 115px;
  overflow-y: auto;
  line-height: 1.6;
  flex-direction: column;
  gap: 14px;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}

.dialog-context-card {
  display: flex;
  padding: 14px 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-direction: column;
  gap: 10px;
}

.feedback-title {
  display: flex;
  gap: 8px 10px;
  align-items: center;
  flex-wrap: wrap;
}

.feedback-title strong {
  font-size: 15px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.feedback-owner,
.feedback-ref {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.feedback-body {
  padding: 12px 14px;
  margin: 0;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.feedback-meta-grid {
  display: flex;
  font-size: 12px;
  color: var(--el-text-color-regular);
  flex-wrap: wrap;
  gap: 4px 16px;
}

.feedback-attachment {
  display: flex;
  padding: 10px 12px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: var(--el-bg-color);
  border: 1px dashed var(--caiyi-border-strong);
  border-radius: 10px;
  flex-direction: column;
  gap: 4px;
}

.feedback-attachment code {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  color: var(--el-text-color-primary);
  word-break: break-all;
}

.feedback-reply {
  margin: 6px 0 0;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
}

.feedback-conflict {
  display: flex;
  padding: 14px 16px;
  background: var(--caiyi-amber-soft);
  border: 1px solid var(--caiyi-amber);
  border-radius: 12px;
  flex-direction: column;
  gap: 8px;
}

.conflict-head {
  display: flex;
  font-size: 13px;
  color: var(--caiyi-amber);
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 4px 12px;
}

.conflict-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.feedback-form {
  padding: 14px 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.history-section {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.section-title {
  margin: 0;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.history-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.feedback-history {
  padding: 12px 14px;
  font-size: 13px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.history-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px 8px;
}

.history-time {
  margin-left: auto;
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.history-ref {
  display: inline-block;
  padding: 2px 8px;
  margin-top: 6px;
  font-size: 12px;
  color: var(--caiyi-ink-secondary);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 6px;
}
</style>
