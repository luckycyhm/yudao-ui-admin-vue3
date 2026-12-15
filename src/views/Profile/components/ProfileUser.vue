<template>
  <div v-loading="loading" class="profile-user">
    <el-alert
      v-if="failed"
      type="error"
      show-icon
      :closable="false"
      class="mb-12px"
      title="个人信息读取失败"
    >
      <el-button link type="primary" @click="getUserInfo">重新读取</el-button>
    </el-alert>

    <div class="profile-identity">
      <div class="profile-avatar-wrap">
        <UserAvatar :img="userInfo?.avatar" />
      </div>
      <div class="profile-identity-text">
        <div class="profile-display-name">
          {{ userInfo?.nickname || userInfo?.username || '—' }}
        </div>
        <div v-if="userInfo?.username" class="profile-username">
          @{{ userInfo.username }}
        </div>
      </div>
    </div>

    <dl class="profile-meta-list">
      <div class="profile-meta-row">
        <dt class="profile-meta-label">
          <Icon class="profile-meta-icon" icon="ep:user" aria-hidden="true" />
          <span>{{ t('profile.user.username') }}</span>
        </dt>
        <dd class="profile-meta-value">{{ userInfo?.username || '—' }}</dd>
      </div>
      <div class="profile-meta-row">
        <dt class="profile-meta-label">
          <Icon class="profile-meta-icon" icon="ep:phone" aria-hidden="true" />
          <span>{{ t('profile.user.mobile') }}</span>
        </dt>
        <dd class="profile-meta-value tabular">{{ userInfo?.mobile || '未设置' }}</dd>
      </div>
      <div class="profile-meta-row">
        <dt class="profile-meta-label">
          <Icon class="profile-meta-icon" icon="ep:message" aria-hidden="true" />
          <span>{{ t('profile.user.email') }}</span>
        </dt>
        <dd class="profile-meta-value">{{ userInfo?.email || '未设置' }}</dd>
      </div>
      <div class="profile-meta-row">
        <dt class="profile-meta-label">
          <Icon class="profile-meta-icon" icon="ep:office-building" aria-hidden="true" />
          <span>{{ t('profile.user.dept') }}</span>
        </dt>
        <dd class="profile-meta-value">{{ userInfo?.dept?.name || '未分配' }}</dd>
      </div>
      <div class="profile-meta-row">
        <dt class="profile-meta-label">
          <Icon class="profile-meta-icon" icon="ep:suitcase" aria-hidden="true" />
          <span>{{ t('profile.user.posts') }}</span>
        </dt>
        <dd class="profile-meta-value">
          <div v-if="postNames.length" class="profile-tag-list">
            <el-tag v-for="name in postNames" :key="name" size="small" type="info" effect="plain">
              {{ name }}
            </el-tag>
          </div>
          <span v-else class="profile-empty-val">未分配</span>
        </dd>
      </div>
      <div class="profile-meta-row">
        <dt class="profile-meta-label">
          <Icon class="profile-meta-icon" icon="ep:user-filled" aria-hidden="true" />
          <span>{{ t('profile.user.roles') }}</span>
        </dt>
        <dd class="profile-meta-value">
          <div v-if="roleNames.length" class="profile-tag-list">
            <el-tag v-for="name in roleNames" :key="name" size="small" effect="plain">
              {{ name }}
            </el-tag>
          </div>
          <span v-else class="profile-empty-val">未分配</span>
        </dd>
      </div>
      <div class="profile-meta-row">
        <dt class="profile-meta-label">
          <Icon class="profile-meta-icon" icon="ep:calendar" aria-hidden="true" />
          <span>{{ t('profile.user.createTime') }}</span>
        </dt>
        <dd class="profile-meta-value tabular">
          {{ userInfo?.createTime ? formatDate(userInfo.createTime) : '—' }}
        </dd>
      </div>
    </dl>
  </div>
</template>
<script lang="ts" setup>
import { formatDate } from '@/utils/formatTime'
import UserAvatar from './UserAvatar.vue'
import { useUserStore } from '@/store/modules/user'

import { getUserProfile, ProfileVO } from '@/api/system/user/profile'

defineOptions({ name: 'ProfileUser' })

const { t } = useI18n()
const userStore = useUserStore()
const userInfo = ref({} as ProfileVO)
const loading = shallowRef(false)
const failed = shallowRef(false)

const postNames = computed(() =>
  (userInfo.value?.posts ?? []).map((post) => post.name).filter(Boolean)
)
const roleNames = computed(() =>
  (userInfo.value?.roles ?? []).map((role) => role.name).filter(Boolean)
)

const getUserInfo = async () => {
  loading.value = true
  failed.value = false
  try {
    const users = await getUserProfile()
    userInfo.value = users || ({} as ProfileVO)
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

// 监听 userStore 中头像的变化，同步更新本地 userInfo
watch(
  () => userStore.getUser.avatar,
  (newAvatar) => {
    if (newAvatar && userInfo.value) {
      userInfo.value.avatar = newAvatar
    }
  }
)

// 暴露刷新方法
defineExpose({
  refresh: getUserInfo
})

onMounted(async () => {
  await getUserInfo()
})
</script>

<style scoped>
.profile-user {
  min-height: 220px;
}

.profile-identity {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  padding: 6px 0 18px;
  text-align: center;
  border-bottom: 1px solid var(--el-border-color-lighter);
}

.profile-avatar-wrap {
  position: relative;
  display: flex;
  justify-content: center;
  min-height: 120px;
}

.profile-identity-text {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  max-width: 100%;
}

.profile-display-name {
  max-width: 100%;
  font-size: 16px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.profile-username {
  max-width: 100%;
  font-size: 12px;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.profile-meta-list {
  margin: 0;
  padding: 0;
}

.profile-meta-row {
  display: grid;
  grid-template-columns: auto minmax(0, 1fr);
  align-items: start;
  column-gap: 12px;
  padding: 11px 0;
  font-size: 13px;
  line-height: 1.55;
  border-bottom: 1px solid var(--el-border-color-extra-light);
}

.profile-meta-row:last-child {
  padding-bottom: 2px;
  border-bottom: 0;
}

.profile-meta-label {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  color: var(--el-text-color-secondary);
  white-space: nowrap;
}

.profile-meta-icon {
  flex: none;
  color: var(--el-text-color-placeholder);
}

.profile-meta-value {
  min-width: 0;
  margin: 0;
  color: var(--el-text-color-primary);
  text-align: right;
  overflow-wrap: anywhere;
}

.profile-tag-list {
  display: flex;
  flex-wrap: wrap;
  justify-content: flex-end;
  gap: 4px;
}

.profile-empty-val {
  color: var(--el-text-color-placeholder);
}

.tabular {
  font-variant-numeric: tabular-nums;
}
</style>
