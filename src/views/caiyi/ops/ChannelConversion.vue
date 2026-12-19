<script setup lang="ts">
import MetricTrack from '../MetricTrack.vue'
import { getConversionSummary, type ConversionSummary } from '@/api/caiyi/ops'
import { beijingTime } from '../beijingTime'

const expanded = ref(false)
const loading = ref(false)
const error = ref('')
const days = ref<1 | 7 | 30>(7)
const channel = ref('')
const summary = ref<ConversionSummary>()
const retention = computed(() => {
  const report = summary.value
  if (!report) return []
  return [
    { label: '次日复访', ...report.nextDayRetention },
    { label: '第七日复访', ...report.seventhDayRetention }
  ]
})

const rate = (value: number, total: number) =>
  total > 0 ? ((value * 100) / total).toFixed(1) + '%' : '—'

async function refresh() {
  if (loading.value) return
  const name = channel.value.trim()
  if (name && !/^[\p{L}\p{N}._-]{1,32}$/u.test(name)) {
    error.value = '渠道名限 32 个字符，可用文字、数字、点、短横线和下划线。'
    return
  }
  error.value = ''
  loading.value = true
  try {
    summary.value = await getConversionSummary({ days: days.value, channel: name || undefined })
  } catch {
    error.value = '未能读取转化统计，请重新查询。'
  } finally {
    loading.value = false
  }
}

function toggle() {
  expanded.value = !expanded.value
  if (expanded.value && !summary.value) refresh()
}
</script>

<template>
  <ContentWrap class="caiyi-ops-conversion">
    <div class="conversion-title">
      <div class="conversion-heading">
        <h3>渠道转化与会员回访</h3>
      </div>
      <el-button
        text
        type="primary"
        aria-controls="channel-conversion"
        :aria-expanded="expanded"
        @click="toggle"
      >
        {{ expanded ? '收起统计' : '查看统计' }}
      </el-button>
    </div>
    <section
      id="channel-conversion"
      v-show="expanded"
      aria-label="公开入口访问与转化"
      :aria-busy="loading"
    >
      <form class="conversion-tools" @submit.prevent="refresh">
        <el-select v-model="days" aria-label="统计范围" :disabled="loading" class="!w-140px">
          <el-option label="今天" :value="1" />
          <el-option label="近 7 天" :value="7" />
          <el-option label="近 30 天" :value="30" />
        </el-select>
        <el-input
          v-model="channel"
          aria-label="渠道名"
          placeholder="输入渠道名，留空查全部"
          :disabled="loading"
          clearable
          class="!w-240px"
        />
        <el-button type="primary" :loading="loading" native-type="submit">查询转化</el-button>
      </form>
      <p v-if="error" role="alert" class="conversion-error">
        {{ error }}{{ summary ? '下方保留上次查询结果。' : '' }}
      </p>
      <div aria-live="polite" class="conversion-body">
        <p v-if="loading" class="conversion-loading">正在读取转化统计…</p>
        <template v-if="summary">
          <p class="conversion-range">
            {{ summary.channel || '全部渠道' }} · 北京时间
            {{ summary.fromDate }} 00:00 至 {{ beijingTime(summary.asOf) }}
          </p>
          <div class="conversion-block">
            <p v-if="!summary.reads" class="conversion-empty">
              该范围内没有公开阅读记录，可扩大日期范围或清空渠道名再查。
            </p>
            <template v-else>
              <h4 class="conversion-block-title">渠道访问与使用</h4>
              <dl class="conversion-stages" aria-label="渠道访问与使用">
                <div>
                  <dt>阅读访问</dt>
                  <dd>{{ summary.reads.toLocaleString() }}</dd>
                  <span>比赛、公开报告与方案分享</span>
                </div>
                <div>
                  <dt>点击入口</dt>
                  <dd>{{ summary.clicks.toLocaleString() }}</dd>
                  <MetricTrack tone="emerald" :value="summary.clicks" :total="summary.reads" />
                  <span>占阅读访问 {{ rate(summary.clicks, summary.reads) }}</span>
                </div>
                <div>
                  <dt>点击后完成使用</dt>
                  <dd>{{ summary.usesAfterClick.toLocaleString() }}</dd>
                  <MetricTrack tone="emerald" :value="summary.usesAfterClick" :total="summary.clicks" />
                  <span>占点击访问 {{ rate(summary.usesAfterClick, summary.clicks) }}</span>
                </div>
              </dl>
              <div class="conversion-summary-strip">
                <p>
                  有 {{ summary.registrations }} 次访问在点击后注册，{{ summary.logins }} 次在点击后登录。已登录的用户可以直接使用。
                </p>
                <p>
                  共 {{ summary.uses }} 次访问完成使用。
                  <template v-if="summary.uses > summary.usesAfterClick">
                    其中 {{ summary.uses - summary.usesAfterClick }} 次直接使用，未先点击入口。
                  </template>
                </p>
              </div>
              <p class="conversion-note">
                同一渠道内，每次访问的每个步骤只计一次。成功保存方案或读取报告全文计为完成使用。
              </p>
              <h4 class="conversion-subhead">会员回访</h4>
              <dl v-if="summary.identifiedMembers" class="conversion-stages" aria-label="会员回访">
                <div>
                  <dt>登录后阅读的会员</dt>
                  <dd>{{ summary.identifiedMembers.toLocaleString() }}</dd>
                  <span>按会员去重，匿名访问不计入</span>
                </div>
                <div>
                  <dt>其中跨日回访</dt>
                  <dd>{{ summary.returningMembers.toLocaleString() }}</dd>
                  <span>此前在同一渠道另有一次登录后阅读</span>
                </div>
                <div>
                  <dt>回访会员占比</dt>
                  <dd>{{ rate(summary.returningMembers, summary.identifiedMembers) }}</dd>
                  <MetricTrack tone="emerald" :value="summary.returningMembers" :total="summary.identifiedMembers" />
                  <span>按北京时间分日，前次访问可早于本期</span>
                </div>
              </dl>
              <p v-else class="conversion-empty">本期没有登录后阅读的会员，无法计算回访占比。</p>
            </template>
          </div>
          <div class="conversion-grid-2">
            <div class="conversion-block">
              <h4 class="conversion-block-title">首次阅读后有多少人回来</h4>
              <p class="conversion-note">
                只统计截至昨天已结束的复访日。会员须在同一渠道以登录身份再次阅读，同一次访问跨日刷新不计。
              </p>
              <dl class="conversion-stages" aria-label="首读后的会员复访">
                <div v-for="item in retention" :key="item.label">
                  <dt>{{ item.label }}</dt>
                  <dd>{{ rate(item.returned, item.eligible) }}</dd>
                  <MetricTrack tone="emerald" :value="item.returned" :total="item.eligible" />
                  <span v-if="item.eligible">
                    {{ item.eligible.toLocaleString() }} 人已满观察期，{{ item.returned.toLocaleString() }} 人复访
                  </span>
                  <span v-else>暂无已满观察期的会员</span>
                  <span class="first-read-range">
                    首读日 {{ item.firstReadFrom }}
                    <template v-if="item.firstReadFrom !== item.firstReadThrough">
                      至 {{ item.firstReadThrough }}
                    </template>
                  </span>
                </div>
              </dl>
            </div>
            <div class="conversion-block">
              <h4 class="conversion-block-title">全站会员订单</h4>
              <p class="conversion-note">
                仅按上方日期统计，不随渠道筛选变化。订单没有渠道归属，无法计算渠道付费率。
              </p>
              <dl class="conversion-stages" aria-label="全站会员订单">
                <div>
                  <dt>已核实的付款订单</dt>
                  <dd>{{ summary.sitePaidOrders.toLocaleString() }}</dd>
                  <span>以支付时间为准，排除模拟支付和已退款订单</span>
                </div>
                <div>
                  <dt>其中续期订单</dt>
                  <dd>{{ summary.siteRenewalOrders.toLocaleString() }}</dd>
                  <span>已生效的付费续期，每笔订单计一次</span>
                </div>
              </dl>
            </div>
          </div>
        </template>
      </div>
    </section>
  </ContentWrap>
