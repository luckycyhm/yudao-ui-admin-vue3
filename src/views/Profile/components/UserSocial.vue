<script setup lang="ts">
import { ChatDotSquare, Connection } from '@element-plus/icons-vue'
import { SystemUserSocialTypeEnum } from '@/utils/constants'
import { getBindSocialUserList, type SocialUserVO } from '@/api/system/social/user'
import { socialAuthRedirect, socialBind, socialUnbind } from '@/api/system/user/socialUser'
import {
  buildSocialRedirectUri,
  clearSocialCallback,
  enabledSocialProviders,
  getSocialCallback
} from '@/utils/social'
import { useTagsViewStore } from '@/store/modules/tagsView'

defineOptions({ name: 'UserSocial' })
defineProps<{ activeName: string }>()
const emit = defineEmits<{ (e: 'update:activeName', v: string): void }>()

const route = useRoute()
const { options, replace, resolve } = useRouter()
const tagsViewStore = useTagsViewStore()
const message = useMessage()
const loading = shallowRef(true)
const failed = shallowRef(false)
const working = shallowRef<number>()
const bindings = shallowRef<Pick<SocialUserVO, 'type' | 'openid'>[]>([])
const socialUsers = computed(() =>
  Object.values(SystemUserSocialTypeEnum)
    .map((provider) => ({
      ...provider,
      enabled: enabledSocialProviders.some(({ type }) => type === provider.type),
      openid: bindings.value.find(({ type }) => type === provider.type)?.openid
    }))
    .filter((row) => row.enabled || row.openid)
)

const initSocial = async () => {
  loading.value = true
  failed.value = false
  try {
    bindings.value = await getBindSocialUserList()
  } catch {
    failed.value = true
  } finally {
    loading.value = false
  }
}

// 双层 encode 需要在回调后进行 decode
function getUrlValue(key: string): string {
  const url = new URL(decodeURIComponent(location.href))
  return url.searchParams.get(key) ?? ''
}

const bindSocial = async () => {
  const type = getUrlValue('type')
  const { code, state } = getSocialCallback()
  if (!code) return
  // 清理 URL 参数，避免刷新重复触发
  clearSocialCallback(options.history)
  // 同步当前路由、标签页：history 路由时，它们仍带有 code 等参数，重新打开标签页会带回 code，所以替换为清理后的地址，并删除旧标签页
  // 注意：Profile 路由的 viewKey 为 Profile，替换后不会重建页面
  const callbackRoute = { ...route }
  if (options.history.location !== callbackRoute.fullPath) {
    await replace(options.history.location)
    tagsViewStore.delVisitedView(callbackRoute)
  }
  emit('update:activeName', 'userSocial')
  if (!state || !enabledSocialProviders.some((provider) => String(provider.type) === type)) {
    message.error('该授权已失效，请重新选择可用的绑定方式')
    return
  }
  await socialBind(type, code, state)
  message.success('绑定成功')
}

const changeBinding = async (row: { type: number; title: string; enabled: boolean; openid?: string }) => {
  if (working.value !== undefined) return
  if (row.openid) {
    try {
      await message.confirm(`确认解绑「${row.title}」吗？解绑后将无法使用该方式直接登录。`)
    } catch {
      return
    }
  }
  working.value = row.type
  try {
    if (row.openid) {
      if (await socialUnbind(row.type, row.openid)) {
        bindings.value = bindings.value.filter((binding) => binding.type !== row.type)
        message.success('解绑成功')
      }
    } else if (row.enabled) {
      const redirectUri = buildSocialRedirectUri(resolve('/user/profile').href, { type: row.type })
      window.location.href = await socialAuthRedirect(row.type, encodeURIComponent(redirectUri))
    }
  } catch {
    // 授权失败时由请求拦截器提示，保留当前绑定状态供重试。
  } finally {
    working.value = undefined
  }
}

onMounted(async () => {
  try {
    await bindSocial()
  } catch {
    // 回跳失败后仍需读取实际绑定状态。
  }
  await initSocial()
})
</script>

<template>
  <div v-loading="loading" class="social-accounts">
    <p class="social-intro">绑定后可直接使用对应第三方账号登录后台，解绑不会影响账号密码登录。</p>

    <el-alert
      v-if="failed"
      type="error"
      show-icon
      :closable="false"
      title="绑定信息读取失败"
      class="social-alert"
    >
      <el-button link type="primary" @click="initSocial">重新读取</el-button>
    </el-alert>

    <template v-else-if="!loading">
      <div v-if="!socialUsers.length" class="social-empty">
        <el-empty description="暂无可用的社交账号绑定方式" :image-size="56" />
      </div>

      <div v-else class="social-list" role="list">
        <div v-for="row in socialUsers" :key="row.type" class="social-account" role="listitem">
          <div class="social-account-main">
            <span class="social-icon-frame" aria-hidden="true">
              <el-icon :size="18">
                <ChatDotSquare v-if="row.type === SystemUserSocialTypeEnum.WECHAT_ENTERPRISE.type" />
                <Connection v-else />
              </el-icon>
            </span>
            <div class="social-account-info">
              <div class="social-account-title">{{ row.title }}</div>
              <div class="social-account-desc">
                <template v-if="row.openid">
                  {{ row.enabled ? '已关联当前账号，可随时解除绑定' : '已关联当前账号（当前环境未开启新绑定，仅可解绑）' }}
                </template>
                <template v-else>尚未绑定，点击右侧按钮前往授权</template>
              </div>
            </div>
          </div>

          <div class="social-account-actions">
            <el-tag :type="row.openid ? 'success' : 'info'" size="small" effect="plain">
              {{ row.openid ? '已绑定' : '未绑定' }}
            </el-tag>
            <el-button
              :type="row.openid ? 'danger' : 'primary'"
              plain
              size="small"
              :loading="working === row.type"
              :disabled="working !== undefined"
              :aria-label="(row.openid ? '解绑' : '绑定') + row.title"
              @click="changeBinding(row)"
            >
              {{ row.openid ? '解绑' : '去绑定' }}
            </el-button>
          </div>
        </div>
      </div>
    </template>
  </div>
</template>

<style scoped>
.social-accounts {
  display: flex;
  flex-direction: column;
  gap: 12px;
  min-height: 80px;
}

.social-intro {
  margin: 0;
  font-size: 13px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.social-alert {
  margin: 0;
}

.social-empty {
  padding: 12px 0;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 6px;
}

.social-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.social-account {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 12px 16px;
  padding: 14px 16px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 8px;
}

.social-account-main {
  display: flex;
  align-items: center;
  gap: 12px;
  min-width: 0;
  flex: 1 1 220px;
}

.social-icon-frame {
  display: inline-flex;
  flex: none;
  align-items: center;
  justify-content: center;
  width: 38px;
  height: 38px;
  color: var(--el-color-primary);
  background: var(--el-color-primary-light-9);
  border-radius: 8px;
}

.social-account-info {
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
}

.social-account-title {
  font-size: 14px;
  font-weight: 600;
  line-height: 1.4;
  color: var(--el-text-color-primary);
  overflow-wrap: anywhere;
}

.social-account-desc {
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
  overflow-wrap: anywhere;
}

.social-account-actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 10px;
}
</style>
