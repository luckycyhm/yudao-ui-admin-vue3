<template>
  <ContentWrap class="caiyi-entity-page">
    <header class="page-header">
      <div class="page-title-area">
        <h2 class="page-title">实体映射与数据更正</h2>
      </div>
    </header>

    <el-tabs v-model="activeTab" class="entity-tabs">
      <el-tab-pane label="实体映射" name="alias">
        <div class="filter-toolbar">
          <div class="toolbar-row">
            <el-radio-group v-model="queryParams.scope" size="small" @change="handleQuery">
              <el-radio-button value="PUBLISHED">数据服务映射</el-radio-button>
              <el-radio-button value="RECORDED">管理登记</el-radio-button>
            </el-radio-group>
            <span class="toolbar-meta">共 {{ total }} 条映射</span>
          </div>
          <el-form :inline="true" :model="queryParams" class="query-form" @submit.prevent="handleQuery">
            <el-form-item label="实体类型">
              <el-select
                v-model="queryParams.entityType"
                clearable
                placeholder="全部"
                class="!w-150px"
              >
                <el-option label="球队" value="TEAM" />
                <el-option label="联赛" value="LEAGUE" />
                <el-option label="公司" value="COMPANY" />
                <el-option label="比赛" value="FIXTURE" />
                <el-option label="球员" value="PLAYER" />
              </el-select>
            </el-form-item>
            <el-form-item label="来源命名空间">
              <el-input
                v-model.trim="queryParams.source"
                placeholder="全部"
                clearable
                class="!w-150px"
              />
            </el-form-item>
            <el-form-item label="关键词">
              <el-input
                v-model="queryParams.keyword"
                placeholder="来源ID/名称/标准ID"
                clearable
                class="!w-220px"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" native-type="submit">
                <Icon icon="ep:search" class="mr-5px" />搜索
              </el-button>
            </el-form-item>
          </el-form>
        </div>

        <el-alert v-if="listError" type="error" show-icon :closable="false" :title="listError" class="mb-12px" />
        <el-table v-else v-loading="loading" :data="list" :stripe="true" border size="small">
          <el-table-column label="实体类型" prop="entityType" width="110" />
          <el-table-column label="来源" prop="source" width="90" />
          <el-table-column label="来源ID" prop="sourceId" width="150" show-overflow-tooltip />
          <el-table-column
            :label="queryParams.scope === 'PUBLISHED' ? '已知别名' : '来源名称'"
            prop="aliasName"
            min-width="140"
            show-overflow-tooltip
          />
          <el-table-column label="标准ID" prop="canonicalId" width="150" show-overflow-tooltip />
          <el-table-column label="标准名称" prop="canonicalName" min-width="140" show-overflow-tooltip />
          <el-table-column
            v-if="queryParams.scope === 'PUBLISHED'"
            label="证据"
            min-width="180"
            show-overflow-tooltip
          >
            <template #default="{ row }">{{ citationLabel(row.citationRefs) }}</template>
          </el-table-column>
          <!-- @vue-generic {EntityApi.AliasVO} -->
          <el-table-column
            v-if="queryParams.scope === 'PUBLISHED'"
            label="操作"
            width="230"
            :fixed="appStore.getMobile ? false : 'right'"
            class-name="table-actions"
          >
            <template #default="{ row }">
              <template v-if="['TEAM', 'LEAGUE', 'COMPANY'].includes(row.entityType)">
                <el-button
                  link
                  type="primary"
                  v-hasPermi="['caiyi:entity:update']"
                  @click="openForm(row)"
                  >修正映射</el-button
                >
                <el-button
                  link
                  type="primary"
                  v-hasPermi="['caiyi:entity:update']"
                  @click="openMerge(row)"
                  >合并到…</el-button
                >
                <el-button
                  link
                  type="primary"
                  v-hasPermi="['caiyi:entity:update']"
                  @click="openSplit(row)"
                  >拆分…</el-button
                >
              </template>
            </template>
          </el-table-column>
          <el-table-column
            v-if="queryParams.scope === 'RECORDED'"
            label="登记状态"
            prop="status"
            width="100"
          />
          <el-table-column
            v-if="queryParams.scope === 'RECORDED'"
            label="更新时间"
            prop="updatedAt"
            width="180"
            :formatter="dateFormatter"
          />
          <template #empty>
            <div class="table-empty">
              <span>{{
                loading
                  ? '正在读取映射记录…'
                  : aliasFiltered
                    ? '没有符合当前筛选条件的映射'
                    : queryParams.scope === 'RECORDED'
                      ? '暂无管理登记记录'
                      : '暂无数据服务映射'
              }}</span>
              <el-button v-if="aliasFiltered && !loading" link type="primary" @click="resetAliasQuery">
                重置筛选
              </el-button>
            </div>
          </template>
        </el-table>
        <Pagination
          :total="total"
          v-model:page="queryParams.pageNo"
          v-model:limit="queryParams.pageSize"
          @pagination="getList"
        />
      </el-tab-pane>

      <el-tab-pane label="映射差异" name="conflict">
        <div class="filter-toolbar">
          <el-form :inline="true" class="query-form" @submit.prevent="getConflicts">
            <el-form-item label="实体类型">
              <el-select v-model="conflictQuery.entityType" clearable placeholder="全部" class="!w-130px">
                <el-option label="球队" value="TEAM" />
                <el-option label="联赛" value="LEAGUE" />
                <el-option label="公司" value="COMPANY" />
                <el-option label="球员" value="PLAYER" />
                <el-option label="比赛" value="FIXTURE" />
              </el-select>
            </el-form-item>
            <el-form-item label="来源">
              <el-input v-model="conflictQuery.source" placeholder="如 500" class="!w-130px" clearable />
            </el-form-item>
            <el-form-item label="关键字">
              <el-input
                v-model="conflictQuery.keyword"
                placeholder="名称/来源 ID/内部 ID"
                class="!w-200px"
                clearable
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" native-type="submit">查询</el-button>
            </el-form-item>
          </el-form>
          <span v-if="conflictChecked > 0" class="toolbar-meta">
            本次核对已发布映射 {{ conflictChecked }} 条，检出冲突 {{ conflictPreviewTotal }} 组
          </span>
        </div>

        <el-alert v-if="conflictError" type="error" show-icon :closable="false" :title="conflictError" class="mb-12px">
          <el-button link type="primary" @click="getConflicts">重新读取</el-button>
        </el-alert>
        <el-table
          v-else
          v-loading="conflictLoading"
          :data="conflicts"
          :stripe="true"
          border
          size="small"
          empty-text="当前范围内没有冲突"
        >
          <el-table-column label="类型" width="120">
            <template #default="{ row }">
              <el-tag size="small" :type="row.conflictKind === 'DUPLICATE_SOURCE_KEY' ? 'danger' : 'warning'">
                {{ row.conflictKind === 'DUPLICATE_SOURCE_KEY' ? '来源键重复' : '登记不一致' }}
              </el-tag>
            </template>
          </el-table-column>
          <el-table-column label="实体类型" prop="entityType" width="100" />
          <el-table-column label="来源" prop="source" width="95" />
          <el-table-column label="来源 ID" min-width="130" show-overflow-tooltip>
            <template #default="{ row }">{{
              row.sourceIds?.length ? row.sourceIds.join(' / ') : row.sourceId
            }}</template>
          </el-table-column>
          <el-table-column label="登记名称" prop="aliasName" min-width="130" show-overflow-tooltip />
          <el-table-column label="登记标准 ID" prop="canonicalId" min-width="130" show-overflow-tooltip />
          <el-table-column label="数据服务标准 ID" prop="publishedId" min-width="150" show-overflow-tooltip />
          <el-table-column label="差异" min-width="200">
            <template #default="{ row }">{{
              row.reason === 'SOURCE_NOT_FOUND'
                ? '来源对象未匹配'
                : row.reason === 'TARGET_DISAGREEMENT'
                  ? '标准实体不一致'
                  : row.reason
            }}</template>
          </el-table-column>
        </el-table>
      </el-tab-pane>

      <el-tab-pane label="数据更正" name="correction">
        <section class="panel-card" aria-label="读取并提交比赛字段更正">
          <div class="panel-card-head">
            <strong class="panel-card-title">读取当前值并发布修订</strong>
          </div>
          <el-form :inline="true" :model="correction" class="query-form">
            <el-form-item label="比赛 ID">
              <el-input v-model="correction.entityId" placeholder="如 f500-1430744" class="!w-180px" />
            </el-form-item>
            <el-form-item label="字段">
              <el-select v-model="correction.field" class="!w-130px">
                <el-option label="开赛时间" value="kickoff" />
                <el-option label="场地" value="venue" />
              </el-select>
            </el-form-item>
            <el-form-item>
              <el-button type="primary" plain @click="readCurrent">读取当前值</el-button>
            </el-form-item>
          </el-form>

          <div v-if="selectedState" class="correction-editor">
            <div class="correction-facts">
              <div class="fact-chip">
                <span>当前值</span>
                <strong>{{ selectedState.currentValue ?? '未知' }}</strong>
              </div>
              <div v-if="selectedState.overridden" class="fact-chip">
                <span>来源值</span>
                <strong>{{ selectedState.sourceValue ?? '未知' }}</strong>
              </div>
            </div>
            <el-form :inline="true" :model="correction" class="query-form">
              <el-form-item v-if="selectedState.overridden">
                <el-checkbox v-model="correction.restoreSource">恢复来源值</el-checkbox>
              </el-form-item>
              <el-form-item v-if="!correction.restoreSource" label="更正值">
                <el-input
                  v-model="correction.newValue"
                  class="!w-220px"
                  :placeholder="correction.field === 'kickoff' ? '日期和时刻，含时区' : '场地名称'"
                />
              </el-form-item>
              <el-form-item label="原因">
                <el-input v-model="correction.reason" class="!w-220px" placeholder="说明修订依据" />
              </el-form-item>
              <el-form-item>
                <el-button
                  type="primary"
                  v-hasPermi="['caiyi:entity:update']"
                  :loading="publishing"
                  @click="submitCorrection"
                  >发布更正</el-button
                >
              </el-form-item>
            </el-form>
          </div>
        </section>

        <div class="filter-toolbar">
          <el-radio-group v-model="correctionScope" size="small" @change="changeScope">
            <el-radio-button value="ALL">全部记录</el-radio-button>
            <el-radio-button value="PUBLISHED">已发布修订</el-radio-button>
            <el-radio-button value="RECORDED">历史登记</el-radio-button>
          </el-radio-group>
          <span class="toolbar-meta">共 {{ correctionTotal }} 条修订</span>
        </div>

        <el-alert v-if="correctionsError" type="error" show-icon :closable="false" :title="correctionsError" class="mb-12px">
          <el-button link type="primary" @click="getCorrections">重新读取</el-button>
        </el-alert>
        <el-table
          v-else
          :data="corrections"
          :stripe="true"
          border
          size="small"
          empty-text="暂无数据更正记录"
        >
          <el-table-column label="实体" prop="entityId" min-width="150" show-overflow-tooltip />
          <el-table-column label="字段" prop="field" width="100" />
          <el-table-column label="原值" prop="oldValue" min-width="140" show-overflow-tooltip />
          <el-table-column label="新值" prop="newValue" min-width="140" show-overflow-tooltip />
          <el-table-column label="原因" prop="reason" min-width="150" show-overflow-tooltip />
          <el-table-column label="操作人" prop="operator" width="90" />
          <el-table-column label="时间" prop="createdAt" width="180" :formatter="dateFormatter" />
          <el-table-column label="关联比赛" min-width="160">
            <template #default="{ row }">
              <div class="fixture-links">
                <el-button
                  v-for="id in row.fixtureIds || (row.entityType === 'FIXTURE' ? [row.entityId] : [])"
                  :key="id"
                  link
                  type="primary"
                  @click="showImpact(id)"
                  >{{ id }}</el-button
                >
              </div>
            </template>
          </el-table-column>
        </el-table>
        <Pagination
          :total="correctionTotal"
          v-model:page="correctionPageNo"
          v-model:limit="correctionPageSize"
          @pagination="getCorrections"
        />
      </el-tab-pane>

      <el-tab-pane label="合并/拆分记录" name="merge">
        <div class="filter-toolbar">
          <div class="toolbar-row">
            <el-radio-group v-model="historyKind" size="small" @change="queryMerges">
              <el-radio-button value="merge">合并记录</el-radio-button>
              <el-radio-button value="split">拆分记录</el-radio-button>
            </el-radio-group>
            <span class="toolbar-meta">共 {{ mergeTotal }} 条记录</span>
          </div>
          <el-form :inline="true" :model="mergeQuery" class="query-form" @submit.prevent="queryMerges">
            <el-form-item label="实体类型">
              <el-select
                v-model="mergeQuery.entityType"
                clearable
                placeholder="全部"
                class="!w-150px"
                @change="queryMerges"
              >
                <el-option label="球队" value="TEAM" />
                <el-option label="联赛" value="LEAGUE" />
                <el-option label="公司" value="COMPANY" />
              </el-select>
            </el-form-item>
            <el-form-item :label="historyKind === 'merge' ? '被合并方' : '被拆分方'">
              <el-input
                v-model.trim="mergeQuery.fromId"
                placeholder="标准 ID"
                clearable
                class="!w-160px"
              />
            </el-form-item>
            <el-form-item v-if="historyKind === 'merge'" label="目标">
              <el-input
                v-model.trim="mergeQuery.intoId"
                placeholder="标准 ID"
                clearable
                class="!w-160px"
              />
            </el-form-item>
            <el-form-item>
              <el-button type="primary" native-type="submit">
                <Icon icon="ep:search" class="mr-5px" />搜索
              </el-button>
            </el-form-item>
          </el-form>
        </div>

        <el-alert v-if="mergeListError" type="error" show-icon :closable="false" :title="mergeListError" class="mb-12px" />
        <el-table
          v-else
          v-loading="mergeLoading"
          :data="merges"
          :stripe="true"
          border
          size="small"
          :empty-text="historyKind === 'merge' ? '还没有合并记录' : '还没有拆分记录'"
        >
          <el-table-column label="类型" prop="entityType" width="100" />
          <el-table-column label="原实体" prop="fromId" min-width="150" show-overflow-tooltip />
          <el-table-column label="目标" prop="intoId" min-width="150" show-overflow-tooltip />
          <el-table-column v-if="historyKind === 'split'" label="新实体名称" prop="intoName" min-width="150" show-overflow-tooltip />
          <el-table-column label="原因" prop="reason" min-width="180" show-overflow-tooltip />
          <el-table-column label="操作者" prop="operator" width="100" />
          <el-table-column label="时间" :prop="historyKind === 'merge' ? 'mergedAt' : 'splitAt'" width="180" :formatter="dateFormatter" />
          <el-table-column :label="historyKind === 'merge' ? '影响' : '迁移记录'" min-width="220" show-overflow-tooltip>
            <template #default="{ row }">{{ collapseJson(historyKind === 'merge' ? row.affected : row.moved) }}</template>
          </el-table-column>
        </el-table>
        <Pagination
          :total="mergeTotal"
          v-model:page="mergeQuery.pageNo"
          v-model:limit="mergeQuery.pageSize"
          @pagination="getMerges"
        />
      </el-tab-pane>
    </el-tabs>
  </ContentWrap>

  <Dialog
    v-model="impactVisible"
    :title="'关联业务 · ' + (impact?.entityId || '') + (impact?.entityType ? '（' + entityNames[impact.entityType] + '）' : '')"
    width="880"
  >
    <div v-if="impact" class="impact-dialog">
      <div class="impact-counts mb-12px">
        <div class="impact-stat"><span>比赛</span><strong>{{ impact.counts?.fixtures ?? 0 }}</strong></div>
        <div class="impact-stat"><span>方案</span><strong>{{ impact.counts?.schemes ?? 0 }}</strong></div>
        <div class="impact-stat"><span>报告</span><strong>{{ impact.counts?.reports ?? 0 }}</strong></div>
        <div class="impact-stat"><span>报价</span><strong>{{ impact.counts?.quotes ?? 0 }}</strong></div>
        <div class="impact-stat"><span>基本面</span><strong>{{ impact.counts?.fundamentals ?? 0 }}</strong></div>
        <div class="impact-stat"><span>公开链接</span><strong>{{ impact.counts?.publicLinks ?? 0 }}</strong></div>
      </div>
      <el-alert
        v-if="impact.score?.observed === 'unavailable'"
        class="mb-12px"
        title="暂时无法读取比赛资料，请稍后重新打开。下方关联记录仍可查看。"
        type="warning"
        show-icon
        :closable="false"
      />
      <div v-else-if="impact.score?.fixtureId" class="impact-score-banner mb-12px">
        <strong>比分：{{ impact.score.homeScore ?? '—' }} : {{ impact.score.awayScore ?? '—' }}</strong>
        <span class="toolbar-meta">
          {{ saleStatus[impact.score.status ?? ''] || '销售状态未知' }} · 开赛时间（北京）{{ beijingTime(impact.score.kickoff) }}
        </span>
      </div>

      <div class="impact-subhead">报价</div>
      <el-table :data="impact.quotes" size="small" border stripe empty-text="没有受影响报价" class="mb-12px">
        <el-table-column label="方案" prop="schemeId" min-width="150" show-overflow-tooltip />
        <el-table-column label="比赛" prop="fixtureId" width="135" />
        <el-table-column label="玩法" prop="market" width="90" />
        <el-table-column label="主/平/客" min-width="140">
          <template #default="{ row }">{{ row.home }} / {{ row.draw }} / {{ row.away }}</template>
        </el-table-column>
        <el-table-column label="公司" prop="companyName" min-width="130" />
      </el-table>

      <div class="impact-subhead">基本面</div>
      <el-table :data="impact.fundamentals" size="small" border stripe empty-text="没有受影响基本面" class="mb-12px">
        <el-table-column label="比赛" prop="fixtureId" width="135" />
        <el-table-column label="维度" prop="dimension" width="100" />
        <el-table-column label="来源" prop="source" width="110" />
        <el-table-column label="摘要" prop="summary" min-width="240" show-overflow-tooltip />
      </el-table>

      <div class="impact-subhead">公开链接</div>
      <el-table :data="impact.publicLinks" size="small" border stripe empty-text="没有受影响公开链接" class="mb-12px">
        <!-- @vue-generic {EntityApi.LinkImpact} -->
        <el-table-column label="类型" width="108">
          <template #default="{ row }">{{ linkLabel(row) }}</template>
        </el-table-column>
        <!-- @vue-generic {EntityApi.LinkImpact} -->
        <el-table-column label="关联对象 / 指纹" min-width="230">
          <template #default="{ row }">
            <el-tooltip :content="row.id" placement="top">
              <span class="break-all">{{ linkSummary(row) }}</span>
            </el-tooltip>
          </template>
        </el-table-column>
        <!-- @vue-generic {EntityApi.LinkImpact} -->
        <el-table-column label="状态" width="94">
          <template #default="{ row }">{{ linkStatus(row) }}</template>
        </el-table-column>
        <el-table-column label="撤回或到期时间（北京）" min-width="174">
          <template #default="{ row }">{{ beijingTime(row.revokedAt || row.expiresAt) }}</template>
        </el-table-column>
      </el-table>

      <div class="impact-subhead">方案 / 报告</div>
      <el-table :data="impact.schemes" size="small" border stripe empty-text="没有关联方案" class="mb-8px">
        <el-table-column label="方案 ID" prop="id" />
        <el-table-column label="修订" prop="revision" width="80" align="right" />
      </el-table>
      <el-table :data="impact.reports" size="small" border stripe empty-text="没有关联报告">
        <el-table-column label="报告 ID" prop="id" />
        <el-table-column label="版本" prop="version" width="80" align="right" />
      </el-table>
    </div>
  </Dialog>

  <Dialog v-model="formVisible" title="修正来源映射" width="540">
    <div class="dialog-context-card mb-12px">
      <div class="context-row">
        <span>来源对象</span>
        <strong>{{ formData.source }} · {{ formData.entityType }} · {{ formData.sourceId }}</strong>
      </div>
      <div class="context-row">
        <span>当前标准 ID</span>
        <strong class="tabular">{{ formData.expectedId }}</strong>
      </div>
    </div>
    <el-form :model="formData" label-width="105px">
      <el-form-item v-if="mappingHasRevision">
        <el-checkbox v-model="formData.restoreSource">恢复来源映射</el-checkbox>
      </el-form-item>
      <template v-if="!formData.restoreSource">
        <el-form-item label="标准实体 ID"><el-input v-model="formData.canonicalId" /></el-form-item>
        <el-form-item label="补充别名"><el-input v-model="formData.aliasName" /></el-form-item>
      </template>
      <el-form-item label="证据">
        <el-select
          v-model="formData.evidenceIds"
          multiple
          filterable
          allow-create
          default-first-option
          :reserve-keyword="false"
          placeholder="粘贴情报流给出的证据 ID，回车确认"
          class="!w-full"
        />
        <div class="field-hint">
          证据 ID 形如 f500-1428131:ai_news:home。直接填写 ID 优先引用当前发布版，填写「证据ID@版本摘要」可引用指定历史版。数据服务核对证据和可确认的比赛归属；跨比赛对象无法核对时，请在修正原因中写明依据。
        </div>
      </el-form-item>
      <el-form-item label="修正原因"><el-input v-model="formData.note" /></el-form-item>
    </el-form>
    <template #footer>
      <el-button @click="formVisible = false">取消</el-button>
      <el-button type="primary" :loading="savingMapping" @click="submitForm">发布映射</el-button>
    </template>
  </Dialog>

  <Dialog v-model="mergeVisible" title="合并实体" width="560">
    <div class="dialog-context-card mb-12px">
      <div class="context-row">
        <span>被合并实体</span>
        <strong>{{ mergeForm.entityType }} · {{ mergeForm.fromId }}</strong>
      </div>
      <div class="context-row">
        <span>来源键与别名</span>
        <span>本行 1 条（{{ mergeForm.source }} · {{ mergeForm.sourceId }}），已知别名 {{ mergeForm.aliasCount }} 个；合并会带走该实体全部来源键。</span>
      </div>
    </div>
    <el-form :model="mergeForm" label-width="115px">
      <el-form-item label="目标标准 ID" required>
        <el-select
          v-model="mergeForm.intoId"
          filterable
          allow-create
          default-first-option
          placeholder="选择同类型实体，或直接填写标准 ID"
          class="!w-full"
        >
          <el-option
            v-for="target in mergeForm.targets"
            :key="target.id"
            :label="target.id + ' · ' + target.name"
            :value="target.id"
          />
        </el-select>
      </el-form-item>
      <el-form-item label="原因" required>
        <el-input
          v-model="mergeForm.reason"
          type="textarea"
          :rows="3"
          placeholder="说明合并依据，如同一支球队的两种写法"
        />
      </el-form-item>
    </el-form>
    <el-alert v-if="mergeForm.error" type="error" show-icon :closable="false" :title="mergeForm.error">
      <el-button link type="primary" @click="reloadMerge">重新读取</el-button>
    </el-alert>
    <template #footer>
      <el-button @click="mergeVisible = false">取消</el-button>
      <el-button type="primary" :loading="mergeSaving" @click="submitMerge">确认合并</el-button>
    </template>
  </Dialog>

  <Dialog v-model="splitVisible" title="拆分实体" width="620" :before-close="closeSplit">
    <section v-if="splitCommand" class="split-confirm-box break-all">
      <div class="split-confirm-head">
        <strong>{{ splitCommand.entityType }} · {{ splitCommand.fromId }} → {{ splitCommand.intoId }}（{{ splitCommand.intoName }}）</strong>
        <span class="toolbar-meta">
          迁走 {{ splitCommand.moved.sourceKeys.length }} / {{ splitForm.candidates.length }} 个来源键、{{ splitCommand.moved.fixtureIds.length }} 场比赛
        </span>
      </div>
      <el-scrollbar max-height="260px" class="split-confirm-list">
        <div v-for="item in splitCommand.moved.sourceKeys" :key="keyOf(item)" class="split-confirm-item">
          {{ item.source }} · {{ item.sourceId }}
        </div>
        <div v-for="id in splitCommand.moved.fixtureIds" :key="id" class="split-confirm-item">比赛 · {{ id }}</div>
      </el-scrollbar>
      <p class="split-confirm-reason">拆分原因：{{ splitCommand.reason }}</p>
    </section>
    <el-form v-else :model="splitForm" label-width="115px">
      <el-form-item label="原实体">
        <strong>{{ splitForm.entityType }} · {{ splitForm.fromId }}</strong>
      </el-form-item>
      <el-form-item label="迁走来源键">
        <span v-if="splitLoading" role="status" class="toolbar-meta">正在读取全部来源键…</span>
        <el-alert v-else-if="splitReadError" type="error" show-icon :closable="false" :title="splitReadError">
          <el-button link type="primary" @click="loadSplitCandidates">重新读取</el-button>
        </el-alert>
        <template v-else>
          <div class="split-keys-bar" role="status">
            <span>已选 {{ splitForm.keys.length }} / {{ splitForm.candidates.length }} 个来源键</span>
            <div class="split-keys-actions">
              <el-button link type="primary" @click="splitForm.keys = splitForm.candidates.map(keyOf)">全选</el-button>
              <el-button link type="primary" @click="splitForm.keys = []">清空</el-button>
            </div>
          </div>
          <el-scrollbar max-height="200px" class="split-keys-box w-full">
            <el-checkbox-group v-model="splitForm.keys" aria-label="迁走来源键" class="split-keys">
              <el-checkbox v-for="k in splitForm.candidates" :key="keyOf(k)" :value="keyOf(k)">
                {{ k.source }} · {{ k.sourceId }}
              </el-checkbox>
            </el-checkbox-group>
          </el-scrollbar>
        </template>
      </el-form-item>
      <el-form-item label="迁走比赛">
        <el-input
          v-model="splitForm.fixtureText"
          type="textarea"
          :rows="2"
          :disabled="splitForm.entityType === 'COMPANY'"
          :placeholder="
            splitForm.entityType === 'COMPANY'
              ? '公司不涉及比赛，只迁来源键'
              : '可选，每行一个比赛 ID，如 f500-1430744'
          "
        />
      </el-form-item>
      <el-form-item label="新标准 ID" required>
        <el-input
          v-model.trim="splitForm.newId"
          placeholder="拆出后的标准实体 ID，不能与已存在的 ID 重复"
        />
      </el-form-item>
      <el-form-item label="新名称" required>
        <el-input v-model.trim="splitForm.intoName" placeholder="拆出后的标准实体名称" />
      </el-form-item>
      <el-form-item label="原因" required>
        <el-input
          v-model="splitForm.reason"
          type="textarea"
          :rows="3"
          placeholder="说明拆分依据，如不同球队被错误合并"
        />
      </el-form-item>
    </el-form>
    <el-alert v-if="splitForm.error" type="error" show-icon :closable="false" :title="splitForm.error">
      <el-button link type="primary" @click="loadSplitCandidates">重新读取</el-button>
    </el-alert>
    <template #footer>
      <el-button :disabled="splitSaving" @click="splitVisible = false">取消</el-button>
      <template v-if="splitCommand">
        <el-button :disabled="splitSaving" @click="splitCommand = undefined">返回修改</el-button>
        <el-button type="primary" :loading="splitSaving" @click="submitSplit">确认拆分</el-button>
      </template>
      <el-button v-else type="primary" :disabled="!splitReady" @click="reviewSplit">核对拆分范围</el-button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { dateFormatter } from '@/utils/formatTime'
