<script setup lang="ts">
import {
  getContext,
  getContextSource,
  type ContextRevision,
  type ContextSource,
  type LineupPlayers
} from '@/api/caiyi/intel'
import { beijingTime } from '../beijingTime'

const props = defineProps<{
  purpose: 'news' | 'confirmation'
  fixtureId: string
  lineups: ContextRevision[]
  disabled: boolean
  excludeDocumentId?: string
}>()
const emit = defineEmits<{ selected: [source?: ContextSource]; players: [lineup?: LineupPlayers] }>()
const needsOriginal = computed(() => props.purpose === 'confirmation')
const revision = shallowRef<number>()
const loading = shallowRef(false)
const error = shallowRef('')
let request = 0
onBeforeUnmount(() => request++)

async function load() {
  const id = props.fixtureId
  const version = revision.value
  const token = ++request
  if (needsOriginal.value) emit('selected')
  else emit('players')
  error.value = ''
  const match = props.lineups.find((item) => item.revision === version && item.kind === 'CONTEXT_LINEUPNEW')
  if (!version || !match || (needsOriginal.value && !match.hasOriginal)) {
    loading.value = false
    return
  }
  loading.value = true
  try {
    if (!needsOriginal.value) {
      const snapshot = await getContext(id, version)
      if (request !== token || id !== props.fixtureId || revision.value !== version) return
      const lineup: LineupPlayers | undefined = snapshot.records?.[0]
      if (
        snapshot.fixtureId !== id ||
        snapshot.records?.length !== 1 ||
        lineup?.fixtureId !== id ||
        lineup.revision !== version ||
        lineup.endpoint !== 'lineupnew'
      ) {
        error.value = '本场阵容版本不匹配，请重新选择。'
        return
      }
      emit('players', lineup)
      return
    }
    const source = await getContextSource(id, version)
    if (request !== token || id !== props.fixtureId || revision.value !== version) return
    if (
      source.fixtureId !== id ||
      source.revision !== version ||
      source.digestVerified !== true ||
      !source.document?.id ||
      !source.document.revision ||
      source.document.id === props.excludeDocumentId
    ) {
      error.value = '无法核实同场独立的阵容原件，请重新选择版本。'
      return
    }
    emit('selected', source)
  } catch {
    if (request === token) error.value = '阵容版本读取失败，请重试。'
  } finally {
    if (request === token) loading.value = false
  }
}
</script>

<template>
  <div>
    <el-select
      v-model="revision"
      class="!w-270px"
      aria-label="本场阵容版本"
      :placeholder="lineups.length ? '选择本场阵容版本' : '暂无本场阵容版本'"
      :disabled="disabled || !lineups.length"
      :loading="loading"
      filterable
      @change="load"
    >
      <el-option
        v-for="item in lineups"
        :key="item.revision"
        :value="item.revision"
        :disabled="needsOriginal && !item.hasOriginal"
        :label="`第 ${item.revision} 版 · ${beijingTime(item.collectedAt)}（北京时间）${needsOriginal && !item.hasOriginal ? ' · 无可核验原件' : ''}`"
      />
    </el-select>
    <div v-if="needsOriginal && lineups.length && !lineups.some((item) => item.hasOriginal)" role="status">
      名单确认需要可核验的独立原件。本场只有阵容记录，暂不能确认。
    </div>
    <div v-if="error" role="alert">
      {{ error }}
      <el-button link type="primary" :disabled="disabled || loading" @click="load"
        >重新读取</el-button
      >
    </div>
  </div>
</template>
