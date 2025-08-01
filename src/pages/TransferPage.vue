<template>
  <div class="min-h-screen bg-gradient-to-br from-purple-50 to-indigo-100 p-4">
    <div class="max-w-4xl mx-auto space-y-6">
      <!-- 头部导航 -->
      <div class="flex items-center justify-between">
        <button 
          @click="goBack"
          :disabled="isTransferring"
          class="flex items-center space-x-2 text-gray-600 hover:text-gray-800 transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <ArrowLeft class="w-5 h-5" />
          <span>{{ isTransferring ? '传输中' : '返回' }}</span>
        </button>
        
        <h1 class="text-2xl font-bold text-gray-900">文件传输</h1>
        
        <div class="flex items-center space-x-2">
          <div 
            class="w-3 h-3 rounded-full"
            :class="{
              'bg-yellow-500 animate-pulse': transferStatus === 'preparing',
              'bg-blue-500 animate-pulse': transferStatus === 'transferring',
              'bg-green-500': transferStatus === 'completed',
              'bg-red-500': transferStatus === 'failed'
            }"
          ></div>
          <span class="text-sm text-gray-600">{{ getTransferStatusText() }}</span>
        </div>
      </div>

      <!-- 传输概览 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <div class="grid grid-cols-1 md:grid-cols-4 gap-6">
          <!-- 总进度 -->
          <div class="md:col-span-2">
            <h3 class="text-lg font-semibold text-gray-800 mb-4">传输进度</h3>
            <div class="space-y-3">
              <div class="flex justify-between text-sm text-gray-600">
                <span>总体进度</span>
                <span>{{ Math.round(transferStats.progress) }}%</span>
              </div>
              <div class="w-full bg-gray-200 rounded-full h-3">
                <div 
                  class="bg-gradient-to-r from-blue-500 to-purple-600 h-3 rounded-full transition-all duration-300 relative overflow-hidden"
                  :style="{ width: transferStats.progress + '%' }"
                >
                  <div 
                    v-if="isTransferring"
                    class="absolute inset-0 bg-white opacity-30 animate-pulse"
                  ></div>
                </div>
              </div>
              <div class="flex justify-between text-xs text-gray-500">
                <span>{{ formatFileSize(transferStats.transferredSize) }}</span>
                <span>{{ formatFileSize(transferStats.totalSize) }}</span>
              </div>
            </div>
          </div>
          
          <!-- 传输统计 -->
          <div>
            <h3 class="text-lg font-semibold text-gray-800 mb-4">传输统计</h3>
            <div class="space-y-2 text-sm">
              <div class="flex justify-between">
                <span class="text-gray-600">文件数量:</span>
                <span class="font-medium">{{ transferStats.totalFiles }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-600">传输速度:</span>
                <span class="font-medium text-blue-600">{{ formatSpeed(transferStats.speed) }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-600">剩余时间:</span>
                <span class="font-medium text-purple-600">{{ formatTime(transferStats.remainingTime) }}</span>
              </div>
            </div>
          </div>
          
          <!-- 传输控制 -->
          <div>
            <h3 class="text-lg font-semibold text-gray-800 mb-4">传输控制</h3>
            <div class="space-y-2">
              <button 
                v-if="isTransferring"
                @click="pauseTransfer"
                class="w-full bg-yellow-600 hover:bg-yellow-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center justify-center space-x-2"
              >
                <Pause class="w-4 h-4" />
                <span>暂停</span>
              </button>
              
              <button 
                v-if="transferStatus === 'paused'"
                @click="resumeTransfer"
                class="w-full bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center justify-center space-x-2"
              >
                <Play class="w-4 h-4" />
                <span>继续</span>
              </button>
              
              <button 
                v-if="isTransferring || transferStatus === 'paused'"
                @click="cancelTransfer"
                class="w-full bg-red-600 hover:bg-red-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center justify-center space-x-2"
              >
                <X class="w-4 h-4" />
                <span>取消</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 文件列表 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <h3 class="text-lg font-semibold text-gray-800 mb-4">文件列表</h3>
        
        <div class="space-y-3 max-h-96 overflow-y-auto">
          <div 
            v-for="(file, index) in fileList" 
            :key="index"
            class="flex items-center justify-between p-4 bg-gray-50 rounded-lg transition-colors"
            :class="{
              'bg-blue-50 border border-blue-200': file.status === 'transferring',
              'bg-green-50 border border-green-200': file.status === 'completed',
              'bg-red-50 border border-red-200': file.status === 'failed'
            }"
          >
            <div class="flex items-center space-x-3">
              <FileIcon :file-type="file.type" :file-name="file.name" />
              <div>
                <p class="font-medium text-gray-800 truncate max-w-xs">{{ file.name }}</p>
                <p class="text-sm text-gray-500">{{ formatFileSize(file.size) }}</p>
              </div>
            </div>
            
            <div class="flex items-center space-x-4">
              <!-- 文件进度 -->
              <div class="w-24">
                <div class="w-full bg-gray-200 rounded-full h-2">
                  <div 
                    class="h-2 rounded-full transition-all duration-300"
                    :class="{
                      'bg-blue-500': file.status === 'transferring',
                      'bg-green-500': file.status === 'completed',
                      'bg-red-500': file.status === 'failed',
                      'bg-gray-300': file.status === 'pending'
                    }"
                    :style="{ width: file.progress + '%' }"
                  ></div>
                </div>
                <p class="text-xs text-gray-500 text-center mt-1">{{ Math.round(file.progress) }}%</p>
              </div>
              
              <!-- 状态图标 -->
              <div class="flex-shrink-0">
                <Clock v-if="file.status === 'pending'" class="w-5 h-5 text-gray-400" />
                <div v-else-if="file.status === 'transferring'" class="w-5 h-5">
                  <div class="animate-spin rounded-full h-5 w-5 border-b-2 border-blue-500"></div>
                </div>
                <CheckCircle v-else-if="file.status === 'completed'" class="w-5 h-5 text-green-500" />
                <XCircle v-else-if="file.status === 'failed'" class="w-5 h-5 text-red-500" />
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 传输完成提示 -->
      <div v-if="transferStatus === 'completed'" class="bg-green-50 border border-green-200 rounded-lg p-6">
        <div class="flex items-center justify-center space-x-3 mb-4">
          <CheckCircle class="w-8 h-8 text-green-500" />
          <h3 class="text-xl font-semibold text-green-800">传输完成！</h3>
        </div>
        
        <div class="text-center space-y-4">
          <p class="text-green-700">
            成功传输 {{ transferStats.totalFiles }} 个文件，总大小 {{ formatFileSize(transferStats.totalSize) }}
          </p>
          
          <div class="flex justify-center space-x-4">
            <button 
              @click="goToComplete"
              class="bg-green-600 hover:bg-green-700 text-white px-6 py-2 rounded-lg transition-colors"
            >
              查看详情
            </button>
            
            <button 
              @click="startNewTransfer"
              class="bg-blue-600 hover:bg-blue-700 text-white px-6 py-2 rounded-lg transition-colors"
            >
              新的传输
            </button>
          </div>
        </div>
      </div>

      <!-- 传输失败提示 -->
      <div v-if="transferStatus === 'failed'" class="bg-red-50 border border-red-200 rounded-lg p-6">
        <div class="flex items-center justify-center space-x-3 mb-4">
          <XCircle class="w-8 h-8 text-red-500" />
          <h3 class="text-xl font-semibold text-red-800">传输失败</h3>
        </div>
        
        <div class="text-center space-y-4">
          <p class="text-red-700">{{ error || '传输过程中发生错误' }}</p>
          
          <div class="flex justify-center space-x-4">
            <button 
              @click="retryTransfer"
              class="bg-red-600 hover:bg-red-700 text-white px-6 py-2 rounded-lg transition-colors"
            >
              重试传输
            </button>
            
            <button 
              @click="goBack"
              class="bg-gray-600 hover:bg-gray-700 text-white px-6 py-2 rounded-lg transition-colors"
            >
              返回
            </button>
          </div>
        </div>
      </div>

      <!-- 连接状态监控 -->
      <div class="bg-white rounded-lg shadow-lg p-4">
        <div class="flex items-center justify-between">
          <div class="flex items-center space-x-3">
            <div 
              class="w-3 h-3 rounded-full"
              :class="{
                'bg-green-500': connectionStatus === 'connected',
                'bg-red-500': connectionStatus === 'error',
                'bg-yellow-500': connectionStatus === 'connecting'
              }"
            ></div>
            <span class="text-sm text-gray-600">P2P连接状态: {{ getConnectionStatusText() }}</span>
          </div>
          
          <div class="text-xs text-gray-500">
            房间: {{ formattedRoomId }}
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
  Pause, 
  Play, 
  X, 
  Clock, 
  CheckCircle, 
  XCircle 
} from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import FileIcon from '@/components/FileIcon.vue'
import { toast } from 'vue-sonner'