import * as EntityApi from '@/api/caiyi/entity'
import { useAppStore } from '@/store/modules/app'

defineOptions({ name: 'CaiyiEntity' })
const appStore = useAppStore()

const message = useMessage()
const activeTab = ref('alias')

const loading = ref(false)
const listError = ref('')
let listRequest = 0
const list = ref<EntityApi.AliasVO[]>([])
const total = ref(0)
const queryParams = reactive({
  pageNo: 1,
  pageSize: 10,
  entityType: '',
  source: '',
  keyword: '',
  scope: 'PUBLISHED'
})

const getList = async () => {
  const request = ++listRequest
  loading.value = true
  listError.value = ''
  try {
    const data = await EntityApi.getAliasPage({ ...queryParams })
    if (request === listRequest) {
      list.value = data.list
      total.value = data.total
    }
  } catch {
    if (request === listRequest) {
      list.value = []
      total.value = 0
      listError.value = '映射读取失败，请重新查询'
    }
  } finally {
    if (request === listRequest) loading.value = false
  }
}
const handleQuery = () => {
  queryParams.pageNo = 1
  getList()
}
const aliasFiltered = computed(() =>
  Boolean(queryParams.entityType || queryParams.source.trim() || queryParams.keyword.trim())
)
const resetAliasQuery = () => {
  queryParams.entityType = ''
  queryParams.source = ''
  queryParams.keyword = ''
  handleQuery()
}

