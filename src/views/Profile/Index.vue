<script lang="ts" setup>
import { BasicInfo, ProfileUser, ResetPwd, UserSocial } from './components'

const { t } = useI18n()
defineOptions({ name: 'Profile' })
const activeName = ref('basicInfo')
const profileUserRef = ref()

// 处理基本信息更新成功
const handleBasicInfoSuccess = async () => {
  await profileUserRef.value?.refresh()
}
</script>

<template>
  <div class="profile-layout">
    <el-card class="profile-card" shadow="never">
      <template #header>{{ t('profile.user.title') }}</template>
      <ProfileUser ref="profileUserRef" />
    </el-card>
    <el-card class="profile-card" shadow="never">
      <el-tabs v-model="activeName" class="profile-tabs">
        <el-tab-pane :label="t('profile.info.basicInfo')" name="basicInfo">
          <BasicInfo @success="handleBasicInfoSuccess" />
        </el-tab-pane>
        <el-tab-pane :label="t('profile.info.resetPwd')" name="resetPwd">
          <ResetPwd />
        </el-tab-pane>
        <el-tab-pane :label="t('profile.info.userSocial')" name="userSocial">
          <UserSocial v-model:activeName="activeName" />
        </el-tab-pane>
      </el-tabs>
    </el-card>
  </div>
</template>

<style scoped>
.profile-layout {
  display: grid;
  grid-template-columns: minmax(260px, 1fr) minmax(0, 2fr);
  align-items: start;
  gap: 16px;
}

.profile-card {
  min-width: 0;
  container-type: inline-size;
}

.profile-card :deep(.el-card__body),
.profile-card :deep(.el-card__header) {
  padding: 16px;
}

@media (max-width: 1024px) {
  .profile-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@container (max-width: 520px) {
  .profile-tabs :deep(.el-form-item) {
    flex-direction: column;
  }

  .profile-tabs :deep(.el-form-item__label) {
    width: auto !important;
    height: auto;
    line-height: 1.5;
    margin-bottom: 6px;
    justify-content: flex-start;
  }

  .profile-tabs :deep(.el-form-item__content) {
    min-width: 0;
    margin-left: 0 !important;
  }
}
</style>
