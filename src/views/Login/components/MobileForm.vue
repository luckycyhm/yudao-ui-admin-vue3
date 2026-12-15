<template>
  <el-form
    v-show="getShow"
    ref="formSmsLogin"
    :model="loginData.loginForm"
    :rules="rules"
    class="login-form"
    label-position="top"
    size="large"
  >
    <div class="auth-form-stack">
      <div class="auth-form-heading">
        <LoginFormTitle class="w-full" />
      </div>
      <!-- 租户名 -->
      <el-form-item v-if="loginData.tenantEnable === 'true'" prop="tenantName">
        <el-input
          v-model="loginData.loginForm.tenantName"
          :placeholder="t('login.tenantNamePlaceholder')"
          :prefix-icon="iconHouse"
          type="primary"
          link
        />
      </el-form-item>
      <!-- 手机号 -->
      <el-form-item prop="mobileNumber">
        <el-input
          v-model="loginData.loginForm.mobileNumber"
          :placeholder="t('login.mobileNumberPlaceholder')"
          :prefix-icon="iconCellphone"
        />
      </el-form-item>
      <!-- 验证码 -->
      <el-form-item prop="code">
        <el-input
          v-model="loginData.loginForm.code"
          :placeholder="t('login.codePlaceholder')"
          :prefix-icon="iconCircleCheck"
          class="sms-code-input"
        >
          <template #append>
            <el-button
              v-if="mobileCodeTimer <= 0"
              :disabled="loginLoading"
              @click="getSmsCode"
            >
              {{ t('login.getSmsCode') }}
            </el-button>
            <span v-else class="sms-countdown">
              {{ mobileCodeTimer }}秒后可重新获取
            </span>
          </template>
        </el-input>
      </el-form-item>
      <!-- 登录按钮 / 返回按钮 -->
      <div class="auth-action-stack">
        <el-button :loading="loginLoading" class="w-full" type="primary" @click="signIn()">
          {{ t('login.login') }}
        </el-button>
        <el-button :disabled="loginLoading" class="w-full" @click="handleBackLogin()">
          {{ t('login.backLogin') }}
        </el-button>
      </div>
    </div>
  </el-form>
</template>
<script lang="ts" setup>
import type { RouteLocationNormalizedLoaded } from 'vue-router'

import { useIcon } from '@/hooks/web/useIcon'

import { setTenantId, setToken } from '@/utils/auth'
import { getTenantIdByName, sendSmsCode, smsLogin } from '@/api/login'
import LoginFormTitle from './LoginFormTitle.vue'
import { LoginStateEnum, useFormValid, useLoginState, useLoginSubmission } from './useLogin'

defineOptions({ name: 'MobileForm' })

const { t } = useI18n()
const message = useMessage()
const { currentRoute, push } = useRouter()
const formSmsLogin = ref()
const { loginLoading, submit } = useLoginSubmission()
const iconHouse = useIcon({ icon: 'ep:house' })
const iconCellphone = useIcon({ icon: 'ep:cellphone' })
const iconCircleCheck = useIcon({ icon: 'ep:circle-check' })
const { validForm } = useFormValid(formSmsLogin)
const { handleBackLogin, getLoginState } = useLoginState()
const getShow = computed(() => unref(getLoginState) === LoginStateEnum.MOBILE)

const rules = {
  tenantName: [required],
  mobileNumber: [required],
  code: [required]
}
const loginData = reactive({
  codeImg: '',
  tenantEnable: import.meta.env.VITE_APP_TENANT_ENABLE,
  token: '',
  loading: {
    signIn: false
  },
  loginForm: {
    uuid: '',
    tenantName: import.meta.env.VITE_APP_DEFAULT_LOGIN_TENANT || '',
    mobileNumber: '',
    code: ''
  }
})
const smsVO = reactive({
  smsCode: {
    mobile: '',
    scene: 21
  },
  loginSms: {
    mobile: '',
    code: ''
  }
})
const mobileCodeTimer = ref(0)
const redirect = ref<string>('')
const getSmsCode = () => submit(async () => {
  await getTenantId()
  smsVO.smsCode.mobile = loginData.loginForm.mobileNumber
  await sendSmsCode(smsVO.smsCode).then(async () => {
    message.success(t('login.SmsSendMsg'))
    // 设置倒计时
    mobileCodeTimer.value = 60
    let msgTimer = setInterval(() => {
      mobileCodeTimer.value = mobileCodeTimer.value - 1
      if (mobileCodeTimer.value <= 0) {
        clearInterval(msgTimer)
      }
    }, 1000)
  })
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
// 获取租户 ID
const getTenantId = async () => {
  if (loginData.tenantEnable === 'true') {
    const res = await getTenantIdByName(loginData.loginForm.tenantName)
    if (res == null) throw new Error(t('login.invalidTenantName'))
    setTenantId(res)
  }
}
// 登录
const signIn = () =>
  submit(async (showOverlay) => {
    if (!(await validForm())) return
    await getTenantId()
    smsVO.loginSms.mobile = loginData.loginForm.mobileNumber
    smsVO.loginSms.code = loginData.loginForm.code
    const res = await smsLogin(smsVO.loginSms)
    if (!res) return
    showOverlay()
    setToken(res)
    await push(redirect.value || '/')
  })
</script>
