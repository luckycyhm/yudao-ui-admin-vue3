<script lang="tsx">
import { defineComponent, computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { ElInput, ElPopover } from 'element-plus'
import { useFullscreen } from '@vueuse/core'
import router from '@/router'
import { Message } from '@/layout/components/Message'
import { Collapse } from '@/layout/components/Collapse'
import { UserInfo } from '@/layout/components/UserInfo'
import { Screenfull } from '@/layout/components/Screenfull'
import { Breadcrumb } from '@/layout/components/Breadcrumb'
import { SizeDropdown } from '@/layout/components/SizeDropdown'
import { LocaleDropdown } from '@/layout/components/LocaleDropdown'
import RouterSearch from '@/components/RouterSearch/index.vue'
import TenantVisit from '@/layout/components/TenantVisit/index.vue'
import FmsAccountSetSwitch from '@/views/fms/components/account-set/FmsAccountSetSwitch.vue'
import { useSetting } from '@/layout/components/Setting'
import { useAppStore } from '@/store/modules/app'
import { useLocaleStore } from '@/store/modules/locale'
import { useLocale } from '@/hooks/web/useLocale'
import { useDesign } from '@/hooks/web/useDesign'
import { Icon } from '@/components/Icon'
import { checkPermi } from '@/utils/permission'
import { isHorizontalMenuLayout, isMixedNavLayout, isTwoColumnLayout } from '@/utils/layout'
import type { ElementPlusSize } from '@/types/elementPlus'

const { getPrefixCls, variables } = useDesign()

const prefixCls = getPrefixCls('tool-header')
const layoutPrefixCls = getPrefixCls('layout')

const appStore = useAppStore()

// 面包屑
const breadcrumb = computed(() => appStore.getBreadcrumb)

// 折叠图标
const hamburger = computed(() => appStore.getHamburger)

// 全屏图标
const screenfull = computed(() => appStore.getScreenfull)

// 搜索图片
const search = computed(() => appStore.search)

// 尺寸图标
const size = computed(() => appStore.getSize)

// 布局
const layout = computed(() => appStore.getLayout)

// 多语言图标
const locale = computed(() => appStore.getLocale)

// 消息图标
const message = computed(() => appStore.getMessage)

// IM即时通讯图标
const im = computed(() => appStore.getIm)

// 是否移动端
const mobile = computed(() => appStore.getMobile)

// 菜单折叠状态
const collapse = computed(() => appStore.getCollapse)

// 租户切换权限
const hasTenantVisitPermission = computed(
  () => import.meta.env.VITE_APP_TENANT_ENABLE === 'true' && checkPermi(['system:tenant:visit'])
)

// 顶部聊天入口：用路由 name resolve 出完整 URL，在新标签页打开 IM 主页
// 场景考虑：IM 是全屏沉浸式壳，如果在当前页 push 会把原来在用的后台管理界面挤掉；开新 Tab 更符合用户预期
const goToChat = () => {
  // 用路由 name resolve 出完整 URL，在新标签页打开 IM 主页
  const { href } = router.resolve({ name: 'ImHome' })
  window.open(href, '_blank')
}

export default defineComponent({
  name: 'ToolHeader',
  setup() {
    const { t } = useI18n()
    const { openSetting } = useSetting()
    const localeStore = useLocaleStore()
    const { changeLocale } = useLocale()
    const { toggle: toggleFullscreen, isFullscreen } = useFullscreen()
    const headerRef = ref<HTMLElement>()
    const mobileToolsPanelRef = ref<HTMLElement>()
    const mobileToolsVisible = ref(false)
    const mobileSearchKeyword = ref('')
    const shouldRestoreCollapseFocus = ref(false)
    const shouldRestoreToolsFocus = ref(false)

    const findVisibleFocusable = (root: HTMLElement | null, selectors: string[]) => {
      if (!root) return null
      for (const selector of selectors) {
        const candidates = root.querySelectorAll<HTMLElement>(selector)
        for (const el of candidates) {
          if (el.offsetParent !== null && !el.hasAttribute('disabled')) {
            return el
          }
        }
      }
      return null
    }

    const focusCollapseTrigger = () => {
      headerRef.value?.querySelector<HTMLElement>('.v-collapse')?.focus({ preventScroll: true })
    }

    const focusMobileToolsTrigger = () => {
      headerRef.value
        ?.querySelector<HTMLElement>(`.${prefixCls}__more-btn`)
        ?.focus({ preventScroll: true })
    }

    let drawerObserver: MutationObserver | null = null

    const stopDrawerObserver = () => {
      drawerObserver?.disconnect()
      drawerObserver = null
    }

    const tryFocusMobileDrawer = () => {
      if (!mobile.value || collapse.value) {
        stopDrawerObserver()
        return true
      }
      const drawer = document.getElementById(`${layoutPrefixCls}-mobile-drawer`)
      if (!drawer) return false
      const expandedMenu = drawer.querySelector<HTMLElement>('.el-menu:not(.el-menu--collapse)')
      if (!expandedMenu) return false
      const active = document.activeElement
      if (active && expandedMenu.contains(active)) {
        stopDrawerObserver()
        return true
      }
      const menuTarget = findVisibleFocusable(expandedMenu, [
        '.el-menu-item.is-active[tabindex="0"]',
        '.el-menu-item[tabindex="0"]',
        '.el-sub-menu__title[tabindex="0"]'
      ])
      if (!menuTarget && expandedMenu.querySelector('.el-menu-item, .el-sub-menu__title')) {
        return false
      }
      const target =
        menuTarget ||
        findVisibleFocusable(drawer, [
          'a[href]:not([tabindex="-1"])',
          'button:not([disabled])'
        ]) ||
        drawer
      target.focus({ preventScroll: true })
      stopDrawerObserver()
      return true
    }

    const focusMobileDrawer = () => {
      stopDrawerObserver()
      nextTick(() => {
        requestAnimationFrame(() => {
          if (tryFocusMobileDrawer()) return
          const drawer = document.getElementById(`${layoutPrefixCls}-mobile-drawer`)
          if (!drawer || !mobile.value || collapse.value) return
          drawerObserver = new MutationObserver(() => {
            if (!mobile.value || collapse.value) {
              stopDrawerObserver()
              return
            }
            requestAnimationFrame(() => {
              tryFocusMobileDrawer()
            })
          })
          drawerObserver.observe(drawer, {
            childList: true,
            subtree: true,
            attributes: true,
            attributeFilter: ['tabindex', 'class']
          })
        })
      })
    }

    const focusMobileToolsPanel = () => {
      nextTick(() => {
        requestAnimationFrame(() => {
          if (!mobileToolsVisible.value) return
          const panel = mobileToolsPanelRef.value
          if (!panel || panel.contains(document.activeElement)) return
          const target =
            findVisibleFocusable(panel, [
              'input:not([disabled])',
              'button:not([disabled])',
              '[tabindex]:not([tabindex="-1"])'
            ]) || panel
          target.focus({ preventScroll: true })
        })
      })
    }

    const handleMobileToolsKeydown = (event: KeyboardEvent) => {
      if (event.key !== 'Tab') return
      const panel = mobileToolsPanelRef.value
      if (!panel) return
      const focusables = Array.from(
        panel.querySelectorAll<HTMLElement>(
          'input:not([disabled]), button:not([disabled]), [tabindex]:not([tabindex="-1"])'
        )
      ).filter((el) => el.offsetParent !== null)
      if (!focusables.length) return
      const first = focusables[0]
      const last = focusables[focusables.length - 1]
      const active = document.activeElement as HTMLElement | null
      if (event.shiftKey) {
        if (!active || active === first || active === panel) {
          event.preventDefault()
          event.stopPropagation()
          last.focus({ preventScroll: true })
        }
      } else if (active === last) {
        event.preventDefault()
        event.stopPropagation()
        first.focus({ preventScroll: true })
      }
    }

    const closeMobileTools = (restoreFocus = false) => {
      if (restoreFocus) {
        shouldRestoreToolsFocus.value = true
      }
      mobileToolsVisible.value = false
      if (restoreFocus) {
        nextTick(() => {
          focusMobileToolsTrigger()
        })
      }
    }

    const handleMobileToolsAfterLeave = () => {
      if (shouldRestoreToolsFocus.value) {
        shouldRestoreToolsFocus.value = false
        focusMobileToolsTrigger()
      }
    }

    const handleWindowKeydown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      if (mobileToolsVisible.value) {
        event.preventDefault()
        event.stopPropagation()
        closeMobileTools(true)
        return
      }
      if (mobile.value && !collapse.value) {
        event.preventDefault()
        event.stopPropagation()
        shouldRestoreCollapseFocus.value = true
        appStore.setCollapse(true)
      }
    }

    onMounted(() => {
      window.addEventListener('keydown', handleWindowKeydown, true)
    })

    onBeforeUnmount(() => {
      stopDrawerObserver()
      window.removeEventListener('keydown', handleWindowKeydown, true)
    })

    const showSidebarControl = computed(
      () => !isHorizontalMenuLayout(layout.value) || isMixedNavLayout(layout.value)
    )
    const showBreadcrumb = computed(() => !isHorizontalMenuLayout(layout.value))
    const sizeMap = computed(() => appStore.sizeMap)
    const currentSize = computed(() => appStore.currentSize)
    const langMap = computed(() => localeStore.getLocaleMap)
    const currentLang = computed(() => localeStore.getCurrentLocale)

    const mobileSearchResults = computed(() => {
      const keyword = mobileSearchKeyword.value.trim().toLowerCase()
      if (!keyword) {
        return []
      }
      return router
        .getRoutes()
        .filter((item) => {
          const title = typeof item.meta?.title === 'string' ? item.meta.title : ''
          return title.toLowerCase().includes(keyword) || item.path.toLowerCase().includes(keyword)
        })
        .slice(0, 10)
        .map((item) => ({
          title: typeof item.meta?.title === 'string' && item.meta.title ? item.meta.title : item.path,
          path: item.path
        }))
    })

    watch(mobile, (isMobile) => {
      if (!isMobile) {
        stopDrawerObserver()
        mobileToolsVisible.value = false
        mobileSearchKeyword.value = ''
        shouldRestoreCollapseFocus.value = false
        shouldRestoreToolsFocus.value = false
      }
    })

    watch(mobileToolsVisible, (visible) => {
      if (visible) {
        focusMobileToolsPanel()
      } else {
        mobileSearchKeyword.value = ''
      }
    })

    watch(collapse, (isCollapsed, prevCollapsed) => {
      if (!mobile.value || isCollapsed === prevCollapsed) return
      if (!isCollapsed) {
        if (mobileToolsVisible.value) {
          mobileToolsVisible.value = false
        }
        focusMobileDrawer()
      } else {
        stopDrawerObserver()
        if (shouldRestoreCollapseFocus.value) {
          shouldRestoreCollapseFocus.value = false
          nextTick(() => {
            focusCollapseTrigger()
          })
        }
      }
    })

    const handleCollapseKeydown = (event: KeyboardEvent) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault()
        appStore.setCollapse(!collapse.value)
      }
    }

    const handleMobileRouteSelect = (path: string) => {
      shouldRestoreToolsFocus.value = false
      mobileToolsVisible.value = false
      mobileSearchKeyword.value = ''
      router.push({ path })
    }

    const openMobileSetting = () => {
      shouldRestoreToolsFocus.value = false
      mobileToolsVisible.value = false
      openSetting()
    }

    const toggleMobileFullscreen = () => {
      closeMobileTools(true)
      toggleFullscreen()
    }

    const openMobileChat = () => {
      shouldRestoreToolsFocus.value = false
      mobileToolsVisible.value = false
      goToChat()
    }

    const handleMobileSizeChange = (val: ElementPlusSize) => {
      appStore.setCurrentSize(val)
    }

    const handleMobileLangChange = async (lang: LocaleType) => {
      if (lang === currentLang.value.lang) return
      shouldRestoreToolsFocus.value = false
      mobileToolsVisible.value = false
      localeStore.setCurrentLocale({ lang })
      await changeLocale(lang)
      window.location.reload()
    }

    const renderMobileMoreTools = () => (
      <ElPopover
        v-model:visible={mobileToolsVisible.value}
        width="min(300px, calc(100vw - 16px))"
        placement="bottom-end"
        trigger="click"
        role="dialog"
        loop={true}
        popperClass={`${prefixCls}-mobile-popper`}
        onAfterEnter={focusMobileToolsPanel}
        onAfterLeave={handleMobileToolsAfterLeave}
      >
        {{
          reference: () => (
            <button
              type="button"
              class={`${prefixCls}__more-btn`}
              aria-label="更多工具"
              title="更多工具"
            >
              <Icon color="var(--top-header-text-color)" size={18} icon="ep:more-filled" />
            </button>
          ),
          default: () => (
            <div
              ref={mobileToolsPanelRef}
              class={`${prefixCls}__more-panel`}
              aria-label="更多工具"
              tabindex={-1}
              onKeydown={handleMobileToolsKeydown}
            >
              {search.value ? (
                <div class={`${prefixCls}__more-section`}>
                  <span class={`${prefixCls}__more-label`}>菜单搜索</span>
                  <ElInput
                    v-model={mobileSearchKeyword.value}
                    size="small"
                    clearable
                    placeholder="请输入菜单名称或路径"
                    aria-label="搜索菜单"
                  />
                  {mobileSearchKeyword.value.trim() ? (
                    mobileSearchResults.value.length ? (
                      <div class={`${prefixCls}__search-list`} role="list">
                        {mobileSearchResults.value.map((item) => (
                          <button
                            key={item.path}
                            type="button"
                            class={`${prefixCls}__search-item`}
                            onClick={() => handleMobileRouteSelect(item.path)}
                          >
                            <span class={`${prefixCls}__search-title`}>{item.title}</span>
                            <span class={`${prefixCls}__search-path`}>{item.path}</span>
                          </button>
                        ))}
                      </div>
                    ) : (
                      <p class={`${prefixCls}__search-empty`}>未找到匹配菜单</p>
                    )
                  ) : undefined}
                </div>
              ) : undefined}

              <div class={`${prefixCls}__more-section`}>
                <span class={`${prefixCls}__more-label`}>快捷入口</span>
                <div class={`${prefixCls}__action-grid`}>
                  <button
                    type="button"
                    class={`v-setting ${prefixCls}__action-item`}
                    onClick={openMobileSetting}
                  >
                    <Icon size={16} icon="ep:setting" />
                    <span>{t('setting.projectSetting')}</span>
                  </button>
                  {screenfull.value ? (
                    <button
                      type="button"
                      class={`${prefixCls}__action-item`}
                      onClick={toggleMobileFullscreen}
                    >
                      <Icon
                        size={16}
                        icon={isFullscreen.value ? 'zmdi:fullscreen-exit' : 'zmdi:fullscreen'}
                      />
                      <span>{isFullscreen.value ? '退出全屏' : '全屏'}</span>
                    </button>
                  ) : undefined}
                  {im.value ? (
                    <button
                      type="button"
                      class={`${prefixCls}__action-item`}
                      onClick={openMobileChat}
                    >
                      <Icon size={16} icon="ep:chat-dot-round" />
                      <span>即时通讯</span>
                    </button>
                  ) : undefined}
                </div>
              </div>

              {size.value ? (
                <div class={`${prefixCls}__more-section`}>
                  <span class={`${prefixCls}__more-label`}>组件尺寸</span>
                  <div class={`${prefixCls}__segment-row`} role="group" aria-label="组件尺寸">
                    {sizeMap.value.map((item) => (
                      <button
                        key={item}
                        type="button"
                        class={[
                          `${prefixCls}__segment-btn`,
                          { 'is-active': currentSize.value === item }
                        ]}
                        aria-pressed={currentSize.value === item}
                        onClick={() => handleMobileSizeChange(item)}
                      >
                        {t(`size.${item}`)}
                      </button>
                    ))}
                  </div>
                </div>
              ) : undefined}

              {locale.value ? (
                <div class={`${prefixCls}__more-section`}>
                  <span class={`${prefixCls}__more-label`}>{t('setting.interfaceLanguage')}</span>
                  <div
                    class={`${prefixCls}__segment-row`}
                    role="group"
                    aria-label={t('setting.interfaceLanguage')}
                  >
                    {langMap.value.map((item) => (
                      <button
                        key={item.lang}
                        type="button"
                        class={[
                          `${prefixCls}__segment-btn`,
                          { 'is-active': item.lang === currentLang.value.lang }
                        ]}
                        aria-pressed={item.lang === currentLang.value.lang}
                        onClick={() => handleMobileLangChange(item.lang)}
                      >
                        {item.name}
                      </button>
                    ))}
                  </div>
                </div>
              ) : undefined}
            </div>
          )
        }}
      </ElPopover>
    )

    return () => (
      <div
        ref={headerRef}
        id={`${variables.namespace}-tool-header`}
        class={[
          prefixCls,
          { [`${prefixCls}--mobile`]: mobile.value },
          'h-[var(--top-tool-height)] relative px-[var(--top-tool-p-x)] flex items-center justify-between',
          'dark:bg-[var(--el-bg-color)]'
        ]}
      >
        {showSidebarControl.value || showBreadcrumb.value ? (
          <div class="h-full flex items-center shrink-0">
            {showSidebarControl.value && hamburger.value && !isTwoColumnLayout(layout.value) ? (
              <Collapse
                class="custom-hover tool-header__collapse"
                color="var(--top-header-text-color)"
                tabindex={0}
                role="button"
                aria-label={collapse.value ? '展开导航菜单' : '收起导航菜单'}
                aria-expanded={String(!collapse.value)}
                aria-controls={mobile.value ? `${layoutPrefixCls}-mobile-drawer` : undefined}
                onKeydown={handleCollapseKeydown}
              ></Collapse>
            ) : undefined}
            {showBreadcrumb.value && breadcrumb.value ? (
              <Breadcrumb class="lt-md:hidden"></Breadcrumb>
            ) : undefined}
          </div>
        ) : undefined}
        <div
          class={[
            'h-full flex items-center',
            { 'min-w-0 flex-1 justify-end gap-4px': mobile.value }
          ]}
        >
          <FmsAccountSetSwitch />
          {hasTenantVisitPermission.value ? <TenantVisit /> : undefined}
          {mobile.value ? (
            <>
              {message.value ? (
                <Message
                  class="tool-header__compact-item"
                  color="var(--top-header-text-color)"
                ></Message>
              ) : undefined}
              {renderMobileMoreTools()}
              <UserInfo></UserInfo>
            </>
          ) : (
            <>
              <button
                type="button"
                class="v-setting custom-hover tool-header__icon-btn"
                aria-label={t('setting.projectSetting')}
                title={t('setting.projectSetting')}
                onClick={openSetting}
              >
                <Icon color="var(--top-header-text-color)" size={18} icon="ep:setting" />
              </button>
              {screenfull.value ? (
                <Screenfull
                  class="custom-hover"
                  color="var(--top-header-text-color)"
                ></Screenfull>
              ) : undefined}
              {search.value ? (
                <RouterSearch isModal={false} color="var(--top-header-text-color)" />
              ) : undefined}
              {size.value ? (
                <SizeDropdown
                  class="custom-hover"
                  color="var(--top-header-text-color)"
                ></SizeDropdown>
              ) : undefined}
              {locale.value ? (
                <LocaleDropdown
                  class="custom-hover"
                  color="var(--top-header-text-color)"
                ></LocaleDropdown>
              ) : undefined}
              {message.value ? (
                <Message class="custom-hover" color="var(--top-header-text-color)"></Message>
              ) : undefined}
              {/* IM 聊天入口 */}
              {im.value ? (
                <button
                  type="button"
                  class="custom-hover tool-header__icon-btn"
                  aria-label="即时通讯"
                  title="即时通讯"
                  onClick={goToChat}
                >
                  <Icon color="var(--top-header-text-color)" size={18} icon="ep:chat-dot-round" />
                </button>
              ) : undefined}
              <UserInfo></UserInfo>
            </>
          )}
        </div>
      </div>
    )
  }
})
</script>

