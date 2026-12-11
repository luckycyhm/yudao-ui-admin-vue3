<script setup lang="ts">
/**
 * 前台预览：按客户端唯一生产组件的规则渲染运营内容，供运营发布前核对真实前台效果。
 *
 * 公告、活动、推广对应 OperationalContent，工具入口对应 FixtureListScreen 的更多菜单。
 */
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
  TOOL_ENTRY: '工具'
}

const isTool = computed(() => props.item.type === 'TOOL_ENTRY')
const label = computed(() => labels[props.item.type ?? ''] ?? props.item.type ?? '')
const hasBody = computed(() => !!props.item.body)
const hasLink = computed(() => !!props.item.linkUrl)
</script>

<template>
  <div class="client-preview">
    <div v-if="isTool" class="tool-menu" aria-label="更多菜单中的工具入口预览">
      <div class="tool-heading">工具入口</div>
      <div class="tool-entry">
        <div class="tool-title">{{ item.title }}</div>
        <div v-if="hasBody" class="tool-description">{{ item.body }}</div>
      </div>
    </div>
    <div v-else class="card">
      <div class="card-title">{{ label }} · {{ item.title }}</div>
      <div v-if="hasBody" class="card-body">{{ item.body }}</div>
      <div v-if="hasLink" class="card-link" role="link" :title="item.linkUrl">查看相关功能</div>
    </div>
    <p v-if="hasLink" class="link-target">链接目标：{{ item.linkUrl }}</p>
  </div>
</template>

<style scoped>
/* 逐值对应 OperationalContent.tsx:19-22 */
.client-preview {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.card {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 9px 12px;
  background-color: #fff8eb;
  border-bottom: 1px solid #f4e6cd;
}
.card-title {
  font-size: 13px;
  font-weight: 600;
  color: #64441b;
}
.card-body {
  font-size: 12px;
  line-height: 19px;
  color: #555;
}
.card-link {
  padding: 5px 0;
  font-size: 12px;
  color: #275fa8;
}
.tool-menu {
  background-color: #fff;
}
.tool-heading {
  padding: 10px;
  font-weight: 600;
}
.tool-entry {
  padding: 16px;
  border-bottom: 1px solid #eee;
}
.tool-title {
  font-size: 15px;
}
.tool-description {
  font-size: 12px;
  color: #666;
}
.link-target {
  margin: 0;
  font-size: 12px;
  color: #888;
}
</style>
