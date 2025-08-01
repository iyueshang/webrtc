<template>
  <div class="min-h-screen bg-gradient-to-br from-green-50 to-emerald-100 p-4">
    <div class="max-w-4xl mx-auto space-y-6">
      <!-- 成功标题 -->
      <div class="text-center py-8">
        <div class="flex justify-center mb-4">
          <div class="w-20 h-20 bg-green-500 rounded-full flex items-center justify-center">
            <CheckCircle class="w-12 h-12 text-white" />
          </div>
        </div>
        <h1 class="text-3xl font-bold text-green-800 mb-2">传输完成！</h1>
        <p class="text-green-600 text-lg">
          {{ isInitiator ? '文件发送成功' : '文件接收成功' }}
        </p>
      </div>

      <!-- 传输统计 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <h2 class="text-xl font-semibold text-gray-800 mb-6">传输统计</h2>
        
        <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
          <!-- 文件数量 -->
          <div class="text-center p-4 bg-blue-50 rounded-lg">
            <div class="flex justify-center mb-2">
              <Files class="w-8 h-8 text-blue-600" />
            </div>
            <p class="text-2xl font-bold text-blue-800">{{ transferStats.totalFiles }}</p>
            <p class="text-sm text-blue-600">文件数量</p>
          </div>
          
          <!-- 总大小 -->
          <div class="text-center p-4 bg-purple-50 rounded-lg">
            <div class="flex justify-center mb-2">
              <HardDrive class="w-8 h-8 text-purple-600" />
            </div>
            <p class="text-2xl font-bold text-purple-800">{{ formatFileSize(transferStats.totalSize) }}</p>
            <p class="text-sm text-purple-600">总大小</p>
          </div>
          
          <!-- 传输时间 -->
          <div class="text-center p-4 bg-green-50 rounded-lg">
            <div class="flex justify-center mb-2">
              <Clock class="w-8 h-8 text-green-600" />
            </div>
            <p class="text-2xl font-bold text-green-800">{{ formatDuration(transferDuration) }}</p>
            <p class="text-sm text-green-600">传输时间</p>
          </div>
          
          <!-- 平均速度 -->
          <div class="text-center p-4 bg-orange-50 rounded-lg">
            <div class="flex justify-center mb-2">
              <Zap class="w-8 h-8 text-orange-600" />
            </div>
            <p class="text-2xl font-bold text-orange-800">{{ formatSpeed(averageSpeed) }}</p>
            <p class="text-sm text-orange-600">平均速度</p>
          </div>
        </div>
      </div>

      <!-- 文件列表 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <div class="flex items-center justify-between mb-6">
          <h2 class="text-xl font-semibold text-gray-800">{{ isInitiator ? '已发送文件' : '已接收文件' }}</h2>
          
          <div class="flex space-x-2">
            <button 
              v-if="!isInitiator && hasDownloadableFiles"
              @click="downloadAllFiles"
              class="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center space-x-2"
            >
              <Download class="w-4 h-4" />
              <span>下载全部</span>
            </button>
            
            <button 
              @click="shareResults"
              class="bg-green-600 hover:bg-green-700 text-white px-4 py-2 rounded-lg transition-colors flex items-center space-x-2"
            >
              <Share2 class="w-4 h-4" />
              <span>分享结果</span>
            </button>
          </div>
        </div>
        
        <div class="space-y-3 max-h-96 overflow-y-auto">
          <div 
            v-for="(file, index) in fileList" 
            :key="index"
            class="flex items-center justify-between p-4 bg-green-50 border border-green-200 rounded-lg"
          >
            <div class="flex items-center space-x-3">
              <FileIcon :file-type="file.type" :file-name="file.name" />
              <div>
                <p class="font-medium text-gray-800 truncate max-w-xs">{{ file.name }}</p>
                <div class="flex items-center space-x-4 text-sm text-gray-500">
                  <span>{{ formatFileSize(file.size) }}</span>
                  <span class="flex items-center space-x-1">
                    <CheckCircle class="w-4 h-4 text-green-500" />
                    <span>传输成功</span>
                  </span>
                </div>
              </div>
            </div>
            
            <div class="flex items-center space-x-2">
              <!-- 文件操作按钮 -->
              <button 
                v-if="!isInitiator"
                @click="downloadFile(file, index)"
                class="bg-blue-600 hover:bg-blue-700 text-white px-3 py-1 rounded text-sm transition-colors flex items-center space-x-1"
              >
                <Download class="w-3 h-3" />
                <span>下载</span>
              </button>
              
              <button 
                @click="previewFile(file)"
                class="bg-gray-600 hover:bg-gray-700 text-white px-3 py-1 rounded text-sm transition-colors flex items-center space-x-1"
              >
                <Eye class="w-3 h-3" />
                <span>预览</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      <!-- 传输详情 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <h2 class="text-xl font-semibold text-gray-800 mb-6">传输详情</h2>
        
        <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
          <!-- 连接信息 -->
          <div>
            <h3 class="text-lg font-medium text-gray-700 mb-3">连接信息</h3>
            <div class="space-y-2 text-sm">
              <div class="flex justify-between">
                <span class="text-gray-600">房间号:</span>
                <span class="font-mono text-blue-600">{{ formattedRoomId }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-600">连接类型:</span>
                <span class="font-medium">WebRTC P2P</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-600">传输模式:</span>
                <span class="font-medium">{{ isInitiator ? '发送者' : '接收者' }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-600">加密状态:</span>
                <span class="font-medium text-green-600 flex items-center space-x-1">
                  <Shield class="w-4 h-4" />
                  <span>端到端加密</span>
                </span>
              </div>
            </div>
          </div>
          
          <!-- 性能指标 -->
          <div>
            <h3 class="text-lg font-medium text-gray-700 mb-3">性能指标</h3>
            <div class="space-y-2 text-sm">
              <div class="flex justify-between">
                <span class="text-gray-600">开始时间:</span>
                <span class="font-medium">{{ formatDateTime(transferStartTime) }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-600">结束时间:</span>
                <span class="font-medium">{{ formatDateTime(transferEndTime) }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-600">最高速度:</span>
                <span class="font-medium text-blue-600">{{ formatSpeed(maxSpeed) }}</span>
              </div>
              <div class="flex justify-between">
                <span class="text-gray-600">传输效率:</span>
                <span class="font-medium text-green-600">{{ transferEfficiency }}%</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- 操作按钮 -->
      <div class="flex justify-center space-x-4">
        <button 
          @click="startNewTransfer"
          class="bg-blue-600 hover:bg-blue-700 text-white px-8 py-3 rounded-lg transition-colors flex items-center space-x-2 text-lg"
        >
          <Plus class="w-5 h-5" />
          <span>新的传输</span>
        </button>
        
        <button 
          @click="goHome"
          class="bg-gray-600 hover:bg-gray-700 text-white px-8 py-3 rounded-lg transition-colors flex items-center space-x-2 text-lg"
        >
          <Home class="w-5 h-5" />
          <span>返回首页</span>
        </button>
      </div>

      <!-- 反馈区域 -->
      <div class="bg-white rounded-lg shadow-lg p-6">
        <h2 class="text-xl font-semibold text-gray-800 mb-4">使用反馈</h2>
        
        <div class="space-y-4">
          <div>
            <p class="text-gray-600 mb-3">请为本次传输体验评分：</p>
            <div class="flex space-x-2">
              <button 
                v-for="star in 5" 
                :key="star"
                @click="setRating(star)"
                class="text-2xl transition-colors"
                :class="star <= rating ? 'text-yellow-500' : 'text-gray-300'"
              >
                ★
              </button>
            </div>
          </div>
          
          <div>
            <label class="block text-gray-600 mb-2">意见建议（可选）：</label>
            <textarea 
              v-model="feedback"
              placeholder="请分享您的使用体验或建议..."
              class="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent resize-none"
              rows="3"
            ></textarea>
          </div>
          
          <button 
            @click="submitFeedback"
            :disabled="rating === 0"
            class="bg-green-600 hover:bg-green-700 disabled:bg-gray-400 text-white px-6 py-2 rounded-lg transition-colors"
          >
            提交反馈
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted } from 'vue'
import { useRouter } from 'vue-router'
import { 
  CheckCircle, 
  Files, 
  HardDrive, 
  Clock, 
  Zap, 
  Download, 
  Share2, 
  Eye, 
  Shield, 
  Plus, 
  Home 
} from 'lucide-vue-next'
import { useAppStore } from '@/stores/app'
import FileIcon from '@/components/FileIcon.vue'
import { toast } from 'vue-sonner'

const router = useRouter()
const appStore = useAppStore()

// 文件信息接口
interface FileInfo {
  name: string
  size: number
  type: string
  data?: ArrayBuffer
}

// 响应式数据
const rating = ref(0)
const feedback = ref('')
const transferStartTime = ref(Date.now() - 30000) // 模拟开始时间
const transferEndTime = ref(Date.now())
const maxSpeed = ref(0)

// 计算属性
const formattedRoomId = computed(() => appStore.formattedRoomId)
const transferStats = computed(() => appStore.transferStats)
const isInitiator = computed(() => appStore.isInitiator)
const fileList = computed(() => {
  return isInitiator.value ? appStore.selectedFiles : appStore.receivedFiles
})
const hasDownloadableFiles = computed(() => {
  return !isInitiator.value && appStore.receivedFiles.length > 0
})

// 计算传输时长
const transferDuration = computed(() => {
  return Math.max(1, Math.floor((transferEndTime.value - transferStartTime.value) / 1000))
})

// 计算平均速度
const averageSpeed = computed(() => {
  const duration = transferDuration.value
  return duration > 0 ? transferStats.value.totalSize / duration : 0
})

// 计算传输效率
const transferEfficiency = computed(() => {
  const theoreticalTime = transferStats.value.totalSize / (1024 * 1024) // 假设理论速度1MB/s
  const actualTime = transferDuration.value
  return Math.min(100, Math.round((theoreticalTime / actualTime) * 100))
})

/**
 * 组件挂载时的初始化
 */
onMounted(() => {
  // 检查是否有有效的传输会话
  if (!appStore.roomId || appStore.transferStatus !== 'completed') {
    router.push('/')
    return
  }
  
  // 模拟最高速度数据
  maxSpeed.value = averageSpeed.value * 1.5
})

/**
 * 下载单个文件
 * @param file 文件信息
 * @param index 文件索引
 */
const downloadFile = (file: FileInfo, index: number) => {
  try {
    if (!file.data) {
      toast.error('文件数据不可用')
      return
    }
    
    const blob = new Blob([file.data], { type: file.type })
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = file.name
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
    
    toast.success(`${file.name} 下载成功`)
  } catch (error) {
    console.error('Download failed:', error)
    toast.error('下载失败')
  }
}

/**
 * 下载所有文件
 */
const downloadAllFiles = () => {
  if (!hasDownloadableFiles.value) {
    toast.error('没有可下载的文件')
    return
  }
  
  fileList.value.forEach((file, index) => {
    setTimeout(() => {
      downloadFile(file, index)
    }, index * 500) // 延迟下载避免浏览器阻止
  })
  
  toast.success('开始下载所有文件')
}

/**
 * 预览文件
 * @param file 文件信息
 */
const previewFile = (file: FileInfo) => {
  if (!file.data) {
    toast.error('文件数据不可用')
    return
  }
  
  try {
    const blob = new Blob([file.data], { type: file.type })
    const url = URL.createObjectURL(blob)
    
    // 在新窗口中打开文件
    const newWindow = window.open(url, '_blank')
    if (!newWindow) {
      toast.error('无法打开预览窗口，请检查浏览器设置')
    } else {
      toast.success('正在预览文件')
    }
  } catch (error) {
    console.error('Preview failed:', error)
    toast.error('预览失败')
  }
}

// 分享状态管理
const isSharing = ref(false)
const shareTimeout = ref<number | null>(null)

/**
 * 分享传输结果（带防抖和状态管理）
 */
const shareResults = async () => {
  // 防止重复调用
  if (isSharing.value) {
    console.warn('分享正在进行中，忽略重复调用')
    return
  }

  // 清除之前的超时
  if (shareTimeout.value) {
    clearTimeout(shareTimeout.value)
    shareTimeout.value = null
  }

  isSharing.value = true
  
  const shareData = {
    title: 'WebRTC 文件传输完成',
    text: `成功传输 ${transferStats.value.totalFiles} 个文件，总大小 ${formatFileSize(transferStats.value.totalSize)}`,
    url: window.location.href
  }
  
  try {
    if (navigator.share) {
      await navigator.share(shareData)
      toast.success('分享成功')
    } else {
      // 降级到复制到剪贴板
      await navigator.clipboard.writeText(`${shareData.text} - ${shareData.url}`)
      toast.success('结果已复制到剪贴板')
    }
  } catch (error) {
    console.error('Share failed:', error)
    
    // 处理特定错误类型
    if (error instanceof Error) {
      if (error.name === 'InvalidStateError') {
        toast.error('分享功能繁忙，请稍后再试')
      } else if (error.name === 'AbortError') {
        // 用户取消分享，不显示错误
        console.log('用户取消了分享')
      } else {
        toast.error('分享失败')
      }
    } else {
      toast.error('分享失败')
    }
  } finally {
    // 设置超时重置状态，防止状态卡死
    shareTimeout.value = window.setTimeout(() => {
      isSharing.value = false
      shareTimeout.value = null
    }, 1000)
  }
}

/**
 * 设置评分
 * @param star 星级
 */
const setRating = (star: number) => {
  rating.value = star
}

/**
 * 提交反馈
 */
const submitFeedback = () => {
  if (rating.value === 0) {
    toast.error('请先评分')
    return
  }
  
  // 这里可以发送反馈到服务器
  console.log('Feedback submitted:', {
    rating: rating.value,
    feedback: feedback.value,
    transferStats: transferStats.value
  })
  
  toast.success('感谢您的反馈！')
  
  // 重置表单
  rating.value = 0
  feedback.value = ''
}

/**
 * 开始新的传输
 */
const startNewTransfer = () => {
  appStore.reset()
  router.push('/')
}

/**
 * 返回首页
 */
const goHome = () => {
  appStore.reset()
  router.push('/')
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
 * 格式化持续时间
 * @param seconds 秒数
 * @returns 格式化后的时间
 */
const formatDuration = (seconds: number): string => {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor((seconds % 3600) / 60)
  const secs = seconds % 60
  
  if (hours > 0) {
    return `${hours}小时${minutes}分${secs}秒`
  } else if (minutes > 0) {
    return `${minutes}分${secs}秒`
  } else {
    return `${secs}秒`
  }
}

/**
 * 格式化日期时间
 * @param timestamp 时间戳
 * @returns 格式化后的日期时间
 */
const formatDateTime = (timestamp: number): string => {
  return new Date(timestamp).toLocaleString('zh-CN', {
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit'
  })
}
</script>