<style lang="scss" scoped>
$prefix-cls: #{$namespace}-tool-header;

.#{$prefix-cls} {
  width: 100%;
  min-width: 0;
  transition: left var(--transition-time-02);

  :deep(.tool-header__icon-btn) {
    color: inherit;
    background: transparent;
    border: 0;

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: -2px;
    }
  }

  :deep(.tool-header__collapse:focus-visible) {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }

  &--mobile {
    gap: 4px;
    padding: 0 6px;

    :deep(.tool-header__collapse) {
      padding: 0 8px;
    }

    :deep(.tool-header__compact-item) {
      display: flex;
      height: 100%;
      flex: none;
      align-items: center;
    }

    :deep(.#{$prefix-cls}__more-btn) {
      display: inline-flex;
      min-width: 32px;
      height: 32px;
      padding: 0 6px;
      color: inherit;
      cursor: pointer;
      background: transparent;
      border: 0;
      border-radius: 6px;
      flex: none;
      align-items: center;
      justify-content: center;
      transition: background-color 0.16s ease;

      &:hover,
      &:focus-visible {
        background-color: var(--top-header-hover-color);
      }

      &:focus-visible {
        outline: 2px solid var(--el-color-primary);
        outline-offset: 1px;
      }
    }

    :deep(.#{$namespace}-user-info) {
      padding: 0 2px;
      flex: none;

      .user-info__trigger {
        padding: 0 4px;
      }
    }

    :deep(.mr-8px.w-285px) {
      width: auto !important;
      min-width: 0;
      max-width: 112px;
      margin-right: 0 !important;
      flex: 1 1 0;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .#{$prefix-cls},
  .#{$prefix-cls}--mobile :deep(.#{$prefix-cls}__more-btn) {
    transition: none;
  }
}
</style>

