<template>
  <div ref="rootRef" class="verify-slide-root">
    <div
      :style="{ marginBottom: `${vSpace}px` }"
      class="verify-img-out"
    >
      <div
        :style="{ width: `${panelWidth}px`, height: `${panelHeight}px` }"
        class="verify-img-panel"
      >
        <img
          v-if="backImgBase"
          :src="'data:image/png;base64,' + backImgBase"
          alt="滑块验证背景图"
          draggable="false"
          style="display: block; width: 100%; height: 100%; user-select: none; -webkit-user-drag: none"
        />
        <div
          v-if="blockBackImgBase"
          :style="{
            width: `${subBlockWidth}px`,
            height: `${panelHeight}px`,
            left: `${slideLeft}px`,
            transition: trackTransition
          }"
          class="verify-sub-block"
        >
          <img
            :src="'data:image/png;base64,' + blockBackImgBase"
            alt=""
            draggable="false"
            style="display: block; width: 100%; height: 100%; user-select: none; -webkit-user-drag: none"
          />
        </div>
        <div v-if="isLoading" class="verify-img-status" aria-live="polite">
          <span>拼图加载中…</span>
        </div>
        <div v-else-if="loadError" class="verify-img-status" role="alert">
          <span>{{ loadError }}</span>
          <button ref="retryBtnRef" type="button" class="verify-retry-btn" @click="refresh">
            重新加载
          </button>
        </div>
        <button
          v-if="mode !== 'pop'"
          v-show="showRefresh"
          type="button"
          class="verify-refresh"
          :disabled="isLoading || checking"
          title="刷新拼图"
          aria-label="刷新拼图"
          @click="refresh"
        >
          <svg viewBox="0 0 20 20" width="16" height="16" fill="none" aria-hidden="true">
            <path
              d="M16.25 10a6.25 6.25 0 1 1-1.6-4.18M16.25 3.75v2.75H13.5"
              stroke="currentColor"
              stroke-width="1.75"
              stroke-linecap="round"
              stroke-linejoin="round"
            />
          </svg>
        </button>
        <transition name="tips">
          <span
            v-if="tipWords"
            :class="passFlag ? 'suc-bg' : 'err-bg'"
            class="verify-tips"
            role="status"
            aria-live="polite"
          >
            {{ tipWords }}
          </span>
        </transition>
      </div>
    </div>
    <!-- 滑块轨道 -->
    <div
      ref="barAreaRef"
      :style="{
        width: `${panelWidth}px`,
        height: `${handleSize}px`,
        lineHeight: `${handleSize}px`
      }"
      :class="['verify-bar-area', `is-${verifyState}`]"
    >
      <span class="verify-msg">{{ barText }}</span>
      <div
        v-if="slideLeft > 0 || verifyState === 'success' || verifyState === 'error'"
        :style="{
          width: `${Math.min(panelWidth, slideLeft + handleSize)}px`,
          transition: barTransition
        }"
        class="verify-left-bar"
      ></div>
      <div
        ref="sliderHandleRef"
        role="slider"
        :tabindex="isInteractionDisabled ? -1 : 0"
        :aria-label="`${defaultExplain}，使用左右方向键对齐后按回车确认`"
        :aria-valuemin="0"
        :aria-valuemax="maxSlideLeft"
        :aria-valuenow="Math.round(slideLeft)"
        :aria-disabled="isInteractionDisabled ? 'true' : 'false'"
        :style="{
          width: `${handleSize}px`,
          height: `${handleSize}px`,
          left: `${slideLeft}px`,
          transition: trackTransition
        }"
        :class="['verify-move-block', { 'is-disabled': isInteractionDisabled }]"
        @mousedown="start"
        @touchstart.passive="start"
        @keydown="handleSliderKeydown"
        @blur="handleSliderBlur"
      >
        <svg
          v-if="verifyState === 'success'"
          viewBox="0 0 16 16"
          width="16"
          height="16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M3.2 8.4l3.1 3.1 6.5-6.6"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
        <svg
          v-else-if="verifyState === 'error'"
          viewBox="0 0 16 16"
          width="16"
          height="16"
          fill="none"
          aria-hidden="true"
        >
          <path
            d="M4.2 4.2l7.6 7.6M11.8 4.2l-7.6 7.6"
            stroke="currentColor"
            stroke-width="2"
            stroke-linecap="round"
          />
        </svg>
        <svg v-else viewBox="0 0 16 16" width="16" height="16" fill="none" aria-hidden="true">
          <path
            d="M3.5 8h9M9 4.5L12.5 8 9 11.5"
            stroke="currentColor"
            stroke-width="1.8"
            stroke-linecap="round"
            stroke-linejoin="round"
          />
        </svg>
      </div>
    </div>
  </div>
