<template>
  <el-form
    v-show="getShow"
    ref="formLogin"
    :model="loginData.loginForm"
    :rules="LoginRules"
    class="login-form"
    label-position="top"
    size="large"
  >
    <div class="auth-form-stack">
      <div class="auth-form-heading">
        <LoginFormTitle class="w-full" />
      </div>
      <el-form-item v-if="loginData.tenantEnable === 'true'" prop="tenantName">
        <el-input
          v-model="loginData.loginForm.tenantName"
          :placeholder="t('login.tenantNamePlaceholder')"
          :prefix-icon="iconHouse"
          link
          type="primary"
        />
      </el-form-item>
      <el-form-item prop="username">
        <el-input
          v-model="loginData.loginForm.username"
          :placeholder="t('login.usernamePlaceholder')"
          :prefix-icon="iconAvatar"
        />
      </el-form-item>
      <el-form-item prop="password">
        <el-input
          v-model="loginData.loginForm.password"
          :placeholder="t('login.passwordPlaceholder')"
          :prefix-icon="iconLock"
          show-password
          type="password"
          @keyup.enter="getCode()"
        />
      </el-form-item>
      <div class="auth-form-meta">
        <el-checkbox v-model="loginData.loginForm.rememberMe">
          {{ t('login.remember') }}
        </el-checkbox>
        <el-link
          :underline="false"
          :disabled="loginLoading"
          type="primary"
          @click="setLoginState(LoginStateEnum.RESET_PASSWORD)"
        >
          {{ t('login.forgetPassword') }}
        </el-link>
      </div>
      <el-form-item class="auth-form-submit">
        <el-button :loading="loginLoading" class="w-full" type="primary" @click="getCode()">
          {{ t('login.login') }}
        </el-button>
      </el-form-item>
      <Verify
        v-if="loginData.captchaEnable === 'true'"
        ref="verify"
        :captchaType="captchaType"
        :imgSize="{ width: '400px', height: '200px' }"
        mode="pop"
        @success="handleLogin"
      />
      <div class="auth-mode-actions">
        <el-button class="auth-mode-btn" :disabled="loginLoading" @click="setLoginState(LoginStateEnum.MOBILE)">
          {{ t('login.btnMobile') }}
        </el-button>
        <el-button class="auth-mode-btn" :disabled="loginLoading" @click="handleQrcodeLogin">
          {{ t('login.btnQRCode') }}
        </el-button>
        <el-button class="auth-mode-btn" :disabled="loginLoading" @click="setLoginState(LoginStateEnum.REGISTER)">
          {{ t('login.btnRegister') }}
        </el-button>
      </div>
      <template v-if="enabledSocialProviders.length">
        <el-divider class="social-divider" content-position="center">{{ t('login.otherLogin') }}</el-divider>
        <div class="social-options">
          <el-button
            v-for="provider in enabledSocialProviders"
            :key="provider.type"
            :disabled="loginLoading"
            @click="doSocialLogin(provider.type)"
          >
            {{ provider.title }}{{ t('login.login') }}
          </el-button>
        </div>
      </template>
    </div>
  </el-form>
</template>
<script lang="ts" setup>
import LoginFormTitle from './LoginFormTitle.vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'

import { useIcon } from '@/hooks/web/useIcon'

import * as authUtil from '@/utils/auth'
import { buildSocialRedirectUri, enabledSocialProviders } from '@/utils/social'
import * as LoginApi from '@/api/login'
import { LoginStateEnum, useFormValid, useLoginState, useLoginSubmission } from './useLogin'

defineOptions({ name: 'LoginForm' })

const { t } = useI18n()
const message = useMessage()
const iconHouse = useIcon({ icon: 'ep:house' })
const iconAvatar = useIcon({ icon: 'ep:avatar' })
const iconLock = useIcon({ icon: 'ep:lock' })
const formLogin = ref()
const { validForm } = useFormValid(formLogin)
const { setLoginState, getLoginState } = useLoginState()
const { currentRoute, push, resolve } = useRouter()
const redirect = ref<string>('')
const { loginLoading, submit } = useLoginSubmission()
const verify = ref()
const captchaType = ref('blockPuzzle') // blockPuzzle 滑块 clickWord 点击文字 pictureWord 文字验证码

const getShow = computed(() => unref(getLoginState) === LoginStateEnum.LOGIN)

const LoginRules = {
  tenantName: [required],
  username: [required],
  password: [required]
}
const loginData = reactive({
  isShowPassword: false,
  captchaEnable: import.meta.env.VITE_APP_CAPTCHA_ENABLE,
  tenantEnable: import.meta.env.VITE_APP_TENANT_ENABLE,
  loginForm: {
    tenantName: import.meta.env.VITE_APP_DEFAULT_LOGIN_TENANT || '',
    username: '',
    password: '',
    captchaVerification: '',
    rememberMe: true // 默认记录我。如果不需要，可手动修改
  }
})

