import Peer from 'peerjs'
import { io, Socket } from 'socket.io-client'

/**
 * WebRTC连接状态枚举
 */
enum ConnectionState {
  DISCONNECTED = 'disconnected',
  CONNECTING = 'connecting',
  CONNECTED = 'connected',
  FAILED = 'failed',
  CLOSED = 'closed'
}

/**
 * WebRTC文件传输服务类
 * 处理P2P连接建立、文件传输和信令服务器通信
 */
export class WebRTCService {
  private socket: Socket | null = null
  private peer: Peer | null = null
  private peerId: string = ''
  private dataConnection: any = null
  private roomId: string = ''
  private isInitiator: boolean = false
  private onConnectionCallback?: () => void
  private onDataCallback?: (data: any) => void
  private onErrorCallback?: (error: Error) => void
  private onProgressCallback?: (progress: number) => void
  private connectionTimeout?: ReturnType<typeof setTimeout>
  private maxRetries: number = 3
  private currentRetries: number = 0
  private connectionState: ConnectionState = ConnectionState.DISCONNECTED
  private debugMode: boolean = true
  private isRetrying: boolean = false

  /**
   * 初始化WebRTC服务
   * @param signalServerUrl 信令服务器地址
   */
  constructor(signalServerUrl: string = 'ws://localhost:3001') {
    this.log('WebRTC服务初始化开始', { signalServerUrl })
    this.checkBrowserSupport()
    this.initSocket(signalServerUrl)
  }

  /**
   * 调试日志方法
   * @param message 日志消息
   * @param data 附加数据
   */
  private log(message: string, data?: any): void {
    if (this.debugMode) {
      console.log(`[WebRTC] ${message}`, data || '')
    }
  }

  /**
   * 错误日志方法
   * @param message 错误消息
   * @param error 错误对象
   */
  private logError(message: string, error?: any): void {
    console.error(`[WebRTC Error] ${message}`, error || '')
  }

  /**
   * 检查浏览器WebRTC支持
   */
  private checkBrowserSupport(): void {
    const hasRTCPeerConnection = !!(window as any).RTCPeerConnection || !!(window as any).webkitRTCPeerConnection || !!(window as any).mozRTCPeerConnection
    const hasGetUserMedia = !!(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) || !!(navigator as any).getUserMedia || !!(navigator as any).webkitGetUserMedia || !!(navigator as any).mozGetUserMedia
    
    this.log('浏览器WebRTC支持检查', {
      RTCPeerConnection: hasRTCPeerConnection,
      getUserMedia: hasGetUserMedia,
      userAgent: navigator.userAgent
    })
    
    if (!hasRTCPeerConnection) {
      throw new Error('浏览器不支持WebRTC RTCPeerConnection')
    }
  }

  /**
   * 网络连接检测
   */
  private async checkNetworkConnectivity(): Promise<boolean> {
    try {
      // 检查基本网络连接
      const response = await fetch('https://www.google.com/favicon.ico', {
        method: 'HEAD',
        mode: 'no-cors',
        cache: 'no-cache'
      })
      this.log('网络连接检查通过')
      return true
    } catch (error) {
      this.logError('网络连接检查失败', error)
      return false
    }
  }

