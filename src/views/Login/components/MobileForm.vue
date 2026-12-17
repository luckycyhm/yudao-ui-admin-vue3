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
          ref="tenantInputRef"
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
          ref="mobileInputRef"
          v-model="loginData.loginForm.mobileNumber"
          :placeholder="t('login.mobileNumberPlaceholder')"
          :prefix-icon="iconCellphone"
          autocomplete="tel"
          clearable
          inputmode="numeric"
          maxlength="11"
        />
      </el-form-item>
      <Verify
        ref="verify"
        :imgSize="{ width: '360px', height: '180px' }"
        mode="pop"
        @success="handleVerifySuccess"
        @close="handleVerifyCancel"
      />
      <!-- 验证码 -->
      <el-form-item prop="code">
        <el-input
          ref="codeInputRef"
          v-model="loginData.loginForm.code"
          :placeholder="t('login.codePlaceholder')"
          :prefix-icon="iconCircleCheck"
          autocomplete="one-time-code"
          class="sms-code-input"
          inputmode="numeric"
          maxlength="6"
          @keyup.enter="signIn()"
        >
          <template #append>
            <el-button
              v-if="mobileCodeTimer <= 0"
              :disabled="loginLoading"
              :loading="smsSending"
              @click="handleOpenVerify"
            >
              {{ t('login.getSmsCode') }}
            </el-button>
            <span v-else class="sms-countdown" aria-live="polite">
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

const MOBILE_PATTERN = /^1[3-9]\d{9}$/

const { t } = useI18n()
const message = useMessage()
const { currentRoute, push } = useRouter()
const formSmsLogin = ref()
const tenantInputRef = ref()
const mobileInputRef = ref()
const codeInputRef = ref()
const verify = ref()
const { loginLoading, submit } = useLoginSubmission()
const iconHouse = useIcon({ icon: 'ep:house' })
const iconCellphone = useIcon({ icon: 'ep:cellphone' })
const iconCircleCheck = useIcon({ icon: 'ep:circle-check' })
const { validForm } = useFormValid(formSmsLogin)
const { handleBackLogin, getLoginState } = useLoginState()
const getShow = computed(() => unref(getLoginState) === LoginStateEnum.MOBILE)

const rules = {
  tenantName: [required],
  mobileNumber: [
    required,
    { pattern: MOBILE_PATTERN, message: '请输入正确的手机号码', trigger: 'blur' }
  ],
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
    scene: 21,
    captchaVerification: ''
  },
  loginSms: {
    mobile: '',
    code: ''
  }
})
const mobileCodeTimer = ref(0)
const smsSending = ref(false)
const pendingSmsMobile = ref('')
const lastSentMobile = ref('')
const redirect = ref<string>('')

let countdownTimer: ReturnType<typeof setInterval> | undefined
let verifySession = 0

const stopCountdown = () => {
  if (countdownTimer !== undefined) {
    clearInterval(countdownTimer)
    countdownTimer = undefined
  }
  mobileCodeTimer.value = 0
}

const startCountdown = () => {
  stopCountdown()
  mobileCodeTimer.value = 60
  countdownTimer = setInterval(() => {
    mobileCodeTimer.value -= 1
    if (mobileCodeTimer.value <= 0) {
      stopCountdown()
    }
  }, 1000)
}

const invalidatePendingVerify = (closeModal = true) => {
  verifySession += 1
  pendingSmsMobile.value = ''
  if (closeModal) {
    verify.value?.closeBox?.({ emitClose: false, restoreFocus: false })
  }
}

