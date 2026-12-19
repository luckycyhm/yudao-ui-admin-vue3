import router from './router'
import type { RouteRecordRaw } from 'vue-router'
import { isRelogin } from '@/config/axios/service'
import { getAccessToken } from '@/utils/auth'
import { useTitle } from '@/hooks/web/useTitle'
import { useNProgress } from '@/hooks/web/useNProgress'
import { usePageLoading } from '@/hooks/web/usePageLoading'
import { useDictStoreWithOut } from '@/store/modules/dict'
import { useUserStoreWithOut } from '@/store/modules/user'
import { usePermissionStoreWithOut } from '@/store/modules/permission'
import { parseRouteLocation } from '@/utils/routeParams'

const { start, done } = useNProgress()

const { loadStart, loadDone } = usePageLoading()

// 路由不重定向白名单
const whiteList = [
  '/login',
  '/social-login',
  '/auth-redirect',
  '/bind',
  '/register',
  '/oauthLogin/gitee',
  '/pms/kb/document/share'
]

// 路由加载前
router.beforeEach(async (to, from) => {
  start()
  loadStart()
  if (!getAccessToken()) {
    if (whiteList.some((path) => to.path === path || to.path.startsWith(`${path}/`))) return
    return `/login?redirect=${encodeURIComponent(to.fullPath)}`
  }
  if (to.path === '/login') return { path: '/' }

  const dictStore = useDictStoreWithOut()
  const userStore = useUserStoreWithOut()
  if (!dictStore.getIsSetDict) {
    dictStore.setDictMap().then()
  }
  if (userStore.getIsSetUser) return

  isRelogin.show = true
  try {
    await userStore.setUserInfoAction()
  } finally {
    isRelogin.show = false
  }

  const permissionStore = usePermissionStoreWithOut()
  await permissionStore.generateRoutes()
  permissionStore.getAddRouters.forEach((route) => {
    router.addRoute(route as unknown as RouteRecordRaw)
  })

  // 重新匹配动态路由，保留登录前访问的查询参数及锚点。
  const redirect = typeof from.query.redirect === 'string' ? from.query.redirect : to.fullPath
  return to.fullPath === redirect
    ? { path: to.path, query: to.query, hash: to.hash, replace: true }
    : { ...parseRouteLocation(redirect), replace: true }
})

router.afterEach((to) => {
  useTitle(to?.meta?.title as string)
  done() // 结束Progress
  loadDone()
})