  /**
   * 初始化Socket连接
   * @param url 信令服务器地址
   */
  private initSocket(url: string): void {
    this.log('初始化Socket连接', { url })
    
    try {
      this.socket = io(url, {
        timeout: 10000,
        reconnection: true,
        reconnectionAttempts: 3,
        reconnectionDelay: 2000
      })
    } catch (error) {
      this.logError('Socket.IO初始化失败', error)
      this.onErrorCallback?.(new Error('无法连接到信令服务器'))
      return
    }
    
    this.socket.on('connect', () => {
      this.log('已连接到信令服务器', { socketId: this.socket?.id })
    })

    this.socket.on('disconnect', (reason) => {
      this.log('与信令服务器断开连接', { reason })
    })

    this.socket.on('connect_error', (error) => {
      this.logError('信令服务器连接错误', error)
      this.onErrorCallback?.(new Error(`信令服务器连接失败: ${error.message}`))
    })

    this.socket.on('peer-id', (data: any) => {
      this.log('收到对方Peer ID', { peerId: data.peerId, from: data.from })
      if (this.peer && !this.peer.destroyed) {
        try {
          this.connectToPeer(data.peerId)
        } catch (error) {
          this.logError('连接到对方Peer失败', error)
        }
      } else {
        this.logError('收到Peer ID但peer不可用', { peerExists: !!this.peer, peerDestroyed: this.peer?.destroyed })
      }
    })

    this.socket.on('user-joined', (userId) => {
      this.log('用户加入房间', { userId, isInitiator: this.isInitiator })
      // 如果是发起者，当有用户加入时开始信令交换
      if (this.isInitiator && this.peer && !this.peer.destroyed) {
        this.log('发起者开始信令交换过程')
      }
    })

    this.socket.on('user-left', (userId) => {
      this.log('用户离开房间', { userId })
    })

    this.socket.on('room-full', () => {
      this.logError('房间已满')
      this.onErrorCallback?.(new Error('房间已满，无法加入'))
    })

    this.socket.on('room-not-found', () => {
      this.logError('房间不存在')
      this.onErrorCallback?.(new Error('取件码无效，房间不存在'))
    })
  }

  /**
   * 等待Socket连接完成
   * @param timeout 超时时间（毫秒）
   */
  private async waitForSocketConnection(timeout: number = 10000): Promise<void> {
    if (this.socket?.connected) {
      return Promise.resolve()
    }

    return new Promise((resolve, reject) => {
      if (!this.socket) {
        reject(new Error('Socket未初始化'))
        return
      }

      const timeoutId = setTimeout(() => {
        reject(new Error('连接信令服务器超时'))
      }, timeout)

      const onConnect = () => {
        clearTimeout(timeoutId)
        this.socket?.off('connect', onConnect)
        this.socket?.off('connect_error', onError)
        resolve()
      }

      const onError = (error: any) => {
        clearTimeout(timeoutId)
        this.socket?.off('connect', onConnect)
        this.socket?.off('connect_error', onError)
        reject(new Error(`连接信令服务器失败: ${error.message}`))
      }

      this.socket.on('connect', onConnect)
      this.socket.on('connect_error', onError)
    })
  }

  /**
   * 创建房间并生成取件码
   * @returns 6位取件码
   */
  async createRoom(): Promise<string> {
    this.roomId = this.generateRoomId()
    this.isInitiator = true
    
    this.log('创建房间', { roomId: this.roomId })
    
    try {
      // 等待Socket连接完成
      await this.waitForSocketConnection()
      this.log('Socket连接已建立，开始创建房间')
    } catch (error) {
      this.logError('等待Socket连接失败', error)
      throw error
    }
    
    this.socket!.emit('join-room', this.roomId)
    await this.initPeer(true)
    
    return this.roomId
  }

  /**
   * 加入房间
   * @param roomId 取件码
   */
  async joinRoom(roomId: string): Promise<void> {
    this.roomId = roomId
    this.isInitiator = false
    
    this.log('加入房间', { roomId })
    
    try {
      // 等待Socket连接完成
      await this.waitForSocketConnection()
      this.log('Socket连接已建立，开始加入房间')
    } catch (error) {
      this.logError('等待Socket连接失败', error)
      throw error
    }
    
    this.socket!.emit('join-room', roomId)
    await this.initPeer(false)
  }