<style lang="scss">
$prefix-cls: #{$namespace}-tool-header;

.#{$prefix-cls}-mobile-popper {
  .#{$prefix-cls}__more-panel {
    display: flex;
    flex-direction: column;
    gap: 12px;
  }

  .#{$prefix-cls}__more-section {
    display: flex;
    flex-direction: column;
    gap: 6px;
  }

  .#{$prefix-cls}__more-label {
    font-size: 12px;
    font-weight: 600;
    color: var(--el-text-color-secondary);
  }

  .#{$prefix-cls}__search-list {
    display: flex;
    max-height: 180px;
    overflow-y: auto;
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    flex-direction: column;
  }

  .#{$prefix-cls}__search-item {
    display: flex;
    width: 100%;
    padding: 7px 10px;
    text-align: left;
    cursor: pointer;
    background: transparent;
    border: 0;
    border-bottom: 1px solid var(--el-border-color-lighter);
    flex-direction: column;
    gap: 2px;

    &:last-child {
      border-bottom: 0;
    }

    &:hover,
    &:focus-visible {
      background-color: var(--top-header-hover-color);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: -2px;
    }
  }

  .#{$prefix-cls}__search-title {
    font-size: 13px;
    color: var(--el-text-color-primary);
  }

  .#{$prefix-cls}__search-path {
    font-size: 11px;
    color: var(--el-text-color-secondary);
    word-break: break-all;
  }

  .#{$prefix-cls}__search-empty {
    margin: 2px 0 0;
    font-size: 12px;
    color: var(--el-text-color-secondary);
  }

  .#{$prefix-cls}__action-grid {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .#{$prefix-cls}__action-item {
    display: inline-flex;
    min-height: 32px;
    padding: 0 10px;
    font-size: 13px;
    color: var(--el-text-color-primary);
    cursor: pointer;
    background: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    align-items: center;
    gap: 6px;

    &:hover,
    &:focus-visible {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary-light-5);
      background: var(--el-color-primary-light-9);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 1px;
    }
  }

  .#{$prefix-cls}__segment-row {
    display: flex;
    flex-wrap: wrap;
    gap: 6px;
  }

  .#{$prefix-cls}__segment-btn {
    min-height: 30px;
    padding: 0 10px;
    font-size: 12px;
    color: var(--el-text-color-regular);
    cursor: pointer;
    background: var(--el-fill-color-light);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 6px;
    flex: 1 1 auto;

    &:hover,
    &:focus-visible {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary-light-5);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 1px;
    }

    &.is-active {
      font-weight: 600;
      color: var(--el-color-primary);
      background: var(--el-color-primary-light-9);
      border-color: var(--el-color-primary);
    }
  }
}
</style>
