<script lang="ts" setup>
import { useAppStore } from '@/store/modules/app'
import { useIcon } from '@/hooks/web/useIcon'
import { useDesign } from '@/hooks/web/useDesign'

defineOptions({ name: 'ThemeSwitch' })

const { getPrefixCls } = useDesign()

const prefixCls = getPrefixCls('theme-switch')
const { t } = useI18n()

const Sun = useIcon({ icon: 'emojione-monotone:sun', color: '#f59e0b' })

const CrescentMoon = useIcon({ icon: 'emojione-monotone:crescent-moon', color: '#fde047' })

const appStore = useAppStore()

// 初始化获取是否是暗黑主题
const isDark = ref(appStore.getIsDark)

// 设置 switch 在暗色与默认白底主题下的轨道颜色
const darkTrackColor = '#1e293b'
const lightTrackColor = 'var(--el-fill-color-dark)'
const borderColor = 'var(--el-border-color)'

const themeChange = (val: boolean) => {
  appStore.setIsDark(val)
}
</script>

<template>
  <ElSwitch
    v-model="isDark"
    :aria-label="t('setting.darkTheme')"
    :active-color="darkTrackColor"
    :active-icon="CrescentMoon"
    :border-color="borderColor"
    :class="prefixCls"
    :inactive-color="lightTrackColor"
    :inactive-icon="Sun"
    inline-prompt
    @change="themeChange"
  />
</template>
<style lang="scss" scoped>
:deep(.el-switch__core) {
  transition:
    border-color 0.2s ease,
    background-color 0.2s ease;
}

:deep(.el-switch__core .el-switch__inner .is-icon) {
  overflow: visible;
}

:deep(.el-switch__input:focus-visible + .el-switch__core) {
  outline: 2px solid var(--el-color-primary);
  outline-offset: 2px;
}

@media (prefers-reduced-motion: reduce) {
  :deep(.el-switch__core) {
    transition: none;
  }
}
</style>