// 获取验证码
const getCode = async () => {
  if (loginLoading.value) return
  // 情况一，未开启：则直接登录
  if (loginData.captchaEnable === 'false') {
    await handleLogin({})
  } else {
    // 情况二，已开启：则展示验证码；只有完成验证码的情况，才进行登录
    // 弹出验证码
    verify.value.show()
  }
}
// 获取租户 ID
const getTenantId = async () => {
  if (loginData.tenantEnable === 'true') {
    const res = await LoginApi.getTenantIdByName(loginData.loginForm.tenantName)
    if (res == null) throw new Error(t('login.invalidTenantName'))
    authUtil.setTenantId(res)
  }
}
// 扫码登录与账号登录一样，先确定租户。
const handleQrcodeLogin = () =>
  submit(async () => {
    await getTenantId()
    setLoginState(LoginStateEnum.QR_CODE)
  })
// 记住我
const getLoginFormCache = () => {
  const loginForm = authUtil.getLoginForm()
  if (loginForm) {
    loginData.loginForm = {
      ...loginData.loginForm,
      username: loginForm.username ? loginForm.username : loginData.loginForm.username,
      password: loginForm.password ? loginForm.password : loginData.loginForm.password,
      rememberMe: loginForm.rememberMe,
      tenantName: loginForm.tenantName ? loginForm.tenantName : loginData.loginForm.tenantName
    }
  }
}
// 根据域名，获得租户信息
const getTenantByWebsite = async () => {
  if (loginData.tenantEnable === 'true') {
    const tenant = loginData.loginForm.tenantName
    const res = await LoginApi.getTenantByWebsite(location.host).catch(() => undefined)
    if (res && getShow.value && !loginLoading.value && loginData.loginForm.tenantName === tenant) {
      loginData.loginForm.tenantName = res.name
      authUtil.setTenantId(res.id)
    }
  }
}
// 登录
const handleLogin = (params: any) =>
  submit(async (showOverlay) => {
    if (!(await validForm())) return
    await getTenantId()
    const loginDataLoginForm = { ...loginData.loginForm }
    loginDataLoginForm.captchaVerification = params.captchaVerification
    const res = await LoginApi.login(loginDataLoginForm)
    if (!res) {
      return
    }
    showOverlay()
    if (loginDataLoginForm.rememberMe) {
      authUtil.setLoginForm(loginDataLoginForm)
    } else {
      authUtil.removeLoginForm()
    }
    authUtil.setToken(res)
    // 按完整站内路径回跳，保留 SSO 等页面的查询参数与锚点。
    await push(redirect.value || '/')
  })

// 社交登录
const doSocialLogin = (type: number) =>
  submit(async () => {
    if (loginData.tenantEnable === 'true') {
      if (loginData.loginForm.tenantName.trim()) await getTenantId()
      if (!loginData.loginForm.tenantName.trim() || !authUtil.getTenantId()) {
        const data = await message.prompt('请输入租户名称', t('common.reminder'))
        if (data?.action !== 'confirm') return
        const tenantId = await LoginApi.getTenantIdByName(data.value)
        if (!tenantId) {
          message.error(t('login.invalidTenantName'))
          return
        }
        authUtil.setTenantId(tenantId)
      }
    }
    // 计算 redirectUri
    // 注意: type、redirect 需要先 encode 一次，否则钉钉回调会丢失。
    // 配合 social-login.vue#getUrlValue() 使用
    const redirectUri = buildSocialRedirectUri(resolve('/social-login').href, {
      type,
      redirect: redirect.value || '/'
    })

    // 进行跳转
    window.location.href = await LoginApi.socialAuthRedirect(type, encodeURIComponent(redirectUri))
  })
watch(
  () => currentRoute.value,
  (route: RouteLocationNormalizedLoaded) => {
    redirect.value = route?.query?.redirect as string
  },
  {
    immediate: true
  }
)
onMounted(() => {
  getLoginFormCache()
  getTenantByWebsite()
})
</script>

<style scoped>
.auth-form-stack {
  display: flex;
  flex-direction: column;
}

.auth-form-heading {
  margin-bottom: 12px;
}

.auth-form-meta {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 8px 12px;
  margin: -4px 0 16px;
}

.auth-form-submit {
  margin-bottom: 14px;
}

.auth-mode-actions {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 8px;
}

.auth-mode-btn {
  width: 100%;
  margin: 0;
}

.social-divider {
  margin: 20px 0 16px;
}

.social-options {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.social-options .el-button {
  flex: 1;
  margin: 0;
}

@media (max-width: 400px) {
  .auth-mode-actions {
    grid-template-columns: 1fr;
  }
}
</style>
