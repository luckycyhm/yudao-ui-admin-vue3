<template>
  <Dialog
    v-model="dialogVisible"
    :loading="detailLoading"
    :max-height="520"
    :scroll="true"
    title="消息详情"
    width="600px"
  >
    <div class="notify-detail">
      <div class="notify-detail-header">
        <div class="notify-detail-sender">
          <span class="notify-detail-sender-label">发送人</span>
          <strong class="notify-detail-sender-name">{{ detailData.templateNickname || '系统通知' }}</strong>
        </div>
        <div class="notify-detail-tags">
          <dict-tag :type="DICT_TYPE.SYSTEM_NOTIFY_TEMPLATE_TYPE" :value="detailData.templateType" />
          <dict-tag :type="DICT_TYPE.INFRA_BOOLEAN_STRING" :value="detailData.readStatus" />
        </div>
      </div>

      <dl class="notify-detail-meta">
        <div class="notify-detail-meta-item">
          <dt>发送时间</dt>
          <dd class="tabular">
            {{ detailData.createTime ? formatDate(detailData.createTime) : '—' }}
          </dd>
        </div>
        <div class="notify-detail-meta-item">
          <dt>阅读时间</dt>
          <dd class="tabular">
            {{
              detailData.readStatus && detailData.readTime
                ? formatDate(detailData.readTime)
                : detailData.readStatus
                  ? '刚刚已读'
                  : '未读'
            }}
          </dd>
        </div>
      </dl>

      <div class="notify-detail-content-box">
        <div class="notify-detail-content-label">消息内容</div>
        <div v-if="detailData.templateContent" class="notify-detail-content">
          {{ detailData.templateContent }}
        </div>
        <div v-else class="notify-detail-empty">暂无消息内容</div>
      </div>
    </div>

    <template #footer>
      <el-button @click="dialogVisible = false">关闭</el-button>
    </template>
  </Dialog>
</template>
<script lang="ts" setup>
import { DICT_TYPE } from '@/utils/dict'
import { formatDate } from '@/utils/formatTime'
import * as NotifyMessageApi from '@/api/system/notify/message'

defineOptions({ name: 'MyNotifyMessageDetailDetail' })

const dialogVisible = ref(false) // 弹窗的是否展示
const detailLoading = ref(false) // 表单的加载中
const detailData = ref({} as NotifyMessageApi.NotifyMessageVO) // 详情数据

/** 打开弹窗 */
const open = async (data: NotifyMessageApi.NotifyMessageVO) => {
  dialogVisible.value = true
  // 设置数据
  detailLoading.value = true
  try {
    detailData.value = data
  } finally {
    detailLoading.value = false
  }
}
defineExpose({ open }) // 提供 open 方法，用于打开弹窗
</script>

<style scoped>
.notify-detail {
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-variant-numeric: tabular-nums;
}

.notify-detail-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  padding: 12px 14px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.notify-detail-sender {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 8px;
  min-width: 0;
}

.notify-detail-sender-label {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notify-detail-sender-name {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.notify-detail-tags {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
}

.notify-detail-meta {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 10px 16px;
  margin: 0;
  padding: 10px 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.notify-detail-meta-item {
  display: flex;
  flex-direction: column;
  gap: 3px;
  min-width: 0;
}

.notify-detail-meta-item dt {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notify-detail-meta-item dd {
  margin: 0;
  font-size: 13px;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.notify-detail-content-box {
  padding: 14px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.notify-detail-content-label {
  margin-bottom: 8px;
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.notify-detail-content {
  font-size: 14px;
  line-height: 1.65;
  color: var(--el-text-color-primary);
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}

.notify-detail-empty {
  font-size: 13px;
  color: var(--el-text-color-placeholder);
}

.tabular {
  font-variant-numeric: tabular-nums;
}

@media (max-width: 520px) {
  .notify-detail-meta {
    grid-template-columns: 1fr;
  }
}
</style>
