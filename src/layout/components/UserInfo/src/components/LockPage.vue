<script lang="ts" setup>
import { deleteUserCache } from '@/hooks/web/useCache'
import { useLockStore } from '@/store/modules/lock'
import { useNow } from '@/hooks/web/useNow'
import { useDesign } from '@/hooks/web/useDesign'
import { useTagsViewStore } from '@/store/modules/tagsView'
import { useUserStore } from '@/store/modules/user'
import { UserFilled } from '@element-plus/icons-vue'

const tagsViewStore = useTagsViewStore()

const { replace } = useRouter()

const userStore = useUserStore()

const password = ref('')
const loading = ref(false)
const errMsg = ref(false)
const showDate = ref(true)

const { getPrefixCls } = useDesign()
const prefixCls = getPrefixCls('lock-page')

const avatar = computed(() => userStore.user.avatar)
const userName = computed(() => userStore.user.nickname || t('common.profile'))

const lockStore = useLockStore()

const { hour, month, minute, meridiem, year, day, week } = useNow(true)

const { t } = useI18n()

// 解锁
async function unLock() {
  if (!password.value) {
    return
  }
  let pwd = password.value
  try {
    loading.value = true
    const res = await lockStore.unLock(pwd)
    errMsg.value = !res
  } finally {
    loading.value = false
  }
}

// 返回登录
async function goLogin() {
  await userStore.loginOut().catch(() => {})
  // 登出后清理
  deleteUserCache() // 清空用户缓存
  tagsViewStore.delAllViews()
  // resetRouter() // 重置静态路由表
  lockStore.resetLockInfo()
  replace('/login')
}

function handleShowForm(show = false) {
  showDate.value = show
}
</script>

<template>
  <div
    :class="prefixCls"
    class="fixed inset-0 flex h-screen w-screen items-center justify-center"
    role="dialog"
    aria-modal="true"
    :aria-label="t('lock.lockScreen')"
  >
    <button
      type="button"
      :class="`${prefixCls}__unlock`"
      class="absolute top-6 left-1/2 flex flex-col items-center justify-center gap-1 cursor-pointer"
      @click="handleShowForm(false)"
      v-show="showDate"
    >
      <Icon icon="ep:lock" :size="20" />
      <span>{{ t('lock.unlock') }}</span>
    </button>

    <div class="flex w-screen h-screen justify-center items-center px-6">
      <div :class="`${prefixCls}__hour`" class="relative mr-5 md:mr-14 w-2/5 h-2/5 md:h-3/4">
        <span>{{ hour }}</span>
        <span class="meridiem absolute left-6 top-6 text-md xl:text-xl" v-show="showDate">
          {{ meridiem }}
        </span>
      </div>
      <div :class="`${prefixCls}__minute w-2/5 h-2/5 md:h-3/4`">
        <span>{{ minute }}</span>
      </div>
    </div>
    <transition name="fade-slide">
      <div :class="`${prefixCls}-entry`" v-show="!showDate">
        <div :class="`${prefixCls}-entry-content`">
          <div class="flex flex-col items-center mb-4">
            <ElAvatar :src="avatar" :icon="UserFilled" :size="68" alt="" />
            <span class="text-15px font-600 mt-3 text-[var(--el-text-color-primary)]">
              {{ userName }}
            </span>
          </div>
          <ElInput
            type="password"
            :placeholder="t('lock.placeholder')"
            show-password
            class="enter-x"
            v-model="password"
            @keyup.enter="unLock()"
          />
          <span
            v-if="errMsg"
            role="alert"
            :class="`text-13px ${prefixCls}-entry__err-msg enter-x`"
          >
            {{ t('lock.message') }}
          </span>
          <div :class="`${prefixCls}-entry__footer enter-x`">
            <el-button
              type="primary"
              size="small"
              link
              :disabled="loading"
              @click="handleShowForm(true)"
            >
              {{ t('common.back') }}
            </el-button>
            <el-button
              type="primary"
              size="small"
              link
              :disabled="loading"
              @click="goLogin"
            >
              {{ t('lock.backToLogin') }}
            </el-button>
            <el-button
              type="primary"
              size="small"
              :loading="loading"
              :disabled="loading"
              @click="unLock()"
            >
              {{ t('lock.entrySystem') }}
            </el-button>
          </div>
        </div>
      </div>
    </transition>

    <div :class="`${prefixCls}__date`" class="absolute bottom-6 w-full text-center enter-y">
      <div class="text-4xl font-600 mb-2 enter-x" v-show="!showDate">
        {{ hour }}:{{ minute }} <span class="text-2xl">{{ meridiem }}</span>
      </div>
      <div class="text-lg xl:text-xl">{{ year }}/{{ month }}/{{ day }} {{ week }}</div>
    </div>
  </div>
