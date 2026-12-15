<template>
  <el-form
    v-show="getShow"
    ref="formLogin"
    :model="registerData.registerForm"
    :rules="registerRules"
    class="login-form"
    label-position="top"
    size="large"
    @submit.prevent="getCode()"
  >
    <div class="auth-form-stack">
      <div class="auth-form-heading">
        <LoginFormTitle class="w-full" />
      </div>
      <el-form-item v-if="registerData.tenantEnable === 'true'" prop="tenantName">
        <el-input
          v-model="registerData.registerForm.tenantName"
          :placeholder="t('login.tenantname')"
          :prefix-icon="iconHouse"
          autocomplete="organization"
          :disabled="loginLoading"
          clearable
        />
      </el-form-item>
      <el-form-item prop="username">
        <el-input
          v-model="registerData.registerForm.username"
          :placeholder="t('login.username')"
          :prefix-icon="iconAvatar"
          autocomplete="username"
          :disabled="loginLoading"
          clearable
        />
      </el-form-item>
      <el-form-item prop="nickname">
        <el-input
          v-model="registerData.registerForm.nickname"
          placeholder="昵称"
          :prefix-icon="iconAvatar"
          autocomplete="nickname"
          :disabled="loginLoading"
          clearable
        />
      </el-form-item>
      <el-form-item prop="password">
        <el-input
          v-model="registerData.registerForm.password"
          type="password"
          autocomplete="new-password"
          :placeholder="t('login.password')"
          :prefix-icon="iconLock"
          :disabled="loginLoading"
          show-password
        />
      </el-form-item>
      <el-form-item prop="confirmPassword">
        <el-input
          v-model="registerData.registerForm.confirmPassword"
          type="password"
          autocomplete="new-password"
          :placeholder="t('login.checkPassword')"
          :prefix-icon="iconLock"
          :disabled="loginLoading"
          show-password
        />
      </el-form-item>
      <p class="auth-form-hint">
        账号 4–30 位，密码 5–20 位且不含 &lt; &gt; " ' \ |
      </p>
      <div class="auth-action-stack">
        <el-button :loading="loginLoading" class="w-full" type="primary" native-type="submit">
          {{ t('login.register') }}
        </el-button>
        <el-button class="w-full" :disabled="loginLoading" @click="handleBackLogin()">
          {{ t('login.hasUser') }}
        </el-button>
      </div>
      <Verify
        v-if="registerData.captchaEnable === 'true'"
        ref="verify"
        :captchaType="captchaType"
        :imgSize="{ width: '400px', height: '200px' }"
        mode="pop"
        @success="handleRegister"
      />
    </div>
  </el-form>
</template>
<script lang="ts" setup>
import LoginFormTitle from './LoginFormTitle.vue'
import type { RouteLocationNormalizedLoaded } from 'vue-router'
import { useIcon } from '@/hooks/web/useIcon'
import * as authUtil from '@/utils/auth'
import * as LoginApi from '@/api/login'
import { LoginStateEnum, useLoginState, useFormValid, useLoginSubmission } from './useLogin'

defineOptions({ name: 'RegisterForm' })

const { t } = useI18n()
const iconHouse = useIcon({ icon: 'ep:house' })
const iconAvatar = useIcon({ icon: 'ep:avatar' })
const iconLock = useIcon({ icon: 'ep:lock' })
const formLogin = ref()
const { validForm } = useFormValid(formLogin)
const { handleBackLogin, getLoginState } = useLoginState()
const { currentRoute, push } = useRouter()
const redirect = ref<string>('')
const { loginLoading, submit } = useLoginSubmission()
const verify = ref()
const captchaType = ref('blockPuzzle') // blockPuzzle 滑块 clickWord 点击文字 pictureWord 文字验证码

const getShow = computed(() => unref(getLoginState) === LoginStateEnum.REGISTER)

const equalToPassword = (_rule, value) => {
  if (registerData.registerForm.password !== value) {
    return Promise.reject(new Error('两次输入的密码不一致'))
  }
  return Promise.resolve()
}