</template>
<script setup type="text/babel">
/**
 * VerifySlide
 * @description 滑块拼图验证，支持鼠标、触控与键盘微调确认
 * */
import { aesEncrypt } from './../utils/ase'
import { getCode, reqCheck } from '@/api/login'

const props = defineProps({
  // 弹出式 pop，固定 fixed
  mode: {
    type: String,
    default: 'fixed'
  },
  vSpace: {
    type: Number,
    default: 12
  },
  explain: {
    type: String,
    default: ''
  },
  imgSize: {
    type: Object,
    default() {
      return {
        width: '310px',
        height: '155px'
      }
    }
  },
  barSize: {
    type: Object,
    default() {
      return {
        width: '310px',
        height: '40px'
      }
    }
  }
})

const emit = defineEmits(['ready', 'success', 'error'])

const { t } = useI18n()
const { mode, explain, imgSize, barSize } = toRefs(props)
const { proxy } = getCurrentInstance()

const rootRef = ref(null)
const barAreaRef = ref(null)
const sliderHandleRef = ref(null)
const retryBtnRef = ref(null)

const secretKey = ref('')
const passFlag = ref(false)
const backImgBase = ref('')
const blockBackImgBase = ref('')
const backToken = ref('')
const startMoveTime = ref(0)
const tipWords = ref('')
const isLoading = ref(true)
const loadError = ref('')
const checking = ref(false)
const isEnd = ref(false)
const dragging = ref(false)
const showRefresh = ref(true)
const slideLeft = ref(0)
const isResetting = ref(false)
const verifyState = ref('idle')
const keyboardAdjusted = ref(false)

const panelWidth = ref(310)
const panelHeight = ref(155)

let dragOriginClientX = 0
let dragOriginSlideLeft = 0
let requestSeq = 0
let successTimer
let retryTimer
let tipTimer
let resetTimer

const defaultExplain = computed(() => explain.value || t('captcha.slide'))

const handleSize = computed(() => {
  const parsed = Number.parseInt(barSize.value?.height || '40', 10)
  return Number.isFinite(parsed) && parsed >= 32 ? parsed : 40
})

const subBlockWidth = computed(() => Math.floor((panelWidth.value * 47) / 310))
const maxSlideLeft = computed(() => Math.max(0, panelWidth.value - handleSize.value))
const isInteractionDisabled = computed(
  () =>
    isLoading.value ||
    Boolean(loadError.value) ||
    checking.value ||
    verifyState.value === 'error' ||
    isEnd.value
)
const refreshDisabled = computed(() => isLoading.value || checking.value)

const barText = computed(() => {
  if (verifyState.value === 'checking') return '正在校验…'
  if (verifyState.value === 'sliding' && keyboardAdjusted.value && slideLeft.value > 0) {
    return '按回车确认'
  }
  if (verifyState.value === 'sliding' || slideLeft.value > 0 || verifyState.value !== 'idle') {
    return ''
  }
  return defaultExplain.value
})

const trackTransition = computed(() => (isResetting.value ? 'left 0.25s ease' : ''))
const barTransition = computed(() => (isResetting.value ? 'width 0.25s ease' : ''))

const clearTimers = () => {
  if (successTimer !== undefined) {
    window.clearTimeout(successTimer)
    successTimer = undefined
  }
  if (retryTimer !== undefined) {
    window.clearTimeout(retryTimer)
    retryTimer = undefined
  }
  if (tipTimer !== undefined) {
    window.clearTimeout(tipTimer)
    tipTimer = undefined
  }
  if (resetTimer !== undefined) {
    window.clearTimeout(resetTimer)
    resetTimer = undefined
  }
}

const syncDimensions = () => {
  const widthSpec = String(imgSize.value?.width || '310px')
  const heightSpec = String(imgSize.value?.height || '155px')
  const parentWidth = rootRef.value?.parentElement?.clientWidth || 360
  const rawWidth = widthSpec.includes('%')
    ? (Number.parseFloat(widthSpec) / 100) * parentWidth
    : Number.parseInt(widthSpec, 10)
  const rawHeight = heightSpec.includes('%')
    ? (Number.parseFloat(heightSpec) / 100) * (rawWidth / 2)
    : Number.parseInt(heightSpec, 10)

  const requestedWidth = Number.isFinite(rawWidth) && rawWidth > 0 ? rawWidth : 310
  const requestedHeight = Number.isFinite(rawHeight) && rawHeight > 0 ? rawHeight : 155
  const viewportLimit = typeof window !== 'undefined' ? Math.max(240, window.innerWidth - 76) : requestedWidth

  const nextWidth = Math.round(Math.min(requestedWidth, viewportLimit))
  const nextHeight = Math.round((nextWidth * requestedHeight) / requestedWidth)

  panelWidth.value = nextWidth
  panelHeight.value = nextHeight
  if (slideLeft.value > maxSlideLeft.value) {
    slideLeft.value = maxSlideLeft.value
  }
}

