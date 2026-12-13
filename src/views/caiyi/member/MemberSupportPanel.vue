<script setup lang="ts">
import * as MemberApi from '@/api/caiyi/member'
import { generateUUID } from '@/utils'
import EntitlementHistory from './EntitlementHistory.vue'
import OrderStatusSummary, { statusText } from './OrderStatusSummary.vue'
import RefundRequestSummary from './RefundRequestSummary.vue'
import RefundGroupDialog, { canPreviewRefund, refundStatusText } from './RefundGroupDialog.vue'
const message = useMessage()
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const query = reactive({ pageNo: 1, pageSize: 10, search: '' })
const members = ref<MemberApi.MemberView[]>([]),
  total = ref(0),
  loading = ref(false)
const selected = ref<any>(),
  detailsLoading = ref(false)
const orderQuery = reactive({ pageNo: 1, pageSize: 10 }),
  orders = ref<MemberApi.OrderView[]>([]),
  orderTotal = ref(0)
const time = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '长期'
const load = async () => {
  loading.value = true
  try {
    const data = await MemberApi.getMemberPage(query)
    members.value = data.list
    total.value = data.total
  } finally {
    loading.value = false
  }
}
const loadOrders = async () => {
  if (!selected.value) return
  const data = await MemberApi.getOrderPage({ ...orderQuery, memberId: selected.value.member.id })
  orders.value = data.list
  orderTotal.value = data.total
}
const select = async (id: number) => {
  detailsLoading.value = true
  try {
    selected.value = await MemberApi.getMemberDetail(id)
    orderQuery.pageNo = 1
    await loadOrders()
  } finally {
    detailsLoading.value = false
  }
}
const refresh = async () => {
  if (selected.value) await select(selected.value.member.id)
}
const refundDialog = ref<InstanceType<typeof RefundGroupDialog>>()
const historyId = ref<number>(),
  historyVisible = ref(false)
const showHistory = (id: number) => {
  historyId.value = id
  historyVisible.value = true
}
const grantVisible = ref(false),
  submitting = ref(false),
  catalog = ref<any[]>([])
