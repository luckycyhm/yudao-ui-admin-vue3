<script setup lang="ts">
import type { EChartsOption } from 'echarts'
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

const hasTokenData = computed(() =>
  props.daily.some(
    (item) =>
      item.totalTokens !== null || item.inputTokens !== null || item.outputTokens !== null
  )
)

const chartOptions = computed<EChartsOption>(() => {
  const days = props.daily
  const axisLabelColor = isDark.value ? '#a3abb8' : '#64748b'
  const splitLineColor = isDark.value ? 'rgba(255, 255, 255, 0.08)' : 'rgba(15, 23, 42, 0.06)'
  const tooltipBg = isDark.value ? '#1e2430' : '#ffffff'
  const tooltipBorder = isDark.value ? '#334155' : '#e2e8f0'
  const tooltipText = isDark.value ? '#e2e8f0' : '#1e293b'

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
      legend: {
        top: 0,
        right: 0,
        itemWidth: 10,
        itemHeight: 10,
        textStyle: { color: axisLabelColor, fontSize: 12 }
      },
      grid: { top: 34, right: 16, bottom: 24, left: 12, containLabel: true },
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
          itemStyle: { color: '#0f766e' },
          lineStyle: { width: 2 },
          data: days.map((item) => item.totalTokens)
        },
        {
          name: '输入 Token',
          type: 'line',
          connectNulls: false,
          symbol: 'circle',
          symbolSize: 5,
          itemStyle: { color: '#3b82f6' },
          lineStyle: { width: 1.75 },
          areaStyle: { color: 'rgba(59, 130, 246, 0.08)' },
          data: days.map((item) => item.inputTokens)
        },
        {
          name: '输出 Token',
          type: 'line',
          connectNulls: false,
          symbol: 'circle',
          symbolSize: 5,
          itemStyle: { color: '#8b5cf6' },
          lineStyle: { width: 1.75 },
          areaStyle: { color: 'rgba(139, 92, 246, 0.08)' },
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
    legend: {
      top: 0,
      right: 0,
      itemWidth: 10,
      itemHeight: 10,
      textStyle: { color: axisLabelColor, fontSize: 12 }
    },
    grid: { top: 34, right: 16, bottom: 24, left: 12, containLabel: true },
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
        itemStyle: { color: '#3b82f6', borderRadius: [4, 4, 0, 0] },
        data: days.map((item) => item.calls)
      },
      {
        name: '缓存复用',
        type: 'bar',
        barMaxWidth: 22,
        itemStyle: { color: '#14b8a6', borderRadius: [4, 4, 0, 0] },
        data: days.map((item) => item.reused)
      },
      {
        name: 'HTTP 异常',
        type: 'line',
        symbol: 'circle',
        symbolSize: 5,
        itemStyle: { color: '#f59e0b' },
        lineStyle: { width: 2 },
        data: days.map((item) => item.httpErrors)
      },
      {
        name: '传输失败',
        type: 'line',
        symbol: 'circle',
        symbolSize: 5,
        itemStyle: { color: '#ef4444' },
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

    <div v-if="!daily.length" class="trend-empty">暂无逐日统计记录</div>
    <div v-else-if="mode === 'tokens' && !hasTokenData" class="trend-empty">
      所选区间暂无已回报的 Token 记录
    </div>
    <Echart v-else :options="chartOptions" :not-merge="true" width="100%" height="260px" />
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
  padding: 2px;
  background: var(--el-fill-color-light);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.trend-tab {
  padding: 4px 12px;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-regular);
  cursor: pointer;
  background: transparent;
  border: none;
  border-radius: 4px;
  transition:
    color 0.15s ease,
    background-color 0.15s ease;
}

.trend-tab:hover {
  color: var(--el-text-color-primary);
}

.trend-tab.is-active {
  color: var(--el-color-primary);
  background: var(--el-bg-color);
  box-shadow: 0 1px 2px rgb(15 23 42 / 8%);
}

.trend-tab:focus-visible {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 1px;
}

.trend-empty {
  display: flex;
  align-items: center;
  justify-content: center;
  height: 260px;
  font-size: 13px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
  border-radius: 6px;
}
</style>
