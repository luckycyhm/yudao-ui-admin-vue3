<script lang="ts" setup>
import { computed, onMounted, ref, unref, watch } from 'vue'
import { useAppStore } from '@/store/modules/app'
import { useDesign } from '@/hooks/web/useDesign'
import { getLayoutRenderMode, isHeaderNavLayout } from '@/utils/layout'

defineOptions({ name: 'Logo' })

const { getPrefixCls } = useDesign()

const prefixCls = getPrefixCls('logo')

const appStore = useAppStore()

const show = ref(true)

const title = computed(() => appStore.getTitle)

const layout = computed(() => appStore.getLayout)

const collapse = computed(() => appStore.getCollapse)

const mobile = computed(() => appStore.getMobile)

const isClassicCollapsed = computed(
  () => getLayoutRenderMode(unref(layout)) === 'classic' && unref(collapse)
)

const isMobileCollapsed = computed(() => unref(mobile) && unref(isClassicCollapsed))

onMounted(() => {
  if (unref(collapse)) show.value = false
})

watch(
  () => collapse.value,
  (collapse: boolean) => {
    if (
      getLayoutRenderMode(unref(layout)) === 'topLeft' ||
      getLayoutRenderMode(unref(layout)) === 'cutMenu'
    ) {
      show.value = true
      return
    }
    if (!collapse) {
      setTimeout(() => {
        show.value = !collapse
      }, 400)
    } else {
      show.value = !collapse
    }
  }
)

watch(
  () => layout.value,
  (layout) => {
    const renderMode = getLayoutRenderMode(layout)
    if (renderMode === 'top' || renderMode === 'cutMenu') {
      show.value = true
    } else {
      if (unref(collapse)) {
        show.value = false
      } else {
        show.value = true
      }
    }
  }
)
</script>

<template>
  <div class="overflow-hidden">
    <router-link
      :class="[
        prefixCls,
        getLayoutRenderMode(layout) !== 'classic' ? `${prefixCls}__Top` : '',
        'brand-logo flex !h-[var(--logo-height)] items-center cursor-pointer relative decoration-none overflow-hidden',
        isClassicCollapsed ? 'w-full px-0 justify-center' : 'px-12px'
      ]"
      to="/"
      :aria-label="title"
      :title="title"
      :tabindex="isMobileCollapsed ? -1 : undefined"
      :aria-hidden="isMobileCollapsed ? 'true' : undefined"
    >
      <div class="brand-logo__mark-wrap">
        <img class="brand-logo__mark" src="@/assets/imgs/logo.png" alt="" />
      </div>
      <div
        v-if="show"
        :class="[
          'brand-logo__meta ml-10px min-w-0',
          {
            'text-[var(--logo-title-text-color)]': getLayoutRenderMode(layout) === 'classic',
            'text-[var(--top-header-text-color)]':
              getLayoutRenderMode(layout) === 'topLeft' ||
              isHeaderNavLayout(layout) ||
              getLayoutRenderMode(layout) === 'cutMenu'
          }
        ]"
      >
        <div class="brand-logo__title text-15px font-700 tracking-0.2px truncate">
          {{ title }}
        </div>
      </div>
    </router-link>
  </div>
</template>

<style scoped lang="scss">
.brand-logo {
  border-bottom: 1px solid rgb(255 255 255 / 7%);
  transition: opacity 0.16s ease;

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }

  &__mark-wrap {
    display: flex;
    width: 34px;
    height: 34px;
    padding: 3px;
    background: rgb(255 255 255 / 96%);
    border: 1px solid rgb(255 255 255 / 16%);
    border-radius: 9px;
    box-shadow: 0 2px 8px rgb(0 0 0 / 18%);
    flex-shrink: 0;
    align-items: center;
    justify-content: center;
  }

  &__mark {
    display: block;
    width: 100%;
    height: 100%;
    object-fit: contain;
  }

  &__meta {
    display: flex;
    flex-direction: column;
    gap: 1px;
  }

  &__title {
    line-height: 1.2;
  }

  &__sub {
    font-size: 9px;
    font-weight: 700;
    line-height: 1.1;
    letter-spacing: 0.14em;
    opacity: 0.62;
  }
}

@media (prefers-reduced-motion: reduce) {
  .brand-logo {
    transition: none;
  }
}
</style>
