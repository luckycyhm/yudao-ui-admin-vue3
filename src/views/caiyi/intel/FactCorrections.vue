<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { beijingTime } from '../beijingTime'
import InjuryConfirmation from './InjuryConfirmation.vue'

const props = defineProps<{
  fixtureId: string
  revision: number
  documentId: string
  canEdit: boolean
  evidence: IntelApi.SourceEvidence[]
  associations: NonNullable<IntelApi.ContextSource['entityAssociations']>
  lineups: IntelApi.ContextRevision[]
}>()
const span = shallowRef<string>()
const history = shallowRef<IntelApi.FactRevision[]>([])
const reports = shallowRef<IntelApi.FactReport[]>([])
const total = shallowRef(0)
const page = shallowRef(1)
const value = shallowRef('')
const reason = shallowRef('')
const loading = shallowRef(false)
const ready = shallowRef(false)
const error = shallowRef('')
const confirming = shallowRef(false)
const confirmation = shallowRef<IntelApi.FactConfirmationInput>()
let active = true
onBeforeUnmount(() => { active = false })
const message = useMessage()
const facts = computed(() => props.evidence.filter(
  (fact) => props.evidence.filter((item) => item.sourceSpan === fact.sourceSpan).length === 1
))
const selected = computed(() => facts.value.find((item) => item.sourceSpan === span.value))
const injurySide = computed(() => {
  const fact = selected.value
  if (fact?.confirmationState !== 'SOURCE_INJURY_LISTING') return
  const teams = props.associations.filter(team => team.evidenceId === fact.id
    && team.evidenceRevision === fact.revision && team.entityRef && ['home', 'away'].includes(team.side))
  return teams.length === 1 ? teams[0].side : undefined
})
const locator = computed<IntelApi.FactLocator | undefined>(() => selected.value && ({
  fixtureId: props.fixtureId, revision: props.revision, documentId: props.documentId, sourceSpan: selected.value.sourceSpan
}))
const show = (input: unknown) => JSON.stringify(input, null, 2) ?? ''

function selectConfirmation(input?: IntelApi.FactConfirmationInput) {
  confirmation.value = input
  reason.value = ''
}

async function load(reset = false, saved = false) {
  const key = locator.value
  if (!key) return
  error.value = ''
  if (reset) {
    page.value = 1
    reason.value = ''
    confirming.value = false
    confirmation.value = undefined
    ready.value = false
  }
  loading.value = true
  try {
    const [versions, affected] = await Promise.all([
      reset ? IntelApi.factHistory(key) : Promise.resolve(undefined),
      IntelApi.factReports({ ...key, pageNo: page.value })
    ])
    if (!active || key !== locator.value) return
    reports.value = affected.list
    total.value = affected.total
    if (versions) {
      history.value = versions
      value.value = show(versions.length ? versions[0].corrected_value : selected.value?.value)
      ready.value = true
    }
  } catch {
    if (!active || key !== locator.value) return
    reports.value = []
    error.value = saved ? '更正已保存，历史与受影响报告刷新失败，请重新读取。'
      : reset ? '更正历史或受影响报告读取失败，请重新读取。' : '受影响报告读取失败，请重新读取。'
  } finally {
    loading.value = false
  }
}

async function earlierHistory() {
  const key = locator.value
  const oldest = history.value.at(-1)
  if (!key || loading.value || !oldest || oldest.version <= 1) return
  loading.value = true
  error.value = ''
  try {
    const versions = await IntelApi.factHistory({ ...key, pageNo: history.value.length / 20 + 1 })
    if (!active || key !== locator.value) return
    if (versions[0]?.version !== oldest.version - 1) {
      error.value = '更正历史已变化，请重新读取。'
      return
    }
    history.value = [...history.value, ...versions]
  } catch {
    error.value = '更早的更正历史读取失败，请重试。'
  } finally {
    loading.value = false
  }
}