const router = useRouter()
const appStore = useAppStore()

// 文件传输状态接口
interface FileTransferStatus {
  name: string
  size: number
  type: string
  progress: number
  status: 'pending' | 'transferring' | 'completed' | 'failed'
}

// 响应式数据
const fileList = ref<FileTransferStatus[]>([])
const transferStarted = ref(false)

// 计算属性
const formattedRoomId = computed(() => appStore.formattedRoomId)
const connectionStatus = computed(() => appStore.connectionStatus)
const transferStatus = computed(() => appStore.transferStatus)
const transferStats = computed(() => appStore.transferStats)
const isTransferring = computed(() => appStore.isTransferring)
const error = computed(() => appStore.error)
const isInitiator = computed(() => appStore.isInitiator)

/**
 * 组件挂载时的初始化
 */
onMounted(() => {
  // 检查是否有有效的传输会话
  if (!appStore.roomId || appStore.connectionStatus !== 'connected') {
    router.push('/')
    return
  }
  
  // 初始化文件列表
  initFileList()
  
  // 如果是发送者且还未开始传输，自动开始传输
  if (isInitiator.value && !transferStarted.value && appStore.hasFiles) {
    startTransfer()
  }
  
  // 监听传输状态变化
  const unwatch = appStore.$subscribe((mutation, state) => {
    if (state.transferStatus === 'completed') {
      toast.success('文件传输完成！')
      setTimeout(() => {
        router.push('/complete')
      }, 2000)
    } else if (state.transferStatus === 'failed') {
      toast.error('文件传输失败')
    }
    
    // 更新文件传输进度
    updateFileProgress()
  })
  
  // 组件卸载时取消监听
  onUnmounted(() => {
    unwatch()
  })
})

