<template>
  <div class="min-h-screen bg-gradient-to-br from-blue-50 to-indigo-100 p-4">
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
        
        <h1 class="text-2xl font-bold text-gray-900">发送文件</h1>
        
        <div class="w-16"></div> <!-- 占位符保持居中 -->
      </div>

      <!-- 取件码显示卡片 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <div class="text-center space-y-4">
          <h2 class="text-lg font-semibold text-gray-800">取件码</h2>
          
          <div class="bg-blue-50 rounded-lg p-4">
            <div class="text-3xl font-bold text-blue-600 tracking-wider">
              {{ formattedRoomId }}
            </div>
            <p class="text-sm text-gray-600 mt-2">请将此取件码分享给接收者</p>
          </div>
          
          <div class="flex justify-center space-x-2">
            <button 
              @click="copyRoomId"
              class="flex items-center space-x-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors"
            >
              <Copy class="w-4 h-4" />
              <span>复制</span>
            </button>
            
            <button 
              @click="generateNewRoomId"
              class="flex items-center space-x-2 bg-gray-600 hover:bg-gray-700 text-white px-4 py-2 rounded-lg transition-colors"
            >
              <RefreshCw class="w-4 h-4" />
              <span>重新生成</span>
            </button>
          </div>
        </div>
      </div>

      <!-- 文件选择区域 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <h2 class="text-lg font-semibold text-gray-800 mb-4">选择文件</h2>
        
        <!-- 拖拽上传区域 -->
        <div 
          @drop="handleDrop"
          @dragover="handleDragOver"
          @dragenter="handleDragEnter"
          @dragleave="handleDragLeave"
          @click="triggerFileInput"
          class="border-2 border-dashed border-gray-300 rounded-lg p-8 text-center cursor-pointer transition-colors"
          :class="{
            'border-blue-500 bg-blue-50': isDragging,
            'hover:border-gray-400 hover:bg-gray-50': !isDragging
          }"
        >
          <Upload class="w-12 h-12 text-gray-400 mx-auto mb-4" />
          <p class="text-lg text-gray-600 mb-2">
            {{ isDragging ? '释放文件以添加' : '拖拽文件到此处或点击选择' }}
          </p>
          <p class="text-sm text-gray-500">
            支持多文件选择，无大小限制
          </p>
        </div>
        
        <!-- 隐藏的文件输入 -->
        <input 
          ref="fileInput"
          type="file" 
          multiple 
          @change="handleFileSelect"
          class="hidden"
        />
      </div>

      <!-- 文件列表 -->
      <div v-if="hasFiles" class="bg-white rounded-lg shadow-lg p-6">
        <div class="flex items-center justify-between mb-4">
          <h2 class="text-lg font-semibold text-gray-800">已选择的文件</h2>
          <button 
            @click="clearFiles"
            class="text-red-600 hover:text-red-700 text-sm transition-colors"
          >
            清空所有
          </button>
        </div>
        
        <div class="space-y-3 max-h-64 overflow-y-auto">
          <div 
            v-for="(file, index) in selectedFiles" 
            :key="index"
            class="flex items-center justify-between p-3 bg-gray-50 rounded-lg"
          >
            <div class="flex items-center space-x-3">
              <FileIcon :file-type="file.type" />
              <div>
                <p class="font-medium text-gray-800 truncate max-w-xs">{{ file.name }}</p>
                <p class="text-sm text-gray-500">{{ formatFileSize(file.size) }}</p>
              </div>
            </div>
            
            <button 
              @click="removeFile(index)"
              class="text-red-500 hover:text-red-700 transition-colors"
            >
              <Trash2 class="w-4 h-4" />
            </button>
          </div>
        </div>
        
        <!-- 文件统计 -->
        <div class="mt-4 pt-4 border-t border-gray-200">
          <div class="flex justify-between text-sm text-gray-600">
            <span>总计: {{ selectedFiles.length }} 个文件</span>
            <span>大小: {{ formatFileSize(totalSize) }}</span>
          </div>
        </div>
      </div>

      <!-- 连接状态 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <h2 class="text-lg font-semibold text-gray-800 mb-4">连接状态</h2>
        
        <div class="flex items-center space-x-3">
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
        
        <!-- 开始传输按钮 -->
        <div class="mt-4">
          <button 
            @click="startTransfer"
            :disabled="!canStartTransfer"
            class="w-full bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white font-medium py-3 px-4 rounded-lg transition-colors"
          >
            {{ getTransferButtonText() }}
          </button>
        </div>
      </div>

      <!-- 错误提示 -->
      <div v-if="error" class="bg-red-50 border border-red-200 rounded-lg p-4">
        <div class="flex items-center">
          <AlertCircle class="w-5 h-5 text-red-500 mr-2" />
          <span class="text-red-700">{{ error }}</span>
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
  Upload, 
  Copy, 
  RefreshCw, 
  Trash2, 
  AlertCircle 
} from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import FileIcon from '@/components/FileIcon.vue'
import { toast } from 'vue-sonner'

