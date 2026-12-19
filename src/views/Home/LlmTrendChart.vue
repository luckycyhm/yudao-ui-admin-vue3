<script setup lang="ts">
import type { EChartsOption } from 'echarts'
import { useMediaQuery } from '@vueuse/core'
import type { OperationsDashboard } from '@/api/caiyi/intel/operations'
import { Echart } from '@/components/Echart'
import { useAppStore } from '@/store/modules/app'
import { formatInt } from './operationsFormat'

const props = defineProps<{
  daily: OperationsDashboard['daily']
  loading?: boolean
}>()

const appStore = useAppStore()
const isDark = computed(() => appStore.getIsDark)
const mode = ref<'calls' | 'tokens'>('calls')

// 窄屏下把图例移到绘图区下方，避免图例与坐标轴互相遮挡。
const isNarrow = useMediaQuery('(max-width: 768px)')
const chartHeight = computed(() => (isNarrow.value ? '220px' : '260px'))

const legendConfig = computed<EChartsOption['legend']>(() =>
  isNarrow.value
    ? {
        type: 'scroll',
        bottom: 0,
        left: 0,
        right: 0,
        itemWidth: 9,
        itemHeight: 9,
        itemGap: 10,
        textStyle: { color: isDark.value ? '#94a3b8' : '#6d7787', fontSize: 11 }
      }
    : {
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: isDark.value ? '#94a3b8' : '#6d7787', fontSize: 12 }
      }
)

const gridConfig = computed<EChartsOption['grid']>(() =>
  isNarrow.value
    ? { top: 10, right: 8, bottom: 44, left: 4, containLabel: true }
    : { top: 34, right: 16, bottom: 24, left: 12, containLabel: true }
)

const hasTokenData = computed(() =>
  props.daily.some(
    (item) => item.totalTokens !== null || item.inputTokens !== null || item.outputTokens !== null
  )
)

const chartOptions = computed<EChartsOption>(() => {
  const days = props.daily
  const axisLabelColor = isDark.value ? '#94a3b8' : '#6d7787'
  const splitLineColor = isDark.value ? 'rgba(255, 255, 255, 0.08)' : 'rgba(20, 25, 35, 0.07)'
  const tooltipBg = isDark.value ? '#151d2c' : '#ffffff'
  const tooltipBorder = isDark.value ? '#273244' : '#e6e9ef'
  const tooltipText = isDark.value ? '#f1f5f9' : '#141923'
  const callsColor = isDark.value ? '#60a5fa' : '#141923'
  const emeraldColor = isDark.value ? '#22b58e' : '#0d7a5f'
  const cobaltColor = isDark.value ? '#60a5fa' : '#1d4ed8'
  const amberColor = isDark.value ? '#f59e0b' : '#b45309'
  const crimsonColor = isDark.value ? '#e03c58' : '#c41e3a'

  const xLabels = days.map((item) => item.day.slice(5))

  if (mode.value === 'tokens') {
    return {
      animationDuration: 280,
      tooltip: {
        trigger: 'axis',
        backgroundColor: tooltipBg,
        borderColor: tooltipBorder,
        textStyle: { color: tooltipText, fontSize: 12 },
        formatter: (params: unknown) => {
          const list = Array.isArray(params) ? params : []
          const idx = list[0]?.dataIndex ?? 0
          const row = days[idx]
          if (!row) return ''
          return [
            `<div style="font-weight:600;margin-bottom:6px">${row.day}（北京时间）</div>`,
            `<div>总 Token：<b>${formatInt(row.totalTokens)}</b></div>`,
            `<div>输入 Token：<b>${formatInt(row.inputTokens)}</b></div>`,
            `<div>输出 Token：<b>${formatInt(row.outputTokens)}</b></div>`,
            `<div style="margin-top:4px;opacity:.75">有 Token 回报：${formatInt(row.tokenReports)} / ${formatInt(row.responses)} 响应</div>`
          ].join('')
        }
      },
      legend: legendConfig.value,
      grid: gridConfig.value,
      xAxis: {
        type: 'category',
        data: xLabels,
        boundaryGap: false,
        axisLine: { lineStyle: { color: splitLineColor } },
        axisTick: { show: false },
        axisLabel: { color: axisLabelColor, fontSize: 12 }
      },
      yAxis: {
        type: 'value',
        minInterval: 1,
        axisLabel: { color: axisLabelColor, fontSize: 12 },
        splitLine: { lineStyle: { color: splitLineColor } }
      },
      series: [
        {
          name: '总 Token',
          type: 'line',
          connectNulls: false,
          symbol: 'circle',
          symbolSize: 6,
          itemStyle: { color: emeraldColor },
          lineStyle: { width: 2.2 },
          data: days.map((item) => item.totalTokens)
        },
        {
          name: '输入 Token',
          type: 'line',
          connectNulls: false,
          symbol: 'circle',
          symbolSize: 5,
          itemStyle: { color: cobaltColor },
          lineStyle: { width: 1.75 },
          areaStyle: {
            color: isDark.value ? 'rgba(96, 165, 250, 0.12)' : 'rgba(29, 78, 216, 0.08)'
          },
          data: days.map((item) => item.inputTokens)
        },
        {
          name: '输出 Token',
          type: 'line',
          connectNulls: false,
          symbol: 'circle',
          symbolSize: 5,
          itemStyle: { color: crimsonColor },
          lineStyle: { width: 1.75 },
          areaStyle: {
            color: isDark.value ? 'rgba(224, 60, 88, 0.12)' : 'rgba(196, 30, 58, 0.08)'
          },
          data: days.map((item) => item.outputTokens)
        }
      ]
    }
  }

  return {
    animationDuration: 280,
    tooltip: {
      trigger: 'axis',
      axisPointer: { type: 'shadow' },
      backgroundColor: tooltipBg,
      borderColor: tooltipBorder,
      textStyle: { color: tooltipText, fontSize: 12 },
      formatter: (params: unknown) => {
        const list = Array.isArray(params) ? params : []
        const idx = list[0]?.dataIndex ?? 0
        const row = days[idx]
        if (!row) return ''
        return [
          `<div style="font-weight:600;margin-bottom:6px">${row.day}（北京时间）</div>`,
          `<div>外发调用：<b>${formatInt(row.calls)}</b></div>`,
          `<div>HTTP 响应：<b>${formatInt(row.responses)}</b></div>`,
          `<div>HTTP 异常：<b>${formatInt(row.httpErrors)}</b></div>`,
          `<div>传输失败：<b>${formatInt(row.transportFailures)}</b></div>`,
          `<div>缓存复用：<b>${formatInt(row.reused)}</b></div>`,
          `<div style="margin-top:4px;opacity:.8">总 Token：<b>${formatInt(row.totalTokens)}</b></div>`
        ].join('')
      }
    },
    legend: legendConfig.value,
    grid: gridConfig.value,
    xAxis: {
      type: 'category',
      data: xLabels,
      axisLine: { lineStyle: { color: splitLineColor } },
      axisTick: { show: false },
      axisLabel: { color: axisLabelColor, fontSize: 12 }
    },
    yAxis: {
      type: 'value',
      minInterval: 1,
      axisLabel: { color: axisLabelColor, fontSize: 12 },
      splitLine: { lineStyle: { color: splitLineColor } }
    },
    series: [
      {
        name: '外发调用',
        type: 'bar',
        barMaxWidth: 22,
        itemStyle: { color: callsColor, borderRadius: [5, 5, 0, 0] },
        data: days.map((item) => item.calls)
      },
      {
        name: '缓存复用',
        type: 'bar',
        barMaxWidth: 22,
        itemStyle: { color: emeraldColor, borderRadius: [5, 5, 0, 0] },
        data: days.map((item) => item.reused)
      },
      {
        name: 'HTTP 异常',
        type: 'line',
        symbol: 'circle',
        symbolSize: 5,
        itemStyle: { color: amberColor },
        lineStyle: { width: 2 },
        data: days.map((item) => item.httpErrors)
      },
      {
        name: '传输失败',
        type: 'line',
        symbol: 'circle',
        symbolSize: 5,
        itemStyle: { color: crimsonColor },
        lineStyle: { width: 2 },
        data: days.map((item) => item.transportFailures)
      }
    ]
  }
})
</script>