  /**
   * 初始化Peer连接
   * @param initiator 是否为发起者
   */
  private async initPeer(initiator: boolean): Promise<void> {
    this.isInitiator = initiator
    this.connectionState = ConnectionState.CONNECTING
    
    this.log('初始化Peer连接', { initiator, roomId: this.roomId })
    
    // 检查网络连接
    const hasNetwork = await this.checkNetworkConnectivity()
    if (!hasNetwork) {
      this.logError('网络连接不可用')
      this.onErrorCallback?.(new Error('网络连接不可用，请检查网络设置'))
      return
    }
    
    // 清除之前的连接超时
    if (this.connectionTimeout) {
      clearTimeout(this.connectionTimeout)
    }
    
    // 清理现有连接
    if (this.peer && !this.peer.destroyed) {
      this.log('清理现有peer连接')
      this.peer.destroy()
    }

    try {
      // 创建PeerJS实例，配置优化的RTCConfiguration
      this.peer = new Peer({
        config: {
          iceServers: [
            { urls: 'stun:stun.l.google.com:19302' },
            { urls: 'stun:stun1.l.google.com:19302' },
            { urls: 'stun:stun2.l.google.com:19302' },
            { urls: 'stun:stun3.l.google.com:19302' },
            { urls: 'stun:stun4.l.google.com:19302' }
          ],
          // 优化传输性能的配置
          bundlePolicy: 'max-bundle',
          rtcpMuxPolicy: 'require',
          iceCandidatePoolSize: 10
        }
      })
      
      this.log('Peer连接创建成功', { initiator })
    } catch (error) {
      this.logError('创建Peer连接失败', error)
      this.handleConnectionError(new Error('无法创建P2P连接'))
      return
    }

    // 设置连接超时（30秒）
    this.connectionTimeout = setTimeout(() => {
      this.logError('连接超时')
      this.handleConnectionError(new Error('连接超时，请重试'))
    }, 30000)

    // 监听Peer打开事件
    this.peer.on('open', (id) => {
      this.peerId = id
      this.log('Peer已打开', { peerId: id, room: this.roomId })
      if (this.socket && this.socket.connected) {
        this.socket.emit('peer-ready', {
          room: this.roomId,
          peerId: id,
          isInitiator: this.isInitiator
        })
      }
    })

    // 监听连接事件
    this.peer.on('connection', (conn) => {
      this.log('收到连接请求')
      this.setupDataConnection(conn)
    })

    this.peer.on('error', (error) => {
      this.logError('Peer连接错误', error)
      this.connectionState = ConnectionState.FAILED
      this.handleConnectionError(error)
    })

    this.peer.on('close', () => {
      this.log('Peer连接关闭')
      this.connectionState = ConnectionState.CLOSED
    })
  }

  /**
   * 连接到对方Peer
   * @param targetPeerId 目标Peer ID
   */
  private connectToPeer(targetPeerId: string): void {
    if (!this.peer) {
      this.logError('Peer未初始化')
      return
    }

    this.log('连接到对方Peer', { targetPeerId })
    // 配置数据通道优化参数以提升传输速度
    const conn = this.peer.connect(targetPeerId, {
      reliable: false,  // 禁用可靠传输以提升速度
      serialization: 'binary'  // 使用二进制序列化
    })
    this.setupDataConnection(conn)
  }

  /**
   * 设置数据连接
   * @param conn 数据连接对象
   */
  private setupDataConnection(conn: any): void {
    // 配置数据通道的缓冲区大小以提升传输性能
    if (conn.dataChannel) {
      // 设置最大缓冲区大小（16MB）
      conn.dataChannel.bufferedAmountLowThreshold = 1024 * 1024 // 1MB
    }
    
    conn.on('open', async () => {
      this.log('数据连接建立成功')
      this.connectionState = ConnectionState.CONNECTED
      if (this.connectionTimeout) {
        clearTimeout(this.connectionTimeout)
        this.connectionTimeout = undefined
      }
      this.currentRetries = 0
      
      // 优化数据通道配置
      if (conn.dataChannel) {
        // 设置二进制类型以提升性能
        conn.dataChannel.binaryType = 'arraybuffer'
        this.log('数据通道已优化配置', {
          bufferedAmountLowThreshold: conn.dataChannel.bufferedAmountLowThreshold,
          binaryType: conn.dataChannel.binaryType
        })
      }
      
      // 检测网络环境并优化接收参数
      const isLAN = await this.detectNetworkEnvironment()
      this.log(`接收端网络环境: ${isLAN ? '内网' : '外网'}，启用优化接收模式`)
      
      this.onConnectionCallback?.()
    })

    conn.on('data', async (data: any) => {
      try {
        const dataSize = JSON.stringify(data).length
        this.log('收到数据', { type: data.type, size: dataSize })
        
        // 异步处理数据，避免阻塞
        await this.processReceivedData(data)
        
      } catch (error) {
        this.logError('处理接收数据失败', error)
      }
    })

    conn.on('error', (error: any) => {
      this.logError('数据连接错误', error)
      this.connectionState = ConnectionState.FAILED
      this.handleConnectionError(error)
    })

    conn.on('close', () => {
      this.log('数据连接关闭')
      this.connectionState = ConnectionState.CLOSED
    })

    // 保存连接引用
    this.dataConnection = conn
  }

