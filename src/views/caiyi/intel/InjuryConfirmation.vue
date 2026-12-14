<script setup lang="ts">
import type {
  ContextRevision,
  ContextSource,
  FactConfirmationInput,
  SourceEvidence
} from '@/api/caiyi/intel'
import LineupPicker from './LineupPicker.vue'

const props = defineProps<{
  fixtureId: string
  documentId: string
  injury: SourceEvidence
  side: 'home' | 'away'
  lineups: ContextRevision[]
  disabled: boolean
}>()
const emit = defineEmits<{ change: [input?: FactConfirmationInput] }>()
const lineup = shallowRef<ContextSource>()
const previousId = shallowRef('')
const selectedKey = shallowRef('')

function players(fact: SourceEvidence, field: 'sourcePlayerId' | 'playerId') {
  if (!Array.isArray(fact.value)) return []
  const members = fact.value
  return members.flatMap((member) => {
    const id = String(member?.[field] ?? '')
    const number = String(member?.shirtNumber ?? '')
    if (
      !/^[1-9]\d*$/.test(id) ||
      !number.trim() ||
      !member?.playerName ||
      members.filter((row) => String(row?.[field]) === id).length !== 1
    )
      return []
    return [{ id, number, label: `${member.playerName} · ${number} 号 · 编号 ${id}`, member }]
  })
}

const previousPlayers = computed(() => players(props.injury, 'sourcePlayerId'))
const previous = computed(() =>
  previousPlayers.value.find((player) => player.id === previousId.value)
)
const candidates = computed(() => {
  const facts = lineup.value?.normalizedEvidence ?? []
  return facts.flatMap((fact) => {
    const context = fact.sourceContext
    if (
      fact.confirmationState !== 'CONFIRMED_LINEUP' ||
      context?.side !== props.side ||
      String(context.isCurrent) !== '1' ||
      !context.declaredGameId ||
      !context.declaredTeamId ||
      !fact.sourceSpan ||
      facts.filter((item) => item.sourceSpan === fact.sourceSpan).length !== 1
    )
      return []
    // 两个来源的球员编号各自独立，按同队、同号缩小范围后仍须人工核对姓名。
    return players(fact, 'playerId')
      .filter(
        ({ number, member }) =>
          number === previous.value?.number &&
          String(member.gameId) === String(context.declaredGameId) &&
          String(member.teamId) === String(context.declaredTeamId)
      )
      .map((player) => ({
        key: JSON.stringify([fact.sourceSpan, player.id]),
        label: `${fact.label} · ${player.label}`,
        id: player.id,
        sourceSpan: fact.sourceSpan
      }))
  })
})
const selected = computed(() => candidates.value.find((item) => item.key === selectedKey.value))
const confirmation = computed<FactConfirmationInput | undefined>(() => {
  const source = lineup.value
  const player = selected.value
  if (!source || !previous.value || !player) return
  return {
    revision: source.revision,
    documentId: source.document.id,
    sourceSpan: player.sourceSpan,
    previousPlayerId: previous.value.id,
    confirmedPlayerId: player.id
  }
})
watch(confirmation, (input) => emit('change', input))

function selectLineup(source?: ContextSource) {
  selectedKey.value = ''
  lineup.value = source
}
</script>

<template>
  <div class="mb-2">
    <p>请核对两份原件中的姓名。列入名单仅确认首发或替补，伤情仍以原记录为准。</p>
    <div class="flex flex-wrap gap-2">
      <el-select
        v-model="previousId"
        :disabled="disabled"
        class="!w-300px"
        aria-label="原伤停球员"
        placeholder="选择原伤停球员"
        no-data-text="没有编号和球衣号码可核对的球员"
        @change="selectedKey = ''"
      >
        <el-option
          v-for="player in previousPlayers"
          :key="player.id"
          :value="player.id"
          :label="player.label"
        />
      </el-select>
      <LineupPicker
        purpose="confirmation"
        :fixture-id="fixtureId"
        :lineups="lineups"
        :disabled="disabled || !previous"
        :exclude-document-id="documentId"
        @selected="selectLineup"
      />
      <el-select
        v-if="lineup"
        v-model="selectedKey"
        :disabled="disabled"
        class="!w-400px"
        aria-label="确认名单中的同一球员"
        placeholder="核对并选择确认名单中的同一球员"
        no-data-text="未找到同队同号且比赛与球队编号一致的确认球员"
      >
        <el-option
          v-for="player in candidates"
          :key="player.key"
          :value="player.key"
          :label="player.label"
        />
      </el-select>
    </div>
    <p v-if="selected">确认片段 {{ selected.sourceSpan }}</p>
  </div>
</template>
