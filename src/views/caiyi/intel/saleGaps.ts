import type { SaleItem, SaleRequirement } from '@/api/caiyi/intel'
import { contextReasonGuidance, contextReasonLabel } from './contextReasons'

export type SaleView = 'GAPS' | 'ALL' | 'IDENTITY' | 'LATE' | 'INCOMPLETE'

const labels: Record<string, string> = {
  SPF: '胜平负', RQSPF: '让球胜平负', JQS: '总进球', BF: '比分', BQC: '半全场',
  IDENTITY_PENDING: '身份待核', VOID: '无效场次', SCORE_CONFLICT: '比分冲突', SINGLE: '单次存档',
  NOT_OBSERVED: '未取得公布证据', PUBLISHED_NOT_INGESTED: '官方已公布，彩果未取得',
  NOT_RELEASED: '已有原件，未核准发布', PENDING_RESULT: '待开奖', INITIAL_KNOWN: '已核初始',
  INITIAL_UNKNOWN: '初始待核',
  UNKNOWN: '清单范围未知', GROUPS_UNAVAILABLE: '缺少官方分组，无法确认清单范围',
  AUTO_VERIFIED: '自动核对范围',
  INDEPENDENT_CHECK_REQUIRED: '需人工独立核对', MATCHED: '独立全日核准', MISMATCH: '独立核对不一致（已阻断）',
  DIFFERENT: '官方赛程与计算器在售清单存在差异', NO_OPEN_ROWS: '本次观察无明确在售行',
  INCOMPLETE: '官方双源在售比对凭据不完整', INCOMPLETE_EVIDENCE: '本次快照证据不完整',
  NO_OBSERVATION: '尚无可用观察',
  VERIFIED: '已核准', NOT_ASSESSED: '尚未核对', NOT_REOBSERVED: '后续清单未出现',
  PENDING: '待处理', BLOCKED: '受阻', PUBLISHED: '已发布', LATE: '超期',
  PARTIAL: '部分取得', WAITING: '等待后续执行', PAUSED: '已暂停',
  SUPERSEDED: '已失效', ON_SALE: '在售', SUSPENDED: '明确暂停', NOT_LISTED: '本次未列为在售', UNCONFIRMED: '在售状态未确认', NEWS_APPROVAL_REQUIRED: '需授权报道',
  NOT_GENERATED: '未生成', SALE_NOT_PROVEN: '开售状态未证实', DISCOVERED_AFTER_CLOSE: '发现时已过售止时间',
  NO_SHARED_TABLE: '没有共同积分榜', SALE_CLOSE_UNKNOWN: '售止时间未核准',
  PREMATCH: '赛前', LAST_6: '近 6 场',
  DISABLE: '停用归属', DISABLED: '已停用', REBIND: '改绑比赛',
  requirements: '应采项', plans: '计划', publications: '发布记录', fixtures: '比赛',
  MISSING_IDENTITY: '缺少比赛身份', PENDING_CATALOG: '待建档', UNPUBLISHED_FIXTURE: '比赛未发布',
  INACTIVE_MAPPING: '映射失效', CONFLICTING_IDENTITIES: '比赛身份冲突', SALE_ID_MISMATCH: '销售身份不符',
  SALE_DAY_MISMATCH: '销售日或编号不符', KICKOFF_CHANGED: '开球时间变更', INCOMPLETE_SIDES: '双方身份不完整',
  UNVERIFIED_SIDE_OR_LEAGUE: '球队或赛事未核', BINDING_CHANGED: '归属已变化',
  HOME: '主队', AWAY: '客队', BOTH: '双方', RANK: '积分', FORM: '近况', NEWS: '新闻',
  MEETINGS: '交锋', MISSING: '未取得', EMPTY: '已核无记录', REJECTED: '未核准',
  NO_VALID_OUTPUT_BEFORE_DEADLINE: '截止前未取得有效资料'
}

export function saleLabel(key?: string | null) {
  return key ? labels[key] || contextReasonLabel(key) : '—'
}

export function saleScopeLabel(scope?: string | null) {
  if (scope === 'AUTO_VERIFIED') return '自动核对范围'
  if (scope === 'MATCHED') return '独立全日核准'
  if (scope === 'MISMATCH') return '独立核对不一致（已阻断）'
  if (scope === 'INDEPENDENT_CHECK_REQUIRED') return '需人工独立核对'
  if (scope === 'GROUPS_UNAVAILABLE') return '缺少官方分组，无法确认范围'
  if (scope === 'UNKNOWN') return '清单范围未知'
  return saleLabel(scope)
}

export function saleAutoCheckLabel(state?: string | null) {
  if (state === 'PASSED') return '自动核对通过'
  if (state === 'REVIEW_REQUIRED') return '自动核对异常，需人工复核'
  if (state === 'PENDING') return '自动核对等待中'
  return '暂无自动核对'
}

const guidance: Record<string, string> = {
  NOT_GENERATED: '先重核当日归属，确认已生成应采项，再检查计划来源。',
  UNCONFIRMED: '先核对官方开售证据，再重核当日归属。',
  DISABLED: '核对原纠正记录，确认正确比赛后再处理归属。',
  NOT_REOBSERVED: '最新清单未见本场，先核对官方清单的销售日范围。',
  DISCOVERED_AFTER_CLOSE: '发现时已过售止时间。请检查首次观察和计划登记时间，补录不能计入按时发布。',
  SALE_CLOSE_UNKNOWN: '核准本场售止时间后再重核归属。',
  NO_SHARED_TABLE: '核实两队所处赛事与赛季，保留无共同积分榜的结论。'
}

export function saleGuidance(code?: string | null) {
  return code ? guidance[code] || contextReasonGuidance(code) : ''
}

