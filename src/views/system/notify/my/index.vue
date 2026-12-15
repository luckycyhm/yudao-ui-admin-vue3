<template>
  <ContentWrap class="my-notify-page">
    <header class="page-header">
      <div class="page-title-area">
        <h2 class="page-title">我的站内信</h2>
        <span class="page-subtitle">查看个人消息，支持勾选或一键标记已读</span>
      </div>
      <div class="page-header-actions">
        <el-button
          type="primary"
          plain
          :disabled="!selectedIds.length || loading || updating"
          @click="handleUpdateList"
        >
          <Icon icon="ep:reading" class="mr-5px" />
          标记已读（已选 {{ selectedIds.length }} 条）
        </el-button>
        <el-button :disabled="loading || updating" @click="handleUpdateAll">
          <Icon icon="ep:check" class="mr-5px" />
          全部已读
        </el-button>
      </div>
    </header>

    <div class="filter-toolbar">
      <el-form
        ref="queryFormRef"
        :model="queryParams"
        :inline="true"
        class="query-form"
        @submit.prevent="handleQuery"
      >
        <el-form-item label="是否已读" prop="readStatus">
          <el-select
            v-model="queryParams.readStatus"
            placeholder="全部状态"
            clearable
            class="!w-180px"
            @change="handleQuery"
          >
            <el-option
              v-for="dict in getBoolDictOptions(DICT_TYPE.INFRA_BOOLEAN_STRING)"
              :key="String(dict.value)"
              :label="dict.label"
              :value="dict.value"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="发送时间" prop="createTime">
          <el-date-picker
            v-model="queryParams.createTime"
            value-format="YYYY-MM-DD HH:mm:ss"
            type="daterange"
            start-placeholder="开始日期"
            end-placeholder="结束日期"
            :default-time="[new Date('1 00:00:00'), new Date('1 23:59:59')]"
            class="!w-240px"
          />
        </el-form-item>
        <el-form-item>
          <el-button type="primary" native-type="submit" :disabled="loading || updating">
            <Icon icon="ep:search" class="mr-5px" /> 搜索
          </el-button>
          <el-button :disabled="loading || updating" @click="resetQuery">
            <Icon icon="ep:refresh" class="mr-5px" /> 重置
          </el-button>
        </el-form-item>
      </el-form>
      <span class="toolbar-meta">共 {{ total }} 条消息</span>
    </div>

    <el-alert
      v-if="failed"
      type="error"
      show-icon
      :closable="false"
      class="mb-12px"
      title="站内信列表更新失败"
    >
      <el-button type="primary" link :disabled="loading || updating" @click="getList">
        重新读取
      </el-button>
    </el-alert>

    <el-table
      v-loading="loading || updating"
      :data="list"
      ref="tableRef"
      row-key="id"
      border
      stripe
      class="notify-table"
      :row-class-name="tableRowClassName"
      @selection-change="handleSelectionChange"
    >
      <template #empty>
        <div class="table-empty-box">
          <el-empty :description="emptyText" :image-size="56" />
        </div>
      </template>

      <el-table-column type="selection" width="46" :selectable="selectable" :reserve-selection="true" />
      <el-table-column label="发送人" prop="templateNickname" width="150" show-overflow-tooltip>
        <template #default="{ row }">
          <span class="sender-cell">
            <span v-if="!row.readStatus" class="unread-dot" aria-label="未读" title="未读"></span>
            <span :class="{ 'is-unread-text': !row.readStatus }">
              {{ row.templateNickname || '系统通知' }}
            </span>
          </span>
        </template>
      </el-table-column>
      <el-table-column label="类型" align="center" prop="templateType" width="130">
        <template #default="scope">
          <dict-tag :type="DICT_TYPE.SYSTEM_NOTIFY_TEMPLATE_TYPE" :value="scope.row.templateType" />
        </template>
      </el-table-column>
      <el-table-column
        label="消息内容"
        prop="templateContent"
        min-width="260"
        show-overflow-tooltip
      >
        <template #default="{ row }">
          <span :class="{ 'is-unread-text': !row.readStatus }">
            {{ row.templateContent || '—' }}
          </span>
        </template>
      </el-table-column>
      <el-table-column label="是否已读" align="center" prop="readStatus" width="100">
        <template #default="scope">
          <dict-tag :type="DICT_TYPE.INFRA_BOOLEAN_STRING" :value="scope.row.readStatus" />
        </template>
      </el-table-column>
      <el-table-column
        label="发送时间"
        align="center"
        prop="createTime"
        width="175"
        :formatter="dateFormatter"
      />
      <el-table-column
        label="阅读时间"
        align="center"
        prop="readTime"
        width="175"
        :formatter="formatReadTime"
      />
      <el-table-column label="操作" align="center" width="110" fixed="right">
        <template #default="scope">
          <el-button
            link
            :type="scope.row.readStatus ? 'primary' : 'warning'"
            @click="openDetail(scope.row)"
          >
            {{ scope.row.readStatus ? '查看详情' : '标为已读' }}
          </el-button>
        </template>
      </el-table-column>
    </el-table>

    <div v-if="total" class="pager-row">
      <Pagination
        :total="total"
        v-model:page="queryParams.pageNo"
        v-model:limit="queryParams.pageSize"
        @pagination="getList"
      />
    </div>
  </ContentWrap>

  <!-- 表单弹窗：详情 -->
  <MyNotifyMessageDetail ref="detailRef" />
