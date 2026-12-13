const stateNames: Record<string, string> = {
  PUBLISHED: '已发布',
  PAUSED: '已暂停',
  QUEUED: '队列中',
  RUNNING: '运行中',
  STAGED: '已暂存',
  FAILED: '失败',
  CANCELLED: '已取消',
  RAW_ONLY: '仅原件',
  RAW_SAVED: '已存原件',
  COMPLETED: '已完成',
  SUCCESS: '已成功',
  PROCESSING: '处理中',
  PARTIAL: '部分完成'
}
export const stateLabel = (state: string) => stateNames[state] ?? state

const sourceNames: Record<string, string> = {
  '500': '赛事列表',
  '500-APP-SOCKET': '即时赛况',
  '500-APP-SOCKET-SEND': '赛况订阅',
  '500-APP-PROTOCOL-CLOCK': '时间同步',
  '500-APP-OPTIMIZATION': '奖金优化',
  '500-APP-SOCCER:all': '比分 · 全部赛事',
  '500-APP-SOCCER:jczq': '比分 · 竞彩',
  '500-H5-FOOTBALL:baseinfo': '比赛资料',
  '500-H5-FOOTBALL:events_statistics': '比赛事件与技术统计',
  '500-APP-API:PROVINCE': '地区目录',
  '500-APP-API:JCZQ': '竞彩足球',
  '500-APP-API:BJDC': '北京单场',
  '500-APP-API:RESULT': '竞彩赛果',
  '500-APP-API:BJDC-RESULT': '北京单场赛果',
  '500-SP-HISTORY': '固定奖金历史',
  '500-EXTERNAL': '外部来源批次',
  'ARCHIVE-H5-ONEODDS': '单场指数存档'
}

export const sourceLabel = (source: string) => sourceNames[source] ?? source.replace(/^500-/, '')

const checkpointNames: Record<string, string> = {
  PROTOCOL_CLOCK: '时间同步完成',
  OPTIMIZATION_SAVED: '已保存优化结果',
  PROTOCOL_MESSAGE: '已记录实时消息',
  NATIVE_SUBSCRIPTIONS: '已记录订阅',
  CATALOG_SAVED: '目录已保存',
  SOURCE_EMPTY: '本次未返回数据',
  NO_DATA: '无数据',
  FETCH: '请求数据',
  FAILED: '失败',
  RAW_SAVED: '原件已保存',
  SOURCE_FETCHED: '已取得数据',
  PUBLISHED: '已发布',
  SOURCE_SNAPSHOT_PUBLISHED: '已发布快照',
  RAW_COLLECTION_COMPLETED: '原件采集完成',
  SOURCE_CONTEXT_PUBLISHED: '已发布比赛资料',
  ENTITY_MAPPING_REQUIRED: '待核对对象关系',
  SOURCE_METADATA_RECORDED: '已记录数据摘要',
  HTTP_ERROR_RAW_SAVED: '请求异常，原件已保存'
}

export const checkpointLabel = (value?: string | null) => {
  if (!value) return '—'
  if (value.startsWith('sha256:')) return '检查点指纹 ' + value.slice(7, 19)
  return checkpointNames[value] ?? value
}

export const collectorTime = (value?: string | null) =>
  value
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '—'
