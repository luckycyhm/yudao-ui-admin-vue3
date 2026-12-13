<template>
  <ContentWrap>
    <el-tabs v-model="activeTab">
      <el-tab-pane label="实体映射" name="alias">
        <el-radio-group v-model="queryParams.scope" class="mb-12px" @change="handleQuery">
          <el-radio-button value="PUBLISHED">数据服务映射</el-radio-button>
          <el-radio-button value="RECORDED">管理登记</el-radio-button>
        </el-radio-group>
        <el-form :inline="true" :model="queryParams" class="-mb-15px">
          <el-form-item label="实体类型">
            <el-select
              v-model="queryParams.entityType"
              clearable
              placeholder="全部"
              class="!w-160px"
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
              class="!w-160px"
              @keyup.enter="handleQuery"
            />
          </el-form-item>
          <el-form-item label="关键词">
            <el-input
              v-model="queryParams.keyword"
              placeholder="来源ID/名称/标准ID"
              clearable
              class="!w-220px"
              @keyup.enter="handleQuery"
            />
          </el-form-item>
          <el-form-item>
            <el-button @click="handleQuery"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
          </el-form-item>
        </el-form>
        <el-alert v-if="listError" type="error" :closable="false" :title="listError" />
        <el-table v-else v-loading="loading" :data="list" :stripe="true">
          <el-table-column label="实体类型" prop="entityType" width="110" />
          <el-table-column label="来源" prop="source" width="90" />
          <el-table-column label="来源ID" prop="sourceId" width="150" />
          <el-table-column
            :label="queryParams.scope === 'PUBLISHED' ? '已知别名' : '来源名称'"
            prop="aliasName"
            min-width="140"
          />
          <el-table-column label="标准ID" prop="canonicalId" width="150" />
          <el-table-column label="标准名称" prop="canonicalName" min-width="140" />
          <el-table-column
            v-if="queryParams.scope === 'PUBLISHED'"
            label="证据"
            min-width="180"
            show-overflow-tooltip
          >
            <template #default="{ row }">{{ citationLabel(row.citationRefs) }}</template>
          </el-table-column>
          <el-table-column v-if="queryParams.scope === 'PUBLISHED'" label="操作" width="290">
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
        </el-table>
        <Pagination
          :total="total"
          v-model:page="queryParams.pageNo"
          v-model:limit="queryParams.pageSize"
          @pagination="getList"
        />
      </el-tab-pane>

      <el-tab-pane label="映射差异" name="conflict">
        <el-form :inline="true" class="mb-10px" @submit.prevent>
          <el-form-item label="实体类型">
            <el-select v-model="conflictQuery.entityType" clearable placeholder="全部" class="!w-130px">
              <el-option label="球队" value="TEAM" /><el-option label="联赛" value="LEAGUE" />
              <el-option label="公司" value="COMPANY" /><el-option label="球员" value="PLAYER" />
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
              @keyup.enter="getConflicts"
            />
          </el-form-item>
          <el-form-item>
            <el-button type="primary" @click="getConflicts">查询</el-button>
          </el-form-item>
        </el-form>
        <el-alert v-if="conflictError" type="error" :closable="false" :title="conflictError"
          ><el-button link @click="getConflicts">重新读取</el-button></el-alert
        >
        <el-table
          v-else
          v-loading="conflictLoading"
          :data="conflicts"
          :stripe="true"
          empty-text="当前范围内没有冲突"
        >
          <el-table-column label="类型" width="110">
            <template #default="{ row }">{{
              row.conflictKind === 'DUPLICATE_SOURCE_KEY' ? '来源键重复' : '登记不一致'
            }}</template>
          </el-table-column>
          <el-table-column label="实体类型" prop="entityType" width="100" />
          <el-table-column label="来源" prop="source" width="95" />
          <el-table-column label="来源 ID" min-width="130">
            <template #default="{ row }">{{
              row.sourceIds?.length ? row.sourceIds.join(' / ') : row.sourceId
            }}</template>
          </el-table-column>
          <el-table-column label="登记名称" prop="aliasName" min-width="130" />
          <el-table-column label="登记标准 ID" prop="canonicalId" min-width="130" />
          <el-table-column label="数据服务标准 ID" prop="publishedId" min-width="150" />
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
        <div v-if="conflictChecked > 0" class="mt-2 text-12px text-gray-500">
          本次核对已发布映射 {{ conflictChecked }} 条，检出冲突 {{ conflictPreviewTotal }} 组
        </div>
      </el-tab-pane>

      <el-tab-pane label="数据更正" name="correction">
        <el-form :inline="true" :model="correction" class="mb-10px">
          <el-form-item label="比赛 ID"
            ><el-input v-model="correction.entityId" placeholder="如 f500-1430744"
          /></el-form-item>
          <el-form-item label="字段"
            ><el-select v-model="correction.field" class="!w-130px">
              <el-option label="开赛时间" value="kickoff" /><el-option
                label="场地"
                value="venue"
              /> </el-select
          ></el-form-item>
          <el-form-item><el-button @click="readCurrent">读取当前值</el-button></el-form-item>
          <template v-if="selectedState">
            <el-form-item label="当前值">{{ selectedState.currentValue ?? '未知' }}</el-form-item>
            <el-form-item v-if="selectedState.overridden" label="来源值">{{
              selectedState.sourceValue ?? '未知'
            }}</el-form-item>
            <el-form-item v-if="selectedState.overridden"
              ><el-checkbox v-model="correction.restoreSource"
                >恢复来源值</el-checkbox
              ></el-form-item
            >
            <el-form-item v-if="!correction.restoreSource" label="更正值">
              <el-input
                v-model="correction.newValue"
                :placeholder="correction.field === 'kickoff' ? '日期和时刻，含时区' : '场地名称'"
              />
            </el-form-item>
            <el-form-item label="原因"><el-input v-model="correction.reason" /></el-form-item>
            <el-form-item
              ><el-button
                type="primary"
                v-hasPermi="['caiyi:entity:update']"
                :loading="publishing"
                @click="submitCorrection"
                >发布更正</el-button
              ></el-form-item
            >
          </template>
        </el-form>
        <el-radio-group v-model="correctionScope" class="mb-12px" @change="changeScope">
          <el-radio-button value="ALL">全部记录</el-radio-button
          ><el-radio-button value="PUBLISHED">已发布修订</el-radio-button
          ><el-radio-button value="RECORDED">历史登记</el-radio-button>
        </el-radio-group>
        <el-alert v-if="correctionsError" type="error" :closable="false" :title="correctionsError"
          ><el-button link @click="getCorrections">重新读取</el-button></el-alert
        >
        <el-table v-else :data="corrections" :stripe="true">
          <el-table-column label="实体" prop="entityId" min-width="150" />
          <el-table-column label="字段" prop="field" width="100" />
          <el-table-column label="原值" prop="oldValue" min-width="140" />
          <el-table-column label="新值" prop="newValue" min-width="140" />
          <el-table-column label="原因" prop="reason" min-width="150" />
          <el-table-column label="操作人" prop="operator" width="90" />
          <el-table-column label="时间" prop="createdAt" width="180" :formatter="dateFormatter" />
          <el-table-column label="关联比赛" min-width="160">
            <template #default="{ row }">
              <el-button
                v-for="id in row.fixtureIds || (row.entityType === 'FIXTURE' ? [row.entityId] : [])"
                :key="id"
                link
                type="primary"
                @click="showImpact(id)"
                >{{ id }}</el-button
              >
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
        <el-radio-group v-model="historyKind" class="mb-12px" @change="queryMerges">
          <el-radio-button value="merge">合并记录</el-radio-button>
          <el-radio-button value="split">拆分记录</el-radio-button>
        </el-radio-group>
        <el-form :inline="true" :model="mergeQuery" class="-mb-15px">
          <el-form-item label="实体类型">
            <el-select
              v-model="mergeQuery.entityType"
              clearable
              placeholder="全部"
              class="!w-160px"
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
              @keyup.enter="queryMerges"
            />
          </el-form-item>
          <el-form-item v-if="historyKind === 'merge'" label="目标">
            <el-input
              v-model.trim="mergeQuery.intoId"
              placeholder="标准 ID"
              clearable
              class="!w-160px"
              @keyup.enter="queryMerges"
            />
          </el-form-item>
          <el-form-item>
            <el-button @click="queryMerges"><Icon icon="ep:search" class="mr-5px" />搜索</el-button>
          </el-form-item>
        </el-form>
        <el-alert v-if="mergeListError" type="error" :closable="false" :title="mergeListError" />
        <el-table
          v-else
          v-loading="mergeLoading"
          :data="merges"
          :stripe="true"
          :empty-text="historyKind === 'merge' ? '还没有合并记录' : '还没有拆分记录'"
        >
          <el-table-column label="类型" prop="entityType" width="100" />
          <el-table-column label="原实体" prop="fromId" min-width="150" />
          <el-table-column label="目标" prop="intoId" min-width="150" />
          <el-table-column v-if="historyKind === 'split'" label="新实体名称" prop="intoName" min-width="150" />
          <el-table-column label="原因" prop="reason" min-width="180" />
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
    <template v-if="impact">
      <el-descriptions :column="6" border size="small" class="mb-12px">
        <el-descriptions-item label="比赛">{{ impact.counts?.fixtures ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="方案">{{ impact.counts?.schemes ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="报告">{{ impact.counts?.reports ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="报价">{{ impact.counts?.quotes ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="基本面">{{ impact.counts?.fundamentals ?? 0 }}</el-descriptions-item>
        <el-descriptions-item label="公开链接">{{ impact.counts?.publicLinks ?? 0 }}</el-descriptions-item>
      </el-descriptions>
      <el-alert
        v-if="impact.score?.observed === 'unavailable'"
        class="mb-12px"
        title="暂时无法读取比赛资料，请稍后重新打开。下方关联记录仍可查看。"
        type="warning"
        :closable="false"
      />
      <div v-else-if="impact.score?.fixtureId" class="mb-12px text-13px">
        比分：{{ impact.score.homeScore ?? '—' }} : {{ impact.score.awayScore ?? '—' }}
        <span class="ml-2 opacity-70">
          {{ saleStatus[impact.score.status ?? ''] || '销售状态未知' }} · 开赛时间（北京）{{ beijingTime(impact.score.kickoff) }}
        </span>
      </div>
      <div class="mb-6px text-12px opacity-70">报价</div>
      <el-table :data="impact.quotes" empty-text="没有受影响报价" class="mb-12px">
        <el-table-column label="方案" prop="schemeId" min-width="150" show-overflow-tooltip />
        <el-table-column label="比赛" prop="fixtureId" width="135" />
        <el-table-column label="玩法" prop="market" width="90" />
        <el-table-column label="主/平/客" min-width="140">
          <template #default="{ row }">{{ row.home }} / {{ row.draw }} / {{ row.away }}</template>
        </el-table-column>
        <el-table-column label="公司" prop="companyName" min-width="130" />
      </el-table>
      <div class="mb-6px text-12px opacity-70">基本面</div>
      <el-table :data="impact.fundamentals" empty-text="没有受影响基本面" class="mb-12px">
        <el-table-column label="比赛" prop="fixtureId" width="135" />
        <el-table-column label="维度" prop="dimension" width="100" />
        <el-table-column label="来源" prop="source" width="110" />
        <el-table-column label="摘要" prop="summary" min-width="240" show-overflow-tooltip />
      </el-table>
      <div class="mb-6px text-12px opacity-70">公开链接</div>
      <el-table :data="impact.publicLinks" empty-text="没有受影响公开链接" class="mb-12px">
        <el-table-column label="类型" width="108">
          <template #default="{ row }">{{ linkLabel(row) }}</template>
        </el-table-column>
        <el-table-column label="关联对象 / 指纹" min-width="230">
          <template #default="{ row }">
            <el-tooltip :content="row.id" placement="top">
              <span class="break-all">{{ linkSummary(row) }}</span>
            </el-tooltip>
          </template>
        </el-table-column>
        <el-table-column label="状态" width="94">
          <template #default="{ row }">{{ linkStatus(row) }}</template>
        </el-table-column>
        <el-table-column label="撤回或到期时间（北京）" min-width="174">
          <template #default="{ row }">{{ beijingTime(row.revokedAt || row.expiresAt) }}</template>
        </el-table-column>
      </el-table>
      <div class="mb-6px text-12px opacity-70">方案 / 报告</div>
      <el-table :data="impact.schemes" empty-text="没有关联方案" class="mb-8px">
        <el-table-column label="方案 ID" prop="id" /><el-table-column
          label="修订"
          prop="revision"
          width="80"
        />
      </el-table>
      <el-table :data="impact.reports" empty-text="没有关联报告">
        <el-table-column label="报告 ID" prop="id" /><el-table-column
          label="版本"
          prop="version"
          width="80"
        />
      </el-table>
    </template>
  </Dialog>
  <Dialog v-model="formVisible" title="修正来源映射" width="520">
    <el-form :model="formData" label-width="105px">
      <el-form-item label="来源对象"
        >{{ formData.source }} · {{ formData.entityType }} · {{ formData.sourceId }}</el-form-item
      >
      <el-form-item label="当前标准 ID">{{ formData.expectedId }}</el-form-item>
      <el-form-item v-if="mappingHasRevision"
        ><el-checkbox v-model="formData.restoreSource">恢复来源映射</el-checkbox></el-form-item
      >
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
        <div class="text-12px leading-5 opacity-70">
          证据 ID 形如 f500-1428131:ai_news:home。直接填写 ID 优先引用当前发布版，填写「证据ID@版本摘要」可引用指定历史版。数据服务核对证据和可确认的比赛归属；跨比赛对象无法核对时，请在修正原因中写明依据。
        </div>
      </el-form-item>
      <el-form-item label="修正原因"><el-input v-model="formData.note" /></el-form-item>
    </el-form>
    <template #footer
      ><el-button @click="formVisible = false">取消</el-button
      ><el-button type="primary" :loading="savingMapping" @click="submitForm"
        >发布映射</el-button
      ></template
    >
  </Dialog>

  <Dialog v-model="mergeVisible" title="合并实体" width="560">
    <el-form :model="mergeForm" label-width="115px">
      <el-form-item label="被合并实体">
        {{ mergeForm.entityType }} · {{ mergeForm.fromId }}
      </el-form-item>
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
      <el-form-item label="影响预览">
        <div class="leading-6">
          <div
            >来源键：本行 1 条（{{ mergeForm.source }} ·
            {{ mergeForm.sourceId }}），合并会带走该实体全部来源键</div
          >
          <div>已知别名：{{ mergeForm.aliasCount }} 个</div>
          <div>关联比赛与报价条数：现有只读端点不提供，确认后由合并回执给出实际条数</div>
        </div>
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
    <el-alert v-if="mergeForm.error" type="error" :closable="false" :title="mergeForm.error">
      <el-button link @click="reloadMerge">重新读取</el-button>
    </el-alert>
    <template #footer>
      <el-button @click="mergeVisible = false">取消</el-button>
      <el-button type="primary" :loading="mergeSaving" @click="submitMerge">确认合并</el-button>
    </template>
  </Dialog>

  <Dialog v-model="splitVisible" title="拆分实体" width="620">
    <el-form :model="splitForm" label-width="115px">
      <el-form-item label="原实体">
        {{ splitForm.entityType }} · {{ splitForm.fromId }}
      </el-form-item>
      <el-form-item label="迁走来源键" required>
        <el-checkbox-group v-model="splitForm.keys">
          <el-checkbox
            v-for="k in splitForm.candidates"
            :key="k.source + '|' + k.sourceId"
            :value="k.source + '|' + k.sourceId"
          >
            {{ k.source }} · {{ k.sourceId }}
          </el-checkbox>
        </el-checkbox-group>
        <div class="text-12px leading-5 opacity-70">
          已按标准 ID
          {{ splitForm.fromId }} 列出全部来源键并默认全选；只迁其中一部分时取消不需要的勾选。
        </div>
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
    <el-alert v-if="splitForm.error" type="error" :closable="false" :title="splitForm.error" />
    <template #footer>
      <el-button @click="splitVisible = false">取消</el-button>
      <el-button type="primary" :loading="splitSaving" @click="submitSplit">确认拆分</el-button>
    </template>
  </Dialog>
</template>

<script setup lang="ts">
import { dateFormatter } from '@/utils/formatTime'
import * as EntityApi from '@/api/caiyi/entity'

defineOptions({ name: 'CaiyiEntity' })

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
      `已合并 ${mergeForm.fromId} → ${mergeForm.intoId}；来源键 ${receipt?.affected?.sourceKeys ?? 0}、别名 ${receipt?.affected?.aliases ?? 0}、比赛 ${receipt?.affected?.fixtures ?? 0}`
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
const keyOf = (k: { source: string; sourceId: string }) => k.source + '|' + k.sourceId
/**
 * 该标准实体名下的全部来源键：复用映射分页端点按标准 ID 检索，
 * 再在前端按 canonicalId 精确过滤，避免把关键词命中的其它实体算进候选。
 * 读不到时退回当前行这一条，拆分仍可只迁这一条。
 */
const loadSplitCandidates = async (row: EntityApi.AliasVO) => {
  const current = { source: row.source, sourceId: row.sourceId }
  try {
    const data = await EntityApi.getAliasPage({
      pageNo: 1,
      pageSize: 200,
      entityType: row.entityType,
      keyword: row.canonicalId,
      scope: 'PUBLISHED'
    })
    const seen = new Set<string>()
    const candidates: { source: string; sourceId: string }[] = []
    for (const item of (data?.list || []) as EntityApi.AliasVO[]) {
      if (item.canonicalId !== row.canonicalId) continue
      const key = keyOf(item)
      if (seen.has(key)) continue
      seen.add(key)
      candidates.push({ source: item.source, sourceId: item.sourceId })
    }
    if (!candidates.length) candidates.push(current)
    return candidates
  } catch {
    return [current]
  }
}
const openSplit = async (row: EntityApi.AliasVO) => {
  if (!row.canonicalId) return message.error('该行没有标准 ID，无法拆分')
  Object.assign(splitForm, {
    entityType: row.entityType as EntityApi.MergeEntityType,
    fromId: row.canonicalId,
    newId: '',
    intoName: '',
    reason: '',
    fixtureText: '',
    error: '',
    candidates: [{ source: row.source, sourceId: row.sourceId }],
    keys: [keyOf(row)]
  })
  splitVisible.value = true
  const candidates = await loadSplitCandidates(row)
  splitForm.candidates = candidates
  // 默认全选：拆分通常就是把「被错并到一起」的这些键整批迁到新实体，个别不迁的用户可取消勾选。
  splitForm.keys = candidates.map(keyOf)
}
const submitSplit = async () => {
  const fixtureIds = splitForm.fixtureText
    .split(/\r?\n/)
    .map((id) => id.trim())
    .filter(Boolean)
  if (!splitForm.keys.length && !fixtureIds.length)
    return message.error('请至少选择一个要迁走的来源键或比赛')
  if (!splitForm.newId) return message.error('请填写新标准 ID')
  if (splitForm.newId === splitForm.fromId) return message.error('新标准 ID 不能与原实体相同')
  if (!splitForm.intoName.trim()) return message.error('请填写新名称')
  if (!splitForm.reason.trim()) return message.error('请填写拆分原因')
  splitSaving.value = true
  try {
    const receipt = await EntityApi.splitEntity({
      entityType: splitForm.entityType,
      fromId: splitForm.fromId,
      intoId: splitForm.newId,
      intoName: splitForm.intoName,
      moved: {
        sourceKeys: splitForm.candidates.filter((k) => splitForm.keys.includes(keyOf(k))),
        fixtureIds
      },
      reason: splitForm.reason
    })
    message.success(
      `已拆分出 ${splitForm.newId}；迁出来源键 ${receipt?.affected?.sourceKeys ?? 0}、比赛 ${receipt?.affected?.fixtures ?? 0}`
    )
    splitVisible.value = false
    await Promise.allSettled([getList(), getConflicts(), getMerges()])
  } catch {
    // 400/404/409 的文案由后端 CommonResult.msg 给出并经拦截器提示；
    // 弹窗内保留同一口径的可操作提示，避免用户只看到一闪而过的消息。
    splitForm.error =
      '当前值已更新，请重新读取后确认；若新标准 ID 已存在或来源键/比赛不属于原实体，请核对后重试'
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