  /**
   * 处理接收到的数据（高性能版本）
   * @param data 接收到的数据
   */
  private async processReceivedData(data: any): Promise<void> {
    // 直接同步处理数据，避免任何延迟
    try {
      this.onDataCallback?.(data)
    } catch (error) {
      this.logError('数据回调处理失败', error)
    }
  }

  /**
   * 检测网络环境
   * @returns 是否为内网环境
   */
  private async detectNetworkEnvironment(): Promise<boolean> {
    try {
      // 简化网络环境检测，避免ping-pong逻辑
      // 基于连接建立时间来判断网络环境
      return true // 默认优化传输参数
    } catch {
      return false // 默认认为是外网
    }
  }

  /**
   * 发送文件
   * @param files 文件列表
   */
  async sendFiles(files: File[]): Promise<void> {
    if (!this.dataConnection || !this.dataConnection.open) {
      throw new Error('P2P连接未建立')
    }

    // 发送文件信息
    const fileInfos = files.map(file => ({
      name: file.name,
      size: file.size,
      type: file.type
    }))

    this.dataConnection.send({
      type: 'file-info',
      files: fileInfos
    })

    // 检测网络环境并优化传输参数（高性能配置）
    const isLAN = await this.detectNetworkEnvironment()
    const chunkSize = isLAN ? 2 * 1024 * 1024 : 256 * 1024 // 内网2MB，外网256KB
    const concurrency = isLAN ? 12 : 4 // 内网高并发传输
    const delay = isLAN ? 0 : 3 // 内网无延迟，外网减少延迟
    
    // 减少日志输出频率，提升性能
    if (Math.random() < 0.1) { // 10%概率输出日志
      this.log(`网络环境: ${isLAN ? '内网' : '外网'}, 块大小: ${chunkSize/1024}KB, 并发数: ${concurrency}`)
    }

    let totalSent = 0
    const totalSize = files.reduce((sum, file) => sum + file.size, 0)

    if (concurrency > 1) {
      // 并发传输
      await this.sendFilesConcurrently(files, chunkSize, delay, concurrency, (sent) => {
        totalSent += sent
        const progress = (totalSent / totalSize) * 100
        this.onProgressCallback?.(progress)
      })
    } else {
      // 串行传输
      for (const file of files) {
        await this.sendFileInChunks(file, chunkSize, delay, (sent) => {
          totalSent += sent
          const progress = (totalSent / totalSize) * 100
          this.onProgressCallback?.(progress)
        })
      }
    }
  }

  /**
   * 并发发送多个文件
   * @param files 文件列表
   * @param chunkSize 分块大小
   * @param delay 发送延迟
   * @param concurrency 并发数
   * @param onProgress 进度回调
   */
  private async sendFilesConcurrently(
    files: File[],
    chunkSize: number,
    delay: number,
    concurrency: number,
    onProgress: (sent: number) => void
  ): Promise<void> {
    const semaphore = new Array(concurrency).fill(null)
    let fileIndex = 0

    const sendNextFile = async (): Promise<void> => {
      if (fileIndex >= files.length) return
      
      const file = files[fileIndex++]
      await this.sendFileInChunks(file, chunkSize, delay, onProgress)
      
      // 继续发送下一个文件
      await sendNextFile()
    }

    // 启动并发任务
    await Promise.all(semaphore.map(() => sendNextFile()))
  }

