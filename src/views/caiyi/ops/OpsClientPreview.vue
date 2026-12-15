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
      <span class="preview-type">纯内容预览 · {{ label }}</span>
      <span class="preview-readonly-tag">只读预览</span>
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
  flex-direction: column;
  overflow: hidden;
  line-height: 1.6;
  overflow-wrap: anywhere;
  border: 1px solid var(--el-border-color-light);
  border-radius: 6px;
  color: var(--el-text-color-primary);
  background: var(--el-fill-color-blank, var(--el-bg-color));
  font-variant-numeric: tabular-nums;
}
.preview-head {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 6px 12px;
  padding: 8px 12px;
  background: var(--el-fill-color-lighter);
  border-bottom: 1px solid var(--el-border-color-lighter);
}
.preview-type {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-regular);
}
.preview-readonly-tag {
  padding: 1px 7px;
  border-radius: 4px;
  font-size: 11px;
  line-height: 18px;
  color: var(--el-text-color-secondary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
}
.preview-content {
  display: grid;
  gap: 8px;
  padding: 12px 14px;
}
.preview-title {
  font-size: 15px;
  font-weight: 600;
  line-height: 1.45;
  color: var(--el-text-color-primary);
}
.preview-body {
  white-space: pre-wrap;
  font-size: 13px;
  line-height: 1.65;
  color: var(--el-text-color-regular);
}
.link-target {
  margin: 0;
  padding: 8px 14px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  background: var(--el-fill-color-lighter);
  border-top: 1px dashed var(--el-border-color-light);
}
.link-target code {
  padding: 1px 6px;
  border-radius: 3px;
  font-size: 12px;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
}
</style>
