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
  <section class="profile-page" aria-label="个人中心">
    <header class="profile-page-header">
      <div class="profile-page-title-area">
        <h2 class="profile-page-title">{{ t('common.profile') }}</h2>
        <span class="profile-page-subtitle">维护个人资料、登录密码与社交账号绑定</span>
      </div>
    </header>

    <div class="profile-layout">
      <el-card class="profile-card profile-summary-card" shadow="never">
        <template #header>
          <div class="profile-card-head">
            <span class="profile-card-title">{{ t('profile.user.title') }}</span>
            <span class="profile-card-meta">账号概览</span>
          </div>
        </template>
        <ProfileUser ref="profileUserRef" />
      </el-card>

      <el-card class="profile-card profile-detail-card" shadow="never">
        <el-tabs v-model="activeName" class="profile-tabs">
          <el-tab-pane :label="t('profile.info.basicInfo')" name="basicInfo">
            <div class="profile-pane-body">
              <BasicInfo @success="handleBasicInfoSuccess" />
            </div>
          </el-tab-pane>
          <el-tab-pane :label="t('profile.info.resetPwd')" name="resetPwd">
            <div class="profile-pane-body">
              <ResetPwd />
            </div>
          </el-tab-pane>
          <el-tab-pane :label="t('profile.info.userSocial')" name="userSocial">
            <div class="profile-pane-body">
              <UserSocial v-model:activeName="activeName" />
            </div>
          </el-tab-pane>
        </el-tabs>
      </el-card>
    </div>
  </section>
</template>

<style scoped>
.profile-page {
  display: flex;
  flex-direction: column;
  gap: 14px;
  font-variant-numeric: tabular-nums;
}

.profile-page-header {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 16px;
}

.profile-page-title-area {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 6px 12px;
}

.profile-page-title {
  margin: 0;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
}

.profile-page-subtitle {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.profile-layout {
  display: grid;
  grid-template-columns: minmax(280px, 340px) minmax(0, 1fr);
  align-items: start;
  gap: 16px;
}

.profile-card {
  min-width: 0;
  border-color: var(--el-border-color-lighter);
  border-radius: 8px;
  container-type: inline-size;
}

.profile-card :deep(.el-card__header) {
  padding: 14px 18px;
  border-bottom-color: var(--el-border-color-lighter);
}

.profile-card :deep(.el-card__body) {
  padding: 18px;
}

.profile-card-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.profile-card-title {
  font-size: 14px;
  font-weight: 600;
  color: var(--el-text-color-primary);
}

.profile-card-meta {
  font-size: 12px;
  color: var(--el-text-color-secondary);
}

.profile-tabs :deep(.el-tabs__header) {
  margin-bottom: 18px;
}

.profile-pane-body {
  padding-top: 2px;
}

@media (max-width: 1024px) {
  .profile-layout {
    grid-template-columns: minmax(0, 1fr);
  }
}

@container (max-width: 560px) {
  .profile-tabs :deep(.el-form-item) {
    flex-direction: column;
  }

  .profile-tabs :deep(.el-form-item__label) {
    width: auto !important;
    height: auto;
    margin-bottom: 6px;
    line-height: 1.5;
    justify-content: flex-start;
  }

  .profile-tabs :deep(.el-form-item__content) {
    min-width: 0;
    margin-left: 0 !important;
  }
}
</style>