const getClientX = (e) => {
  if (e.touches && e.touches.length > 0) {
    return e.touches[0].clientX
  }
  if (e.changedTouches && e.changedTouches.length > 0) {
    return e.changedTouches[0].clientX
  }
  return e.clientX
}

const clampSlide = (value) => Math.max(0, Math.min(maxSlideLeft.value, Math.round(value)))

const handleMove = (e) => {
  if (!dragging.value || isInteractionDisabled.value) return
  const deltaX = getClientX(e) - dragOriginClientX
  slideLeft.value = clampSlide(dragOriginSlideLeft + deltaX)
}

const handleEnd = () => {
  if (!dragging.value) return
  dragging.value = false
  removeDragListeners()
  if (isInteractionDisabled.value) return

  if (slideLeft.value <= 2) {
    slideLeft.value = 0
    verifyState.value = 'idle'
    return
  }
  void submitVerification()
}

const removeDragListeners = () => {
  window.removeEventListener('touchmove', handleMove)
  window.removeEventListener('mousemove', handleMove)
  window.removeEventListener('touchend', handleEnd)
  window.removeEventListener('touchcancel', handleEnd)
  window.removeEventListener('mouseup', handleEnd)
}

const addDragListeners = () => {
  removeDragListeners()
  window.addEventListener('touchmove', handleMove, { passive: true })
  window.addEventListener('mousemove', handleMove)
  window.addEventListener('touchend', handleEnd)
  window.addEventListener('touchcancel', handleEnd)
  window.addEventListener('mouseup', handleEnd)
}

const start = (e) => {
  if (isInteractionDisabled.value) return
  if (!e.touches && typeof e.button === 'number' && e.button !== 0) return

  clearTimers()
  tipWords.value = ''
  isResetting.value = false
  keyboardAdjusted.value = false
  dragging.value = true
  verifyState.value = 'sliding'
  dragOriginClientX = getClientX(e)
  dragOriginSlideLeft = slideLeft.value
  startMoveTime.value = Date.now()
  sliderHandleRef.value?.focus?.()
  addDragListeners()
}

const showTransientTip = (text, isSuccess = false, duration = 1200) => {
  if (tipTimer !== undefined) {
    window.clearTimeout(tipTimer)
  }
  passFlag.value = isSuccess
  tipWords.value = text
  tipTimer = window.setTimeout(() => {
    tipWords.value = ''
  }, duration)
}

const handleSliderKeydown = (e) => {
  if (isInteractionDisabled.value) return

  const step = e.shiftKey ? 16 : e.altKey ? 1 : 4
  const applyKeyboardSlide = (nextValue) => {
    isResetting.value = false
    if (!startMoveTime.value) startMoveTime.value = Date.now()
    slideLeft.value = clampSlide(nextValue)
    keyboardAdjusted.value = slideLeft.value > 0
    verifyState.value = slideLeft.value > 0 ? 'sliding' : 'idle'
  }

  if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
    e.preventDefault()
    applyKeyboardSlide(slideLeft.value + step)
    return
  }
  if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
    e.preventDefault()
    applyKeyboardSlide(slideLeft.value - step)
    return
  }
  if (e.key === 'PageUp') {
    e.preventDefault()
    applyKeyboardSlide(slideLeft.value + 24)
    return
  }
  if (e.key === 'PageDown') {
    e.preventDefault()
    applyKeyboardSlide(slideLeft.value - 24)
    return
  }
  if (e.key === 'Home') {
    e.preventDefault()
    isResetting.value = false
    keyboardAdjusted.value = false
    slideLeft.value = 0
    verifyState.value = 'idle'
    return
  }
  if (e.key === 'End') {
    e.preventDefault()
    applyKeyboardSlide(maxSlideLeft.value)
    return
  }
  if (e.key === 'Enter' || e.key === ' ') {
    e.preventDefault()
    if (slideLeft.value <= 2) {
      showTransientTip('请先用方向键对齐拼图', false, 1400)
      return
    }
    void submitVerification()
  }
}

const handleSliderBlur = () => {
  keyboardAdjusted.value = false
}