async function save() {
  const key = locator.value
  if (!key || !props.canEdit || loading.value || !ready.value || !reason.value.trim()) return
  let edit: IntelApi.FactEdit
  if (confirming.value) {
    if (!injurySide.value || !confirmation.value) return
    edit = { confirmation: confirmation.value }
  } else {
    try {
      edit = { correctedValue: JSON.parse(value.value) }
    } catch {
      message.error('更正值须为有效 JSON')
      return
    }
  }
  loading.value = true
  error.value = ''
  try {
    const expectedVersion = history.value[0]?.version ?? 0
    const result = await IntelApi.correctFact({ ...key, expectedVersion, ...edit, reason: reason.value.trim() })
    if (!active || key !== locator.value) return
    if (result.version !== expectedVersion + 1) throw new Error('更正版本不一致')
    const saved = result.confirmation
    const input = edit.confirmation
    if (input && (saved?.source.fixtureId !== key.fixtureId || saved.source.contextRevision !== input.revision
      || saved.source.documentId !== input.documentId || saved.source.sourceSpan !== input.sourceSpan
      || saved.previousPlayerId !== input.previousPlayerId || saved.confirmedPlayerId !== input.confirmedPlayerId)) {
      throw new Error('确认名单与提交的原件或球员不一致')
    }
    message.success('事实更正已保存')
    await load(true, true)
  } catch {
    if (active && key === locator.value) error.value = '未能确认更正是否保存，请重新读取并核对版本后再提交。'
  } finally {
    loading.value = false
  }
}
</script>

<template>
  <section v-if="facts.length" class="fact-corrections" aria-label="固定事实更正">
    <header class="correction-head">
      <h3 class="correction-title">固定事实更正</h3>
      <div class="correction-toolbar">
        <el-select
          v-model="span"
          class="fact-span-select"
          :disabled="loading"
          aria-label="选择证据片段"
          placeholder="选择证据片段"
          @change="load(true)"
        >
          <el-option
            v-for="fact in facts"
            :key="fact.sourceSpan"
            :value="fact.sourceSpan"
            :label="fact.label + ' · ' + fact.sourceSpan"
          />
        </el-select>
        <el-button v-if="selected" :disabled="loading" @click="load(true)">重新读取</el-button>
      </div>
    </header>

    <el-alert v-if="error" :title="error" type="error" :closable="false" class="mt-10px" />

    <div v-if="selected && ready" v-loading="loading" class="correction-body">
      <div class="original-card">
        <p class="sub-heading">原件值</p>
        <pre class="code-box">{{ show(selected.value) }}</pre>
      </div>

      <template v-if="history.length">
        <h4 class="section-heading">更正历史（{{ history.length }}）</h4>
        <el-table :data="history" row-key="id" size="small" border>
          <el-table-column prop="version" label="版本" width="70" align="center" />
          <el-table-column label="更正前" min-width="180">
            <template #default="{ row }">
              <pre class="cell-json">{{ show(row.previous_value) }}</pre>
            </template>
          </el-table-column>
          <el-table-column label="更正后" min-width="180">
            <template #default="{ row }">
              <pre class="cell-json">{{ show(row.corrected_value) }}</pre>
            </template>
          </el-table-column>
          <el-table-column label="确认名单与来源" min-width="255">
            <template #default="{ row }">
              <div v-if="row.confirmation" class="confirm-meta">
                <div class="confirm-meta-title">
                  {{ row.confirmation.side === 'home' ? '主队' : '客队' }}
                  {{ row.confirmation.shirtNumber }} 号 {{ row.confirmation.playerName }} ·
                  {{ row.confirmation.substitute ? '替补' : '首发' }}
                </div>
                <div>
                  原伤停编号 {{ row.confirmation.previousPlayerId }} · 名单编号
                  {{ row.confirmation.confirmedPlayerId }}
                </div>
                <div>
                  原伤停更新时间（原值）{{ row.confirmation.previousSourceUpdatedAt ?? '—' }}
                </div>
                <div>
                  {{ row.confirmation.source.sourceKey }} · 第
                  {{ row.confirmation.source.contextRevision }} 版
                </div>
                <div>
                  原件 {{ row.confirmation.source.documentId }} ·
                  {{ row.confirmation.source.sourceSpan }}
                </div>
                <div>采集（北京时间）{{ beijingTime(row.confirmation.source.collectedAt) }}</div>
                <div>发布（北京时间）{{ beijingTime(row.confirmation.source.publishedAt) }}</div>
              </div>
              <span v-else class="text-muted">—</span>
            </template>
          </el-table-column>
          <el-table-column prop="reason" label="理由" min-width="160" />
        </el-table>
        <div v-if="history[history.length - 1].version > 1" class="mt-8px">
          <el-button size="small" :disabled="loading" @click="earlierHistory">
            查看更多更正
          </el-button>
        </div>
      </template>

      <div v-if="canEdit" class="edit-panel">
        <div v-if="injurySide" class="edit-toggle">
          <el-checkbox v-model="confirming" :disabled="loading" @change="selectConfirmation()">
            引用同场确认名单
          </el-checkbox>
        </div>
        <InjuryConfirmation
          v-if="confirming && injurySide"
          :fixture-id="fixtureId"
          :document-id="documentId"
          :injury="selected"
          :side="injurySide"
          :lineups="lineups"
          :disabled="loading"
          @change="selectConfirmation"
        />
        <el-input
          v-else
          v-model="value"
          :disabled="loading"
          type="textarea"
          :rows="4"
          aria-label="更正值（JSON）"
          placeholder="更正值（JSON）"
          class="edit-field"
        />
        <div class="edit-submit-row">
          <el-input
            v-model="reason"
            class="edit-reason-input"
            :disabled="loading || (confirming && !confirmation)"
            maxlength="128"
            show-word-limit
            aria-label="更正理由"
            placeholder="更正理由（必填）"
          />
          <el-button
            type="primary"
            :disabled="loading || !reason.trim() || (confirming && !confirmation)"
            @click="save"
          >
            {{ confirming ? '保存名单确认' : '保存更正' }}
          </el-button>
        </div>
      </div>

      <h4 class="section-heading">受影响报告（{{ total }}）</h4>
      <el-table v-if="total" :data="reports" size="small" border>
        <el-table-column prop="reportId" label="报告 ID" min-width="220" />
        <el-table-column prop="version" label="固定版本" width="110" align="center" />
        <el-table-column label="当前版本" width="110" align="center">
          <template #default="{ row }">
            <el-tag size="small" :type="row.current ? 'success' : 'info'">
              {{ row.current ? '是' : '否' }}
            </el-tag>
          </template>
        </el-table-column>
      </el-table>
      <p v-else class="empty-note">当前片段暂无受影响报告。</p>
      <div v-if="total > 20" class="pager-row">
        <el-pagination
          v-model:current-page="page"
          :page-size="20"
          :total="total"
          :disabled="loading"
          layout="prev, pager, next"
          @current-change="load()"
        />
      </div>
    </div>
  </section>
