<script lang="ts" setup>
import { Close, FullScreen, ScaleToOriginal } from '@element-plus/icons-vue'
import { propTypes } from '@/utils/propTypes'

defineOptions({ name: 'Dialog', inheritAttrs: false })

const slots = useSlots()
const emits = defineEmits(['update:modelValue'])

const props = defineProps({
  modelValue: propTypes.bool.def(false),
  title: propTypes.string.def('详情'),
  fullscreen: propTypes.bool.def(true),
  defaultFullscreen: propTypes.bool.def(false),
  width: propTypes.oneOfType([String, Number]).def('40%'),
  scroll: propTypes.bool.def(false), // 是否开启滚动条。如果是的话，按照 maxHeight 设置最大高度
  maxHeight: propTypes.oneOfType([String, Number]).def('400px'),
  loading: propTypes.bool.def(false)
})

const isFullscreen = shallowRef(props.defaultFullscreen)
const closing = shallowRef(false)
const titleRef = ref<HTMLElement>()
let opener: HTMLElement | undefined

watch(
  () => props.modelValue,
  (visible) => {
    if (!visible) return
    closing.value = false
    isFullscreen.value = props.defaultFullscreen
    opener = document.activeElement instanceof HTMLElement ? document.activeElement : undefined
  },
  { immediate: true }
)

function openedHandler() {
  // 保留业务表单的自动聚焦。只有焦点仍在弹窗容器上才转到标题。
  const title = titleRef.value
  if (title && document.activeElement === title.closest('.com-dialog')) {
    title.focus({ preventScroll: true })
  }
}

function closeHandler() {
  closing.value = true
  emits('update:modelValue', false)
}

function closedHandler() {
  closing.value = false
  // Element Plus 通常会还原焦点。仅在焦点丢失时补回，避免抢走后续弹窗的焦点。
  if (opener?.isConnected && document.activeElement === document.body) {
    opener.focus({ preventScroll: true })
  }
  opener = undefined
}
</script>

<template>
  <ElDialog
    :align-center="$attrs.top === undefined"
    destroy-on-close
    lock-scroll
    draggable
    v-bind="$attrs"
    :model-value="modelValue"
    :fullscreen="isFullscreen"
    :width="width"
    class="com-dialog"
    :show-close="false"
    @opened="openedHandler"
    @close="closeHandler"
    @closed="closedHandler"
  >
    <template #header="{ close, titleId, titleClass }">
      <div class="com-dialog__heading">
        <div :id="titleId" ref="titleRef" :class="titleClass" role="heading" aria-level="2" tabindex="-1">
          <slot name="title">{{ title }}</slot>
        </div>
        <div class="com-dialog__actions" @mousedown.stop>
          <button
            v-if="fullscreen"
            type="button"
            :aria-label="isFullscreen ? '退出全屏' : '全屏显示'"
            :title="isFullscreen ? '退出全屏' : '全屏显示'"
            @click="isFullscreen = !isFullscreen"
          >
            <ElIcon aria-hidden="true">
              <ScaleToOriginal v-if="isFullscreen" />
              <FullScreen v-else />
            </ElIcon>
          </button>
          <button type="button" aria-label="关闭弹窗" title="关闭弹窗" @click.stop="close">
            <ElIcon aria-hidden="true"><Close /></ElIcon>
          </button>
        </div>
      </div>
    </template>

    <div v-loading="loading" class="com-dialog__content" :style="loading ? { minHeight: '120px' } : undefined">
      <template v-if="!loading">
        <ElScrollbar v-if="scroll" :max-height="isFullscreen ? undefined : maxHeight">
          <slot></slot>
        </ElScrollbar>
        <slot v-else></slot>
      </template>
    </div>
    <template v-if="slots.footer" #footer>
      <div :inert="closing">
        <slot name="footer"></slot>
      </div>
    </template>
  </ElDialog>
</template>

<style lang="scss">
.com-dialog.#{$elNamespace}-dialog {
  display: flex;
  flex-direction: column;
  box-sizing: border-box;
  max-width: 94vw;
  max-height: 94vh;
  max-height: 94dvh;
  padding: 0;
  overflow: hidden;
  background-color: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 10px;
  box-shadow: 0 18px 42px rgb(15 23 42 / 14%);

  &.is-fullscreen {
    max-width: 100vw;
    max-height: 100vh;
    max-height: 100dvh;
    border: 0;
    border-radius: 0;
  }

  > .#{$elNamespace}-dialog__header,
  > .#{$elNamespace}-dialog__footer {
    flex: none;
    min-width: 0;
    max-height: 30vh;
    overflow: auto;
  }

  > .#{$elNamespace}-dialog__header {
    padding: 0;
    margin-right: 0;
    background-color: var(--el-bg-color);
    border-bottom: 1px solid var(--el-border-color-lighter);
  }

  > .#{$elNamespace}-dialog__body {
    min-width: 0;
    min-height: 0;
    padding: 20px;
    overflow: auto;
    overscroll-behavior: contain;
  }

  > .#{$elNamespace}-dialog__footer {
    padding: 12px 20px;
    background-color: var(--el-fill-color-blank);
    border-top: 1px solid var(--el-border-color-lighter);
  }
}

.com-dialog__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 54px;
  padding: 0 12px 0 20px;
  overflow-wrap: anywhere;

  .#{$elNamespace}-dialog__title {
    font-size: 16px;
    font-weight: 600;
    line-height: 1.4;
    color: var(--el-text-color-primary);
  }
}

.com-dialog__actions {
  display: flex;
  flex: none;
  align-items: center;
  gap: 4px;

  button {
    display: grid;
    width: 34px;
    height: 34px;
    padding: 0;
    place-items: center;
    font-size: 17px;
    color: var(--el-text-color-regular);
    cursor: pointer;
    background: transparent;
    border: 0;
    border-radius: 6px;
    transition:
      color 0.16s ease,
      background-color 0.16s ease;

    &:hover,
    &:focus-visible {
      color: var(--el-color-primary);
      background: var(--el-fill-color-light);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 1px;
    }
  }
}

.com-dialog__content {
  min-width: 0;
  max-width: 100%;
  overflow-wrap: anywhere;

  .#{$elNamespace}-table,
  .#{$elNamespace}-form-item__content,
  .#{$elNamespace}-date-editor {
    min-width: 0;
    max-width: 100%;
  }
}

@media (prefers-reduced-motion: reduce) {
  .com-dialog__actions button {
    transition: none;
  }
}
</style>
