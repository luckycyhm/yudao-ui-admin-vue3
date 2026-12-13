<script lang="ts" setup>
import LoginLayout from './components/LoginLayout.vue'
import { clearSocialCallback, getSocialCallback } from '@/utils/social'

import { useIcon } from '@/hooks/web/useIcon'

import * as LoginApi from '@/api/login'
import * as authUtil from '@/utils/auth'
import { LoginStateEnum, useFormValid, useLoginState, useLoginSubmission } from './components/useLogin'
import LoginFormTitle from './components/LoginFormTitle.vue'
import router from '@/router'

defineOptions({ name: 'SocialLogin' })

const { t } = useI18n()

const iconHouse = useIcon({ icon: 'ep:house' })
const iconAvatar = useIcon({ icon: 'ep:avatar' })
const iconLock = useIcon({ icon: 'ep:lock' })
const formLogin = ref<any>()
const { validForm } = useFormValid(formLogin)
const { getLoginState, setLoginState } = useLoginState()
const { push } = useRouter()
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
  captchaEnable: import.meta.env.VITE_APP_CAPTCHA_ENABLE !== 'false',
  tenantEnable: import.meta.env.VITE_APP_TENANT_ENABLE !== 'false',
  loginForm: {
    tenantName: import.meta.env.VITE_APP_DEFAULT_LOGIN_TENANT || '',
    username: '',
    password: '',
    captchaVerification: '',
    rememberMe: false
  }
})

// 获取验证码
const getCode = async () => {
  if (loginLoading.value) return
  // 情况一，未开启：则直接登录
  if (!loginData.captchaEnable) {
    await handleLogin({})
  } else {
    // 情况二，已开启：则展示验证码；只有完成验证码的情况，才进行登录
    // 弹出验证码
    verify.value.show()
  }
}
//获取租户ID
const getTenantId = async () => {
  if (loginData.tenantEnable) {
    const res = await LoginApi.getTenantIdByName(loginData.loginForm.tenantName)
    if (res == null) throw new Error(t('login.invalidTenantName'))
    authUtil.setTenantId(res)
  }
}
// 记住我
const getCookie = () => {
  const loginForm = authUtil.getLoginForm()
  if (loginForm) {
    loginData.loginForm = {
      ...loginData.loginForm,
      username: loginForm.username ? loginForm.username : loginData.loginForm.username,
      password: loginForm.password ? loginForm.password : loginData.loginForm.password,
      rememberMe: loginForm.rememberMe ? true : false,
      tenantName: loginForm.tenantName ? loginForm.tenantName : loginData.loginForm.tenantName
    }
  }
}

// tricky: 配合LoginForm.vue中redirectUri需要对参数进行encode，需要在回调后进行decode
function getUrlValue(key: string): string {
  const url = new URL(decodeURIComponent(location.href))
  return url.searchParams.get(key) ?? ''
}

// 第三方登录回调的参数：读取后清理地址栏，避免 code 泄露或重复使用
const socialType = getUrlValue('type')
const socialRedirect = getUrlValue('redirect')
const resetPassword = () => {
  setLoginState(LoginStateEnum.RESET_PASSWORD)
  router.replace({ path: '/login', query: socialRedirect ? { redirect: socialRedirect } : {} })
}
const { code: socialCode, state: socialState } = getSocialCallback()
clearSocialCallback(router.options.history)

// 尝试登录: 当账号已经绑定，socialLogin会直接获得token
const tryLogin = () =>
  submit(async (showOverlay) => {
    const res = await LoginApi.socialLogin(socialType, socialCode, socialState)
    if (!res) return
    showOverlay()
    authUtil.setToken(res)

    // redirect 可能带 query、hash，所以使用字符串跳转
    await router.push(socialRedirect || '/')
  })

// 登录
const handleLogin = (params: { captchaVerification?: string }) =>
  submit(async (showOverlay) => {
    if (!(await validForm())) return
    await getTenantId()

    const loginDataLoginForm = { ...loginData.loginForm }
    const res = await LoginApi.login({
      // 账号密码登录
      username: loginDataLoginForm.username,
      password: loginDataLoginForm.password,
      captchaVerification: params.captchaVerification || '',
      // 社交登录
      socialCode,
      socialState,
      socialType
    })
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
    await push(socialRedirect || '/')
  })

onMounted(() => {
  // 缺少回调参数（例如说，清理地址栏后刷新、直接访问），无法社交登录，退回登录页，并保留 redirect
  if (!socialType || !socialCode || !socialState) {
    router.replace({ path: '/login', query: socialRedirect ? { redirect: socialRedirect } : {} })
    return
  }
  getCookie()
  tryLogin()
})
</script>

<template>
  <LoginLayout>
    <el-form
      v-show="getShow"
      ref="formLogin"
      :model="loginData.loginForm"
      :rules="LoginRules"
      class="login-form"
      label-position="top"
      label-width="120px"
      size="large"
    >
      <el-row style="margin-right: -10px; margin-left: -10px">
        <el-col :span="24" style="padding-right: 10px; padding-left: 10px">
          <el-form-item>
            <LoginFormTitle style="width: 100%" />
          </el-form-item>
        </el-col>
        <el-col :span="24" style="padding-right: 10px; padding-left: 10px">
          <el-form-item v-if="loginData.tenantEnable" prop="tenantName">
            <el-input
              v-model="loginData.loginForm.tenantName"
              :placeholder="t('login.tenantNamePlaceholder')"
              :prefix-icon="iconHouse"
              link
              type="primary"
            />
          </el-form-item>
        </el-col>
        <el-col :span="24" style="padding-right: 10px; padding-left: 10px">
          <el-form-item prop="username">
            <el-input
              v-model="loginData.loginForm.username"
              :placeholder="t('login.usernamePlaceholder')"
              :prefix-icon="iconAvatar"
            />
          </el-form-item>
        </el-col>
        <el-col :span="24" style="padding-right: 10px; padding-left: 10px">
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
        </el-col>
        <el-col
          :span="24"
          style="
            padding-right: 10px;
            padding-left: 10px;
            margin-top: -20px;
            margin-bottom: -20px;
          "
        >
          <el-form-item>
            <el-row justify="space-between" style="width: 100%">
              <el-col :span="6">
                <el-checkbox v-model="loginData.loginForm.rememberMe">
                  {{ t('login.remember') }}
                </el-checkbox>
              </el-col>
              <el-col :offset="6" :span="12">
                <el-link
                  style="float: right"
                  type="primary"
                  :disabled="loginLoading"
                  @click="resetPassword"
                >
                  {{ t('login.forgetPassword') }}
                </el-link>
              </el-col>
            </el-row>
          </el-form-item>
        </el-col>
        <el-col :span="24" style="padding-right: 10px; padding-left: 10px">
          <el-form-item>
            <el-button
              :loading="loginLoading"
              class="w-[100%]"
              type="primary"
              @click="getCode()"
            >
              {{ t('login.login') }}
            </el-button>
          </el-form-item>
        </el-col>
        <Verify
          v-if="loginData.captchaEnable"
          ref="verify"
          :captchaType="captchaType"
          :imgSize="{ width: '400px', height: '200px' }"
          mode="pop"
          @success="handleLogin"
        />
      </el-row>
    </el-form>
  </LoginLayout>
</template>
