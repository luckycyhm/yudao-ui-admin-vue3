<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { beijingTime as time } from '../beijingTime'

const props = defineProps<{fixtureId: string}>()
const message = useMessage()
const visible = ref(false)
const busy = ref(false)
const list = shallowRef<IntelApi.NewsGrant[]>([])
const form = reactive({ revision: undefined as number | undefined, until: '', reason: '' })
const selected = computed(() => list.value.find(item => item.revision === form.revision))

async function open() {
  if (busy.value) return
  busy.value = true
  try {
    const data = await IntelApi.reviewableNews(props.fixtureId)
    if (data.fixtureId !== props.fixtureId) return message.error('报道与当前比赛不符，请重新读取')
    list.value = data.list
    form.revision = undefined
    reset()
    visible.value = true
  } finally {
    busy.value = false
  }
}
function reset() {
  form.until = ''
  form.reason = ''
}
async function save(revoke: boolean) {
  const item = selected.value
  if (busy.value || !item || (revoke ? !item.authorized : !item.canApprove)) return
  const reason = form.reason.trim()
  if (!reason) return message.error('请填写本次操作依据')
  const expiresAt = revoke ? null : form.until?.replace(' ', 'T') + '+08:00'
  if (expiresAt && (!Number.isFinite(Date.parse(expiresAt)) || Date.parse(expiresAt) <= Date.now() ||
      !item.deadline || Date.parse(expiresAt) > Date.parse(item.deadline)))
    return message.error('请填写当前时间之后、刷新截止之前的北京时间')
  busy.value = true
  try {
    await IntelApi.setNewsGrant({ fixtureId: props.fixtureId, revision: item.revision,
      expectedDecision: item.decisionId, reason, expiresAt })
    visible.value = false
    message.success(revoke ? '已撤销自动刷新' : '已保存刷新期限')
  } finally {
    busy.value = false
  }
}
</script>
<template>
  <div>
    <el-button link type="primary" :loading="busy" @click="open">管理本场报道自动刷新</el-button>
    <el-dialog v-model="visible" :title="fixtureId + ' · 报道自动刷新'" width="540"
               :close-on-click-modal="false" :close-on-press-escape="!busy" :show-close="!busy">
      <el-empty v-if="!list.length" description="暂无可刷新报道，请先在比赛资料中关联已核准新闻" />
      <el-form v-else label-position="top">
        <el-form-item label="同场报道">
          <el-select v-model="form.revision" @change="reset">
            <el-option v-for="item in list" :key="item.revision" :value="item.revision"
              :label="(item.title || '已关联报道') + ' · 版本 ' + item.revision + (item.authorized ? ' · 已授权' : '')" />
          </el-select>
        </el-form-item>
        <template v-if="selected">
          <p>{{ selected.authorized ? '已授权至 ' + time(selected.expiresAt) : '未授权自动刷新' }}</p>
          <el-form-item v-if="selected.canApprove" :label="'有效期至（北京时间，最晚 ' + time(selected.deadline) + '）'">
            <el-date-picker v-model="form.until" type="datetime" value-format="YYYY-MM-DD HH:mm:ss" />
          </el-form-item>
          <el-alert v-else title="当前无法核准新的刷新时段" type="info" :closable="false" />
          <el-form-item v-if="selected.canApprove || selected.authorized" label="操作依据">
            <el-input type="textarea" v-model="form.reason" maxlength="500" show-word-limit />
          </el-form-item>
        </template>
      </el-form>
      <template #footer>
        <el-button :disabled="busy" @click="visible = false">关闭</el-button>
        <el-button v-if="selected?.authorized" type="danger" plain :loading="busy" @click="save(true)">撤销授权</el-button>
        <el-button v-if="selected?.canApprove" type="primary" :disabled="!form.until" :loading="busy" @click="save(false)">授权自动刷新</el-button>
      </template>
    </el-dialog>
  </div>
</template>