const submitVerification = async () => {
  if (isInteractionDisabled.value || !backToken.value) return

  const seq = requestSeq
  checking.value = true
  verifyState.value = 'checking'

  const moveLeftDistance = (slideLeft.value * 310) / panelWidth.value
  const pointStr = JSON.stringify({ x: moveLeftDistance, y: 5.0 })
  const data = {
    captchaType: 'blockPuzzle',
    pointJson: secretKey.value ? aesEncrypt(pointStr, secretKey.value) : pointStr,
    token: backToken.value
  }

  try {
    const res = await reqCheck(data)
    if (seq !== requestSeq) return

    if (res?.repCode === '0000') {
      checking.value = false
      isEnd.value = true
      verifyState.value = 'success'
      showRefresh.value = false
      passFlag.value = true
      const elapsedSec = Math.max(
        0.1,
        (Date.now() - (startMoveTime.value || Date.now())) / 1000
      ).toFixed(2)
      tipWords.value = `${elapsedSec}s ${t('captcha.success')}`

      const rawVerification = `${backToken.value}---${pointStr}`
      const captchaVerification = secretKey.value
        ? aesEncrypt(rawVerification, secretKey.value)
        : rawVerification

      successTimer = window.setTimeout(() => {
        if (seq !== requestSeq) return
        tipWords.value = ''
        emit('success', { captchaVerification })
      }, 450)
      return
    }

    handleVerifyFailure(seq, res?.repMsg || t('captcha.fail'))
  } catch {
    if (seq !== requestSeq) return
    handleVerifyFailure(seq, t('captcha.fail'))
  }
}

const handleVerifyFailure = (seq, messageText) => {
  checking.value = false
  verifyState.value = 'error'
  passFlag.value = false
  tipWords.value = messageText
  emit('error', proxy)

  retryTimer = window.setTimeout(() => {
    if (seq !== requestSeq) return
    tipWords.value = ''
    void refresh()
  }, 700)
}

const getPicture = async () => {
  const seq = ++requestSeq
  isLoading.value = true
  loadError.value = ''

  try {
    const res = await getCode({ captchaType: 'blockPuzzle' })
    if (seq !== requestSeq) return

    if (
      res?.repCode === '0000' &&
      res?.repData?.originalImageBase64 &&
      res?.repData?.jigsawImageBase64
    ) {
      backImgBase.value = res.repData.originalImageBase64
      blockBackImgBase.value = res.repData.jigsawImageBase64
      backToken.value = res.repData.token || ''
      secretKey.value = res.repData.secretKey || ''
      isLoading.value = false
      if (mode.value === 'pop') {
        const dialogEl = rootRef.value?.closest?.('.verifybox')
        const active = document.activeElement
        if (!active || !dialogEl?.contains(active) || active === dialogEl) {
          focus()
        }
      }
      return
    }

    backImgBase.value = ''
    blockBackImgBase.value = ''
    backToken.value = ''
    secretKey.value = ''
    isLoading.value = false
    loadError.value = res?.repMsg || '拼图加载失败，请重试'
    if (mode.value === 'pop') {
      nextTick(() => retryBtnRef.value?.focus?.())
    }
  } catch {
    if (seq !== requestSeq) return
    backImgBase.value = ''
    blockBackImgBase.value = ''
    backToken.value = ''
    secretKey.value = ''
    isLoading.value = false
    loadError.value = '拼图加载失败，请重试'
    if (mode.value === 'pop') {
      nextTick(() => retryBtnRef.value?.focus?.())
    }
  }
}

const focus = () => {
  nextTick(() => {
    sliderHandleRef.value?.focus?.()
  })
}

const refresh = async () => {
  clearTimers()
  dragging.value = false
  removeDragListeners()
  showRefresh.value = true
  checking.value = false
  isEnd.value = false
  tipWords.value = ''
  startMoveTime.value = 0
  keyboardAdjusted.value = false
  verifyState.value = 'idle'

  isResetting.value = true
  slideLeft.value = 0
  resetTimer = window.setTimeout(() => {
    isResetting.value = false
  }, 260)

  await getPicture()
  if (!loadError.value) {
    focus()
  }
}

const init = () => {
  syncDimensions()
  void getPicture()
  nextTick(() => {
    syncDimensions()
    emit('ready', proxy)
  })
}

onMounted(() => {
  init()
  window.addEventListener('resize', syncDimensions)
})

onBeforeUnmount(() => {
  requestSeq += 1
  clearTimers()
  removeDragListeners()
  window.removeEventListener('resize', syncDimensions)
})

defineExpose({
  refresh,
  focus,
  showRefresh,
  refreshDisabled
})
</script>