</template>

<script lang="ts" setup>
import { useEmitt } from '@/hooks/web/useEmitt'
import { DICT_TYPE, getBoolDictOptions } from '@/utils/dict'
import { dateFormatter } from '@/utils/formatTime'
import * as NotifyMessageApi from '@/api/system/notify/message'
import MyNotifyMessageDetail from './MyNotifyMessageDetail.vue'

defineOptions({ name: 'SystemMyNotify' })

const message = useMessage() // 消息

const { emitter } = useEmitt()
const loading = ref(true)
const updating = shallowRef(false)
const failed = shallowRef(false)
let listRequest = 0
const total = ref(0) // 列表的总页数
const list = ref<NotifyMessageApi.NotifyMessageVO[]>([])
const queryParams = reactive({
  pageNo: 1,
  pageSize: 10,
  readStatus: undefined,
  createTime: []
})
const queryFormRef = ref() // 搜索的表单
const tableRef = ref() // 表格的 Ref
const selectedIds = ref<number[]>([]) // 表格的选中 ID 数组

const emptyText = computed(() => {
  if (queryParams.readStatus !== undefined || queryParams.createTime?.length) {
    return '当前筛选条件下暂无站内信'
  }
  return '暂无站内信'
})

const formatReadTime = (row: NotifyMessageApi.NotifyMessageVO, column: any, cellValue: any) => {
  if (!row.readStatus || !cellValue) return '—'
  return dateFormatter(row, column, cellValue)
}

const tableRowClassName = ({ row }: { row: NotifyMessageApi.NotifyMessageVO }) => {
  return row.readStatus ? '' : 'notify-row-unread'
}

/** 查询列表 */
const getList = async () => {
  const current = ++listRequest
  loading.value = true
  failed.value = false
  try {
    const data = await NotifyMessageApi.getMyNotifyMessagePage({ ...queryParams })
    if (current !== listRequest) return
    list.value = data.list
    total.value = data.total
  } catch {
    if (current === listRequest) {
      failed.value = true
      tableRef.value?.clearSelection()
      list.value = []
      total.value = 0
    }
  } finally {
    if (current === listRequest) loading.value = false
  }
}

/** 搜索按钮操作 */
const handleQuery = () => {
  tableRef.value?.clearSelection()
  queryParams.pageNo = 1
  getList()
}

/** 重置按钮操作 */
const resetQuery = () => {
  queryFormRef.value?.resetFields()
  handleQuery()
}

/** 详情操作 */
const detailRef = ref()
const openDetail = (data: NotifyMessageApi.NotifyMessageVO) => {
  detailRef.value.open(data)
  if (!data.readStatus) markRead([data.id], data)
}

const handleUpdateAll = () => markRead()
const handleUpdateList = () => markRead([...selectedIds.value])

async function markRead(ids?: number[], single?: NotifyMessageApi.NotifyMessageVO) {
  if (updating.value || loading.value || ids?.length === 0) return
  updating.value = true
  try {
    const saved = ids
      ? await NotifyMessageApi.updateNotifyMessageRead(ids)
      : await NotifyMessageApi.updateAllNotifyMessageRead()
    if (!saved) {
      message.error('标记已读失败，请重试')
      return
    }
    if (single) {
      single.readStatus = true
      tableRef.value?.toggleRowSelection(single, false)
    } else {
      tableRef.value?.clearSelection()
      message.success(ids ? '已将所选站内信标记为已读' : '全部站内信已标记为已读')
    }
    emitter.emit('notify-message-read', undefined)
    await getList()
    if (single) {
      const refreshed = list.value.find((item) => item.id === single.id)
      if (refreshed) Object.assign(single, refreshed)
    }
  } catch {
    // 写入失败由请求拦截器提示，保留勾选项供重试。
  } finally {
    updating.value = false
  }
}

/** 某一行，是否允许选中 */
const selectable = (row) => {
  return !row.readStatus
}

/** 当表格选择项发生变化时会触发该事件  */
const handleSelectionChange = (array: NotifyMessageApi.NotifyMessageVO[]) => {
  selectedIds.value = array.filter((row) => !row.readStatus).map((row) => row.id)
}

/** 初始化 **/
onMounted(() => {
  getList()
})
</script>

<style scoped>
.my-notify-page {
  font-variant-numeric: tabular-nums;
}

.page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 16px;
  margin-bottom: 12px;
}

.page-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
}

.page-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.page-subtitle {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.page-header-actions {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
}

.page-header-actions :deep(.el-button + .el-button) {
  margin-left: 0;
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

.toolbar-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.notify-table {
  font-variant-numeric: tabular-nums;
}

.notify-table :deep(.notify-row-unread > td) {
  background-color: var(--el-color-primary-light-9);
}

.sender-cell {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  max-width: 100%;
}

.unread-dot {
  flex: none;
  width: 6px;
  height: 6px;
  background-color: var(--el-color-warning);
  border-radius: 50%;
}

.is-unread-text {
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.table-empty-box {
  padding: 12px 0;
}

.pager-row {
  display: flex;
  justify-content: flex-end;
  margin-top: 12px;
}
</style>
