<template>
  <div class="user-info-head">
    <button
      type="button"
      class="avatar-trigger"
      :aria-label="btnText || t('cropper.selectImage')"
      @click="open"
    >
      <el-avatar :src="sourceValue" :icon="UserFilled" alt="" class="img-circle img-lg" />
      <span class="avatar-trigger__mask" aria-hidden="true">+</span>
    </button>
    <el-button
      v-if="showBtn"
      plain
      :class="`${prefixCls}-upload-btn`"
      @click="open()"
    >
      {{ btnText ? btnText : t('cropper.selectImage') }}
    </el-button>
    <CopperModal
      ref="cropperModelRef"
      :srcValue="sourceValue"
      @upload-success="handleUploadSuccess"
    />
  </div>
</template>
<script lang="ts" setup>
import { useDesign } from '@/hooks/web/useDesign'

import { propTypes } from '@/utils/propTypes'
import { useI18n } from 'vue-i18n'
import CopperModal from './CopperModal.vue'
import { UserFilled } from '@element-plus/icons-vue'

defineOptions({ name: 'CropperAvatar' })

const props = defineProps({
  width: propTypes.string.def('200px'),
  value: propTypes.string.def(''),
  showBtn: propTypes.bool.def(true),
  btnText: propTypes.string.def('')
})

const emit = defineEmits(['update:value', 'change'])
const sourceValue = ref(props.value)
const { getPrefixCls } = useDesign()
const prefixCls = getPrefixCls('cropper-avatar')
const message = useMessage()
const { t } = useI18n()

const cropperModelRef = ref()

watchEffect(() => {
  sourceValue.value = props.value
})

watch(
  () => sourceValue.value,
  (v: string) => {
    emit('update:value', v)
  }
)

function handleUploadSuccess({ source, data, filename }) {
  sourceValue.value = source
  emit('change', { source, data, filename })
  message.success(t('cropper.uploadSuccess'))
}

function open() {
  cropperModelRef.value.openModal()
}

function close() {
  cropperModelRef.value.closeModal()
}

defineExpose({
  open,
  close
})
</script>
<style lang="scss" scoped>
$prefix-cls: #{$namespace}--cropper-avatar;

.#{$prefix-cls} {
  &-upload-btn {
    margin: 0;
  }
}

.user-info-head {
  position: relative;
  display: inline-flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
}

.img-circle {
  border-radius: 50%;
}

.img-lg {
  width: 112px;
  height: 112px;
  font-size: 40px;
}

.avatar-trigger {
  position: relative;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  padding: 2px;
  overflow: hidden;
  cursor: pointer;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 50%;
  box-shadow: 0 2px 8px rgb(15 23 42 / 6%);
  transition:
    border-color 0.2s ease,
    box-shadow 0.2s ease;

  &:hover,
  &:focus-visible {
    border-color: var(--el-color-primary);
    box-shadow: 0 4px 12px rgb(15 23 42 / 10%);
  }

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: 2px;
  }

  &:hover .avatar-trigger__mask,
  &:focus-visible .avatar-trigger__mask {
    opacity: 1;
  }
}

.avatar-trigger__mask {
  position: absolute;
  inset: 2px;
  display: grid;
  place-items: center;
  font-size: 26px;
  font-weight: 400;
  line-height: 1;
  color: #fff;
  pointer-events: none;
  background: rgb(15 23 42 / 48%);
  border-radius: 50%;
  opacity: 0;
  transition: opacity 0.2s ease;
}

@media (prefers-reduced-motion: reduce) {
  .avatar-trigger,
  .avatar-trigger__mask {
    transition: none;
  }
}
</style>