</template>

<style scoped>
.caiyi-ops-conversion {
  margin-top: 14px;
  font-variant-numeric: tabular-nums;
}

.conversion-title,
.conversion-tools {
  display: flex;
  flex-wrap: wrap;
  gap: 8px 12px;
  align-items: center;
}

.conversion-title {
  justify-content: space-between;
}

.conversion-heading {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}

.conversion-title h3 {
  margin: 0;
  font-size: 15px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.conversion-tools {
  padding: 12px 16px;
  margin-top: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
}

.conversion-body {
  display: flex;
  margin-top: 14px;
  flex-direction: column;
  gap: 14px;
}

.conversion-loading {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-secondary);
}

#channel-conversion p {
  margin: 0;
  font-size: 13px;
  line-height: 1.55;
}

#channel-conversion .conversion-range {
  padding: 9px 14px;
  font-size: 12px;
  color: var(--el-text-color-regular);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.conversion-block {
  display: flex;
  min-width: 0;
  padding: 16px 18px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
  flex-direction: column;
  gap: 12px;
}

.conversion-block-title {
  margin: 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.conversion-subhead {
  padding-top: 14px;
  margin: 4px 0 0;
  font-size: 14px;
  font-weight: 700;
  color: var(--el-text-color-primary);
  border-top: 1px dashed var(--el-border-color);
}

.conversion-grid-2 {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 14px;
}

.conversion-stages {
  display: grid;
  margin: 0;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 190px), 1fr));
  gap: 12px;
}

.conversion-stages div {
  min-width: 0;
  padding: 14px 16px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.conversion-stages dt {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.conversion-stages dd {
  margin: 5px 0 6px;
  font-size: 24px;
  font-weight: 700;
  line-height: 1.2;
  letter-spacing: -0.02em;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.conversion-stages span {
  display: block;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-regular);
}

.first-read-range {
  margin-top: 4px;
  color: var(--el-text-color-secondary) !important;
}

.conversion-summary-strip {
  display: flex;
  padding: 10px 14px;
  color: var(--el-text-color-primary);
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  flex-direction: column;
  gap: 4px;
}

#channel-conversion .conversion-note {
  font-size: 12px;
  line-height: 1.55;
  color: var(--el-text-color-secondary);
}

.conversion-empty {
  padding: 12px 14px;
  color: var(--el-text-color-secondary);
  background: var(--caiyi-surface-muted);
  border: 1px dashed var(--el-border-color);
  border-radius: 10px;
}

.conversion-error {
  padding: 10px 14px;
  margin-top: 10px !important;
  color: var(--caiyi-accent);
  background: var(--caiyi-accent-soft);
  border: 1px solid var(--caiyi-accent-border);
  border-radius: 10px;
}

@media (width <= 960px) {
  .conversion-grid-2 {
    grid-template-columns: 1fr;
  }
}
</style>