</template>

<style lang="scss" scoped>
$prefix-cls: '#{$namespace}-lock-page';

// Small screen / tablet
$screen-sm: 576px;

// Medium screen / desktop
$screen-md: 768px;

// Large screen / wide desktop
$screen-lg: 992px;

// Extra large screen / full hd
$screen-xl: 1200px;

// Extra extra large screen / large desktop
$screen-2xl: 1600px;

.#{$prefix-cls} {
  z-index: 3000;
  background-color: var(--el-bg-color-page);

  &__unlock {
    padding: 8px 18px;
    font-size: 14px;
    font-weight: 500;
    color: var(--el-text-color-primary);
    background-color: var(--el-bg-color);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 999px;
    box-shadow: 0 4px 14px rgb(15 23 42 / 8%);
    transform: translate(-50%, 0);
    transition:
      color 0.16s ease,
      border-color 0.16s ease,
      box-shadow 0.16s ease;

    &:hover,
    &:focus-visible {
      color: var(--el-color-primary);
      border-color: var(--el-color-primary);
    }

    &:focus-visible {
      outline: 2px solid var(--el-color-primary);
      outline-offset: 2px;
    }
  }

  &__hour,
  &__minute {
    display: flex;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    color: var(--el-text-color-primary);
    background-color: var(--el-bg-color);
    border: 1px solid var(--el-border-color-lighter);
    border-radius: 24px;
    box-shadow: 0 12px 32px rgb(15 23 42 / 8%);
    justify-content: center;
    align-items: center;

    .meridiem {
      font-weight: 600;
      color: var(--el-text-color-secondary);
    }

    @media screen and (max-width: $screen-md) {
      span:not(.meridiem) {
        font-size: 140px;
      }
    }

    @media screen and (min-width: $screen-md) {
      span:not(.meridiem) {
        font-size: 160px;
      }
    }

    @media screen and (max-width: $screen-sm) {
      span:not(.meridiem) {
        font-size: 88px;
      }
    }

    @media screen and (min-width: $screen-lg) {
      span:not(.meridiem) {
        font-size: 210px;
      }
    }

    @media screen and (min-width: $screen-xl) {
      span:not(.meridiem) {
        font-size: 250px;
      }
    }

    @media screen and (min-width: $screen-2xl) {
      span:not(.meridiem) {
        font-size: 300px;
      }
    }
  }

  &__date {
    color: var(--el-text-color-secondary);
  }

  &-entry {
    position: absolute;
    inset: 0;
    display: flex;
    width: 100%;
    height: 100%;
    padding: 16px;
    background-color: rgb(15 23 42 / 36%);
    backdrop-filter: blur(8px);
    justify-content: center;
    align-items: center;

    &-content {
      width: min(320px, 100%);
      padding: 24px;
      background-color: var(--el-bg-color);
      border: 1px solid var(--el-border-color-lighter);
      border-radius: 14px;
      box-shadow: 0 18px 42px rgb(15 23 42 / 16%);
    }

    &__err-msg {
      display: block;
      margin-top: 8px;
      color: var(--el-color-danger);
    }

    &__footer {
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 8px;
      margin-top: 16px;
    }
  }
}

@media (prefers-reduced-motion: reduce) {
  .#{$prefix-cls}__unlock {
    transition: none;
  }
}
</style>
