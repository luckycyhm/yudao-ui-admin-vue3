import { computed, shallowRef } from 'vue'
import { beijingTime } from './beijingTime'

/** 每次读取使用独立的筛选与分页快照，只有最后一次请求可以更换列表。 */
export function usePageResults<Row, Query extends { pageNo: number; pageSize: number }>(
  currentQuery: () => Query,
  read: (query: Query) => Promise<{ list: Row[]; total: number }>,
  describe?: (query: Query) => string
) {
  const rows = shallowRef<Row[]>([])
  const total = shallowRef(0)
  const loading = shallowRef(false)
  const readError = shallowRef('')
  const loaded = shallowRef<{ query: Query; time: string }>()
  let request = 0

  const previousResults = computed(() => {
    if (!loaded.value || loading.value || !describe) return ''
    const { query, time } = loaded.value
    if (JSON.stringify(query) === JSON.stringify(currentQuery())) return ''
    return `筛选条件已修改。下方仍为${time}（北京时间）读取的结果，${describe(query)}，第 ${query.pageNo} 页。`
  })
  const load = async () => {
    const token = ++request
    const query = currentQuery()
    loading.value = true
    rows.value = []
    readError.value = ''
    try {
      const data = await read(query)
      if (token !== request) return
      rows.value = data.list
      total.value = data.total
      loaded.value = { query, time: beijingTime(Date.now()) }
      return true
    } catch {
      if (token !== request) return
      rows.value = []
      total.value = 0
      loaded.value = undefined
      readError.value = `第 ${query.pageNo} 页读取失败，请按当前条件重新读取。`
      return false
    } finally {
      if (token === request) loading.value = false
    }
  }
  return { rows, total, loading, load, readError, previousResults }
}
