<template>
  <div class="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 p-4">
    <div class="max-w-2xl mx-auto space-y-6">
      <!-- 头部导航 -->
      <div class="flex items-center justify-between">
        <button 
          @click="goBack"
          class="flex items-center space-x-2 text-gray-600 hover:text-gray-800 transition-colors"
        >
          <ArrowLeft class="w-5 h-5" />
          <span>返回</span>
        </button>
        
        <h1 class="text-2xl font-bold text-gray-900">接收文件</h1>
        
        <div class="w-16"></div> <!-- 占位符保持居中 -->
      </div>

      <!-- 取件码显示 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <div class="text-center space-y-4">
          <h2 class="text-lg font-semibold text-gray-800">取件码</h2>
          
          <div class="bg-green-50 rounded-lg p-4">
            <div class="text-3xl font-bold text-green-600 tracking-wider">
              {{ formattedRoomId }}
            </div>
            <p class="text-sm text-gray-600 mt-2">正在连接发送者...</p>
          </div>
        </div>
      </div>

      <!-- 连接状态 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <h2 class="text-lg font-semibold text-gray-800 mb-4">连接状态</h2>
        
        <div class="flex items-center space-x-3 mb-4">
          <div class="relative">
            <div 
              class="w-3 h-3 rounded-full"
              :class="{
                'bg-yellow-500': connectionStatus === 'connecting',
                'bg-green-500': connectionStatus === 'connected',
                'bg-red-500': connectionStatus === 'error',
                'bg-gray-400': connectionStatus === 'disconnected'
              }"
            ></div>
            <div 
              v-if="connectionStatus === 'connecting'"
              class="absolute inset-0 w-3 h-3 bg-yellow-500 rounded-full animate-ping"
            ></div>
          </div>
          
          <span class="text-gray-700">
            {{ getConnectionStatusText() }}
          </span>
        </div>
        
        <!-- 连接进度 -->
        <div v-if="connectionStatus === 'connecting'" class="space-y-2">
          <div class="w-full bg-gray-200 rounded-full h-2">
            <div 
              class="bg-yellow-500 h-2 rounded-full transition-all duration-300"
              :style="{ width: connectionProgress + '%' }"
            ></div>
          </div>
          <p class="text-sm text-gray-600 text-center">
            {{ getConnectionProgressText() }}
          </p>
        </div>
      </div>

      <!-- 文件预览 -->
      <div v-if="hasReceivedFiles" class="bg-white rounded-lg shadow-lg p-6">
        <h2 class="text-lg font-semibold text-gray-800 mb-4">待接收文件</h2>
        
        <div class="space-y-3 max-h-64 overflow-y-auto">
          <div 
            v-for="(file, index) in receivedFiles" 
            :key="index"
            class="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
          >
            <div class="flex items-center space-x-3">
              <FileIcon :file-type="file.type" :file-name="file.name" />
              <div>
                <p class="font-medium text-gray-800 truncate max-w-xs">{{ file.name }}</p>
                <p class="text-sm text-gray-500">{{ formatFileSize(file.size) }}</p>
              </div>
            </div>
            
            <div class="flex items-center space-x-2">
              <span class="text-xs text-gray-500 bg-gray-200 px-2 py-1 rounded">
                {{ getFileTypeLabel(file.type) }}
              </span>
            </div>
          </div>
        </div>
        
        <!-- 文件统计 -->
        <div class="mt-4 pt-4 border-t border-gray-200">
          <div class="flex justify-between text-sm text-gray-600 mb-4">
            <span>总计: {{ receivedFiles.length }} 个文件</span>
            <span>大小: {{ formatFileSize(totalSize) }}</span>
          </div>
          
          <!-- 确认接收按钮 -->
          <button 
            @click="confirmReceive"
            :disabled="!canConfirmReceive"
            class="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-medium py-3 px-4 rounded-lg transition-colors"
          >
            {{ getConfirmButtonText() }}
          </button>
        </div>
      </div>

      <!-- 等待文件信息 -->
      <div v-else-if="connectionStatus === 'connected'" class="bg-white rounded-lg shadow-lg p-6">
        <div class="text-center space-y-4">
          <div class="w-16 h-16 mx-auto">
            <div class="animate-spin rounded-full h-16 w-16 border-b-2 border-green-600"></div>
          </div>
          <h3 class="text-lg font-medium text-gray-800">等待发送者选择文件</h3>
          <p class="text-gray-600">请等待发送者选择并发送文件信息...</p>
        </div>
      </div>

      <!-- 传输提示 -->
      <div v-if="transferStatus === 'preparing'" class="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <div class="flex items-center">
          <Info class="w-5 h-5 text-blue-500 mr-2" />
          <div>
            <p class="text-blue-800 font-medium">准备接收文件</p>
            <p class="text-blue-600 text-sm">文件传输即将开始，请保持页面打开</p>
          </div>
        </div>
      </div>

      <!-- 错误提示 -->
      <div v-if="error" class="bg-red-50 border border-red-200 rounded-lg p-4">
        <div class="flex items-center justify-between">
          <div class="flex items-center">
            <AlertCircle class="w-5 h-5 text-red-500 mr-2" />
            <span class="text-red-700">{{ error }}</span>
          </div>
          <button 
            @click="retryConnection"
            class="text-red-600 hover:text-red-800 text-sm font-medium"
          >
            重试
          </button>
        </div>
      </div>

      <!-- 安全提示 -->
      <div class="bg-gray-50 rounded-lg p-4">
        <div class="flex items-start space-x-3">
          <Shield class="w-5 h-5 text-gray-500 mt-0.5" />
          <div>
            <h4 class="font-medium text-gray-800 mb-1">安全提示</h4>
            <ul class="text-sm text-gray-600 space-y-1">
              <li>• 文件通过加密的P2P连接直接传输</li>
              <li>• 服务器不会存储任何文件内容</li>
              <li>• 传输完成后连接将自动断开</li>
              <li>• 请确认文件来源可信后再接收</li>
            </ul>
          </div>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useRouter } from 'vue-router'
