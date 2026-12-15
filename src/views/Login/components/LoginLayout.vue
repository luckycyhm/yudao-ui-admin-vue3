<script setup lang="ts">
import { useAppStore } from '@/store/modules/app'
import { ThemeSwitch } from '@/layout/components/ThemeSwitch'
import { LocaleDropdown } from '@/layout/components/LocaleDropdown'

const { t } = useI18n()
const appStore = useAppStore()
</script>

<template>
  <main class="login-page">
    <header class="login-topbar">
      <div class="login-topbar-actions">
        <ThemeSwitch />
        <LocaleDropdown />
      </div>
    </header>
    <section class="login-shell">
      <div class="login-panel">
        <div class="login-brand">
          <span class="login-logo-frame">
            <img src="@/assets/imgs/logo.png" width="40" height="40" alt="" />
          </span>
          <h1 class="login-brand-title">{{ appStore.getTitle || t('login.welcome') }}</h1>
        </div>
        <div class="login-body">
          <slot></slot>
        </div>
        <p class="login-help">{{ t('login.message') }}</p>
      </div>
    </section>
  </main>
</template>

<style scoped>
.login-page {
  display: flex;
  flex-direction: column;
  min-height: 100%;
  height: 100%;
  padding: 20px clamp(16px, 4vw, 40px) 36px;
  overflow: auto;
  box-sizing: border-box;
  color: var(--el-text-color-primary);
  background:
    radial-gradient(circle at top right, var(--el-color-primary-light-9), transparent 42%),
    var(--el-bg-color-page);
}

.login-topbar {
  display: flex;
  align-items: center;
  justify-content: flex-end;
  min-height: 40px;
}

.login-topbar-actions {
  display: inline-flex;
  align-items: center;
  gap: 10px;
  padding: 4px 10px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 999px;
}

.login-shell {
  display: flex;
  flex: 1;
  align-items: center;
  justify-content: center;
  padding: 20px 0;
}

.login-panel {
  width: min(100%, 440px);
  padding: 32px clamp(20px, 4vw, 32px) 28px;
  box-sizing: border-box;
  overflow-wrap: anywhere;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
  box-shadow: var(--el-box-shadow-light);
}

.login-brand {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 12px;
  margin-bottom: 24px;
  text-align: center;
}

.login-logo-frame {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 56px;
  height: 56px;
  background: var(--el-fill-color-lighter);
  border: 1px solid var(--el-border-color-lighter);
  border-radius: 12px;
}

.login-logo-frame img {
  display: block;
  object-fit: contain;
}

.login-brand-title {
  margin: 0;
  font-size: 20px;
  font-weight: 600;
  line-height: 1.35;
  color: var(--el-text-color-primary);
}

.login-body {
  width: 100%;
}

.login-help {
  margin: 20px 0 0;
  padding-top: 16px;
  font-size: 13px;
  line-height: 1.6;
  text-align: center;
  color: var(--el-text-color-secondary);
  border-top: 1px solid var(--el-border-color-extra-light);
}

.login-panel :deep(.el-form-item) {
  margin-bottom: 18px;
}

.login-panel :deep(.el-button) {
  max-width: 100%;
  height: auto;
  min-height: 40px;
  padding-inline: 12px;
  white-space: normal;
  border-radius: 6px;
}

.login-panel :deep(.el-input__wrapper) {
  border-radius: 6px;
}
</style>
