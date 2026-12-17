<template>
  <el-form
    v-show="getShow"
    ref="formSmsResetPassword"
    :model="resetPasswordData"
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
      <el-form-item v-if="resetPasswordData.tenantEnable === 'true'" prop="tenantName">
        <el-input
          ref="tenantInputRef"
          v-model="resetPasswordData.tenantName"
          :placeholder="t('login.tenantNamePlaceholder')"
          :prefix-icon="iconHouse"
          type="primary"
          link
        />
      </el-form-item>
      <!-- 手机号 -->
      <el-form-item prop="mobile">
        <el-input
          ref="mobileInputRef"
          v-model="resetPasswordData.mobile"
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
          v-model="resetPasswordData.code"
          :placeholder="t('login.codePlaceholder')"
          :prefix-icon="iconCircleCheck"
          autocomplete="one-time-code"
          class="sms-code-input"
          inputmode="numeric"
          maxlength="6"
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
      <el-form-item prop="password">
        <InputPassword
          v-model="resetPasswordData.password"
          :placeholder="t('login.passwordPlaceholder')"
          class="w-full"
          :strength="true"
        />
      </el-form-item>
      <el-form-item prop="check_password">
        <InputPassword
          v-model="resetPasswordData.check_password"
          :placeholder="t('login.checkPassword')"
          class="w-full"
          :strength="true"
          @keyup.enter="resetPassword()"
        />
      </el-form-item>
      <!-- 登录按钮 / 返回按钮 -->
      <div class="auth-action-stack">
        <el-button :loading="loginLoading" class="w-full" type="primary" @click="resetPassword()">
          {{ t('login.resetPassword') }}
        </el-button>
        <el-button :disabled="loginLoading" class="w-full" @click="handleBackLogin()">
          {{ t('login.backLogin') }}
        </el-button>
      </div>
    </div>
  </el-form>
</template>
<script lang="ts" setup>
import { useIcon } from '@/hooks/web/useIcon'

import { sendSmsCode, smsResetPassword } from '@/api/login'
import LoginFormTitle from './LoginFormTitle.vue'
import { LoginStateEnum, useFormValid, useLoginState, useLoginSubmission } from './useLogin'
import * as authUtil from '@/utils/auth'
import * as LoginApi from '@/api/login'

defineOptions({ name: 'ForgetPasswordForm' })

const MOBILE_PATTERN = /^1[3-9]\d{9}$/

const verify = ref()
const tenantInputRef = ref()
const mobileInputRef = ref()
const codeInputRef = ref()

const { t } = useI18n()
const message = useMessage()
const formSmsResetPassword = ref()
const { loginLoading, submit } = useLoginSubmission()
const iconHouse = useIcon({ icon: 'ep:house' })
const iconCellphone = useIcon({ icon: 'ep:cellphone' })
const iconCircleCheck = useIcon({ icon: 'ep:circle-check' })
const { validForm } = useFormValid(formSmsResetPassword)
const { handleBackLogin, getLoginState, setLoginState } = useLoginState()
const getShow = computed(() => unref(getLoginState) === LoginStateEnum.RESET_PASSWORD)

const validatePass2 = (_rule, value) => {
  if (value === '') {
    return Promise.reject(new Error('请再次输入密码'))
  }
  if (value !== resetPasswordData.password) {
    return Promise.reject(new Error('两次输入密码不一致!'))
  }
  return Promise.resolve()
}

const rules = {
  tenantName: [{ required: true, min: 2, max: 20, trigger: 'blur', message: '长度为4到16位' }],
  mobile: [
    { required: true, trigger: 'blur', message: t('login.mobileNumberPlaceholder') },
    { pattern: MOBILE_PATTERN, trigger: 'blur', message: '请输入正确的手机号码' }
  ],
  password: [
    {
      required: true,
      min: 4,
      max: 16,
      trigger: 'blur',
      message: '密码长度为4到16位'
    }
  ],
  check_password: [{ required: true, validator: validatePass2, trigger: 'blur' }],
  code: [required]
}

const resetPasswordData = reactive({
  tenantEnable: import.meta.env.VITE_APP_TENANT_ENABLE,
  tenantName: import.meta.env.VITE_APP_DEFAULT_LOGIN_TENANT || '',
  username: '',
  password: '',
  check_password: '',
  mobile: '',
  code: ''
})

const smsVO = reactive({
  mobile: '',
  captchaVerification: '',
  scene: 23
})
const mobileCodeTimer = ref(0)
const smsSending = ref(false)
const pendingSmsMobile = ref('')
const lastSentMobile = ref('')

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

// 获取验证码：短信发码始终通过 blockPuzzle 滑块验证，不受密码登录验证码开关影响
const handleOpenVerify = async () => {
  if (loginLoading.value || smsSending.value || mobileCodeTimer.value > 0) return

  const normalizedMobile = resetPasswordData.mobile.trim()
  if (normalizedMobile !== resetPasswordData.mobile) {
    resetPasswordData.mobile = normalizedMobile
  }

  const fields = resetPasswordData.tenantEnable === 'true' ? ['tenantName', 'mobile'] : ['mobile']
  try {
    await formSmsResetPassword.value?.validateField?.(fields)
  } catch {
    if (resetPasswordData.tenantEnable === 'true' && !resetPasswordData.tenantName.trim()) {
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
  const currentMobile = resetPasswordData.mobile.trim()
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
      if (sessionId !== verifySession || resetPasswordData.mobile.trim() !== mobile) {
        return
      }
      smsVO.captchaVerification = captchaVerification
      smsVO.mobile = mobile
      await sendSmsCode({
        mobile,
        scene: smsVO.scene,
        captchaVerification
      })
      if (sessionId !== verifySession || resetPasswordData.mobile.trim() !== mobile) {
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
      smsVO.captchaVerification = ''
    }
  })

watch(
  () => resetPasswordData.mobile,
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
      resetPasswordData.code = ''
    }
  }
)

watch(getShow, (visible) => {
  if (!visible) {
    invalidatePendingVerify(true)
    formSmsResetPassword.value?.clearValidate?.()
  }
})

onBeforeUnmount(() => {
  invalidatePendingVerify(true)
  stopCountdown()
})

const getTenantId = async () => {
  if (resetPasswordData.tenantEnable === 'true') {
    const res = await LoginApi.getTenantIdByName(resetPasswordData.tenantName.trim())
    if (res == null) {
      throw new Error(t('login.invalidTenantName'))
    }
    authUtil.setTenantId(res)
  }
}

// 重置密码
const resetPassword = () =>
  submit(async () => {
    resetPasswordData.mobile = resetPasswordData.mobile.trim()
    resetPasswordData.code = resetPasswordData.code.trim()
    if (!(await validForm())) return
    await getTenantId()
    await smsResetPassword(resetPasswordData)
    invalidatePendingVerify(true)
    stopCountdown()
    lastSentMobile.value = ''
    message.success(t('login.resetPasswordSuccess'))
    setLoginState(LoginStateEnum.LOGIN)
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
