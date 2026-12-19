<script setup lang="ts">
interface PreviewItem {
  id?: number | string
  version?: number
  type?: string
  title?: string
  body?: string
  linkUrl?: string
}

const props = defineProps<{ item: PreviewItem }>()

const labels: Record<string, string> = {
  ANNOUNCEMENT: '公告',
  ACTIVITY: '活动',
  PROMOTION: '推广',
  TOOL_ENTRY: '工具入口',
  HELP: '帮助',
  SUPPORT: '联系方式'
}

const label = computed(() => labels[props.item.type ?? ''] ?? props.item.type ?? '')
</script>

<template>
  <section class="client-preview" aria-label="纯内容预览">
    <div class="preview-head">
      <span class="preview-type">{{ label }}</span>
    </div>
    <div class="preview-content">
      <strong class="preview-title">{{ item.title }}</strong>
      <div v-if="item.body" class="preview-body">{{ item.body }}</div>
    </div>
    <p v-if="item.linkUrl" class="link-target">
      <span class="link-target-label">链接目标：</span><code>{{ item.linkUrl }}</code>
    </p>
  </section>
</template>

<style scoped>
.client-preview {
  display: flex;
  overflow: hidden;
  line-height: 1.6;
  color: var(--el-text-color-primary);
  background: var(--caiyi-surface, var(--el-bg-color));
  border: 1px solid var(--caiyi-border, #e6e9ef);
  border-radius: 12px;
  box-shadow: 0 1px 3px rgb(20 25 35 / 4%);
  flex-direction: column;
  overflow-wrap: anywhere;
  font-variant-numeric: tabular-nums;
}

.preview-head {
  display: flex;
  padding: 10px 16px;
  background: var(--caiyi-surface-muted, #f7f8fa);
  border-bottom: 1px solid var(--caiyi-border, #e6e9ef);
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
}

.preview-type {
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.02em;
  color: var(--caiyi-ink-secondary, var(--el-text-color-regular));
}

.preview-content {
  display: grid;
  padding: 14px 16px;
  gap: 8px;
}

.preview-title {
  font-size: 15px;
  font-weight: 700;
  line-height: 1.45;
  color: var(--el-text-color-primary);
}

.preview-body {
  font-size: 13px;
  line-height: 1.65;
  color: var(--el-text-color-regular);
  white-space: pre-wrap;
}

.link-target {
  padding: 10px 16px;
  margin: 0;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: var(--caiyi-surface-muted, #f7f8fa);
  border-top: 1px solid var(--caiyi-border, #e6e9ef);
}

.link-target code {
  padding: 2px 7px;
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
  font-size: 12px;
  color: var(--el-text-color-primary);
  background: var(--caiyi-surface, var(--el-bg-color));
  border: 1px solid var(--caiyi-border, #e6e9ef);
  border-radius: 6px;
}
</style>