<template>
  <div class="trend-chart" :aria-busy="loading">
    <div class="trend-toolbar">
      <div class="trend-tabs" role="tablist" aria-label="趋势维度">
        <button
          type="button"
          role="tab"
          class="trend-tab"
          :class="{ 'is-active': mode === 'calls' }"
          :aria-selected="mode === 'calls'"
          @click="mode = 'calls'"
        >
          调用量
        </button>
        <button
          type="button"
          role="tab"
          class="trend-tab"
          :class="{ 'is-active': mode === 'tokens' }"
          :aria-selected="mode === 'tokens'"
          @click="mode = 'tokens'"
        >
          Token
        </button>
      </div>
    </div>

    <div v-if="!daily.length" class="trend-empty" :style="{ height: chartHeight }">
      暂无逐日统计记录
    </div>
    <div
      v-else-if="mode === 'tokens' && !hasTokenData"
      class="trend-empty"
      :style="{ height: chartHeight }"
    >
      所选区间暂无已回报的 Token 记录
    </div>
    <Echart v-else :options="chartOptions" :not-merge="true" width="100%" :height="chartHeight" />
  </div>
</template>

<style scoped>
.trend-chart {
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.trend-toolbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
}

.trend-tabs {
  display: inline-flex;
  padding: 3px;
  background: var(--caiyi-section);
  border: 1px solid var(--el-border-color);
  border-radius: 9px;
}

.trend-tab {
  padding: 4px 13px;
  font-size: 12px;
  font-weight: 600;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 6px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease,
    box-shadow 0.15s ease;
}

.trend-tab:hover {
  color: var(--el-text-color-primary);
}

.trend-tab.is-active {
  color: var(--el-color-primary);
  background: var(--el-bg-color);
  box-shadow: 0 1px 3px rgb(20 25 35 / 10%);
}

.trend-tab:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}

.trend-empty {
  display: flex;
  padding: 0 12px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  text-align: center;
  background: var(--caiyi-surface-muted);
  border: 1px dashed var(--el-border-color);
  border-radius: 10px;
  align-items: center;
  justify-content: center;
}

@media (width <= 768px) {
  .trend-toolbar {
    justify-content: flex-start;
  }
}
</style>