const formVisible = ref(false)
const mappingHasRevision = ref(false)
const savingMapping = ref(false)
const formData = reactive({
  entityType: '',
  source: '',
  sourceId: '',
  aliasName: '',
  canonicalId: '',
  expectedId: '',
  note: '',
  restoreSource: false,
  // 证据引用：空数组即「本次修订没有可挂的证据」，依据仍由修正原因承担。
  evidenceIds: [] as string[]
})
const openForm = (row: EntityApi.AliasVO) => {
  Object.assign(formData, {
    entityType: row.entityType,
    source: row.source,
    sourceId: row.sourceId,
    aliasName: '',
    canonicalId: row.canonicalId,
    expectedId: row.canonicalId,
    note: '',
    restoreSource: false,
    evidenceIds: []
  })
  mappingHasRevision.value = row.revision != null
  formVisible.value = true
}
const submitForm = async () => {
  if (!formData.note.trim() || (!formData.restoreSource && !formData.canonicalId.trim()))
    return message.error('请填写修正原因和标准实体 ID')
  savingMapping.value = true
  try {
    const receipt = await EntityApi.saveAlias({ ...formData })
    message.success(receipt.status === 'UNCHANGED' ? '当前映射已一致' : '已发布修订 ' + receipt.id)
    formVisible.value = false
    await Promise.allSettled([getList(), getConflicts(), getCorrections()])
  } finally {
    savingMapping.value = false
  }
}

