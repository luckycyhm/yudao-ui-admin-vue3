<script setup lang="ts">
import type {
  ContextRevision,
  LineupPlayers,
  FootballArticleBinding,
  SourcePlayer
} from '@/api/caiyi/intel'
import LineupPicker from './LineupPicker.vue'

const props = defineProps<{
  fixtureId: string
  lineups: ContextRevision[]
  history: ContextRevision[]
  disabled: boolean
}>()
const emit = defineEmits<{ bind: [input: FootballArticleBinding, entityRef: string] }>()
const message = useMessage()
const lineup = shallowRef<LineupPlayers>()
const sourcePlayerId = shallowRef('')
const url = shallowRef('')
const alias = shallowRef('')
const reason = shallowRef('')
const originalRevision = shallowRef<number>()
const reprint = computed(() => url.value.trim().startsWith('https://www.qdxin.com.cn/'))
const originals = computed(() =>
  props.history.filter((item) => item.kind.startsWith('CONTEXT_NEWS_ARTICLE:'))
)
const players = computed(() => {
  const unique = new Map<string, SourcePlayer | undefined>()
  for (const link of lineup.value?.playerAssociations ?? []) {
    const id = link.sourcePlayerId
    if (link.entityType !== 'PLAYER' || link.mappingSource !== '500') continue
    if (!/^[1-9]\d*$/.test(id) || !link.entityRef || !link.sourceName) continue
    if (!unique.has(id)) unique.set(id, link)
    else unique.set(id, undefined)
  }
  return [...unique.values()].filter((player): player is SourcePlayer => !!player)
})
const selected = computed(() =>
  players.value.find((player) => player.sourcePlayerId === sourcePlayerId.value)
)

function selectLineup(source?: LineupPlayers) {
  lineup.value = source
  sourcePlayerId.value = ''
  resetPlayer()
}
function resetPlayer() {
  alias.value = ''
  reason.value = ''
  originalRevision.value = undefined
}
function submit() {
  if (props.disabled) return
  const player = selected.value
  const source = lineup.value
  if (
    !source ||
    source.fixtureId !== props.fixtureId ||
    !player ||
    !props.lineups.some((item) => item.revision === source.revision)
  ) {
    return message.error('请选择本场阵容版本及已关联球员')
  }
  if (!url.value.trim().startsWith('https://') || !alias.value.trim() || !reason.value.trim()) {
    return message.error('请填写公开 HTTPS 报道地址、报道中的姓名和关联依据')
  }
  if (reprint.value && !originals.value.some((item) => item.revision === originalRevision.value)) {
    return message.error('信网转载须选择本场同一球员的新华网原文版本')
  }
  emit(
    'bind',
    {
      fixtureId: props.fixtureId,
      url: url.value.trim(),
      lineupRevision: source.revision,
      sourcePlayerId: player.sourcePlayerId,
      alias: alias.value.trim(),
      reason: reason.value.trim(),
      originalRevision: reprint.value ? originalRevision.value : undefined
    },
    player.entityRef
  )
}
</script>

<template>
  <el-form inline label-width="auto" class="mt-10px" :disabled="disabled" @submit.prevent="submit">
    <el-form-item label="新闻地址">
      <el-input
        v-model="url"
        placeholder="新华网、信网或维拉官网报道"
        class="!w-320px"
        @input="resetPlayer"
      />
    </el-form-item>
    <el-form-item label="阵容版本">
      <LineupPicker
        purpose="news"
        :fixture-id="fixtureId"
        :lineups="lineups"
        :disabled="disabled"
        @players="selectLineup"
      />
    </el-form-item>
    <el-form-item label="关联球员">
      <el-select
        v-model="sourcePlayerId"
        class="!w-240px"
        filterable
        :disabled="!players.length"
        :placeholder="lineup && !players.length ? '该版本没有已关联球员' : '按姓名或来源编号选择'"
        @change="resetPlayer"
      >
        <el-option
          v-for="player in players"
          :key="player.sourcePlayerId"
          :value="player.sourcePlayerId"
          :label="`${player.sourceName} · ${player.sourcePlayerId}`"
        />
      </el-select>
    </el-form-item>
    <el-form-item label="报道中的姓名">
      <el-input
        v-model="alias"
        :disabled="!selected"
        maxlength="120"
        placeholder="与报道原文一致"
      />
    </el-form-item>
    <el-form-item v-if="reprint" label="新华网原文">
      <el-select
        v-model="originalRevision"
        class="!w-320px"
        filterable
        :disabled="!selected"
        placeholder="本场同一球员的原文版本"
        no-data-text="请先关联本场原文"
      >
        <el-option
          v-for="item in originals"
          :key="item.revision"
          :value="item.revision"
          :label="`${item.sourceTitle} · 第 ${item.revision} 版`"
        />
      </el-select>
    </el-form-item>
    <el-form-item label="关联依据">
      <el-input
        v-model="reason"
        :disabled="!selected"
        maxlength="500"
        placeholder="报道与本场球员的对应依据"
      />
    </el-form-item>
    <el-form-item>
      <el-button native-type="submit" :disabled="!selected || !lineups.length"
        >取得并关联新闻</el-button
      >
    </el-form-item>
  </el-form>
</template>
