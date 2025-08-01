import { defineStore } from 'pinia'
import { ref, computed } from 'vue'
import { WebRTCService, FileReceiver } from '@/services/webrtc'

/**
 * 应用状态类型定义
 */
export type AppMode = 'home' | 'send' | 'receive' | 'transfer' | 'complete'
export type ConnectionStatus = 'disconnected' | 'connecting' | 'connected' | 'error'
export type TransferStatus = 'idle' | 'preparing' | 'transferring' | 'paused' | 'completed' | 'failed'

/**
 * 文件信息接口
 */
export interface FileInfo {
  name: string
  size: number
  type: string
  file?: File
}

/**
 * 传输统计信息接口
 */
export interface TransferStats {
  totalFiles: number
  totalSize: number
  transferredSize: number
  progress: number
  speed: number
  remainingTime: number
  startTime: number
}

/**
 * 应用主状态管理
 */
export const useAppStore = defineStore('app', () => {
  // 基础状态
  const mode = ref<AppMode>('home')
  const connectionStatus = ref<ConnectionStatus>('disconnected')
  const transferStatus = ref<TransferStatus>('idle')
  const error = ref<string>('')
  
  // 房间和连接
  const roomId = ref<string>('')
  const isInitiator = ref<boolean>(false)
  
  // 文件相关
  const selectedFiles = ref<FileInfo[]>([])
  const receivedFiles = ref<FileInfo[]>([])
  
  // 传输统计
  const transferStats = ref<TransferStats>({
    totalFiles: 0,
    totalSize: 0,
    transferredSize: 0,
    progress: 0,
    speed: 0,
    remainingTime: 0,
    startTime: 0
  })
  
  // WebRTC服务实例
  const webrtcService = ref<WebRTCService | null>(null)
  const fileReceiver = ref<FileReceiver | null>(null)
  
  // 计算属性
  const isConnected = computed(() => connectionStatus.value === 'connected')
  const isTransferring = computed(() => transferStatus.value === 'transferring')
  const hasFiles = computed(() => selectedFiles.value.length > 0)
  const formattedRoomId = computed(() => {
    if (roomId.value.length === 6) {
      return roomId.value.match(/.{1,3}/g)?.join(' ') || roomId.value
    }
    return roomId.value
  })
  
  /**
   * 初始化WebRTC服务
   */
  const initWebRTC = () => {
    if (webrtcService.value) {
      webrtcService.value.disconnect()
    }
    
    webrtcService.value = new WebRTCService()
    fileReceiver.value = new FileReceiver()
    
    // 启用调试模式
    if (webrtcService.value) {
      (webrtcService.value as any).debugMode = true
    }
    
    // 设置回调函数
    webrtcService.value.onConnection(() => {
      connectionStatus.value = 'connected'
      error.value = ''
      console.log('[App] WebRTC连接建立成功')
      if (mode.value === 'send' || mode.value === 'receive') {
        mode.value = 'transfer'
        transferStatus.value = 'preparing'
      }
    })
    
    webrtcService.value.onError((err) => {
      connectionStatus.value = 'error'
      error.value = err.message
      console.error('[App] WebRTC错误:', err.message)
    })
    
    webrtcService.value.onProgress((progress) => {
      transferStats.value.progress = progress
      updateTransferSpeed()
    })
    
    webrtcService.value.onData((data) => {
      console.log('[App] 收到数据:', data)
      handleReceivedData(data)
    })
  }
  
  /**
   * 创建发送房间
   */
  const createSendRoom = async () => {
    initWebRTC()
    if (webrtcService.value) {
      try {
        roomId.value = await webrtcService.value.createRoom()
        isInitiator.value = true
        mode.value = 'send'
        connectionStatus.value = 'connecting'
        console.log('[App] 创建房间成功:', roomId.value)
      } catch (err) {
        error.value = err instanceof Error ? err.message : '创建房间失败'
        connectionStatus.value = 'error'
        console.error('[App] 创建房间失败:', err)
      }
    }
  }
  
  /**
   * 加入接收房间
   * @param code 取件码
   */
  const joinReceiveRoom = async (code: string) => {
    initWebRTC()
    if (webrtcService.value) {
      try {
        roomId.value = code
        isInitiator.value = false
        mode.value = 'receive'
        connectionStatus.value = 'connecting'
        await webrtcService.value.joinRoom(code)
        console.log('[App] 加入房间成功:', code)
      } catch (err) {
        error.value = err instanceof Error ? err.message : '加入房间失败'
        connectionStatus.value = 'error'
        console.error('[App] 加入房间失败:', err)
      }
    }
  }
  
  /**
   * 添加文件
   * @param files 文件列表
   */
  const addFiles = (files: File[]) => {
    const fileInfos: FileInfo[] = files.map(file => ({
      name: file.name,
      size: file.size,
      type: file.type,
      file
    }))
    
    selectedFiles.value.push(...fileInfos)
    updateTransferStats()
  }
  
  /**
   * 移除文件
   * @param index 文件索引
   */
  const removeFile = (index: number) => {
    selectedFiles.value.splice(index, 1)
    updateTransferStats()
  }
  
  /**
   * 清空文件列表
   */
  const clearFiles = () => {
    selectedFiles.value = []
    updateTransferStats()
  }
  
  /**
   * 开始发送文件
   */
  const startSendFiles = async () => {
    if (!webrtcService.value || !hasFiles.value) return
    
    try {
      transferStatus.value = 'transferring'
      transferStats.value.startTime = Date.now()
      
      const files = selectedFiles.value
        .map(f => f.file)
        .filter((f): f is File => f !== undefined)
      
      await webrtcService.value.sendFiles(files)
      
      transferStatus.value = 'completed'
      mode.value = 'complete'
    } catch (err) {
      transferStatus.value = 'failed'
      error.value = err instanceof Error ? err.message : '传输失败'
    }
  }
  
  /**
   * 处理接收到的数据（异步优化版本）
   * @param data 接收到的数据
   */
  const handleReceivedData = async (data: any) => {
    // 处理ping-pong消息
    if (data.type === 'ping') {
      webrtcService.value?.sendData({
        type: 'pong',
        timestamp: data.timestamp
      })
      return
    }
    
    if (data.type === 'pong') {
      // pong消息已在detectNetworkEnvironment中处理
      return
    }
    
    if (!fileReceiver.value) return
    
    switch (data.type) {
      case 'file-info':
        // 设置接收速度监控回调
        fileReceiver.value.setSpeedUpdateCallback((speed: number) => {
          transferStats.value.speed = speed * 1024 * 1024 // 转换为字节/秒
          updateReceiveProgress()
        })
        
        fileReceiver.value.handleFileInfo(data.files)
        receivedFiles.value = data.files
        transferStatus.value = 'transferring'
        transferStats.value.startTime = Date.now()
        updateTransferStats()
        console.log(`[App] 开始接收 ${data.files.length} 个文件`)
        break
        
      case 'file-chunk':
        try {
          // 异步处理文件块
          const isComplete = await fileReceiver.value.handleFileChunk(data)
          
          // 只更新进度，减少频繁的计算
          const progressMap = fileReceiver.value.getProgress()
          const totalProgress = Object.values(progressMap).reduce((sum, p) => sum + p, 0) / Math.max(Object.keys(progressMap).length, 1)
          transferStats.value.progress = totalProgress
          
          // 减少更新频率，避免性能瓶颈
          if (Date.now() - transferStats.value.startTime > 1000) { // 1秒后才开始更新
            updateReceiveProgress()
          }
          
          if (isComplete && transferStats.value.progress >= 100) {
            transferStatus.value = 'completed'
            mode.value = 'complete'
            console.log('[App] 文件接收完成')
          }
        } catch (error) {
          console.error('[App] 处理文件块失败:', error)
          setError('文件接收失败')
        }
        break
    }
  }

  /**
   * 更新接收进度和速度（优化版本）
   */
  const updateReceiveProgress = () => {
    if (!fileReceiver.value || transferStats.value.startTime === 0) return
    
    const now = Date.now()
    const elapsed = (now - transferStats.value.startTime) / 1000
    
    // 限制更新频率，避免过度计算
    if (elapsed < 0.5) return // 至少间隔500ms
    
    const progressMap = fileReceiver.value.getProgress()
    const totalProgress = Object.values(progressMap).reduce((sum, p) => sum + p, 0) / Math.max(Object.keys(progressMap).length, 1)
    const currentSpeed = fileReceiver.value.getCurrentSpeed()
    
    transferStats.value.progress = totalProgress
    transferStats.value.transferredSize = (transferStats.value.totalSize * totalProgress) / 100
    
    // 使用FileReceiver提供的实时速度
    if (currentSpeed > 0) {
      transferStats.value.speed = currentSpeed * 1024 * 1024 // 转换为字节/秒
    }
    
    // 计算剩余时间
    const remaining = transferStats.value.totalSize - transferStats.value.transferredSize
    transferStats.value.remainingTime = transferStats.value.speed > 0 ? remaining / transferStats.value.speed : 0
    
    // 减少日志输出频率
    if (elapsed > 2 && Math.floor(elapsed) % 3 === 0) { // 每3秒输出一次
      console.log(`[App] 接收进度: ${totalProgress.toFixed(1)}%, 速度: ${(currentSpeed).toFixed(2)} MB/s`)
    }
  }
  
  /**
   * 更新传输统计信息
   */
  const updateTransferStats = () => {
    const files = mode.value === 'send' ? selectedFiles.value : receivedFiles.value
    transferStats.value.totalFiles = files.length
    transferStats.value.totalSize = files.reduce((sum, file) => sum + file.size, 0)
  }
  
  /**
   * 更新传输速度
   */
  const updateTransferSpeed = () => {
    if (transferStats.value.startTime === 0) return
    
    const elapsed = (Date.now() - transferStats.value.startTime) / 1000
    const transferred = (transferStats.value.totalSize * transferStats.value.progress) / 100
    
    transferStats.value.transferredSize = transferred
    transferStats.value.speed = elapsed > 0 ? transferred / elapsed : 0
    
    const remaining = transferStats.value.totalSize - transferred
    transferStats.value.remainingTime = transferStats.value.speed > 0 ? remaining / transferStats.value.speed : 0
  }
  
  /**
   * 重置应用状态
   */
  const reset = () => {
    mode.value = 'home'
    connectionStatus.value = 'disconnected'
    transferStatus.value = 'idle'
    error.value = ''
    roomId.value = ''
    isInitiator.value = false
    selectedFiles.value = []
    receivedFiles.value = []
    
    transferStats.value = {
      totalFiles: 0,
      totalSize: 0,
      transferredSize: 0,
      progress: 0,
      speed: 0,
      remainingTime: 0,
      startTime: 0
    }
    
    if (webrtcService.value) {
      webrtcService.value.disconnect()
      webrtcService.value = null
    }
    
    if (fileReceiver.value) {
      fileReceiver.value.clear()
      fileReceiver.value = null
    }
  }
  
  /**
   * 设置错误信息
   * @param message 错误消息
   */
  const setError = (message: string) => {
    error.value = message
    connectionStatus.value = 'error'
  }
  
  /**
   * 清除错误信息
   */
  const clearError = () => {
    error.value = ''
    if (connectionStatus.value === 'error') {
      connectionStatus.value = 'disconnected'
    }
  }
  
  /**
   * 格式化文件大小
   * @param bytes 字节数
   * @returns 格式化后的大小字符串
   */
  const formatFileSize = (bytes: number): string => {
    if (bytes === 0) return '0 B'
    
    const k = 1024
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i]
  }
  
  /**
   * 格式化传输速度
   * @param bytesPerSecond 每秒字节数
   * @returns 格式化后的速度字符串
   */
  const formatSpeed = (bytesPerSecond: number): string => {
    return formatFileSize(bytesPerSecond) + '/s'
  }
  
  /**
   * 格式化剩余时间
   * @param seconds 秒数
   * @returns 格式化后的时间字符串
   */
  const formatTime = (seconds: number): string => {
    if (!isFinite(seconds) || seconds < 0) return '--'
    
    const hours = Math.floor(seconds / 3600)
    const minutes = Math.floor((seconds % 3600) / 60)
    const secs = Math.floor(seconds % 60)
    
    if (hours > 0) {
      return `${hours}:${minutes.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
    } else {
      return `${minutes}:${secs.toString().padStart(2, '0')}`
    }
  }
  
  return {
    // 状态
    mode,
    connectionStatus,
    transferStatus,
    error,
    roomId,
    isInitiator,
    selectedFiles,
    receivedFiles,
    transferStats,
    
    // 计算属性
    isConnected,
    isTransferring,
    hasFiles,
    formattedRoomId,
    
    // 方法
    createSendRoom,
    joinReceiveRoom,
    addFiles,
    removeFile,
    clearFiles,
    startSendFiles,
    reset,
    setError,
    clearError,
    formatFileSize,
    formatSpeed,
    formatTime
  }
})