const citationLabel = (refs: EntityApi.AliasVO['citationRefs']) =>
  refs.map(({ evidenceId, revision }) => revision ? evidenceId + '@' + revision : evidenceId).join('、') || '—'

// 合并：把当前行的标准实体合并进用户填写的目标标准实体
const mergeVisible = ref(false)
const mergeSaving = ref(false)
const mergeForm = reactive({
  entityType: 'TEAM' as EntityApi.MergeEntityType,
  fromId: '',
  intoId: '',
  reason: '',
  source: '',
  sourceId: '',
  aliasCount: 0,
  error: '',
  // 同 entityType 的已有标准实体，复用映射分页端点，不新造查询端点
  targets: [] as { id: string; name: string }[]
})
const aliasCountOf = (row: EntityApi.AliasVO) =>
  (row.aliasName || '')
    .split('、')
    .map((part) => part.trim())
    .filter(Boolean).length
/** 同类型标准实体候选：按 currentEntityType 拉一页映射，按 canonicalId 去重。 */
const loadMergeTargets = async (entityType: EntityApi.MergeEntityType, fromId: string) => {
  try {
    const data = await EntityApi.getAliasPage({
      pageNo: 1,
      pageSize: 200,
      entityType,
      scope: 'PUBLISHED'
    })
    const seen = new Map<string, string>()
    for (const item of (data?.list || []) as EntityApi.AliasVO[]) {
      if (!item.canonicalId || item.canonicalId === fromId || seen.has(item.canonicalId)) continue
      seen.set(item.canonicalId, item.canonicalName || item.canonicalId)
    }
    mergeForm.targets = [...seen].map(([id, name]) => ({ id, name }))
  } catch {
    // 候选读不到时仍可手填目标标准 ID，不阻断操作
    mergeForm.targets = []
  }
}
const openMerge = async (row: EntityApi.AliasVO) => {
  if (!row.canonicalId) return message.error('该行没有标准 ID，无法合并')
  const entityType = row.entityType as EntityApi.MergeEntityType
  Object.assign(mergeForm, {
    entityType,
    fromId: row.canonicalId,
    intoId: '',
    reason: '',
    source: row.source,
    sourceId: row.sourceId,
    aliasCount: aliasCountOf(row),
    error: '',
    targets: []
  })
  mergeVisible.value = true
  await loadMergeTargets(entityType, row.canonicalId)
}
/** 重新读取：按当前实体重取候选，并清掉上一次的冲突提示。 */
const reloadMerge = async () => {
  mergeForm.error = ''
  await loadMergeTargets(mergeForm.entityType, mergeForm.fromId)
}
const submitMerge = async () => {
  if (!mergeForm.intoId) return message.error('请填写目标标准 ID')
  if (mergeForm.intoId === mergeForm.fromId)
    return message.error('目标标准 ID 不能与被合并实体相同')
  if (!mergeForm.reason.trim()) return message.error('请填写合并原因')
  mergeForm.error = ''
  mergeSaving.value = true
  try {
    const receipt = await EntityApi.mergeEntity({
      entityType: mergeForm.entityType,
      fromId: mergeForm.fromId,
      intoId: mergeForm.intoId,
      reason: mergeForm.reason
    })
    message.success(
      `已合并 ${receipt.fromId} → ${receipt.intoId}；来源键 ${receipt.affected.sourceKeys ?? '—'}、别名 ${receipt.affected.aliases ?? '—'}、比赛 ${receipt.affected.fixtures ?? '—'}、报价 ${receipt.affected.quotes ?? '—'}`
    )
    mergeVisible.value = false
    await Promise.allSettled([getList(), getConflicts(), getMerges()])
  } catch {
    // 400/404/409 的具体文案已由后端 CommonResult.msg 给出、axios 拦截器已弹出；
    // 这里把同一口径的可操作提示留在弹窗里，避免一闪而过的通知。
    mergeForm.error = '当前值已更新，请重新读取后确认；若目标实体不存在或该实体已合并，请核对后重试'
  } finally {
    mergeSaving.value = false
  }
}

