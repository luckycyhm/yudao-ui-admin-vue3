<script setup lang="ts">
import { useAppStore } from '@/store/modules/app'
import { ThemeSwitch } from '@/layout/components/ThemeSwitch'
import { LocaleDropdown } from '@/layout/components/LocaleDropdown'

const { t } = useI18n()
const appStore = useAppStore()
</script>

<template>
  <main class="login-page">
    <header>
      <ThemeSwitch />
      <LocaleDropdown />
    </header>
    <div class="login-panel">
      <h1>
        <img src="@/assets/imgs/logo.png" width="44" height="44" alt="" />
        {{ appStore.getTitle || t('login.welcome') }}
      </h1>
      <slot></slot>
      <p class="login-help">{{ t('login.message') }}</p>
    </div>
  </main>
</template>

<style scoped>
.login-page {
  display: flex;
  flex-direction: column;
  gap: 20px;
  height: 100%;
  padding: 16px clamp(16px, 4vw, 48px) 40px;
  overflow: auto;
  box-sizing: border-box;
  color: var(--el-text-color-primary);
  background: var(--el-bg-color);
}

header,
h1 {
  display: flex;
  align-items: center;
  gap: 12px;
}

header {
  justify-content: flex-end;
  min-height: 40px;
}

.login-panel {
  width: min(100%, 420px);
  margin: auto;
  overflow-wrap: anywhere;
}

h1 {
  justify-content: center;
  margin: 0 0 24px;
  font-size: 22px;
  font-weight: 600;
}

.login-help {
  margin: 16px 0 0;
  font-size: 14px;
  line-height: 1.65;
  text-align: center;
  color: var(--el-text-color-regular);
}

.login-panel :deep(.el-button) {
  max-width: 100%;
  height: auto;
  min-height: 40px;
  padding-inline: 8px;
  white-space: normal;
}
</style>
