<script setup lang="ts">
import * as MemberApi from '@/api/caiyi/member'
import { useAppStore } from '@/store/modules/app'
import { generateUUID } from '@/utils'
import EntitlementHistory from './EntitlementHistory.vue'
import { statusText } from './OrderStatusSummary.vue'
import MemberOrderTable from './MemberOrderTable.vue'
const appStore = useAppStore()
const message = useMessage()
const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone
const query = reactive({ pageNo: 1, pageSize: 10, search: '' })
const members = ref<MemberApi.MemberView[]>([]),
  total = ref(0),
  loading = ref(false),
  loadFailed = ref(false)
const selected = ref<any>(),
  detailsLoading = ref(false)
const orderFilters = computed(() => ({ memberId: selected.value?.member.id }))
const time = (value: string | null) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '长期'
let listRequest = 0
let detailRequest = 0
const load = async () => {
  const request = ++listRequest
  ++detailRequest
  detailsLoading.value = false
  selected.value = undefined
  loading.value = true
  loadFailed.value = false
  try {
    const data = await MemberApi.getMemberPage({ ...query })
    if (request !== listRequest) return
    members.value = data.list
    total.value = data.total
  } catch {
    if (request === listRequest) {
      members.value = []
      total.value = 0
      loadFailed.value = true
      message.error('会员列表读取失败，请重新查询')
    }
  } finally {
    if (request === listRequest) loading.value = false
  }
}
const select = async (id: number) => {
  const request = ++detailRequest
  if (selected.value?.member.id !== id) selected.value = undefined
  detailsLoading.value = true
  try {
    const detail = await MemberApi.getMemberDetail(id)
    if (request === detailRequest) selected.value = detail
  } catch {
    if (request === detailRequest) {
      selected.value = undefined
      message.error('该会员详情读取失败，请重新选择')
    }
  } finally {
    if (request === detailRequest) detailsLoading.value = false
  }
}
const refresh = async () => {
  if (selected.value) await select(selected.value.member.id)
}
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
  const request = detailRequest
  const available: typeof catalog.value = []
  let page = 1,
    total = 0
  do {
    const data = await MemberApi.getPackagePage({ pageNo: page++, pageSize: 100 })
    if (request !== detailRequest) return
    available.push(...data.list)
    total = data.total
    if (!data.list.length) break
  } while (available.length < total)
  catalog.value = available.filter((item) => item.publishedVersion != null && !item.archived)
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
const resetMembers = () => {
  query.search = ''
  searchMembers()
}
onMounted(load)
</script>
<template>
  <section class="member-support-panel" aria-label="用户与权益">
    <div class="filter-toolbar">
      <el-form inline class="query-form" @submit.prevent="searchMembers">
        <el-form-item label="会员ID或昵称">
          <el-input v-model="query.search" clearable placeholder="输入会员ID或昵称" class="!w-240px" />
        </el-form-item>
        <el-form-item>
          <el-button native-type="submit" type="primary">查询会员</el-button>
        </el-form-item>
      </el-form>
      <span class="toolbar-meta">共 {{ total }} 位会员</span>
    </div>

    <el-table v-loading="loading" :data="members" border stripe class="member-table">
      <el-table-column prop="id" label="会员ID" width="110" />
      <el-table-column prop="nickname" label="昵称" min-width="150" />
      <el-table-column label="账号身份" width="130">
        <template #default>会员用户</template>
      </el-table-column>
      <el-table-column label="会员等级" width="150">
        <template #default="{ row }">
          {{ row.levelName ?? (row.levelId ? `等级 ${row.levelId}` : '未设等级') }}
        </template>
      </el-table-column>
      <el-table-column label="经验" width="90" prop="experience" />
      <el-table-column label="账号状态" width="110">
        <template #default="{ row }">
          <el-tag size="small" :type="row.status === 0 ? 'success' : 'info'">
            {{ row.status === 0 ? '正常' : '已停用' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column
        label="操作"
        width="180"
        :fixed="appStore.getMobile ? false : 'right'"
      >
        <template #default="{ row }">
          <el-button link type="primary" @click="select(row.id)">查看权益与订单</el-button>
        </template>
      </el-table-column>
      <template #empty>
        <div class="table-empty">
          <span>{{
            loading
              ? '正在读取会员…'
              : loadFailed
                ? '会员列表读取失败，请重试'
                : query.search.trim()
                  ? '没有符合当前搜索条件的会员'
                  : '暂无会员记录'
          }}</span>
          <el-button v-if="loadFailed && !loading" link type="primary" @click="load">
            重新读取
          </el-button>
          <el-button
            v-else-if="query.search.trim() && !loading"
            link
            type="primary"
            @click="resetMembers"
          >
            清除搜索
          </el-button>
        </div>
      </template>
    </el-table>

    <div class="pager-row">
      <Pagination
        :total="total"
        v-model:page="query.pageNo"
        v-model:limit="query.pageSize"
        @pagination="load"
      />
    </div>

    <p v-if="detailsLoading && !selected" class="status-note" role="status">正在读取会员详情…</p>

    <section v-if="selected" v-loading="detailsLoading" class="member-detail">
      <header class="detail-header">
        <div class="detail-title-group">
          <h3 class="detail-title">{{ selected.member.nickname }} · 会员 {{ selected.member.id }}</h3>
          <span class="detail-subtitle">
            会员等级：{{
              selected.member.levelName ??
              (selected.member.levelId ? `等级 ${selected.member.levelId}` : '未设等级')
            }}
            · 经验 {{ selected.member.experience ?? 0 }}
          </span>
        </div>
        <div class="detail-actions">
          <el-button v-hasPermi="['caiyi:member:update']" type="primary" @click="openGrant">
            发放软件权益
          </el-button>
          <el-button @click="refresh">刷新会员详情</el-button>
        </div>
      </header>

      <div class="usage-kpi-grid">
        <div class="kpi-card">
          <span class="kpi-head">可用次数</span>
          <strong class="kpi-value">{{ selected.usage.available }}</strong>
          <span class="kpi-sub">次</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-head">已用次数</span>
          <strong class="kpi-value">{{ selected.usage.used }}</strong>
          <span class="kpi-sub">次</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-head">处理中占用</span>
          <strong class="kpi-value">{{ selected.usage.reserved }}</strong>
          <span class="kpi-sub">次</span>
        </div>
        <div class="kpi-card">
          <span class="kpi-head">计次规则</span>
          <span class="kpi-rule">{{ selected.usage.rule }}</span>
        </div>
      </div>

      <div class="sub-block">
        <h4 class="sub-title">软件权益</h4>
        <el-table :data="selected.entitlements" border stripe empty-text="暂无软件权益记录">
          <el-table-column prop="id" label="权益ID" width="85" />
          <el-table-column prop="packageName" label="套餐" min-width="130" />
          <el-table-column prop="orderId" label="软件订单ID" width="115" />
          <el-table-column label="订单号" min-width="180">
            <template #default="{ row }">
              {{ row.orderNo ?? (row.orderId ? `订单 ${row.orderId}` : '—') }}
            </template>
          </el-table-column>
          <el-table-column label="已用/总额度" width="120">
            <template #default="{ row }">{{ row.quotaUsed }}/{{ row.quotaTotal }}</template>
          </el-table-column>
          <el-table-column label="当前状态" width="110">
            <template #default="{ row }">
              <el-tag
                size="small"
                :type="row.effectiveState === 'ACTIVE' ? 'success' : row.effectiveState === 'REFUNDED' || row.effectiveState === 'SUSPENDED' ? 'danger' : 'info'"
              >
                {{ statusText(row.effectiveState) }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="开始 / 到期（北京时间）" min-width="280">
            <template #default="{ row }">{{ time(row.grantedAt) }} / {{ time(row.expireAt) }}</template>
          </el-table-column>
          <el-table-column prop="note" label="支持说明" min-width="150" />
          <!-- @vue-generic {MemberApi.EntitlementView} -->
          <el-table-column
            label="操作"
            width="168"
            :fixed="appStore.getMobile ? false : 'right'"
          >
            <template #default="{ row }">
              <span v-if="row.settlementLocked" class="settlement-note">原发放已结清，不能调整</span>
              <el-button
                v-else-if="row.status !== 'REFUNDED'"
                v-hasPermi="['caiyi:member:update']"
                link
                type="primary"
                @click="adjust(row)"
              >
                调整
              </el-button>
              <el-button link @click="showHistory(row.id)">记录</el-button>
            </template>
          </el-table-column>
        </el-table>
      </div>

      <div class="sub-block">
        <h4 class="sub-title">该会员的软件订单</h4>
        <MemberOrderTable refresh-member :filters="orderFilters" @changed="refresh" />
      </div>

      <div class="sub-block">
        <h4 class="sub-title">成功用量记录（最近100条）</h4>
        <el-table :data="selected.usage.entries" border stripe empty-text="暂无成功用量记录">
          <el-table-column label="业务" width="110">
            <template #default="{ row }">{{ row.operation === 'ASK' ? '追问' : '报告生成' }}</template>
          </el-table-column>
          <el-table-column prop="amount" label="成功扣次" width="100" />
          <el-table-column prop="entitlementId" label="权益ID" width="100" />
          <el-table-column prop="resultRef" label="结果引用" />
          <el-table-column label="时间" width="180">
            <template #default="{ row }">{{ time(row.createdAt) }}</template>
          </el-table-column>
        </el-table>
      </div>
    </section>
  </section>

  <Dialog v-model="grantVisible" title="发放软件权益" width="620">
    <el-form label-width="140px" class="support-form">
      <el-form-item label="所选会员">
        {{ selected?.member.nickname }}（{{ selected?.member.id }}）
      </el-form-item>
      <el-form-item label="套餐">
        <el-select v-model="grant.packageId" class="w-full" placeholder="选择套餐">
          <el-option
            v-for="item in catalog"
            :key="item.id"
            :value="item.id"
            :label="`${item.name} · ${item.quotaTotal}次 / ${item.durationDays}天`"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="关联软件订单ID">
        <div class="form-field-stack">
          <el-input-number v-model="grant.orderId" :min="1" :precision="0" placeholder="可留空" />
          <span v-if="grantOrderSettled" class="field-error" role="alert">订单已结清，不能再次发放权益。</span>
          <span v-else class="field-hint">须属于该会员与套餐，已取消或已结清的订单不可关联。</span>
        </div>
      </el-form-item>
      <el-form-item label="发放次数">
        <el-input-number v-model="grant.quotaTotal" :min="0" :precision="0" placeholder="默认套餐次数" />
      </el-form-item>
      <el-form-item label="有效天数">
        <el-input-number v-model="grant.durationDays" :min="1" :precision="0" placeholder="默认套餐天数" />
      </el-form-item>
      <el-form-item label="原因（会员可见）">
        <el-input v-model="grant.note" type="textarea" maxlength="1000" show-word-limit />
      </el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="grantVisible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" :disabled="grantOrderSettled" @click="submitGrant">
        确认发放
      </el-button>
    </template>
  </Dialog>

  <Dialog v-model="adjustVisible" title="调整软件权益" width="620">
    <el-form label-width="140px" class="support-form">
      <el-form-item label="权益ID">{{ adjustment.id }}</el-form-item>
      <el-form-item label="总额度">
        <el-input-number v-model="adjustment.quotaTotal" :min="0" :precision="0" />
      </el-form-item>
      <el-form-item label="生效时间">
        <el-date-picker
          v-model="adjustment.grantedAt"
          type="datetime"
          value-format="YYYY-MM-DDTHH:mm:ssZ"
        />
      </el-form-item>
      <el-form-item label="到期时间">
        <el-date-picker
          v-model="adjustment.expireAt"
          type="datetime"
          value-format="YYYY-MM-DDTHH:mm:ssZ"
          placeholder="留空为长期"
        />
      </el-form-item>
      <el-form-item label="支持状态">
        <el-select v-model="adjustment.status">
          <el-option label="启用（仍按有效期判断）" value="ACTIVE" />
          <el-option label="停用" value="SUSPENDED" />
        </el-select>
      </el-form-item>
      <el-form-item label="原因（会员可见）">
        <el-input v-model="adjustment.note" type="textarea" maxlength="1000" show-word-limit />
      </el-form-item>
      <div class="form-note-box">
        <p>时间选择器使用本机时区 {{ localZone }}；记录按北京时间展示。</p>
        <p>总额度不得低于已用加处理中占用次数。已成功使用次数与订单支付状态保持原值。</p>
      </div>
    </el-form>
    <template #footer>
      <el-button @click="adjustVisible = false">取消</el-button>
      <el-button type="primary" :loading="submitting" @click="submitAdjustment">保存调整</el-button>
    </template>
  </Dialog>

  <Dialog v-model="historyVisible" title="权益操作记录" width="1000">
    <EntitlementHistory v-if="historyVisible && historyId" :id="historyId" />
  </Dialog>
</template>

<style scoped>
.member-support-panel {
  font-variant-numeric: tabular-nums;
}

.filter-toolbar {
  display: flex;
  padding: 12px 16px;
  margin-bottom: 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
}

.query-form {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px 12px;
}

.query-form :deep(.el-form-item) {
  margin-right: 0;
  margin-bottom: 0;
}

.toolbar-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.pager-row {
  display: flex;
  margin-top: 12px;
  justify-content: flex-end;
}

.status-note {
  padding: 12px 16px;
  margin: 12px 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.member-detail {
  display: flex;
  padding: 18px;
  margin-top: 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-direction: column;
  gap: 16px;
}

.detail-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
}

.detail-title-group {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
}

.detail-title {
  margin: 0;
  font-size: 16px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.detail-subtitle {
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

.detail-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.detail-actions .el-button {
  margin-left: 0;
}

.usage-kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, minmax(0, 1fr));
  gap: 10px;
}

.kpi-card {
  display: flex;
  min-width: 0;
  padding: 12px 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
  flex-direction: column;
  gap: 4px;
}

.kpi-head {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.kpi-value {
  font-size: 22px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.kpi-sub,
.kpi-rule {
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-regular);
  overflow-wrap: anywhere;
}

.sub-block {
  padding: 16px 18px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
}

.sub-title {
  margin: 0 0 12px;
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.settlement-note {
  display: block;
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
}

.form-field-stack {
  display: flex;
  width: 100%;
  flex-direction: column;
  gap: 4px;
}

.field-hint {
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-text-color-secondary);
}

.field-error {
  font-size: 12px;
  line-height: 1.45;
  color: var(--el-color-danger);
}

.form-note-box {
  padding: 12px 14px;
  font-size: 12px;
  line-height: 1.55;
  color: var(--el-text-color-regular);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.form-note-box p {
  margin: 0;
}

.form-note-box p + p {
  margin-top: 4px;
}

.support-form :deep(.el-input-number),
.support-form :deep(.el-date-editor) {
  max-width: 100%;
}

@media (width <= 900px) {
  .usage-kpi-grid {
    grid-template-columns: repeat(2, minmax(0, 1fr));
  }
}

@media (width <= 520px) {
  .usage-kpi-grid {
    grid-template-columns: 1fr;
  }

  .support-form :deep(.el-form-item) {
    display: block;
  }

  .support-form :deep(.el-form-item__label) {
    width: auto !important;
    height: auto;
    text-align: left;
    justify-content: flex-start;
  }
}
</style>