import { 
  ArrowLeft, 
  AlertCircle, 
  Info, 
  Shield 
} from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import FileIcon from '@/components/FileIcon.vue'
import { toast } from 'vue-sonner'

const router = useRouter()
const appStore = useAppStore()

// 响应式数据
const connectionProgress = ref(0)
const progressInterval = ref<number | null>(null)

// 优化计算属性：使用缓存减少重复计算
const formattedRoomId = computed(() => appStore.formattedRoomId)
const connectionStatus = computed(() => appStore.connectionStatus)
const transferStatus = computed(() => appStore.transferStatus)
const receivedFiles = computed(() => appStore.receivedFiles)
const hasReceivedFiles = computed(() => receivedFiles.value.length > 0)
const error = computed(() => appStore.error)

// 缓存文件大小计算，避免频繁重计算
const totalSize = computed(() => {
  const files = receivedFiles.value
  if (files.length === 0) return 0
  return files.reduce((sum, file) => sum + (file.size || 0), 0)
})

// 优化确认按钮状态计算
const canConfirmReceive = computed(() => {
  return connectionStatus.value === 'connected' && hasReceivedFiles.value
})

// 性能优化：缓存状态监听
let unwatchConnection: (() => void) | null = null
let lastConnectionStatus = ref('')
let lastTransferStatus = ref('')

/**
 * 组件挂载时的初始化
 */
onMounted(() => {
  // 如果没有房间ID，返回首页
  if (!appStore.roomId) {
    router.push('/')
    return
  }
  
  // 开始连接进度动画
  startConnectionProgress()
  
  // 优化状态监听：只监听关键状态变化
  unwatchConnection = appStore.$subscribe((mutation, state) => {
    // 防止重复处理相同状态
    if (state.connectionStatus !== lastConnectionStatus.value) {
      lastConnectionStatus.value = state.connectionStatus
      
      if (state.connectionStatus === 'connected') {
        stopConnectionProgress()
        toast.success('已连接到发送者')
      } else if (state.connectionStatus === 'error') {
        stopConnectionProgress()
      }
    }
    
    // 优化传输状态监听
    if (state.transferStatus !== lastTransferStatus.value) {
      lastTransferStatus.value = state.transferStatus
      
      // 如果开始传输，跳转到传输页面
      if (state.transferStatus === 'transferring') {
        router.push('/transfer')
      }
    }
  }, { flush: 'post' }) // 使用post flush减少重渲染
})