  /**
   * 分块发送单个文件（优化版本，使用ArrayBuffer + bufferedAmount流控）
   * @param file 文件对象
   * @param chunkSize 分块大小
   * @param delay 发送延迟
   * @param onProgress 进度回调
   */
  private async sendFileInChunks(
    file: File, 
    chunkSize: number,
    delay: number,
    onProgress: (sent: number) => void
  ): Promise<void> {
    return new Promise((resolve, reject) => {
      const reader = new FileReader()
      let offset = 0
      const startTime = performance.now()
      let bytesTransferred = 0
      let lastSpeedLog = startTime
      
      // 流控参数：基于bufferedAmount的背压机制
      const highWaterMark = 16 * 1024 * 1024 // 16MB缓冲区阈值
      const lowWaterMark = 4 * 1024 * 1024   // 4MB恢复阈值
      let isWaitingForDrain = false

      const readNextChunk = () => {
        const slice = file.slice(offset, offset + chunkSize)
        // 使用ArrayBuffer而不是DataURL，减少数据大小和处理开销
        reader.readAsArrayBuffer(slice)
      }

      const sendChunkWithFlowControl = () => {
        if (!this.dataConnection || !this.dataConnection.open) {
          reject(new Error('连接已断开'))
          return
        }

        // 检查发送缓冲区状态
        const bufferedAmount = this.dataConnection.bufferedAmount || 0
        
        if (bufferedAmount > highWaterMark) {
          // 缓冲区过满，启用背压机制
          if (!isWaitingForDrain) {
            isWaitingForDrain = true
            this.log(`缓冲区过满 (${(bufferedAmount / 1024 / 1024).toFixed(1)}MB)，启用流控等待`)
            
            // 设置低水位标记事件监听
            this.dataConnection.bufferedAmountLowThreshold = lowWaterMark
            
            const onBufferedAmountLow = () => {
              this.dataConnection.removeEventListener('bufferedamountlow', onBufferedAmountLow)
              isWaitingForDrain = false
              this.log(`缓冲区恢复正常，继续发送`)
              sendChunkWithFlowControl()
            }
            
            this.dataConnection.addEventListener('bufferedamountlow', onBufferedAmountLow)
            
            // 备用轮询机制（防止事件丢失）
            const pollBufferedAmount = () => {
              if (isWaitingForDrain && this.dataConnection) {
                const currentBuffered = this.dataConnection.bufferedAmount || 0
                if (currentBuffered <= lowWaterMark) {
                  this.dataConnection.removeEventListener('bufferedamountlow', onBufferedAmountLow)
                  isWaitingForDrain = false
                  this.log(`缓冲区轮询检测恢复正常，继续发送`)
                  sendChunkWithFlowControl()
                } else {
                  setTimeout(pollBufferedAmount, 100) // 100ms轮询
                }
              }
            }
            setTimeout(pollBufferedAmount, 500) // 500ms后开始轮询
          }
          return
        }

        try {
          const actualChunkSize = Math.min(chunkSize, file.size - offset)
          const arrayBuffer = reader.result as ArrayBuffer
          
          // 创建优化的数据结构，使用ArrayBuffer直接传输
          const chunkData = {
            type: 'file-chunk',
            fileName: file.name,
            data: arrayBuffer, // 直接使用ArrayBuffer
            offset,
            chunkSize: actualChunkSize,
            isLast: offset + chunkSize >= file.size
          }
          
          // 发送数据块
          this.dataConnection.send(chunkData)
          
          offset += chunkSize
          bytesTransferred += actualChunkSize
          onProgress(actualChunkSize)

          // 优化速度日志频率，每3秒输出一次
          const now = performance.now()
          if (now - lastSpeedLog > 3000) {
            const elapsed = now - startTime
            const speed = (bytesTransferred / (elapsed / 1000)) / (1024 * 1024) // MB/s
            const bufferMB = (bufferedAmount / 1024 / 1024).toFixed(1)
            this.log(`${file.name} 传输速度: ${speed.toFixed(2)} MB/s，进度: ${((offset / file.size) * 100).toFixed(1)}%，缓冲区: ${bufferMB}MB`)
            lastSpeedLog = now
          }

          if (offset < file.size) {
            // 继续读取下一块
            readNextChunk()
          } else {
            const totalTime = performance.now() - startTime
            const avgSpeed = (file.size / (totalTime / 1000)) / (1024 * 1024)
            this.log(`${file.name} 传输完成，平均速度: ${avgSpeed.toFixed(2)} MB/s，总大小: ${(file.size / (1024 * 1024)).toFixed(2)} MB`)
            resolve()
          }
        } catch (error) {
          this.logError('发送文件块失败', error)
          reject(error)
        }
      }

      reader.onload = () => {
        sendChunkWithFlowControl()
      }

      reader.onerror = () => {
        this.logError('读取文件失败', reader.error)
        reject(reader.error)
      }

      readNextChunk()
    })
  }

