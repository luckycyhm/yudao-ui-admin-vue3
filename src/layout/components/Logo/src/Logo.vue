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
      <img
        class="brand-logo__mark h-[calc(var(--logo-height)-14px)] w-[calc(var(--logo-height)-14px)] shrink-0 rounded-8px object-contain"
        src="@/assets/imgs/logo.png"
        alt=""
      />
      <div
        v-if="show"
        :class="[
          'brand-logo__title ml-10px text-15px font-600 tracking-0.2px truncate',
          {
            'text-[var(--logo-title-text-color)]': getLayoutRenderMode(layout) === 'classic',
            'text-[var(--top-header-text-color)]':
              getLayoutRenderMode(layout) === 'topLeft' ||
              isHeaderNavLayout(layout) ||
              getLayoutRenderMode(layout) === 'cutMenu'
          }
        ]"
      >
        {{ title }}
      </div>
    </router-link>
  </div>
</template>

<style scoped lang="scss">
.brand-logo {
  transition: opacity 0.16s ease;

  &:focus-visible {
    outline: 2px solid var(--el-color-primary);
    outline-offset: -2px;
  }

  &__mark {
    display: block;
  }

  &__title {
    line-height: 1.25;
  }
}

@media (prefers-reduced-motion: reduce) {
  .brand-logo {
    transition: none;
  }
}
</style>
