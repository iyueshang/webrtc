<template>
  <div class="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 flex items-center justify-center p-4">
    <div class="max-w-md w-full space-y-8">
      <!-- 标题 -->
      <div class="text-center">
        <h1 class="text-3xl font-bold text-gray-900 mb-2">WebRTC 文件传输</h1>
        <p class="text-gray-600">安全、快速的点对点文件传输</p>
      </div>

      <!-- 主要功能卡片 -->
      <div class="bg-white rounded-lg shadow-lg p-6 space-y-6">
        <!-- 角色选择 -->
        <div class="space-y-4">
          <h2 class="text-lg font-semibold text-gray-800 text-center">选择操作</h2>
          
          <div class="grid grid-cols-1 gap-4">
            <button 
              @click="handleSendFiles"
              :disabled="isConnecting"
              class="w-full bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white font-medium py-3 px-4 rounded-lg transition-colors duration-200 flex items-center justify-center space-x-2"
            >
              <Upload class="w-5 h-5" />
              <span>{{ isConnecting && isInitiator ? '创建房间中...' : '发送文件' }}</span>
            </button>
            
            <button 
              @click="showReceiveInput = true"
              :disabled="isConnecting"
              class="w-full bg-green-600 hover:bg-green-700 disabled:bg-green-400 text-white font-medium py-3 px-4 rounded-lg transition-colors duration-200 flex items-center justify-center space-x-2"
            >
              <Download class="w-5 h-5" />
              <span>接收文件</span>
            </button>
          </div>
        </div>

        <!-- 分隔线 -->
        <div class="relative" v-if="!showReceiveInput">
          <div class="absolute inset-0 flex items-center">
            <div class="w-full border-t border-gray-300"></div>
          </div>
          <div class="relative flex justify-center text-sm">
            <span class="px-2 bg-white text-gray-500">或</span>
          </div>
        </div>

        <!-- 取件码输入 -->
        <div class="space-y-4" v-if="showReceiveInput">
          <div class="flex items-center justify-between">
            <h3 class="text-md font-medium text-gray-700">输入取件码</h3>
            <button 
              @click="showReceiveInput = false; clearReceiveCode()"
              class="text-gray-400 hover:text-gray-600"
            >
              <X class="w-5 h-5" />
            </button>
          </div>
          
          <div class="flex justify-center space-x-2">
            <input 
              v-for="(digit, index) in receiveCode" 
              :key="index"
              :ref="(el) => { if (el) codeInputs[index] = el as HTMLInputElement }"
              v-model="receiveCode[index]"
              @input="handleCodeInput(index, $event)"
              @keydown="handleCodeKeydown(index, $event)"
              @paste="handleCodePaste($event)"
              type="text" 
              maxlength="1" 
              class="w-10 h-12 text-center text-lg font-bold border-2 border-gray-300 rounded-lg focus:border-blue-500 focus:outline-none"
              :class="{ 'border-red-500': error && receiveCode[index] === '' }"
            />
          </div>
          
          <button 
            @click="handleReceiveFiles"
            :disabled="!isReceiveCodeComplete || isConnecting"
            class="w-full bg-gray-600 hover:bg-gray-700 disabled:bg-gray-400 text-white font-medium py-2 px-4 rounded-lg transition-colors duration-200"
          >
            {{ isConnecting && !isInitiator ? '连接中...' : '连接' }}
          </button>
        </div>

        <!-- 错误提示 -->
        <div v-if="error" class="bg-red-50 border border-red-200 rounded-lg p-3">
          <div class="flex items-center">
            <AlertCircle class="w-5 h-5 text-red-500 mr-2" />
            <span class="text-red-700 text-sm">{{ error }}</span>
          </div>
        </div>
      </div>

      <!-- 功能介绍 -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-center">
        <div class="bg-white rounded-lg p-4 shadow">
          <Shield class="w-8 h-8 text-blue-600 mx-auto mb-2" />
          <h3 class="font-medium text-gray-800">安全传输</h3>
          <p class="text-sm text-gray-600">端到端加密</p>
        </div>
        
        <div class="bg-white rounded-lg p-4 shadow">
          <Zap class="w-8 h-8 text-green-600 mx-auto mb-2" />
          <h3 class="font-medium text-gray-800">高速传输</h3>
          <p class="text-sm text-gray-600">P2P直连</p>
        </div>
        
        <div class="bg-white rounded-lg p-4 shadow">
          <Users class="w-8 h-8 text-purple-600 mx-auto mb-2" />
          <h3 class="font-medium text-gray-800">简单易用</h3>
          <p class="text-sm text-gray-600">无需注册</p>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, nextTick } from 'vue'