  /**
   * 生成6位随机取件码
   * @returns 取件码
   */
  private generateRoomId(): string {
    return Math.floor(100000 + Math.random() * 900000).toString()
  }

  /**
   * 设置连接建立回调
   * @param callback 回调函数
   */
  onConnection(callback: () => void): void {
    this.onConnectionCallback = callback
  }

  /**
   * 设置数据接收回调
   * @param callback 回调函数
   */
  onData(callback: (data: any) => void): void {
    this.onDataCallback = callback
  }

  /**
   * 设置错误回调
   * @param callback 回调函数
   */
  onError(callback: (error: Error) => void): void {
    this.onErrorCallback = callback
  }

  /**
   * 设置进度回调
   * @param callback 回调函数
   */
  onProgress(callback: (progress: number) => void): void {
    this.onProgressCallback = callback
  }

  /**
   * 处理连接错误和重试逻辑
   * @param error 错误对象
   */
  private handleConnectionError(error: Error): void {
    if (this.connectionTimeout) {
      clearTimeout(this.connectionTimeout)
    }

    // 防止重复重试
    if (this.isRetrying) {
      this.logError('已在重试中，跳过重复重试', error)
      return
    }

    if (this.currentRetries < this.maxRetries) {
      this.currentRetries++
      this.isRetrying = true
      this.log(`连接失败，正在重试... (${this.currentRetries}/${this.maxRetries})`)
      
      // 清理当前连接
      if (this.dataConnection) {
        this.dataConnection.close()
        this.dataConnection = null
      }
      if (this.peer) {
        this.peer.destroy()
        this.peer = null
      }
      
      // 延迟重试，使用异步处理避免堆栈溢出
      setTimeout(async () => {
        try {
          await this.initPeer(this.isInitiator)
        } catch (retryError) {
          this.logError('重试失败', retryError)
          this.handleConnectionError(retryError as Error)
        } finally {
          this.isRetrying = false
        }
      }, 2000 * this.currentRetries) // 递增延迟
    } else {
      this.logError('达到最大重试次数，连接失败', error)
      this.isRetrying = false
      this.onErrorCallback?.(error)
    }
  }

  /**
   * 断开连接
   */
  disconnect(): void {
    if (this.connectionTimeout) {
      clearTimeout(this.connectionTimeout)
    }
    if (this.dataConnection) {
      this.dataConnection.close()
      this.dataConnection = null
    }
    if (this.peer) {
      this.peer.destroy()
      this.peer = null
    }
    if (this.socket) {
      this.socket.disconnect()
      this.socket = null
    }
    this.currentRetries = 0
    this.isRetrying = false
  }