const router = useRouter()
const appStore = useAppStore()

// 响应式数据
const isDragging = ref(false)
const fileInput = ref<HTMLInputElement | null>(null)

// 计算属性
const formattedRoomId = computed(() => appStore.formattedRoomId)
const selectedFiles = computed(() => appStore.selectedFiles)
const hasFiles = computed(() => appStore.hasFiles)
const connectionStatus = computed(() => appStore.connectionStatus)
const isConnected = computed(() => appStore.isConnected)
const error = computed(() => appStore.error)
const totalSize = computed(() => 
  selectedFiles.value.reduce((sum, file) => sum + file.size, 0)
)
const canStartTransfer = computed(() => 
  isConnected.value && hasFiles.value
)

/**
 * 组件挂载时的初始化
 */
onMounted(() => {
  // 如果没有房间ID，返回首页
  if (!appStore.roomId) {
    router.push('/')
    return
  }
  
  // 监听连接状态变化
  if (appStore.connectionStatus === 'connected') {
    toast.success('接收者已连接')
  }
})

/**
 * 组件卸载时的清理
 */
onUnmounted(() => {
  // 清理拖拽事件监听
  document.removeEventListener('dragover', preventDefault)
  document.removeEventListener('drop', preventDefault)
})

/**
 * 返回首页
 */
const goBack = () => {
  appStore.reset()
  router.push('/')
}

/**
 * 复制取件码
 */
const copyRoomId = async () => {
  try {
    await navigator.clipboard.writeText(appStore.roomId)
    toast.success('取件码已复制到剪贴板')
  } catch (err) {
    toast.error('复制失败，请手动复制')
  }
}

/**
 * 重新生成取件码
 */
const generateNewRoomId = () => {
  appStore.reset()
  appStore.createSendRoom()
  toast.success('已生成新的取件码')
}

/**
 * 触发文件选择
 */
const triggerFileInput = () => {
  fileInput.value?.click()
}

/**
 * 处理文件选择
 * @param event 文件选择事件
 */
const handleFileSelect = (event: Event) => {
  const target = event.target as HTMLInputElement
  const files = Array.from(target.files || [])
  
  if (files.length > 0) {
    appStore.addFiles(files)
    toast.success(`已添加 ${files.length} 个文件`)
  }
  
  // 清空input值，允许重复选择同一文件
  target.value = ''
}

/**
 * 处理拖拽进入
 * @param event 拖拽事件
 */
const handleDragEnter = (event: DragEvent) => {
  event.preventDefault()
  isDragging.value = true
}

/**
 * 处理拖拽离开
 * @param event 拖拽事件
 */
const handleDragLeave = (event: DragEvent) => {
  event.preventDefault()
  // 只有当离开整个拖拽区域时才设置为false
  if (!(event.currentTarget as Element)?.contains(event.relatedTarget as Node)) {
    isDragging.value = false
  }
}

/**
 * 处理拖拽悬停
 * @param event 拖拽事件
 */
const handleDragOver = (event: DragEvent) => {
  event.preventDefault()
}

/**
 * 处理文件拖拽释放
 * @param event 拖拽事件
 */
const handleDrop = (event: DragEvent) => {
  event.preventDefault()
  isDragging.value = false
  
  const files = Array.from(event.dataTransfer?.files || [])
  
  if (files.length > 0) {
    appStore.addFiles(files)
    toast.success(`已添加 ${files.length} 个文件`)
  }
}

/**
 * 移除文件
 * @param index 文件索引
 */
const removeFile = (index: number) => {
  appStore.removeFile(index)
  toast.success('文件已移除')
}

/**
 * 清空所有文件
 */
const clearFiles = () => {
  appStore.clearFiles()
  toast.success('已清空所有文件')
}

/**
 * 开始传输
 */
const startTransfer = () => {
  if (!canStartTransfer.value) return
  
  router.push('/transfer')
}

/**
 * 获取连接状态文本
 * @returns 状态文本
 */
const getConnectionStatusText = (): string => {
  switch (connectionStatus.value) {
    case 'connecting':
      return '等待接收者连接...'
    case 'connected':
      return '接收者已连接'
    case 'error':
      return '连接失败'
    default:
      return '未连接'
  }
}

/**
 * 获取传输按钮文本
 * @returns 按钮文本
 */
const getTransferButtonText = (): string => {
  if (!hasFiles.value) {
    return '请先选择文件'
  }
  if (!isConnected.value) {
    return '等待接收者连接'
  }
  return '开始传输'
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
 * 阻止默认事件
 * @param event 事件对象
 */
const preventDefault = (event: Event) => {
  event.preventDefault()
}

// 阻止页面默认的拖拽行为
document.addEventListener('dragover', preventDefault)
document.addEventListener('drop', preventDefault)
</script>