/**
 * 初始化文件列表
 */
const initFileList = () => {
  const files = isInitiator.value ? appStore.selectedFiles : appStore.receivedFiles
  
  fileList.value = files.map(file => ({
    name: file.name,
    size: file.size,
    type: file.type,
    progress: 0,
    status: 'pending' as const
  }))
}

/**
 * 开始传输
 */
const startTransfer = async () => {
  if (transferStarted.value) return
  
  transferStarted.value = true
  
  try {
    if (isInitiator.value) {
      await appStore.startSendFiles()
    }
  } catch (err) {
    console.error('Transfer failed:', err)
    toast.error('传输失败')
  }
}

/**
 * 更新文件传输进度
 */
const updateFileProgress = () => {
  const progress = transferStats.value.progress
  
  // 简单的进度分配策略：平均分配给所有文件
  fileList.value.forEach((file, index) => {
    const fileProgress = Math.min(100, Math.max(0, progress - index * (100 / fileList.value.length)))
    file.progress = fileProgress
    
    if (fileProgress >= 100) {
      file.status = 'completed'
    } else if (fileProgress > 0) {
      file.status = 'transferring'
    } else {
      file.status = 'pending'
    }
  })
}

/**
 * 暂停传输
 */
const pauseTransfer = () => {
  // TODO: 实现暂停功能
  toast.info('暂停功能开发中')
}

/**
 * 恢复传输
 */
const resumeTransfer = () => {
  // TODO: 实现恢复功能
  toast.info('恢复功能开发中')
}

/**
 * 取消传输
 */
const cancelTransfer = () => {
  if (confirm('确定要取消传输吗？')) {
    appStore.reset()
    router.push('/')
    toast.info('传输已取消')
  }
}

/**
 * 重试传输
 */
const retryTransfer = () => {
  transferStarted.value = false
  initFileList()
  startTransfer()
}

/**
 * 返回上一页
 */
const goBack = () => {
  if (isTransferring.value) {
    if (confirm('传输正在进行中，确定要返回吗？')) {
      appStore.reset()
      router.push('/')
    }
  } else {
    const previousPage = isInitiator.value ? '/send' : '/receive'
    router.push(previousPage)
  }
}

/**
 * 跳转到完成页面
 */
const goToComplete = () => {
  router.push('/complete')
}

/**
 * 开始新的传输
 */
const startNewTransfer = () => {
  appStore.reset()
  router.push('/')
}

/**
 * 获取传输状态文本
 * @returns 状态文本
 */
const getTransferStatusText = (): string => {
  switch (transferStatus.value) {
    case 'preparing':
      return '准备中'
    case 'transferring':
      return '传输中'
    case 'completed':
      return '已完成'
    case 'failed':
      return '失败'
    default:
      return '等待中'
  }
}

/**
 * 获取连接状态文本
 * @returns 状态文本
 */
const getConnectionStatusText = (): string => {
  switch (connectionStatus.value) {
    case 'connected':
      return '已连接'
    case 'connecting':
      return '连接中'
    case 'error':
      return '连接错误'
    default:
      return '未连接'
  }
}

/**
 * 格式化文件大小
 * @param bytes 字节数
 * @returns 格式化后的大小
 */
const formatFileSize = (bytes: number): string => {
  return appStore.formatFileSize(bytes)
}

/**
 * 格式化传输速度
 * @param bytesPerSecond 每秒字节数
 * @returns 格式化后的速度
 */
const formatSpeed = (bytesPerSecond: number): string => {
  return appStore.formatSpeed(bytesPerSecond)
}

/**
 * 格式化剩余时间
 * @param seconds 秒数
 * @returns 格式化后的时间
 */
const formatTime = (seconds: number): string => {
  return appStore.formatTime(seconds)
}
</script>