// 拆分：把当前行上的来源键/比赛迁到一个新的标准实体
const splitVisible = ref(false)
const splitSaving = ref(false)
const closeSplit = (done: () => void) => {
  if (!splitSaving.value) done()
}
const splitLoading = shallowRef(false)
const splitReadError = shallowRef('')
const splitCommand = shallowRef<EntityApi.SplitCommand>()
let splitRequest = 0
const splitForm = reactive({
  entityType: 'TEAM' as EntityApi.MergeEntityType,
  fromId: '',
  newId: '',
  intoName: '',
  reason: '',
  fixtureText: '',
  error: '',
  keys: [] as string[],
  candidates: [] as { source: string; sourceId: string }[]
})
const keyOf = (k: { source: string; sourceId: string }) => JSON.stringify([k.source, k.sourceId])
const splitReady = computed(() =>
  splitVisible.value && !splitLoading.value && !splitReadError.value && !splitForm.error && !splitSaving.value &&
  splitForm.candidates.length > 0
)
const loadSplitCandidates = async () => {
  if (splitSaving.value || !splitVisible.value) return
  const request = ++splitRequest
  const { entityType, fromId } = splitForm
  const current = () => splitVisible.value && request === splitRequest
  const previous = new Set(splitForm.keys)
  const firstRead = !splitForm.candidates.length
  splitLoading.value = true
  splitReadError.value = ''
  splitForm.error = ''
  splitCommand.value = undefined
  try {
    const pageSize = 200
    let total: number | undefined
    const seen = new Set<string>()
    const candidates: EntityApi.MovedScope['sourceKeys'] = []
    for (let pageNo = 1; ; pageNo++) {
      const data: { list: EntityApi.AliasVO[]; total: number } = await EntityApi.getAliasPage({
        pageNo, pageSize, entityType, keyword: fromId, scope: 'PUBLISHED'
      })
      if (!current()) return
      total ??= data.total
      if (!Number.isSafeInteger(total) || total < 0 || total !== data.total ||
          data.list.length !== Math.min(pageSize, total - seen.size)) {
        throw new Error('映射分页不完整')
      }
      // 关键词还会命中别名和其它标准 ID，只有精确匹配的来源键可以迁走。
      for (const item of data.list) {
        const key = keyOf(item)
        if (seen.has(key) || !item.source || !item.sourceId) throw new Error('映射来源键异常')
        seen.add(key)
        if (item.entityType === entityType && item.canonicalId === fromId) {
          candidates.push({ source: item.source, sourceId: item.sourceId })
        }
      }
      if (seen.size === total) break
    }
    if (!candidates.length) {
      splitReadError.value = '该实体已没有可迁走的来源键，请重新查询映射。'
      return
    }
    splitForm.candidates = candidates
    splitForm.keys = candidates.map(keyOf).filter(key => firstRead || previous.has(key))
  } catch {
    if (current()) splitReadError.value = '未能完整读取来源键，暂不能拆分。请重新读取后核对。'
  } finally {
    if (current()) splitLoading.value = false
  }
}
const openSplit = async (row: EntityApi.AliasVO) => {
  if (splitSaving.value) return
  if (!row.canonicalId) return message.error('该行没有标准 ID，无法拆分')
  Object.assign(splitForm, {
    entityType: row.entityType as EntityApi.MergeEntityType,
    fromId: row.canonicalId,
    newId: '',
    intoName: '',
    reason: '',
    fixtureText: '',
    error: '',
    candidates: [],
    keys: []
  })
  splitReadError.value = ''
  splitVisible.value = true
  await loadSplitCandidates()
}
const reviewSplit = () => {
  if (!splitReady.value) return
  const fixtureIds = [...new Set(splitForm.fixtureText
    .split(/\r?\n/)
    .map((id) => id.trim())
    .filter(Boolean))]
  if (!splitForm.keys.length && !fixtureIds.length)
    return message.error('请至少选择一个要迁走的来源键或比赛')
  if (!splitForm.newId) return message.error('请填写新标准 ID')
  if (splitForm.newId === splitForm.fromId) return message.error('新标准 ID 不能与原实体相同')
  if (!splitForm.intoName.trim()) return message.error('请填写新名称')
  if (!splitForm.reason.trim()) return message.error('请填写拆分原因')
  const selected = new Set(splitForm.keys)
  splitForm.error = ''
  splitCommand.value = {
    entityType: splitForm.entityType,
    fromId: splitForm.fromId,
    intoId: splitForm.newId,
    intoName: splitForm.intoName,
    moved: {
      sourceKeys: splitForm.candidates.filter((k) => selected.has(keyOf(k))),
      fixtureIds
    },
    reason: splitForm.reason
  }
}
const submitSplit = async () => {
  if (!splitReady.value || !splitCommand.value) return
  splitSaving.value = true
  try {
    const receipt = await EntityApi.splitEntity(splitCommand.value)
    message.success(
      `已拆分出 ${receipt.intoId}；迁出来源键 ${receipt.affected.sourceKeys}、比赛 ${receipt.affected.fixtures}`
    )
    splitVisible.value = false
    await Promise.allSettled([getList(), getConflicts(), getMerges()])
  } catch {
    // 400/404/409 的文案由后端 CommonResult.msg 给出并经拦截器提示；
    // 弹窗内保留同一口径的可操作提示，避免用户只看到一闪而过的消息。
    splitCommand.value = undefined
    splitForm.error = '拆分未获确认，请重新读取并核对新标准 ID、来源键和比赛归属。'
  } finally {
    splitSaving.value = false
  }
}

