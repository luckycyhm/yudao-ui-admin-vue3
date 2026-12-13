import type { Ref } from 'vue'
import { ElLoading } from 'element-plus'

export enum LoginStateEnum {
  LOGIN,
  REGISTER,
  RESET_PASSWORD,
  MOBILE,
  QR_CODE,
  SSO
}

const currentState = ref(LoginStateEnum.LOGIN)

export function useLoginState() {
  function setLoginState(state: LoginStateEnum) {
    currentState.value = state
  }
  const getLoginState = computed(() => currentState.value)

  function handleBackLogin() {
    setLoginState(LoginStateEnum.LOGIN)
  }

  return {
    setLoginState,
    getLoginState,
    handleBackLogin
  }
}

export function useFormValid<T extends Object = any>(formRef: Ref<any>) {
  async function validForm() {
    const form = unref(formRef)
    if (!form) return
    const data = await form.validate()
    return data as T
  }

  return {
    validForm
  }
}

export function useLoginSubmission() {
  const loginLoading = shallowRef(false)
  const message = useMessage()

  async function submit(action: (showOverlay: () => void) => Promise<void>) {
    if (loginLoading.value) return
    loginLoading.value = true
    let overlay: ReturnType<typeof ElLoading.service> | undefined
    try {
      await action(() => {
        overlay = ElLoading.service({
          lock: true,
          text: '正在进入彩易运营后台…',
          background: 'rgba(0, 0, 0, 0.7)'
        })
      })
    } catch (error) {
      // 表单字段错误和网络错误由表单与请求拦截器提示，取消操作无需再报错。
      if (error instanceof Error && !('isAxiosError' in error)) {
        message.error(error.message)
      } else if (typeof error === 'string' && !['error', 'cancel', 'close'].includes(error)) {
        message.error(error)
      }
    } finally {
      loginLoading.value = false
      overlay?.close()
    }
  }

  return { loginLoading, submit }
}