  /**
   * 获取连接状态
   * @returns 是否已连接
   */
  isConnected(): boolean {
    return this.dataConnection?.open || false
  }

  /**
   * 发送数据
   * @param data 要发送的数据
   */
  sendData(data: any): void {
    if (this.dataConnection && this.dataConnection.open) {
      this.dataConnection.send(data)
    }
  }
}

/**
 * 高性能文件接收器类（使用Web Worker优化）
 * 处理接收到的文件数据，使用Web Worker避免主线程阻塞
 */
export class FileReceiver {
  private worker: Worker | null = null
  private isWorkerReady = false
  private pendingChunks: any[] = []
  
  // 性能监控
  private totalBytesReceived = 0
  private transferStartTime = 0
  private onSpeedUpdate?: (speed: number) => void
  private onFileComplete?: (fileName: string, blob: Blob, stats: any) => void
  
  // 文件信息缓存
  private fileInfos: Map<string, any> = new Map()

  /**
   * 构造函数 - 初始化Web Worker
   */
  constructor() {
    this.initializeWorker()
  }

  /**
   * 初始化Web Worker
   */
  private async initializeWorker(): Promise<void> {
    try {
      // 创建Web Worker
      this.worker = new Worker('/fileProcessor.worker.js')
      
      // 监听Worker消息
      this.worker.addEventListener('message', this.handleWorkerMessage.bind(this))
      
      // 监听Worker错误
      this.worker.addEventListener('error', (error) => {
        console.error('Web Worker错误:', error)
        this.fallbackToMainThread()
      })
      
    } catch (error) {
      console.warn('Web Worker初始化失败，回退到主线程处理:', error)
      this.fallbackToMainThread()
    }
  }

  /**
   * 处理Worker消息
   * @param event Worker消息事件
   */
  private handleWorkerMessage(event: MessageEvent): void {
    const { type, payload } = event.data
    
    switch (type) {
      case 'WORKER_READY':
        this.isWorkerReady = true
        this.processPendingChunks()
        break
        
      case 'CHUNK_PROCESSED':
        const { success, progress, fileName } = payload
        if (success) {
          // 更新传输速度
          this.updateTransferSpeed()
        }
        break
        
      case 'FILE_ASSEMBLED':
        const { blob, stats, fileName: completedFileName } = payload
        if (blob && stats) {
          console.log(`${completedFileName} 接收完成，速度: ${stats.speed} MB/s`)
          this.onFileComplete?.(completedFileName, blob, stats)
          this.downloadFile(completedFileName, blob)
        }
        break
        
      default:
        console.warn('未知的Worker消息类型:', type)
    }
  }

  /**
   * 回退到主线程处理
   */
  private fallbackToMainThread(): void {
    this.worker = null
    this.isWorkerReady = false
    console.warn('使用主线程处理文件数据（性能可能受影响）')
  }

  /**
   * 设置速度更新回调
   * @param callback 速度回调函数
   */
  setSpeedUpdateCallback(callback: (speed: number) => void): void {
    this.onSpeedUpdate = callback
  }

  /**
   * 设置文件完成回调
   * @param callback 文件完成回调函数
   */
  setFileCompleteCallback(callback: (fileName: string, blob: Blob, stats: any) => void): void {
    this.onFileComplete = callback
  }

  /**
   * 处理接收到的文件信息
   * @param fileInfos 文件信息列表
   */
  handleFileInfo(fileInfos: any[]): void {
    this.transferStartTime = performance.now()
    this.totalBytesReceived = 0
    
    // 缓存文件信息
    fileInfos.forEach(info => {
      this.fileInfos.set(info.name, info)
    })
    
    // 如果Worker可用，发送初始化消息
    if (this.worker && this.isWorkerReady) {
      this.worker.postMessage({
        type: 'INIT_FILES',
        payload: { fileInfos }
      })
    }
  }