const conflicts = ref<any[]>([])
const conflictLoading = ref(false)
const conflictError = ref('')
/** 冲突检索范围：三个条件同时作用于「已发布映射自身冲突」与「本地登记差异」两层。 */
const conflictQuery = reactive({ entityType: '', source: '', keyword: '' })
const conflictChecked = ref(0)
const conflictPreviewTotal = ref(0)
const getConflicts = async () => {
  conflictLoading.value = true
  conflictError.value = ''
  try {
    const res: any = await EntityApi.getConflictList({ ...conflictQuery, pageNo: 1, pageSize: 20 })
    conflicts.value = res?.list ?? []
    conflictChecked.value = res?.checked ?? 0
    conflictPreviewTotal.value =
      (res?.publishedTotal ?? 0) + (res?.recordedTotal ?? 0)
    if (res?.recordedError) conflictError.value = res.recordedError
  } catch {
    conflictError.value = '来源映射核对失败，请重新读取'
  } finally {
    conflictLoading.value = false
  }
}

const correction = reactive({
  entityType: 'FIXTURE',
  entityId: '',
  field: 'kickoff',
  newValue: '',
  reason: '',
  restoreSource: false
})
const current = ref<any>()
const selectedState = computed(() =>
  current.value?.entityId === correction.entityId.trim() &&
  current.value?.field === correction.field
    ? current.value
    : undefined
)
watch(
  () => [correction.entityId, correction.field],
  () => {
    current.value = undefined
    correction.newValue = ''
    correction.restoreSource = false
  }
)
const readCurrent = async () => {
  if (!correction.entityId.trim()) return message.error('请填写比赛 ID')
  current.value = undefined
  current.value = await EntityApi.getCorrectionCurrent(correction.entityId.trim(), correction.field)
}
const corrections = ref<any[]>([])
const correctionsError = ref('')
const correctionScope = ref('ALL')
const correctionTotal = ref(0)
const correctionPageNo = ref(1)
const correctionPageSize = ref(10)
let historyRequest = 0
const getCorrections = async () => {
  const request = ++historyRequest
  correctionsError.value = ''
  try {
    const data = await EntityApi.getCorrectionPage({
      pageNo: correctionPageNo.value,
      pageSize: correctionPageSize.value,
      scope: correctionScope.value
    })
    if (request === historyRequest) {
      corrections.value = data.list
      correctionTotal.value = data.total
    }
  } catch {
    if (request === historyRequest) correctionsError.value = '更正记录读取失败'
  }
}
const changeScope = () => {
  correctionPageNo.value = 1
  return getCorrections()
}
const publishing = ref(false)
const submitCorrection = async () => {
  if (
    !selectedState.value ||
    !correction.reason.trim() ||
    (!correction.restoreSource && !correction.newValue.trim())
  )
    return message.error('请读取当前值并填写更正值和原因')
  publishing.value = true
  try {
    const saved = await EntityApi.saveCorrection({
      ...correction,
      oldValue: selectedState.value.currentValue
    })
    message.success(saved.status === 'UNCHANGED' ? '当前值已一致' : '已发布修订 ' + saved.revision)
    correctionScope.value = 'ALL'
    correction.newValue = ''
    correction.restoreSource = false
    await Promise.allSettled([readCurrent(), changeScope()])
  } finally {
    publishing.value = false
  }
}
const impactVisible = ref(false)
const impact = ref<EntityApi.FixtureImpact>()
const linkNames: Record<EntityApi.LinkImpact['linkType'], string> = {
  SCHEME_SHARE: '方案分享',
  REPORT_SHARE: '报告分享',
  ANALYSIS_SHARE: '分析分享',
  REPORT_PUBLICATION: '报告发布'
}
const linkLabel = (row: EntityApi.LinkImpact) => linkNames[row.linkType]
const linkStatus = (link: EntityApi.LinkImpact) => {
  if (link.revokedAt || link.kind === 'REVOKED') return '已撤回'
  if (link.expiresAt && Date.parse(link.expiresAt) <= Date.now()) return '已到期'
  if (link.kind === 'HIDDEN') return '已隐藏'
  if (link.kind === 'PUBLISHED') return '已发布'
  return link.linkType === 'REPORT_PUBLICATION' ? '未发布' : '未撤回'
}
const entityNames: Record<string, string> = { FIXTURE: '比赛', TEAM: '球队', LEAGUE: '联赛' }
const saleStatus: Record<string, string> = { OPEN: '在售', CLOSED: '已截止' }
const beijingTime = (value?: string | null) =>
  value && Number.isFinite(Date.parse(value))
    ? new Date(value).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false })
    : '—'
