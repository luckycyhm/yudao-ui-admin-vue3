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
  <ContentWrap title="已保存指标">
    <el-form inline @submit.prevent="search">
      <el-form-item label="比赛ID"><el-input v-model="fixtureId" clearable /></el-form-item>
      <el-form-item><el-button :loading="loading" @click="search">查询</el-button></el-form-item>
    </el-form>
    <el-alert v-if="error" :title="error" type="error" :closable="false" />
    <el-table v-loading="loading" :data="rows" empty-text="暂无已保存的指标结果">
      <el-table-column prop="fixtureId" label="比赛" width="150" />
      <el-table-column label="范围" width="70"
        ><template #default="{ row }">{{
          row.query.quoteKind === 'INITIAL' ? '初盘' : '即时'
        }}</template></el-table-column
      >
      <el-table-column prop="sampleCount" label="样本公司" width="90" />
      <el-table-column prop="ruleVersion" label="计算规则" min-width="200" />
      <el-table-column label="读取截点（北京）" width="180"
        ><template #default="{ row }">{{ time(row.asOf) }}</template></el-table-column
      >
      <el-table-column label="保存时间（北京）" width="180"
        ><template #default="{ row }">{{ time(row.computedAt) }}</template></el-table-column
      >
      <el-table-column label="操作" width="90"
        ><template #default="{ row }"
          ><el-button link type="primary" :disabled="detailLoading" @click="open(row.id)"
            >查看</el-button
          ></template
        ></el-table-column
      >
    </el-table>
    <el-pagination
      v-model:current-page="page"
      :page-size="limit"
      :total="total"
      layout="total, prev, pager, next"
      :disabled="loading"
      @current-change="load"
    />
    <el-dialog v-model="visible" title="指标结果" width="85%">
      <div v-loading="detailLoading">
        <el-alert v-if="detailError" :title="detailError" type="error" :closable="false" />
        <template v-if="detail">
          <el-descriptions :column="2" border>
            <el-descriptions-item label="结果ID">{{ detail.id }}</el-descriptions-item>
            <el-descriptions-item label="规则">{{ detail.ruleVersion }}</el-descriptions-item>
          </el-descriptions>
          <div class="my-12px">
            <el-button
              v-hasPermi="['caiyi:collector:update']"
              :disabled="cacheBusy"
              @click="changeCache('rebuild')"
              >重建缓存</el-button
            >
            <el-button
              v-hasPermi="['caiyi:collector:update']"
              :disabled="cacheBusy"
              @click="changeCache('evict')"
              >移除缓存</el-button
            >
          </div>
          <el-alert v-if="cacheError" :title="cacheError" type="error" :closable="false" />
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
            :closable="false"
          />
          <el-collapse>
            <el-collapse-item title="查询范围与样本" name="query">
              <pre>{{
                text({
                  query: detail.query,
                  sampleIds: detail.sampleIds,
                  sampleCount: detail.sampleCount,
                  asOf: detail.asOf
                })
              }}</pre>
            </el-collapse-item>
            <el-collapse-item title="保存的指标与缺失项" name="values">
              <pre>{{ text(detail.values) }}</pre>
            </el-collapse-item>
            <el-collapse-item
              v-if="cacheResult && cacheResult.resultId === String(detail.id)"
              title="本次缓存操作"
              name="cache"
            >
              <pre>{{ text(cacheResult) }}</pre>
            </el-collapse-item>
            <el-collapse-item title="输入版本与原行定位" name="inputs">
              <pre>{{ text(detail.inputVersions) }}</pre>
            </el-collapse-item>
          </el-collapse>
        </template>
      </div>
    </el-dialog>
  </ContentWrap>
</template>

<style scoped>
pre {
  white-space: pre-wrap;
  overflow-wrap: anywhere;
  max-height: 60vh;
  overflow: auto;
}
</style>
