<script setup lang="ts">
import * as CollectorApi from '@/api/caiyi/collector'

const rows = ref<CollectorApi.DerivedMetricSummary[]>([])
const total = ref(0)
const fixtureId = ref('')
const page = ref(1)
const loading = ref(false)
const error = ref('')
const detail = ref<Record<string, unknown> | null>(null)
const detailLoading = ref(false)
const detailError = ref('')
const visible = ref(false)
const cacheBusy = ref(false)
const cacheResult = ref<CollectorApi.DerivedCacheOperation | null>(null)
const cacheError = ref('')
const limit = 20
const time = (value: string) =>
  new Intl.DateTimeFormat('zh-CN', {
    timeZone: 'Asia/Shanghai',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  }).format(new Date(value))
const text = (value: unknown) => JSON.stringify(value, null, 2)
const load = async () => {
  loading.value = true
  error.value = ''
  try {
    const result = await CollectorApi.getDerivedMetrics({
      fixtureId: fixtureId.value.trim() || undefined,
      offset: (page.value - 1) * limit,
      limit
    })
    rows.value = result.list
    total.value = result.total
  } catch (cause) {
    rows.value = []
    total.value = 0
    error.value = cause instanceof Error ? cause.message : '读取已保存指标失败'
  } finally {
    loading.value = false
  }
}
const search = () => {
  page.value = 1
  void load()
}
const open = async (id: string) => {
  visible.value = true
  detail.value = null
  cacheResult.value = null
  cacheError.value = ''
  detailError.value = ''
  detailLoading.value = true
  try {
    detail.value = await CollectorApi.getDerivedMetric(id)
  } catch (cause) {
    detailError.value = cause instanceof Error ? cause.message : '读取指标结果失败'
  } finally {
    detailLoading.value = false
  }
}
const changeCache = async (action: 'evict' | 'rebuild') => {
  if (!detail.value || cacheBusy.value) return
  cacheBusy.value = true
  cacheResult.value = null
  cacheError.value = ''
  try {
    cacheResult.value = await CollectorApi.changeDerivedCache(String(detail.value.id), action)
  } catch (cause) {
    cacheError.value = cause instanceof Error ? cause.message : '缓存操作失败'
  } finally {
    cacheBusy.value = false
  }
}
onMounted(load)
</script>