/**
 * 组件卸载时的清理
 */
onUnmounted(() => {
  if (unwatchConnection) {
    unwatchConnection()
    unwatchConnection = null
  }
  stopConnectionProgress()
})

/**
 * 返回首页
 */
const goBack = () => {
  appStore.reset()
  router.push('/')
}

/**
 * 确认接收文件
 */
const confirmReceive = () => {
  if (!canConfirmReceive.value) return
  
  // 这里可以添加确认对话框
  router.push('/transfer')
}

/**
 * 重试连接
 */
const retryConnection = () => {
  appStore.clearError()
  appStore.joinReceiveRoom(appStore.roomId)
  startConnectionProgress()
}

/**
 * 开始连接进度动画（优化版本）
 */
const startConnectionProgress = () => {
  connectionProgress.value = 0
  
  // 使用requestAnimationFrame优化动画性能
  let lastUpdate = Date.now()
  const animate = () => {
    const now = Date.now()
    if (now - lastUpdate >= 500) { // 500ms间隔
      if (connectionProgress.value < 90) {
        connectionProgress.value = Math.min(90, connectionProgress.value + Math.random() * 10)
        lastUpdate = now
      }
    }
    
    if (progressInterval.value && connectionProgress.value < 90) {
      requestAnimationFrame(animate)
    }
  }
  
  progressInterval.value = 1 // 标记动画正在运行
  requestAnimationFrame(animate)
}

/**
 * 停止连接进度动画
 */
const stopConnectionProgress = () => {
  if (progressInterval.value) {
    progressInterval.value = null
  }
  connectionProgress.value = 100
}

/**
 * 获取连接状态文本
 * @returns 状态文本
 */
const getConnectionStatusText = (): string => {
  switch (connectionStatus.value) {
    case 'connecting':
      return '正在连接发送者...'
    case 'connected':
      return '已连接到发送者'
    case 'error':
      return '连接失败'
    default:
      return '未连接'
  }
}

/**
 * 获取连接进度文本
 * @returns 进度文本
 */
const getConnectionProgressText = (): string => {
  if (connectionProgress.value < 30) {
    return '正在查找发送者...'
  } else if (connectionProgress.value < 60) {
    return '正在建立P2P连接...'
  } else if (connectionProgress.value < 90) {
    return '正在验证连接...'
  } else {
    return '即将完成连接...'
  }
}

/**
 * 获取确认按钮文本
 * @returns 按钮文本
 */
const getConfirmButtonText = (): string => {
  if (!hasReceivedFiles.value) {
    return '等待文件信息'
  }
  if (connectionStatus.value !== 'connected') {
    return '等待连接'
  }
  return `接收 ${receivedFiles.value.length} 个文件`
}

// 文件类型标签缓存
const fileTypeLabelCache = new Map<string, string>()

/**
 * 获取文件类型标签（带缓存优化）
 * @param fileType 文件MIME类型
 * @returns 类型标签
 */
const getFileTypeLabel = (fileType: string): string => {
  // 检查缓存
  if (fileTypeLabelCache.has(fileType)) {
    return fileTypeLabelCache.get(fileType)!
  }
  
  let label = '文件'
  
  if (fileType.startsWith('image/')) label = '图片'
  else if (fileType.startsWith('video/')) label = '视频'
  else if (fileType.startsWith('audio/')) label = '音频'
  else if (fileType.includes('pdf')) label = 'PDF'
  else if (fileType.includes('word') || fileType.includes('document')) label = '文档'
  else if (fileType.includes('excel') || fileType.includes('spreadsheet')) label = '表格'
  else if (fileType.includes('powerpoint') || fileType.includes('presentation')) label = '演示'
  else if (fileType.includes('zip') || fileType.includes('rar') || fileType.includes('archive')) label = '压缩包'
  else if (fileType.includes('text/')) label = '文本'
  
  // 缓存结果
  fileTypeLabelCache.set(fileType, label)
  return label
}

/**
 * 格式化文件大小
 * @param bytes 字节数
 * @returns 格式化后的大小
 */
const formatFileSize = (bytes: number): string => {
  return appStore.formatFileSize(bytes)
}
</script>