</template>

<style scoped>
.fact-corrections {
  margin-block: 12px 16px;
  padding: 14px 16px;
  border-radius: 8px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-light);
  color: var(--el-text-color-regular);
  font-variant-numeric: tabular-nums;
}

.correction-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 12px;
}

.correction-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.correction-title::before {
  content: '';
  display: inline-block;
  width: 3px;
  height: 14px;
  border-radius: 2px;
  background: var(--el-color-primary);
  flex-shrink: 0;
}

.correction-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  flex: 1 1 280px;
  justify-content: flex-end;
}

.fact-span-select {
  width: min(380px, 100%);
}

.correction-body {
  margin-top: 12px;
}

.original-card {
  padding: 10px 12px;
  border-radius: 6px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
}

.sub-heading {
  margin: 0 0 6px;
  font-size: 12.5px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.code-box,
.cell-json {
  margin: 0;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
  font-size: 12px;
  line-height: 1.55;
  color: var(--el-text-color-primary);
}

.code-box {
  max-height: 220px;
  overflow: auto;
}

.cell-json {
  max-height: 160px;
  overflow: auto;
}

.section-heading {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-block: 14px 8px;
  font-size: 13.5px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.section-heading::before {
  content: '';
  display: inline-block;
  width: 3px;
  height: 13px;
  border-radius: 2px;
  background: var(--el-color-primary);
  flex-shrink: 0;
}

.fact-corrections :deep(.el-table) {
  border-radius: 6px;
  overflow: hidden;
  border: 1px solid var(--el-border-color-lighter);
}

.fact-corrections :deep(.el-table th.el-table__cell) {
  background: var(--el-fill-color-light);
  color: var(--el-text-color-primary);
  font-weight: 600;
}

.confirm-meta {
  font-size: 12px;
  line-height: 1.55;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.confirm-meta-title {
  font-weight: 600;
  color: var(--el-text-color-primary);
  margin-bottom: 2px;
}

.text-muted {
  color: var(--el-text-color-secondary);
}

.edit-panel {
  margin-top: 12px;
  padding: 12px 14px;
  border-radius: 8px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-light);
}

.edit-toggle {
  margin-bottom: 8px;
}

.edit-field {
  margin-bottom: 10px;
}

.edit-submit-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 10px;
}

.edit-reason-input {
  flex: 1 1 280px;
  min-width: 0;
}

.empty-note {
  margin: 4px 0 0;
  font-size: 12.5px;
  color: var(--el-text-color-secondary);
}

.pager-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 10px;
}

.mt-8px {
  margin-top: 8px;
}

.mt-10px {
  margin-top: 10px;
}

@media (max-width: 768px) {
  .fact-corrections {
    padding: 10px 12px;
  }

  .correction-toolbar {
    justify-content: flex-start;
    width: 100%;
  }

  .fact-span-select {
    width: 100%;
  }

  .edit-panel {
    padding: 10px 12px;
  }
}
</style>