<template>
  <ContentWrap class="caiyi-derived-page">
    <header class="section-header">
      <div class="section-title-area">
        <h3 class="section-title">已保存指标</h3>
        <span class="section-subtitle">按比赛检索已落库衍生指标，核对规则版本、样本公司与缓存状态</span>
      </div>
      <span v-if="!error && !loading" class="toolbar-meta">共 {{ total }} 条</span>
    </header>

    <div class="filter-toolbar">
      <el-form inline class="query-form" @submit.prevent="search">
        <el-form-item label="比赛ID">
          <el-input v-model="fixtureId" clearable placeholder="输入比赛 ID" class="!w-200px" />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" native-type="submit" :loading="loading" @click="search">
            查询
          </el-button>
        </el-form-item>
      </el-form>
    </div>

    <el-alert v-if="error" :title="error" type="error" show-icon :closable="false" class="mb-12px" />
    <el-table
      v-loading="loading"
      :data="rows"
      border
      stripe
      size="small"
      empty-text="暂无已保存的指标结果"
    >
      <el-table-column prop="fixtureId" label="比赛" width="150" show-overflow-tooltip />
      <el-table-column label="范围" width="76">
        <template #default="{ row }">
          <el-tag size="small" :type="row.query.quoteKind === 'INITIAL' ? 'info' : 'primary'" effect="plain">
            {{ row.query.quoteKind === 'INITIAL' ? '初盘' : '即时' }}
          </el-tag>
        </template>
      </el-table-column>
      <el-table-column prop="sampleCount" label="样本公司" width="90" align="right" />
      <el-table-column prop="ruleVersion" label="计算规则" min-width="200" show-overflow-tooltip />
      <el-table-column label="读取截点（北京）" width="180">
        <template #default="{ row }">
          <span class="tabular">{{ time(row.asOf) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="保存时间（北京）" width="180">
        <template #default="{ row }">
          <span class="tabular">{{ time(row.computedAt) }}</span>
        </template>
      </el-table-column>
      <el-table-column label="操作" width="84" fixed="right">
        <template #default="{ row }">
          <el-button link type="primary" :disabled="detailLoading" @click="open(row.id)">
            查看
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <div class="pager-row">
      <el-pagination
        v-model:current-page="page"
        :page-size="limit"
        :total="total"
        layout="total, prev, pager, next"
        :disabled="loading"
        @current-change="load"
      />
    </div>

    <el-dialog v-model="visible" title="指标结果" width="min(980px, 92vw)" append-to-body>
      <div v-loading="detailLoading" class="metric-detail">
        <el-alert v-if="detailError" :title="detailError" type="error" show-icon :closable="false" class="mb-12px" />
        <template v-if="detail">
          <el-descriptions :column="2" border size="small">
            <el-descriptions-item label="结果ID">
              <span class="tabular break-all">{{ detail.id }}</span>
            </el-descriptions-item>
            <el-descriptions-item label="规则">
              <span class="break-all">{{ detail.ruleVersion }}</span>
            </el-descriptions-item>
          </el-descriptions>
          <div class="detail-actions">
            <el-button
              v-hasPermi="['caiyi:collector:update']"
              type="primary"
              plain
              size="small"
              :disabled="cacheBusy"
              @click="changeCache('rebuild')"
              >重建缓存</el-button
            >
            <el-button
              v-hasPermi="['caiyi:collector:update']"
              size="small"
              :disabled="cacheBusy"
              @click="changeCache('evict')"
              >移除缓存</el-button
            >
          </div>
          <el-alert v-if="cacheError" :title="cacheError" type="error" show-icon :closable="false" class="mb-12px" />
          <el-alert
            v-if="cacheResult && cacheResult.resultId === String(detail.id)"
            :title="
              cacheResult.state === 'REBUILT'
                ? '已从数据库重建，缓存读回一致'
                : cacheResult.state === 'ABSENT'
                  ? '该结果当前没有缓存'
                  : '已移除缓存，后续读取将回源数据库'
            "
            type="success"
            show-icon
            :closable="false"
            class="mb-12px"
          />
          <el-collapse class="metric-collapse">
            <el-collapse-item title="查询范围与样本" name="query">
              <pre class="metric-json">{{
                text({
                  query: detail.query,
                  sampleIds: detail.sampleIds,
                  sampleCount: detail.sampleCount,
                  asOf: detail.asOf
                })
              }}</pre>
            </el-collapse-item>
            <el-collapse-item title="保存的指标与缺失项" name="values">
              <pre class="metric-json">{{ text(detail.values) }}</pre>
            </el-collapse-item>
            <el-collapse-item
              v-if="cacheResult && cacheResult.resultId === String(detail.id)"
              title="本次缓存操作"
              name="cache"
            >
              <pre class="metric-json">{{ text(cacheResult) }}</pre>
            </el-collapse-item>
            <el-collapse-item title="输入版本与原行定位" name="inputs">
              <pre class="metric-json">{{ text(detail.inputVersions) }}</pre>
            </el-collapse-item>
          </el-collapse>
        </template>
      </div>
    </el-dialog>
  </ContentWrap>
</template>

<style scoped>
.tabular {
  font-variant-numeric: tabular-nums;
}
.caiyi-derived-page {
  margin-top: 12px;
  font-variant-numeric: tabular-nums;
}
.section-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
  margin-bottom: 12px;
}
.section-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}
.section-title {
  margin: 0;
  font-size: 15px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}
.section-subtitle {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.toolbar-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}
.filter-toolbar {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 14px;
  padding: 10px 14px;
  margin-bottom: 12px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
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
.pager-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
.metric-detail {
  font-variant-numeric: tabular-nums;
}
.detail-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin: 12px 0;
}
.metric-collapse {
  border-radius: 6px;
}
.metric-json {
  margin: 0;
  padding: 10px 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 60vh;
  overflow: auto;
  border-radius: 4px;
  border: 1px solid var(--el-border-color-lighter);
  background: var(--el-fill-color-lighter);
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-primary);
}
</style>
