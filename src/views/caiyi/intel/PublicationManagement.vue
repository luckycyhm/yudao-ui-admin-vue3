<script setup lang="ts">
import * as IntelApi from '@/api/caiyi/intel'
import { beijingTime } from '../beijingTime'
import { usePageResults } from '../usePageResults'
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
  <el-alert
    title="下架作用于同一报告版本的所有链接及封面；用户不能靠新建链接绕过。已撤销或到期的链接不会因恢复公开而重新有效。"
    type="info"
    :closable="false"
    class="mb-15px"
  />
  <el-button class="mb-15px" @click="load">刷新公开内容</el-button>
  <el-alert v-if="readError" type="error" :closable="false" :title="readError">
    <el-button link type="primary" @click="load">重新读取</el-button>
  </el-alert>
  <el-table v-else v-loading="loading" :data="rows" stripe>
    <el-table-column label="标题" min-width="280"
      ><template #default="{ row }">{{ row.snapshot.title }}</template></el-table-column
    >
    <el-table-column label="报告版本" prop="reportVersion" width="100" />
    <el-table-column label="会员" prop="ownerId" width="145" />
    <el-table-column label="公开状态" width="110"
      ><template #default="{ row }">{{
        row.state === 'HIDDEN' ? '已下架' : '允许公开'
      }}</template></el-table-column
    >
    <el-table-column label="有效链接" width="100"
      ><template #default="{ row }">{{
        row.links.filter((link) => link.state === 'ACTIVE').length
      }}</template></el-table-column
    >
    <el-table-column label="操作" width="140"
      ><template #default="{ row }"
        ><el-button type="primary" link @click="open(row.id)">查看与管理</el-button></template
      ></el-table-column
    >
  </el-table>
  <Pagination v-if="total" v-model:page="pageNo" v-model:limit="pageSize" :total="total" @pagination="load" />
  <Dialog v-model="visible" title="公开摘要与发布历史" width="900">
    <section v-if="detail" class="publication-body">
      <h3>{{ detail.snapshot.title }}</h3
      ><p
        >报告 {{ detail.reportId }} / 第 {{ detail.reportVersion }} 版 ·
        {{ detail.snapshot.fixtureId }}</p
      >
      <p style="white-space: pre-wrap">{{ detail.snapshot.summary }}</p>
      <p
        >当前：{{ detail.state === 'HIDDEN' ? '已下架' : '允许公开' }} · 第
        {{ detail.revision }} 次发布记录</p
      >
      <p v-if="detail.reason">原因：{{ detail.reason }}</p>
      <el-form v-hasPermi="['caiyi:ops:update']"
        ><el-form-item label="本次原因"
          ><el-input
            v-model="reason"
            type="textarea"
            :rows="3"
            maxlength="1000"
            show-word-limit
            placeholder="填写下架或恢复公开的原因" /></el-form-item
      ></el-form>
      <el-divider>已创建链接</el-divider>
      <el-scrollbar max-height="230px"
        ><section v-for="link in detail.links" :key="link.token" class="mb-15px"
          ><p
            >{{ labels[link.state] }} ·
            {{ link.expiresAt ? '到期 ' + beijingTime(link.expiresAt) + '（北京时间）' : '不设到期' }}</p
          ><a :href="link.url" target="_blank" rel="noopener">{{ link.url }}</a></section
        ></el-scrollbar
      >
      <el-divider>发布状态历史</el-divider>
      <el-scrollbar max-height="250px"
        ><section v-for="item in detail.history" :key="item.revision" class="mb-15px"
          ><p>第 {{ item.revision }} 次记录 · {{ item.snapshot.state }} · {{ beijingTime(item.createdAt) }}（北京时间）</p
          ><p>{{ item.reason }}</p
          ><small
            >{{ item.actorType === 'ADMIN' ? '管理员' : '会员' }} {{ item.actorId }} ·
            {{ item.ref }}</small
          ></section
        ></el-scrollbar
      >
    </section>
    <template #footer
      ><el-button @click="visible = false">关闭</el-button
      ><el-button
        v-hasPermi="['caiyi:ops:update']"
        :type="detail?.state === 'HIDDEN' ? 'primary' : 'danger'"
        :loading="saving"
        @click="save"
        >{{ detail?.state === 'HIDDEN' ? '恢复本版公开' : '下架本版全部链接' }}</el-button
      ></template
    >
  </Dialog>
</template>

<style scoped>
.publication-body { overflow-wrap: anywhere; }
</style>
