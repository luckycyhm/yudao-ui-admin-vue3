import request from '@/config/axios'

export interface AliasVO {
  id?: number
  entityType: string
  source: string
  sourceId: string
  aliasName: string
  canonicalId: string
  sourceEntityId?: string
  revision?: number | null
  canonicalName: string
  status?: string
  note?: string
  updatedAt?: string
  /** 提交修订时携带的证据 ID（Evidence.id，形如 f500-1428131:ai_news:away）。 */
  evidenceIds?: string[]
  /** 最近一次映射修订绑定的原件证据。 */
  citationRefs: { evidenceId: string; revision: string }[]
}

export const getAliasPage = (params: any) => {
  return request.get({ url: '/caiyi/entity/alias/page', params })
}

export const saveAlias = (data: any) => {
  return request.post({ url: '/caiyi/entity/alias/save', data })
}

/**
 * 冲突列表。两类冲突合并返回：`layer=PUBLISHED` 是已发布映射自身说不通
 * （同一来源两条来源键指向同一内部实体），`layer=RECORDED` 是本地登记与已发布映射不一致。
 * 三个过滤条件同时作用于两层；`checked` 是本次参与核对的已发布映射行数。
 */
export const getConflictList = (params?: {
  entityType?: string
  source?: string
  keyword?: string
  pageNo?: number
  pageSize?: number
}) => {
  return request.get({ url: '/caiyi/entity/conflict/list', params })
}

export const saveCorrection = (data: any) => {
  return request.post({ url: '/caiyi/entity/correction/save', data })
}

export const getCorrectionPage = (params: any) => {
  return request.get({ url: '/caiyi/entity/correction/page', params })
}

export const getCorrectionCurrent = (entityId: string, field: string) =>
  request.get({ url: '/caiyi/entity/correction/current', params: { entityId, field } })

export interface LinkImpact {
  linkType: 'SCHEME_SHARE' | 'REPORT_SHARE' | 'ANALYSIS_SHARE' | 'REPORT_PUBLICATION'
  /** 发布编号，分享记录为关联对象编号与不可打开链接的 SHA-256 指纹。 */
  id: string
  kind: string | null
  reportId: string | null
  createdAt: string
  expiresAt: string | null
  revokedAt: string | null
}

export interface FixtureImpact {
  entityId: string
  entityType: string
  fixtures: string[]
  schemes: { id: string; revision: number }[]
  reports: { id: string; version: number }[]
  quotes: Record<string, unknown>[]
  fundamentals: Record<string, unknown>[]
  publicLinks: LinkImpact[]
  counts: Record<'fixtures' | 'schemes' | 'reports' | 'quotes' | 'fundamentals' | 'publicLinks', number>
  score: {
    observed?: 'data-service' | 'unavailable'
    fixtureId?: string
    homeScore?: number | null
    awayScore?: number | null
    status?: string
    kickoff?: string | null
  }
}

export const getFixtureImpact = (entityId: string): Promise<FixtureImpact> =>
  request.get({ url: '/caiyi/entity/correction/impact', params: { entityId } })

/** 合并/拆分只开放球队、联赛、公司（数据服务 mergeTable 的同一范围）。 */
export type MergeEntityType = 'TEAM' | 'LEAGUE' | 'COMPANY'

export interface MovedScope {
  sourceKeys: { source: string; sourceId: string }[]
  fixtureIds: string[]
}

/**
 * 合并请求体，字段与数据服务 `/internal/v1/entities/merge` 的契约一致。
 * 业务代理（AdminCaiyiEntityController.MergeSave）接收的是同名 note 字段，
 * 由本函数在提交时转换；operator 由后端取登录用户，前端不传；
 * expectedMappingRevision 取合并前从映射入口读到的 max(mapping_revision)，空值时不校验。
 */
export interface MergeCommand {
  entityType: MergeEntityType
  fromId: string
  intoId: string
  reason: string
  expectedMappingRevision?: string
}

/** 拆分请求体，字段与数据服务 `/internal/v1/entities/split` 的契约一致（代理同样收 note）。 */
export interface SplitCommand {
  entityType: MergeEntityType
  fromId: string
  intoId: string
  intoName: string
  moved: MovedScope
  reason: string
}

/** 合并回执/记录里的 affected：数据服务按实体类型给不同键，公司合并另有 quotes。 */
export interface MergeAffected {
  sourceKeys?: number
  aliases?: number
  fixtures?: number
  quotes?: number
}

export interface MergeReceipt {
  mergeId: number
  entityType: string
  fromId: string
  intoId: string
  affected: MergeAffected
  mappingRevisions: number
  mergedAt: string
}

export interface SplitReceipt {
  splitId: number
  entityType: string
  fromId: string
  intoId: string
  intoName: string
  moved: MovedScope
  affected: { sourceKeys: number; fixtures: number }
  splitAt: string
}

export interface MergeRecord {
  mergeId: number
  entityType: string
  fromId: string
  intoId: string
  reason: string
  operator: string
  affected: MergeAffected | null
  mergedAt: string
  revertedAt: string | null
}

/**
 * 合并实体：把 fromId 合并进 intoId。
 *
 * 业务代理的 MergeSave 只认 note（它再转成数据服务的 reason），
 * 因此这里把前端语义字段 reason 显式映射成 note 后提交，并丢掉 undefined 的可选键，
 * 避免把 expectedMappingRevision: undefined 当成「传了空串」参与修订校验。
 */
export const mergeEntity = (data: MergeCommand): Promise<MergeReceipt> =>
  request.post({
    url: '/caiyi/entity/merge',
    data: {
      entityType: data.entityType,
      fromId: data.fromId,
      intoId: data.intoId,
      note: data.reason,
      ...(data.expectedMappingRevision
        ? { expectedMappingRevision: data.expectedMappingRevision }
        : {})
    }
  })

/** 拆分实体：把 fromId 上选中的来源键/比赛迁到新实体 intoId。 */
export const splitEntity = (data: SplitCommand): Promise<SplitReceipt> =>
  request.post({
    url: '/caiyi/entity/split',
    data: {
      entityType: data.entityType,
      fromId: data.fromId,
      intoId: data.intoId,
      intoName: data.intoName,
      moved: data.moved,
      note: data.reason
    }
  })

export const mergePage = (params: {
  pageNo: number
  pageSize: number
  entityType?: string
  fromId?: string
  intoId?: string
}): Promise<{ list: MergeRecord[]; total: number }> =>
  request.get({ url: '/caiyi/entity/merge/page', params })

export interface SplitRecord {
  splitId: number
  entityType: string
  fromId: string
  intoId: string
  intoName: string
  moved: MovedScope
  reason: string
  operator: string
  splitAt: string
}

export const splitPage = (params: {
  pageNo: number
  pageSize: number
  entityType?: string
  fromId?: string
}): Promise<{ list: SplitRecord[]; total: number }> =>
  request.get({ url: '/caiyi/entity/split/page', params })