const registerRules = {
  tenantName: [
    { required: true, trigger: 'blur', message: '请输入您所属的租户' },
    { min: 2, max: 20, message: '租户账号长度必须介于 2 和 20 之间', trigger: 'blur' }
  ],
  username: [
    { required: true, trigger: 'blur', message: '请输入您的账号' },
    { min: 4, max: 30, message: '用户账号长度必须介于 4 和 30 之间', trigger: 'blur' }
  ],
  nickname: [
    { required: true, trigger: 'blur', message: '请输入您的昵称' },
    { min: 0, max: 30, message: '昵称长度必须介于 0 和 30 之间', trigger: 'blur' }
  ],
  password: [
    { required: true, trigger: 'blur', message: '请输入您的密码' },
    { min: 5, max: 20, message: '用户密码长度必须介于 5 和 20 之间', trigger: 'blur' },
    { pattern: /^[^<>"'|\\]+$/, message: '不能包含非法字符：< > " \' \\\ |', trigger: 'blur' }
  ],
  confirmPassword: [
    { required: true, trigger: 'blur', message: '请再次输入您的密码' },
    { required: true, validator: equalToPassword, trigger: 'blur' }
  ]
}

const registerData = reactive({
  isShowPassword: false,
  captchaEnable: import.meta.env.VITE_APP_CAPTCHA_ENABLE,
  tenantEnable: import.meta.env.VITE_APP_TENANT_ENABLE,
  registerForm: {
    tenantName: import.meta.env.VITE_APP_DEFAULT_LOGIN_TENANT || '',
    nickname: '',
    tenantId: 0,
    username: '',
    password: '',
    confirmPassword: '',
    captchaVerification: ''
  }
})

// 提交注册
const handleRegister = (params: any) =>
  submit(async (showOverlay) => {
    if (!(await validForm())) return
    if (registerData.tenantEnable === 'true') {
      await getTenantId()
      registerData.registerForm.tenantId = authUtil.getTenantId()
    }

    if (registerData.captchaEnable === 'true') {
      registerData.registerForm.captchaVerification = params.captchaVerification
    }

    const res = await LoginApi.register(registerData.registerForm)
    if (!res) {
      return
    }
    showOverlay()

    authUtil.removeLoginForm()

    authUtil.setToken(res)
    // 按完整站内路径回跳，保留 SSO 等页面的查询参数与锚点。
    await push(redirect.value || '/')
  })

let submittingCode = false

// 获取验证码
const getCode = async () => {
  if (loginLoading.value || submittingCode) return
  submittingCode = true
  try {
    try {
      if (!(await validForm())) return
    } catch {
      return
    }
    // 情况一，未开启：则直接注册
    if (registerData.captchaEnable === 'false') {
      await handleRegister({})
    } else {
      // 情况二，已开启：则展示验证码；只有完成验证码的情况，才进行注册
      // 弹出验证码
      verify.value?.show()
    }
  } finally {
    submittingCode = false
  }
}

// 获取租户 ID
const getTenantId = async () => {
  if (registerData.tenantEnable === 'true') {
    const res = await LoginApi.getTenantIdByName(registerData.registerForm.tenantName)
    if (res == null) throw new Error(t('login.invalidTenantName'))
    authUtil.setTenantId(res)
  }
}

// 根据域名，获得租户信息
const getTenantByWebsite = async () => {
  if (registerData.tenantEnable === 'true') {
    const tenant = registerData.registerForm.tenantName
    const res = await LoginApi.getTenantByWebsite(location.host).catch(() => undefined)
    if (res && getShow.value && !loginLoading.value && registerData.registerForm.tenantName === tenant) {
      registerData.registerForm.tenantName = res.name
      authUtil.setTenantId(res.id)
    }
  }
}

watch(
  () => currentRoute.value,
  (route: RouteLocationNormalizedLoaded) => {
    redirect.value = route?.query?.redirect as string
  },
  {
    immediate: true
  }
)
watch(
  getShow,
  (visible) => {
    if (visible) {
      getTenantByWebsite()
    } else {
      formLogin.value?.clearValidate?.()
    }
  },
  { immediate: true }
)
</script>

<style scoped>
.auth-form-stack {
  display: flex;
  flex-direction: column;
}

.auth-form-heading {
  margin-bottom: 12px;
}

.auth-form-hint {
  margin: -6px 0 14px;
  font-size: 12px;
  line-height: 1.5;
  color: var(--el-text-color-secondary);
}

.auth-action-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 2px;
}

.auth-action-stack .el-button {
  margin: 0;
}
</style>
