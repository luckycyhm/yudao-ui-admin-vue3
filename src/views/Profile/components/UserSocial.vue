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

const changeBinding = async (row: { type: number; enabled: boolean; openid?: string }) => {
  if (working.value !== undefined) return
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
    <div v-if="failed" role="alert">
      绑定信息读取失败
      <el-button link type="primary" @click="initSocial">重试</el-button>
    </div>
    <template v-else-if="!loading">
      <p v-if="!socialUsers.length">暂无可用的社交账号绑定方式</p>
      <div v-for="row in socialUsers" :key="row.type" class="social-account">
        <span>
          <el-icon v-if="row.enabled" aria-hidden="true">
            <ChatDotSquare v-if="row.type === SystemUserSocialTypeEnum.WECHAT_ENTERPRISE.type" />
            <Connection v-else />
          </el-icon>
          {{ row.title }}
        </span>
        <span>{{ row.openid ? '已绑定' : '未绑定' }}</span>
        <el-button
          type="primary"
          link
          :loading="working === row.type"
          :disabled="working !== undefined"
          :aria-label="(row.openid ? '解绑' : '绑定') + row.title"
          @click="changeBinding(row)"
        >
          {{ row.openid ? '解绑' : '绑定' }}
        </el-button>
      </div>
    </template>
  </div>
</template>

<style scoped>
.social-accounts {
  min-height: 60px;
}

.social-account {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 12px;
  padding: 12px 0;
  border-bottom: 1px solid var(--el-border-color-light);
}

.social-account span:first-child {
  display: flex;
  align-items: center;
  gap: 6px;
  margin-right: auto;
}
</style>