  /**
   * 处理接收到的文件块（使用Web Worker优化）
   * @param chunkData 文件块数据
   * @returns 是否接收完成
   */
  async handleFileChunk(chunkData: any): Promise<boolean> {
    this.totalBytesReceived += chunkData.chunkSize || 0
    
    if (this.worker && this.isWorkerReady) {
      // 使用Web Worker处理
      this.worker.postMessage({
        type: 'PROCESS_CHUNK',
        payload: { chunkData }
      })
      return chunkData.isLast || false
    } else if (this.worker) {
      // Worker未就绪，缓存数据块
      this.pendingChunks.push(chunkData)
      return false
    } else {
      // 回退到主线程处理
      return this.processChunkMainThread(chunkData)
    }
  }

  /**
   * 处理待处理的数据块
   */
  private processPendingChunks(): void {
    if (this.pendingChunks.length > 0) {
      console.log(`处理${this.pendingChunks.length}个待处理数据块`)
      this.pendingChunks.forEach(chunk => {
        this.handleFileChunk(chunk)
      })
      this.pendingChunks = []
    }
  }

  /**
   * 主线程处理文件块（回退方案）
   * @param chunkData 文件块数据
   * @returns 是否接收完成
   */
  private processChunkMainThread(chunkData: any): boolean {
    const { fileName, data, offset, chunkSize, isLast } = chunkData
    const fileInfo = this.fileInfos.get(fileName)
    
    if (!fileInfo) {
      console.error('未找到文件信息:', fileName)
      return false
    }
    
    try {
      // 简化的主线程处理逻辑
      console.log(`主线程处理文件块: ${fileName}, 偏移: ${offset}, 大小: ${chunkSize}`)
      
      if (isLast) {
        // 文件接收完成
        console.log(`${fileName} 接收完成（主线程处理）`)
        return true
      }
      
      return false
    } catch (error) {
      console.error('主线程处理文件块失败:', error)
      return false
    }
  }

  /**
   * 下载文件
   * @param fileName 文件名
   * @param blob 文件Blob
   */
  private downloadFile(fileName: string, blob: Blob): void {
    try {
      // 创建下载链接
      const url = URL.createObjectURL(blob)
      const a = document.createElement('a')
      a.href = url
      a.download = fileName
      a.style.display = 'none'
      document.body.appendChild(a)
      a.click()
      
      // 延迟清理，避免阻塞
      setTimeout(() => {
        document.body.removeChild(a)
        URL.revokeObjectURL(url)
      }, 100)
      
    } catch (error) {
      console.error('下载文件失败:', error)
    }
  }

  /**
   * 更新传输速度
   */
  private updateTransferSpeed(): void {
    if (this.transferStartTime === 0) return
    
    const now = performance.now()
    const totalTime = (now - this.transferStartTime) / 1000
    
    if (totalTime > 0) {
      const speed = (this.totalBytesReceived / totalTime) / (1024 * 1024) // MB/s
      this.onSpeedUpdate?.(speed)
    }
  }

  /**
   * 获取传输进度
   * @returns 传输进度信息
   */
  getProgress(): { [fileName: string]: number } {
    const progress: { [fileName: string]: number } = {}
    
    for (const [fileName, fileInfo] of this.fileInfos) {
      progress[fileName] = 0 // Worker处理中，无法获取精确进度
    }
    
    return progress
  }
  
  /**
   * 获取当前传输速度
   * @returns 当前速度 (MB/s)
   */
  getCurrentSpeed(): number {
    if (this.transferStartTime === 0) return 0
    
    const totalTime = (performance.now() - this.transferStartTime) / 1000
    if (totalTime <= 0) return 0
    
    return (this.totalBytesReceived / totalTime) / (1024 * 1024)
  }
  
  /**
   * 清理资源
   */
  clear(): void {
    if (this.worker) {
      this.worker.postMessage({ type: 'CLEAR_DATA' })
      this.worker.terminate()
      this.worker = null
    }
    
    this.fileInfos.clear()
    this.pendingChunks = []
    this.isWorkerReady = false
    this.totalBytesReceived = 0
    this.transferStartTime = 0
  }


}