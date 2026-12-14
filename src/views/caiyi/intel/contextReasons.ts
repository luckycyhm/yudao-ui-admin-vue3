export interface ContextReasonCopy {
  label: string
  guidance: string
}

const reasonCopies: Record<string, ContextReasonCopy> = {
  SOURCE_NOT_CONFIGURED: {
    label: '来源缺少有效配置',
    guidance: '核对并补齐该来源的凭证和接通配置，配置生效后再派发当前窗口。'
  },
  ENTITY_MAPPING_REQUIRED: {
    label: '需要先发布实体映射',
    guidance: '补齐并发布该来源的联赛、球队或比赛对应关系，再重新派发。'
  },
  SRC_AUTH_DENIED: {
    label: '来源拒绝认证',
    guidance: '核对并更新来源凭证或访问权限，认证未恢复前自动重试不会成功。'
  },
  SRC_RATE_LIMITED: {
    label: '来源触发限流',
    guidance: '等待来源限流或配额恢复后由窗口自动重试，具体计划重试时间见采集计划执行记录，不要连续手动派发。'
  },
  SOURCE_COOLDOWN: {
    label: '来源处于冷却期',
    guidance: '等待来源冷却结束，由窗口按来源允许的最早时间重试，具体计划重试时间见采集计划执行记录，不要提前派发。'
  },
  RETRY_BACKOFF: {
    label: '等待退避重试',
    guidance: '等待退避时间结束后由窗口自动重试，具体计划重试时间见采集计划执行记录；连续失败时核对上次来源结果。'
  },
  MISSING_PUBLICATION: {
    label: '尚无有效发布',
    guidance: '核对来源返回内容、比赛身份与发布校验结果；持续缺失时修正后另建补救计划。'
  },
  PARTIAL_PUBLICATION: {
    label: '仅部分内容已发布',
    guidance: '未覆盖部分尚未发布，窗口会继续补采；具体计划重试时间见采集计划执行记录，仍缺时另建补救计划。'
  },
  SRC_TIMEOUT: {
    label: '来源请求超时',
    guidance: '窗口会按退避时间自动重试；持续超时请检查上游可用性，必要时稍后另建补救计划。'
  },
  SRC_UNAVAILABLE: {
    label: '来源暂不可用',
    guidance: '窗口会退避重试；持续失败时核对上游状态、配置和网络接通后再派发。'
  },
  SRC_HTTP_ERROR: {
    label: '来源返回非成功状态',
    guidance: '等待退避重试；持续出现时核对来源请求参数与上游状态。'
  },
  SRC_PARSE_ERROR: {
    label: '来源响应无法解析',
    guidance: '核对来源接口变化、原件内容和解析配置，修正后再派发。'
  },
  SRC_RESPONSE_TOO_LARGE: {
    label: '来源响应超过大小上限',
    guidance: '核对来源请求范围或大小上限配置，调整后再派发。'
  },
  SRC_RESPONSE_REJECTED: {
    label: '来源响应未通过安全检查',
    guidance: '核对来源响应头、凭证使用和返回内容，排除敏感信息泄露后再派发。'
  },
  SRC_BUSINESS_ERROR: {
    label: '来源返回业务错误',
    guidance: '核对比赛身份、请求参数和来源限制，修正后再派发。'
  },
  SOURCE_INPUT_UNVERIFIED: {
    label: '来源请求未通过核验',
    guidance: '核对比赛身份、来源网址和访问范围，修正后再派发。'
  },
  SOURCE_PAUSED: {
    label: '来源采集已暂停',
    guidance: '确认来源或全局采集暂停状态，恢复后再由窗口派发。'
  },
  SOURCE_INTERRUPTED: {
    label: '来源采集被中断',
    guidance: '窗口会在退避后继续；持续中断时检查采集服务运行状态。'
  },
  IDENTITY_REQUIRED: {
    label: '需要先补齐比赛身份',
    guidance: '先取得并发布本场基础身份资料（比赛与场地资料），其余来源会随后继续。'
  },
  NEWS_APPROVAL_REQUIRED: {
    label: '需要先授权报道',
    guidance: '先在本场核准有效的授权报道，再重新派发或等待下一窗口。'
  },
  FIXTURE_OCCUPIED: {
    label: '同场任务占用中',
    guidance: '同场已有其他采集任务且不能共用；等待当前任务结束，或核对同场计划能否合并。'
  },
  OCCUPANT_CHANGED: {
    label: '同场任务已变化',
    guidance: '派发时同场任务状态已变化，请重新派发当前窗口。'
  },
  OUTSIDE_WINDOW: {
    label: '不在采集窗口内',
    guidance: '等待采集窗口开放后由窗口派发，或核对计划的开赛前分钟数和窗口时长。'
  },
  BINDING_UNAVAILABLE: {
    label: '销售归属不可用',
    guidance: '核对销售归属、比赛绑定和开赛时间是否已核准且一致，修正后重新派发。'
  },
  SALE_CLOSE_UNKNOWN: {
    label: '销售止售时间未知',
    guidance: '补齐或核对销售止售时间，确认后再派发。'
  },
  SALE_CLOSED: {
    label: '已售止或已开赛',
    guidance: '销售相关来源不再采集；如归属或时间有误，请先核对销售身份与开赛时间。'
  },
  PLAN_DISABLED: {
    label: '计划已停用',
    guidance: '如需继续采集，请启用该计划后再派发。'
  },
  NO_VALID_OUTPUT_BEFORE_DEADLINE: {
    label: '截止前未取得有效资料',
    guidance: '核对窗口时长和来源失败原因，必要时另建补救计划。'
  },
  MISSING: {
    label: '截止前未取得',
    guidance: '查看采集计划执行记录中的具体原因，必要时另建补救计划。'
  },
  REJECTED: {
    label: '结果未核准',
    guidance: '核对原件、比赛身份和发布校验结果，修正后补采。'
  },
  EMPTY: {
    label: '已核为空',
    guidance: '来源确认无可用记录；如与官方不符，请核对来源范围和对应关系。'
  },
  PARTIAL: {
    label: '仅部分取得',
    guidance: '核对缺项并等待窗口继续补采，仍缺时另建补救计划。'
  },
  LATE: {
    label: '已超过截止时间',
    guidance: '核对缺口原因，必要时另建补救计划。'
  },
  WAITING: {
    label: '等待后续执行',
    guidance: '等待窗口按计划重试；具体时间以执行记录中的计划重试时间为准，未到时间不会执行。'
  },
  PAUSED: {
    label: '已暂停',
    guidance: '确认计划或采集恢复后再派发。'
  },
  BLOCKED: {
    label: '受阻',
    guidance: '按具体原因处理后再派发。'
  },
  UNSCHEDULED: {
    label: '等待重新派发',
    guidance: '重新派发当前窗口后再核对分派结果。'
  },
  SOURCE_SCOPE_UNAVAILABLE: {
    label: '来源范围不可用',
    guidance: '核对来源覆盖的联赛、赛季和比赛范围，补齐后再派发。'
  },
  SOURCE_NOT_COLLECTED: {
    label: '来源资料尚未取得',
    guidance: '先完成前置目录或基础资料采集，再重新派发当前计划。'
  }
}

export function contextReason(code?: string | null) {
  return code ? reasonCopies[code] : undefined
}

export function contextReasonLabel(code?: string | null, fallback = '') {
  if (!code) return fallback || '—'
  return reasonCopies[code]?.label || fallback || code
}

export function contextReasonGuidance(code?: string | null) {
  return code ? reasonCopies[code]?.guidance || '' : ''
}

export function formatContextReasons(text?: string | null) {
  if (!text) return ''
  return text.replace(/[A-Z][A-Z0-9_]{2,79}/g, token => reasonCopies[token]?.label || token)
}

export function contextReasonGuidanceIn(text?: string | null) {
  if (!text) return ''
  const codes = [...new Set((text.match(/[A-Z][A-Z0-9_]{2,79}/g) || []).filter(code => reasonCopies[code]))]
  return codes.map(code => reasonCopies[code].guidance).join('；')
}
