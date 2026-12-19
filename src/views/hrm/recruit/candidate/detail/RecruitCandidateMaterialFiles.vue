<template>
  <ContentWrap>
    <!-- 列表 -->
    <el-table
      :data="files"
      :show-header="false"
      :stripe="true"
      empty-text="暂无材料附件"
    >
      <el-table-column min-width="500">
        <template #default="scope">
          {{ getFileNameFromUrl(scope.row.url) }}
        </template>
      </el-table-column>
      <el-table-column align="center" width="160">
        <template #default="scope">
          <el-button link type="primary" @click="openSafeUrl(scope.row.url)">预览</el-button>
          <el-button link type="primary" @click="handleDownload(scope.row.url)">下载</el-button>
        </template>
      </el-table-column>
    </el-table>
  </ContentWrap>
</template>

<script lang="ts" setup>
import * as RecruitCandidateApi from '@/api/hrm/recruit/candidate'
import { getFileNameFromUrl } from '@/utils/file'
import { downloadByUrl } from '@/utils/filt'
import { openSafeUrl } from '@/utils/url'

defineOptions({ name: 'HrmRecruitCandidateMaterialFiles' })

const props = defineProps<{
  candidate: RecruitCandidateApi.HrmRecruitCandidateVO
}>()
const files = computed(() => (props.candidate.resumeUrls ?? []).map((url) => ({ url })))

/** 下载材料附件 */
function handleDownload(url: string) {
  downloadByUrl({ url, fileName: getFileNameFromUrl(url) })
}
</script>
