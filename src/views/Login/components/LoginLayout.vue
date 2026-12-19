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
          <slot />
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
  height: 100%;
  min-height: 100%;
  padding: 20px clamp(16px, 4vw, 40px) 36px;
  overflow: auto;
  color: var(--el-text-color-primary);
  background:
    radial-gradient(circle at 86% 12%, rgb(196 30 58 / 4%), transparent 38%),
    radial-gradient(circle at 14% 88%, rgb(13 122 95 / 3%), transparent 40%),
    var(--caiyi-canvas);
  box-sizing: border-box;
}

.login-topbar {
  display: flex;
  min-height: 40px;
  align-items: center;
  justify-content: flex-end;
}

.login-topbar-actions {
  display: inline-flex;
  padding: 4px 12px;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 999px;
  box-shadow: 0 2px 8px rgb(20 25 35 / 4%);
  align-items: center;
  gap: 10px;
}

.login-shell {
  display: flex;
  padding: 20px 0;
  flex: 1;
  align-items: center;
  justify-content: center;
}

.login-panel {
  position: relative;
  width: min(100%, 448px);
  padding: 36px clamp(22px, 4vw, 36px) 28px;
  overflow: hidden;
  background: var(--el-bg-color);
  border: 1px solid var(--el-border-color);
  border-radius: 18px;
  box-shadow: 0 18px 44px rgb(20 25 35 / 9%);
  box-sizing: border-box;
  overflow-wrap: anywhere;
}

.login-brand {
  display: flex;
  margin-bottom: 24px;
  text-align: center;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.login-logo-frame {
  display: inline-flex;
  width: 60px;
  height: 60px;
  margin-bottom: 4px;
  background: var(--caiyi-surface-muted);
  border: 1px solid var(--el-border-color);
  border-radius: 15px;
  box-shadow: 0 4px 12px rgb(20 25 35 / 6%);
  align-items: center;
  justify-content: center;
}

.login-logo-frame img {
  display: block;
  object-fit: contain;
}

.login-brand-eyebrow {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
  color: var(--el-color-primary);
}

.login-brand-title {
  margin: 0;
  font-size: 21px;
  font-weight: 700;
  line-height: 1.3;
  letter-spacing: -0.01em;
  color: var(--el-text-color-primary);
}

.login-body {
  width: 100%;
}

.login-help {
  padding-top: 16px;
  margin: 22px 0 0;
  font-size: 12px;
  line-height: 1.6;
  color: var(--el-text-color-secondary);
  text-align: center;
  border-top: 1px solid var(--el-border-color-lighter);
}

.login-panel :deep(.el-form-item) {
  margin-bottom: 18px;
}

.login-panel :deep(.el-form-item__error) {
  position: static;
  flex-basis: 100%;
  line-height: 1.4;
  overflow-wrap: anywhere;
}

.login-panel :deep(.el-button) {
  height: auto;
  max-width: 100%;
  min-height: 42px;
  white-space: normal;
  border-radius: 9px;
  padding-inline: 14px;
}

.login-panel :deep(.el-input__wrapper) {
  border-radius: 9px;
}

.login-panel :deep(.el-input-group--append .el-input__wrapper) {
  border-start-end-radius: 0;
  border-end-end-radius: 0;
}

.login-panel :deep(.el-input-group__append) {
  padding-inline: 0;
}

.login-panel :deep(.el-input-group__append .el-button) {
  max-width: none;
  margin: 0;
  white-space: nowrap;
}

.login-panel :deep(.sms-countdown) {
  padding-inline: 14px;
}
</style>
