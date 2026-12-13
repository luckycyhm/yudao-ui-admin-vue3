import 'virtual:svg-icons-register'

import { addCollection, addIcon } from '@iconify/vue/offline'
import epIcons from '@iconify/json/json/ep.json'
import faIcons from '@iconify/json/json/fa.json'
import faSolidIcons from '@iconify/json/json/fa-solid.json'
import localIcons from './local-icons.json'

addCollection(epIcons)
addCollection(faIcons)
addCollection(faSolidIcons)
addIcon('ep:question', { ...epIcons.icons['question-filled'], width: epIcons.width, height: epIcons.height })

// 选择器之外的页面与菜单图标取自本地 @iconify/json，保留各自署名和许可。
for (const [name, icon] of Object.entries(localIcons.icons)) {
  addIcon(name, icon)
}