const linkSummary = (link: EntityApi.LinkImpact) => {
  const [objectId, digest] = link.id.split(':sha256:')
  return digest ? `${objectId} · ${digest.slice(0, 12)}` : objectId
}
const showImpact = async (id: string) => {
  impact.value = await EntityApi.getFixtureImpact(id)
  impactVisible.value = true
}

// 两种历史共用当前查询条件和分页，合并多一个目标过滤。
const historyKind = ref<'merge' | 'split'>('merge')
const mergeQuery = reactive({ pageNo: 1, pageSize: 10, entityType: '', fromId: '', intoId: '' })
const merges = ref<(EntityApi.MergeRecord | EntityApi.SplitRecord)[]>([])
const mergeTotal = ref(0)
const mergeLoading = ref(false)
const mergeListError = ref('')
let mergeRequest = 0
const collapseJson = (value: any) => (value == null ? '-' : JSON.stringify(value))
const getMerges = async () => {
  const request = ++mergeRequest
  mergeLoading.value = true
  mergeListError.value = ''
  try {
    const { intoId, ...filters } = mergeQuery
    const data = historyKind.value === 'merge'
      ? await EntityApi.mergePage({ ...filters, intoId })
      : await EntityApi.splitPage(filters)
    if (request === mergeRequest) {
      merges.value = data.list
      mergeTotal.value = data.total
    }
  } catch {
    if (request === mergeRequest) {
      merges.value = []
      mergeTotal.value = 0
      mergeListError.value = '实体变更记录读取失败，请重新查询'
    }
  } finally {
    if (request === mergeRequest) mergeLoading.value = false
  }
}
const queryMerges = () => {
  mergeQuery.pageNo = 1
  return getMerges()
}