interface Column {
  subject: 'RANK' | 'FORM' | 'MEETINGS' | 'NEWS'
  sides: string[]
  scope: 'PREMATCH' | 'LAST_6' | 'PUBLISHED'
  label: string
  impact: string
}

const columns: Column[] = [
  { subject: 'RANK', sides: ['BOTH'], scope: 'PREMATCH', label: '积分排名', impact: '比赛详情 · 积分排名' },
  { subject: 'FORM', sides: ['HOME', 'AWAY'], scope: 'LAST_6', label: '两队近况', impact: '比赛详情 · 近况' },
  { subject: 'MEETINGS', sides: ['BOTH'], scope: 'LAST_6', label: '历史交锋', impact: '比赛详情 · 交锋' },
  { subject: 'NEWS', sides: ['BOTH'], scope: 'PUBLISHED', label: '赛前新闻', impact: '情报报告 · 赛前新闻' }
]

// 以服务端当次评估为准。一个近况栏目必须同时核到双方，缺行不能算通过。
function columnStatus(def: Column, active: SaleRequirement[]) {
  const required = active.filter(item => item.subject === def.subject && item.scope === def.scope
    && def.sides.includes(item.side))
  const sides = def.sides.map(side => {
    const row = required.find(item => item.side === side)
    const state = row?.state ?? 'NOT_GENERATED'
    return { side, state, reason: row?.reason, gap: state !== 'PUBLISHED' && state !== 'EMPTY' }
  })
  const common = sides.every(entry => entry.state === sides[0].state && entry.reason === sides[0].reason)
  const stateText = common ? saleLabel(sides[0].state)
    : sides.map(entry => saleLabel(entry.side) + saleLabel(entry.state)).join('、')
  const detailText = (common ? sides.slice(0, 1) : sides)
    .filter(entry => entry.reason && entry.reason !== entry.state)
    .map(entry => (common ? '' : saleLabel(entry.side) + ' · ') + saleLabel(entry.reason)).join('。')
  const recent = required.filter(item => item.publicationRevision != null && item.publishedAt)
    .sort((a, b) => Date.parse(b.publishedAt!) - Date.parse(a.publishedAt!))[0]
  const deadline = required.map(item => item.deadline).filter((at): at is string => !!at)
    .sort((a, b) => Date.parse(a) - Date.parse(b))[0] ?? null
  return {
    key: def.subject, label: def.label, impact: def.impact,
    scopeText: def.scope === 'PUBLISHED' ? '已发布报道' : saleLabel(def.scope),
    stateText, detailText, deadline,
    publishedAt: recent?.publishedAt, publicationRevision: recent?.publicationRevision,
    sides, gap: sides.some(entry => entry.gap),
    allPublished: sides.every(entry => entry.state === 'PUBLISHED')
  }
}

const priority = ['NOT_GENERATED', 'UNCONFIRMED', 'LATE', 'BLOCKED', 'PAUSED', 'PARTIAL', 'PENDING', 'WAITING']
function rank(state: string) {
  const index = priority.indexOf(state)
  return index < 0 ? priority.length : index
}

export function describeSaleGap(row: SaleItem) {
  const historical = !!row.supersededAt || !row.currentObservation
  const suspended = !historical && row.saleState === 'SUSPENDED'
  const notListed = !historical && row.saleState === 'NOT_LISTED'
  const nonOnSale = suspended || notListed
  const active = row.requirements.filter(req => req.state !== 'SUPERSEDED')
  const statuses = columns.map(def => columnStatus(def, active))
  const missing = statuses.filter(col => col.gap)
  const pendingDraw = row.drawCoverage.some(draw =>
    [draw.draw, draw.prize, draw.historyState].includes('IDENTITY_PENDING'))
  const identityPending =
    !historical && !nonOnSale && (row.saleState === 'UNCONFIRMED' || row.bindingState !== 'VERIFIED' || pendingDraw)
  const incomplete = !historical && !nonOnSale && !statuses.every(col => col.allPublished)
  const late = !historical && !nonOnSale && active.some(entry => entry.state === 'LATE')
  const hasGap = !historical && !nonOnSale && (identityPending || missing.length > 0)

  function firstGap() {
    if (!hasGap) return null
    if (row.saleState === 'UNCONFIRMED') return {
      cause: '开售待核', reason: saleLabel(row.saleState), guidance: guidance.UNCONFIRMED, impact: '在售范围和采集计划'
    }
    if (row.bindingState !== 'VERIFIED') return {
      cause: '归属待核', reason: saleLabel(row.bindingState), impact: '比赛详情与情报报告',
      guidance: saleGuidance(row.bindingState) || '在实体管理核准比赛身份，再重核当日归属。'
    }
    if (pendingDraw) return {
      cause: '开奖待核', reason: '赛果与开奖身份待核', impact: '赛果、开奖和资料库',
      guidance: '核对销售编号、比赛链接和比赛归属。'
    }
    const [first] = missing.flatMap(column => column.sides.filter(item => item.gap).map(item => ({ column, item })))
      .sort((a, b) => rank(a.item.state) - rank(b.item.state))
    const { item, column } = first
    return {
      cause: saleLabel(item.state), impact: column.impact,
      reason: !active.length ? '五项应采均未生成' : [column.label, item.reason && saleLabel(item.reason)].filter(Boolean).join(' · '),
      guidance: saleGuidance(item.reason) || saleGuidance(item.state) || '查看当前计划和最近执行记录，核对尚未发布的原因。'
    }
  }
  return {
    historical, suspended, notListed, identityPending, late, incomplete, hasGap, missing, columns: statuses,
    allPublished: !historical && !nonOnSale && !identityPending && !incomplete, primary: firstGap()
  }
}
