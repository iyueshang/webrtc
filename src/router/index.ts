import { createRouter, createWebHistory } from 'vue-router'
import HomePage from '@/pages/HomePage.vue'
import SendPage from '@/pages/SendPage.vue'
import ReceivePage from '@/pages/ReceivePage.vue'
import TransferPage from '@/pages/TransferPage.vue'
import CompletePage from '@/pages/CompletePage.vue'

// 定义路由配置
const routes = [
  {
    path: '/',
    name: 'home',
    component: HomePage,
  },
  {
    path: '/send',
    name: 'send',
    component: SendPage
  },
  {
    path: '/receive',
    name: 'receive',
    component: ReceivePage
  },
  {
    path: '/transfer',
    name: 'transfer',
    component: TransferPage
  },
  {
    path: '/complete',
    name: 'complete',
    component: CompletePage
  }
]

// 创建路由实例
const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes,
})

export default router