onMounted(async () => {
  await Promise.allSettled([getList(), getConflicts(), getCorrections(), getMerges()])
})
</script>

<style scoped>
.tabular {
  font-variant-numeric: tabular-nums;
}

.caiyi-entity-page {
  font-variant-numeric: tabular-nums;
}

.page-header {
  display: flex;
  margin-bottom: 14px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}

.page-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 12px;
}

.page-title {
  margin: 0;
  font-size: 18px;
  font-weight: 700;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}

.filter-toolbar {
  display: flex;
  padding: 12px 16px;
  margin-bottom: 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px 14px;
}

.toolbar-row {
  display: flex;
  width: 100%;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
}

.toolbar-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
  font-variant-numeric: tabular-nums;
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

:deep(td.table-actions .cell) {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 4px 8px;
}

:deep(td.table-actions .el-button + .el-button) {
  margin-left: 0;
}

.panel-card {
  padding: 16px 18px;
  margin-bottom: 14px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  box-shadow: 0 1px 2px rgb(20 25 35 / 3%);
}

.panel-card-head {
  display: flex;
  margin-bottom: 12px;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 4px 12px;
}

.panel-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.correction-editor {
  display: flex;
  padding-top: 12px;
  margin-top: 12px;
  border-top: 1px dashed var(--el-border-color);
  flex-direction: column;
  gap: 12px;
}

.correction-facts {
  display: flex;
  flex-wrap: wrap;
  gap: 10px 14px;
}

.fact-chip {
  display: flex;
  padding: 10px 14px;
  font-size: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  flex-direction: column;
  gap: 4px;
  font-variant-numeric: tabular-nums;
}

.fact-chip span {
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.fact-chip strong {
  font-size: 14px;
  font-weight: 700;
  color: var(--el-text-color-primary);
}

.fixture-links {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 8px;
}

.fixture-links .el-button + .el-button {
  margin-left: 0;
}

.impact-dialog {
  font-variant-numeric: tabular-nums;
}

.impact-counts {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(120px, 100%), 1fr));
  gap: 10px;
}

.impact-stat {
  display: flex;
  padding: 10px 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  flex-direction: column;
  gap: 4px;
}

.impact-stat span {
  font-size: 12px;
  font-weight: 500;
  color: var(--el-text-color-secondary);
}

.impact-stat strong {
  font-size: 20px;
  font-weight: 700;
  line-height: 1.25;
  color: var(--el-text-color-primary);
  font-variant-numeric: tabular-nums;
}

.impact-score-banner {
  display: flex;
  padding: 10px 14px;
  font-size: 13px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
  font-variant-numeric: tabular-nums;
}

.impact-subhead {
  margin-bottom: 6px;
  font-size: 13px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.dialog-context-card {
  display: flex;
  padding: 12px 16px;
  font-size: 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 12px;
  flex-direction: column;
  gap: 6px;
  font-variant-numeric: tabular-nums;
}

.context-row {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 4px 10px;
}

.context-row > span:first-child {
  min-width: 72px;
  color: var(--el-text-color-secondary);
}

.field-hint {
  margin-top: 4px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.split-confirm-box {
  display: flex;
  font-size: 13px;
  line-height: 1.6;
  flex-direction: column;
  gap: 10px;
}

.split-confirm-head {
  display: flex;
  padding: 12px 14px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
  flex-direction: column;
  gap: 4px;
}

.split-confirm-list {
  padding: 10px 14px;
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.split-confirm-item {
  padding: 2px 0;
  font-size: 12px;
}

.split-confirm-reason {
  margin: 0;
  color: var(--el-text-color-regular);
}

.split-keys-bar {
  display: flex;
  width: 100%;
  margin-bottom: 6px;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.split-keys-actions {
  display: flex;
  gap: 8px;
}

.split-keys-box {
  padding: 8px 12px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 10px;
}

.split-keys :deep(.el-checkbox) {
  height: auto;
  max-width: 100%;
  min-height: 28px;
}

.split-keys :deep(.el-checkbox__label) {
  white-space: normal;
  overflow-wrap: anywhere;
}
</style>