import { useRouter } from 'vue-router'
import { Upload, Download, Shield, Zap, Users, X, AlertCircle } from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'

const router = useRouter()
const appStore = useAppStore()

// 响应式数据
const showReceiveInput = ref(false)
const receiveCode = ref(['', '', '', '', '', ''])
const codeInputs = ref<(HTMLInputElement | null)[]>([])

// 计算属性
const isReceiveCodeComplete = computed(() => 
  receiveCode.value.every(digit => digit !== '')
)
const isConnecting = computed(() => appStore.connectionStatus === 'connecting')
const isInitiator = computed(() => appStore.isInitiator)
const error = computed(() => appStore.error)

/**
 * 处理发送文件按钮点击
 */
const handleSendFiles = async () => {
  try {
    appStore.clearError()
    await appStore.createSendRoom()
    router.push('/send')
  } catch (error) {
    console.error('创建房间失败:', error)
  }
}

/**
 * 处理接收文件按钮点击
 */
const handleReceiveFiles = async () => {
  if (!isReceiveCodeComplete.value) return
  
  const code = receiveCode.value.join('')
  try {
    appStore.clearError()
    await appStore.joinReceiveRoom(code)
    router.push('/receive')
  } catch (error) {
    console.error('加入房间失败:', error)
  }
}

/**
 * 处理取件码输入
 * @param index 输入框索引
 * @param event 输入事件
 */
const handleCodeInput = (index: number, event: Event) => {
  const target = event.target as HTMLInputElement
  const value = target.value.replace(/[^0-9]/g, '') // 只允许数字
  
  receiveCode.value[index] = value
  
  // 自动跳转到下一个输入框
  if (value && index < 5) {
    nextTick(() => {
      codeInputs.value[index + 1]?.focus()
    })
  }
}

/**
 * 处理取件码键盘事件
 * @param index 输入框索引
 * @param event 键盘事件
 */
const handleCodeKeydown = (index: number, event: KeyboardEvent) => {
  // 退格键处理
  if (event.key === 'Backspace' && !receiveCode.value[index] && index > 0) {
    nextTick(() => {
      codeInputs.value[index - 1]?.focus()
    })
  }
  
  // 回车键提交
  if (event.key === 'Enter' && isReceiveCodeComplete.value) {
    handleReceiveFiles()
  }
}

/**
 * 处理粘贴事件
 * @param event 粘贴事件
 */
const handleCodePaste = (event: ClipboardEvent) => {
  event.preventDefault()
  const pastedText = event.clipboardData?.getData('text') || ''
  const digits = pastedText.replace(/[^0-9]/g, '').slice(0, 6)
  
  for (let i = 0; i < 6; i++) {
    receiveCode.value[i] = digits[i] || ''
  }
  
  // 聚焦到最后一个有值的输入框
  const lastIndex = Math.min(digits.length, 5)
  nextTick(() => {
    codeInputs.value[lastIndex]?.focus()
  })
}

/**
 * 清空取件码
 */
const clearReceiveCode = () => {
  receiveCode.value = ['', '', '', '', '', '']
  appStore.clearError()
}
</script>