const grant = reactive({
  requestId: '',
  packageId: null as number | null,
  orderId: null as number | null,
  quotaTotal: null as number | null,
  durationDays: null as number | null,
  note: ''
})
const grantOrderSettled = computed(() =>
  grant.orderId != null && selected.value?.entitlements.some(
    (row: MemberApi.EntitlementView) => row.orderId === grant.orderId && row.orderStatus === 'SETTLED'
  )
)
const openGrant = async () => {
  catalog.value = []
  let page = 1,
    total = 0
  do {
    const data = await MemberApi.getPackagePage({ pageNo: page++, pageSize: 100 })
    catalog.value.push(...data.list)
    total = data.total
    if (!data.list.length) break
  } while (catalog.value.length < total)
  catalog.value = catalog.value.filter((item) => item.publishedVersion != null && !item.archived)
  Object.assign(grant, {
    requestId: generateUUID(),
    packageId: null,
    orderId: null,
    quotaTotal: null,
    durationDays: null,
    note: ''
  })
  grantVisible.value = true
}
watch(
  () => grant.packageId,
  () => {
    grant.orderId = null
  }
)
const submitGrant = async () => {
  if (submitting.value || grantOrderSettled.value) return
  if (!grant.packageId || !grant.note.trim()) {
    message.error('请选择套餐并填写会员可见的发放原因')
    return
  }
  submitting.value = true
  try {
    await MemberApi.grantEntitlement({ ...grant, memberId: selected.value.member.id })
    grantVisible.value = false
    await refresh()
    message.success('软件权益已发放，订单支付状态保持原值')
  } finally {
    submitting.value = false
  }
}
const adjustVisible = ref(false)
const adjustment = reactive({
  id: 0,
  revision: 0,
  quotaTotal: 0,
  grantedAt: '',
  expireAt: null as string | null,
  status: 'ACTIVE',
  note: ''
})
const adjust = (row: MemberApi.EntitlementView) => {
  Object.assign(adjustment, {
    id: row.id,
    revision: row.revision,
    quotaTotal: row.quotaTotal,
    grantedAt: row.grantedAt,
    expireAt: row.expireAt,
    status: row.status,
    note: ''
  })
  adjustVisible.value = true
}
const submitAdjustment = async () => {
  if (!adjustment.note.trim()) {
    message.error('请填写会员可见的调整原因')
    return
  }
  submitting.value = true
  try {
    await MemberApi.adjustEntitlement({ ...adjustment })
    adjustVisible.value = false
    await refresh()
    message.success('调整已保存，可查看操作前后记录')
  } finally {
    submitting.value = false
  }
}
const searchMembers = () => {
  query.pageNo = 1
  void load()
}
onMounted(load)
</script>
<template>
  <el-form inline @submit.prevent="searchMembers">
    <el-form-item label="会员ID或昵称"><el-input v-model="query.search" clearable /></el-form-item>
    <el-form-item><el-button native-type="submit" type="primary">查询会员</el-button></el-form-item>
  </el-form>
  <el-table v-loading="loading" :data="members" stripe>
    <el-table-column prop="id" label="会员ID" width="110" /><el-table-column
      prop="nickname"
      label="昵称"
    />
    <el-table-column label="账号身份" width="130"
      ><template #default>会员用户</template></el-table-column
    >
    <el-table-column label="会员等级" width="150"
      ><template #default="{ row }">{{
        row.levelName ?? (row.levelId ? `等级 ${row.levelId}` : '未设等级')
      }}</template></el-table-column
    >
    <el-table-column label="经验" width="90" prop="experience" />
    <el-table-column label="账号状态" width="110"
      ><template #default="{ row }">{{
        row.status === 0 ? '正常' : '已停用'
      }}</template></el-table-column
    >
    <el-table-column label="操作" width="180"
      ><template #default="{ row }"
        ><el-button link type="primary" @click="select(row.id)">查看权益与订单</el-button></template
      ></el-table-column
    >
  </el-table>
  <Pagination
    :total="total"
    v-model:page="query.pageNo"
    v-model:limit="query.pageSize"
    @pagination="load"
  />
  <section v-if="selected" v-loading="detailsLoading" class="member-detail">
    <h3>{{ selected.member.nickname }} · 会员 {{ selected.member.id }}</h3>
    <p
      >会员等级：{{
        selected.member.levelName ??
        (selected.member.levelId ? `等级 ${selected.member.levelId}` : '未设等级')
      }}
      · 经验 {{ selected.member.experience ?? 0 }}</p
    >
    <p
      >{{ selected.usage.rule }} 可用 {{ selected.usage.available }} 次，已用
      {{ selected.usage.used }} 次，处理中占用 {{ selected.usage.reserved }} 次。</p
    >
    <el-button v-hasPermi="['caiyi:member:update']" type="primary" @click="openGrant"
      >发放软件权益</el-button
    >
    <el-button @click="refresh">刷新会员详情</el-button>
    <el-table :data="selected.entitlements" stripe class="mt-12px">
      <el-table-column prop="id" label="权益ID" width="85" /><el-table-column
        prop="packageName"
        label="套餐"
        min-width="130"
      />
      <el-table-column prop="orderId" label="软件订单ID" width="115" />
      <el-table-column label="订单号" min-width="180"
        ><template #default="{ row }">{{
          row.orderNo ?? (row.orderId ? `订单 ${row.orderId}` : '—')
        }}</template></el-table-column
      >
      <el-table-column label="已用/总额度" width="120"
        ><template #default="{ row }"
          >{{ row.quotaUsed }}/{{ row.quotaTotal }}</template
        ></el-table-column
      >
      <el-table-column label="当前状态" width="105"
        ><template #default="{ row }">{{
          statusText(row.effectiveState)
        }}</template></el-table-column
      >
      <el-table-column label="开始 / 到期（北京时间）" min-width="280"
        ><template #default="{ row }"
          >{{ time(row.grantedAt) }} / {{ time(row.expireAt) }}</template
        ></el-table-column
      >
      <el-table-column prop="note" label="支持说明" min-width="150" />
      <el-table-column label="操作" width="160" fixed="right">
        <template #default="{ row }">
          <span v-if="row.settlementLocked" class="settlement-note">原发放已结清，不能调整</span>
          <el-button v-else-if="row.status !== 'REFUNDED'" v-hasPermi="['caiyi:member:update']"
            link type="primary" @click="adjust(row)">调整</el-button>
          <el-button link @click="showHistory(row.id)">记录</el-button>
        </template>
      </el-table-column>
    </el-table>
    <h4>该会员的软件订单</h4>
    <el-table :data="orders" stripe>
      <el-table-column prop="id" label="ID" width="70" /><el-table-column
        prop="orderNo"
        label="订单号"
        min-width="190"
      /><el-table-column prop="packageName" label="套餐" min-width="166" />
      <el-table-column prop="amount" label="原订单金额" width="110" />
      <el-table-column label="订单状态" min-width="245">
        <template #default="{ row }"><OrderStatusSummary :order="row" /></template>
      </el-table-column>
      <el-table-column label="支付渠道" width="110"
        ><template #default="{ row }">{{ row.channel && row.channel !== 'NONE' ? row.channel : '未发起支付' }}</template></el-table-column
      >
      <el-table-column label="支付时间（北京时间）" width="185"
        ><template #default="{ row }">{{
          row.paidAt ? time(row.paidAt) : '未支付'
        }}</template></el-table-column
      >
      <el-table-column label="渠道支付单" min-width="180"
        ><template #default="{ row }"
          ><span v-if="row.payOrderId">#{{ row.payOrderId }}</span>
          <span v-else>尚未关联</span>
          <span v-if="row.payOrderNo"> · {{ row.payOrderNo }}</span></template
        ></el-table-column
      >
      <el-table-column label="渠道交易号" min-width="170"
        ><template #default="{ row }">{{ row.channelOrderNo ?? '—' }}</template></el-table-column
      >
      <el-table-column label="套餐依据" min-width="160"
        ><template #default="{ row }">{{
          row.packageVersion ? `下单时第${row.packageVersion}版` : '创建时版本未留存'
        }}</template></el-table-column
      ><el-table-column prop="note" label="订单备注" />
      <el-table-column label="退款" fixed="right" min-width="155">
        <template #default="{ row }">
          <div v-if="row.payRefundId">{{ refundStatusText(row.refundOrderStatus) }} · {{ row.payRefundId }}</div>
          <el-button v-if="canPreviewRefund(row)" v-hasPermi="['caiyi:member:refund']"
            link type="primary" @click="refundDialog?.open(row.id)">核对整组退款</el-button>
          <span v-else-if="row.status === 'SETTLED' || row.status === 'PAYMENT_CLOSED'">未支付，无需退款</span>
        </template>
      </el-table-column>
      <el-table-column label="退款申请" min-width="230">
        <template #default="{ row }"><RefundRequestSummary :request="row.refundRequest" /></template>
      </el-table-column>
    </el-table>
    <Pagination
      :total="orderTotal"
      v-model:page="orderQuery.pageNo"
      v-model:limit="orderQuery.pageSize"
      @pagination="loadOrders"
    />
    <h4>成功用量记录（最近100条）</h4>
    <el-table :data="selected.usage.entries" stripe
      ><el-table-column label="业务" width="110"
        ><template #default="{ row }">{{
          row.operation === 'ASK' ? '追问' : '报告生成'
        }}</template></el-table-column
      ><el-table-column prop="amount" label="成功扣次" width="100" /><el-table-column
        prop="entitlementId"
        label="权益ID"
        width="100"
      /><el-table-column prop="resultRef" label="结果引用" /><el-table-column
        label="时间"
        width="180"
        ><template #default="{ row }">{{ time(row.createdAt) }}</template></el-table-column
      ></el-table
    >
  </section>
  <Dialog v-model="grantVisible" title="发放软件权益" width="620">
    <el-form label-width="140px"
      ><el-form-item label="所选会员"
        >{{ selected?.member.nickname }}（{{ selected?.member.id }}）</el-form-item
      >
      <el-form-item label="套餐"
        ><el-select v-model="grant.packageId" class="w-full" placeholder="选择套餐"
          ><el-option
            v-for="item in catalog"
            :key="item.id"
            :value="item.id"
            :label="`${item.name} · ${item.quotaTotal}次 / ${item.durationDays}天`" /></el-select
      ></el-form-item>
      <el-form-item label="关联软件订单ID"
        ><el-input-number
          v-model="grant.orderId"
          :min="1"
          :precision="0"
          placeholder="可留空"
        /><span v-if="grantOrderSettled" role="alert">订单已结清，不能再次发放权益。</span>
        <span v-else>须属于该会员与套餐，已取消或已结清的订单不可关联。</span></el-form-item
      >
      <el-form-item label="发放次数"
        ><el-input-number
          v-model="grant.quotaTotal"
          :min="0"
          :precision="0"
          placeholder="默认套餐次数"
      /></el-form-item>
      <el-form-item label="有效天数"
        ><el-input-number
          v-model="grant.durationDays"
          :min="1"
          :precision="0"
          placeholder="默认套餐天数"
      /></el-form-item>
      <el-form-item label="原因（会员可见）"
        ><el-input v-model="grant.note" type="textarea" maxlength="1000"
      /></el-form-item> </el-form
    ><template #footer
      ><el-button @click="grantVisible = false">取消</el-button
      ><el-button type="primary" :loading="submitting" :disabled="grantOrderSettled" @click="submitGrant"
        >确认发放</el-button
      ></template
    >
  </Dialog>
  <Dialog v-model="adjustVisible" title="调整软件权益" width="620">
    <el-form label-width="140px"
      ><el-form-item label="权益ID">{{ adjustment.id }}</el-form-item>
      <el-form-item label="总额度"
        ><el-input-number v-model="adjustment.quotaTotal" :min="0" :precision="0"
      /></el-form-item>
      <el-form-item label="生效时间"
        ><el-date-picker
          v-model="adjustment.grantedAt"
          type="datetime"
          value-format="YYYY-MM-DDTHH:mm:ssZ"
      /></el-form-item>
      <el-form-item label="到期时间"
        ><el-date-picker
          v-model="adjustment.expireAt"
          type="datetime"
          value-format="YYYY-MM-DDTHH:mm:ssZ"
          placeholder="留空为长期"
      /></el-form-item>
      <el-form-item label="支持状态"
        ><el-select v-model="adjustment.status"
          ><el-option label="启用（仍按有效期判断）" value="ACTIVE" /><el-option
            label="停用"
            value="SUSPENDED" /></el-select
      ></el-form-item>
      <el-form-item label="原因（会员可见）"
        ><el-input v-model="adjustment.note" type="textarea" maxlength="1000"
      /></el-form-item>
      <p>时间选择器使用本机时区 {{ localZone }}；记录按北京时间展示。</p>
      <p>总额度不得低于已用加处理中占用次数。已成功使用次数与订单支付状态保持原值。</p> </el-form
    ><template #footer
      ><el-button @click="adjustVisible = false">取消</el-button
      ><el-button type="primary" :loading="submitting" @click="submitAdjustment"
        >保存调整</el-button
      ></template
    >
  </Dialog>
  <Dialog v-model="historyVisible" title="权益操作记录" width="1000"
    ><EntitlementHistory v-if="historyVisible && historyId" :id="historyId"
  /></Dialog>
  <RefundGroupDialog ref="refundDialog" @changed="refresh" />
</template>

<style scoped>
.member-detail,
.member-detail h4 {
  clear: both;
  padding-top: 16px;
}
.member-detail h3,
.member-detail h4 {
  margin-bottom: 12px;
}
.member-detail p {
  margin: 6px 0 12px;
  line-height: 1.6;
}
.settlement-note {
  display: block;
  color: var(--el-text-color-regular);
  font-size: 13px;
}
</style>