const handleOpenVerify = async () => {
  if (loginLoading.value || smsSending.value || mobileCodeTimer.value > 0) return

  const normalizedMobile = loginData.loginForm.mobileNumber.trim()
  if (normalizedMobile !== loginData.loginForm.mobileNumber) {
    loginData.loginForm.mobileNumber = normalizedMobile
  }

  const fields =
    loginData.tenantEnable === 'true' ? ['tenantName', 'mobileNumber'] : ['mobileNumber']
  try {
    await formSmsLogin.value?.validateField?.(fields)
  } catch {
    if (loginData.tenantEnable === 'true' && !loginData.loginForm.tenantName.trim()) {
      tenantInputRef.value?.focus?.()
    } else {
      mobileInputRef.value?.focus?.()
    }
    return
  }

  if (!MOBILE_PATTERN.test(normalizedMobile)) {
    mobileInputRef.value?.focus?.()
    return
  }

  verifySession += 1
  pendingSmsMobile.value = normalizedMobile
  verify.value?.show?.()
}

const handleVerifyCancel = () => {
  invalidatePendingVerify(false)
}

const handleVerifySuccess = (params: { captchaVerification?: string }) => {
  const expectedMobile = pendingSmsMobile.value
  const sessionId = verifySession
  const currentMobile = loginData.loginForm.mobileNumber.trim()
  const captchaVerification = params?.captchaVerification?.trim() || ''

  pendingSmsMobile.value = ''

  if (
    !getShow.value ||
    !expectedMobile ||
    currentMobile !== expectedMobile ||
    !MOBILE_PATTERN.test(currentMobile) ||
    !captchaVerification
  ) {
    return
  }

  void getSmsCode(currentMobile, captchaVerification, sessionId)
}

const getSmsCode = (mobile: string, captchaVerification: string, sessionId: number) =>
  submit(async () => {
    smsSending.value = true
    try {
      await getTenantId()
      if (sessionId !== verifySession || loginData.loginForm.mobileNumber.trim() !== mobile) {
        return
      }
      smsVO.smsCode.mobile = mobile
      smsVO.smsCode.captchaVerification = captchaVerification
      await sendSmsCode({
        mobile,
        scene: smsVO.smsCode.scene,
        captchaVerification
      })
      if (sessionId !== verifySession || loginData.loginForm.mobileNumber.trim() !== mobile) {
        return
      }
      lastSentMobile.value = mobile
      message.success(t('login.SmsSendMsg'))
      startCountdown()
      nextTick(() => {
        codeInputRef.value?.focus?.()
      })
    } finally {
      smsSending.value = false
      smsVO.smsCode.captchaVerification = ''
    }
  })

watch(
  () => loginData.loginForm.mobileNumber,
  (nextValue) => {
    const normalized = nextValue.trim()
    if (pendingSmsMobile.value && normalized !== pendingSmsMobile.value) {
      invalidatePendingVerify(true)
    } else if (smsSending.value) {
      verifySession += 1
    }
    if (lastSentMobile.value && normalized !== lastSentMobile.value) {
      stopCountdown()
      lastSentMobile.value = ''
      loginData.loginForm.code = ''
    }
  }
)

watch(getShow, (visible) => {
  if (!visible) {
    invalidatePendingVerify(true)
    formSmsLogin.value?.clearValidate?.()
  }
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

onBeforeUnmount(() => {
  invalidatePendingVerify(true)
  stopCountdown()
})

// 获取租户 ID
const getTenantId = async () => {
  if (loginData.tenantEnable === 'true') {
    const res = await getTenantIdByName(loginData.loginForm.tenantName.trim())
    if (res == null) throw new Error(t('login.invalidTenantName'))
    setTenantId(res)
  }
}
// 登录
const signIn = () =>
  submit(async (showOverlay) => {
    loginData.loginForm.mobileNumber = loginData.loginForm.mobileNumber.trim()
    loginData.loginForm.code = loginData.loginForm.code.trim()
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

<style scoped>
.auth-form-stack {
  display: flex;
  flex-direction: column;
}

.auth-form-heading {
  margin-bottom: 12px;
}

.auth-action-stack {
  display: flex;
  flex-direction: column;
  gap: 10px;
  margin-top: 4px;
}

.auth-action-stack .el-button {
  margin: 0;
}

.sms-code-input :deep(.el-input-group__append .el-button) {
  white-space: nowrap;
}

.sms-countdown {
  font-size: 13px;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  color: var(--el-text-color-secondary);
}
</style>
