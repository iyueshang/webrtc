const express = require('express')
const { createServer } = require('http')
const { Server } = require('socket.io')
const cors = require('cors')

/**
 * WebRTC信令服务器
 * 用于建立P2P连接的信令交换和房间管理
 */
class SignalingServer {
  constructor() {
    this.app = express()
    this.server = createServer(this.app)
    this.io = new Server(this.server, {
      cors: {
        origin: "*",
        methods: ["GET", "POST"]
      }
    })
    
    // 房间管理：存储每个房间的连接信息
    this.rooms = new Map()
    
    this.setupMiddleware()
    this.setupSocketHandlers()
  }

  /**
   * 设置Express中间件
   */
  setupMiddleware() {
    this.app.use(cors())
    this.app.use(express.json())
    
    // 健康检查端点
    this.app.get('/health', (req, res) => {
      res.json({ status: 'ok', timestamp: new Date().toISOString() })
    })
  }

  /**
   * 设置Socket.IO事件处理器
   */
  setupSocketHandlers() {
    this.io.on('connection', (socket) => {
      console.log(`客户端连接: ${socket.id}`)

      // 加入房间事件
      socket.on('join-room', (roomId) => {
        this.handleJoinRoom(socket, roomId)
      })

      // 信令数据转发事件
      socket.on('signal', (data) => {
        this.handleSignal(socket, data)
      })

      // PeerJS准备就绪事件
      socket.on('peer-ready', (data) => {
        this.handlePeerReady(socket, data)
      })

      // 断开连接事件
      socket.on('disconnect', () => {
        this.handleDisconnect(socket)
      })
    })
  }

  /**
   * 处理加入房间请求
   * @param {Socket} socket - 客户端socket连接
   * @param {string} roomId - 房间ID（取件码）
   */
  handleJoinRoom(socket, roomId) {
    console.log(`客户端 ${socket.id} 尝试加入房间: ${roomId}`)
    
    // 检查房间是否存在
    if (!this.rooms.has(roomId)) {
      // 创建新房间
      this.rooms.set(roomId, {
        clients: [socket.id],
        createdAt: new Date()
      })
      socket.join(roomId)
      socket.roomId = roomId
      console.log(`房间 ${roomId} 已创建，发送者: ${socket.id}`)
      return
    }

    const room = this.rooms.get(roomId)
    
    // 检查房间是否已满（最多2个客户端）
    if (room.clients.length >= 2) {
      socket.emit('room-full')
      console.log(`房间 ${roomId} 已满，拒绝客户端: ${socket.id}`)
      return
    }

    // 加入现有房间
    room.clients.push(socket.id)
    socket.join(roomId)
    socket.roomId = roomId
    
    console.log(`客户端 ${socket.id} 已加入房间 ${roomId}，当前人数: ${room.clients.length}`)
    
    // 通知房间内的其他客户端有新用户加入
    socket.to(roomId).emit('user-joined', socket.id)
  }

  /**
   * 处理信令数据转发
   * @param {Socket} socket - 发送方socket连接
   * @param {Object} data - 信令数据
   */
  handleSignal(socket, data) {
    const { room, signal } = data
    
    if (!room || !this.rooms.has(room)) {
      socket.emit('room-not-found')
      return
    }

    // 转发信令数据给房间内的其他客户端
    socket.to(room).emit('signal', {
      signal,
      from: socket.id
    })
    
    console.log(`转发信令数据从 ${socket.id} 到房间 ${room}`)
  }

  /**
   * 处理PeerJS准备就绪事件
   * @param {Socket} socket - 发送方socket连接
   * @param {Object} data - Peer数据
   */
  handlePeerReady(socket, data) {
    const { room, peerId, isInitiator } = data
    
    if (!room || !this.rooms.has(room)) {
      socket.emit('room-not-found')
      return
    }

    console.log(`Peer ${peerId} 在房间 ${room} 准备就绪，发起者: ${isInitiator}`)
    
    // 将peer ID转发给房间内的其他客户端
    socket.to(room).emit('peer-id', {
      peerId,
      from: socket.id,
      isInitiator
    })
  }

  /**
   * 处理客户端断开连接
   * @param {Socket} socket - 断开的socket连接
   */
  handleDisconnect(socket) {
    console.log(`客户端断开连接: ${socket.id}`)
    
    const roomId = socket.roomId
    if (roomId && this.rooms.has(roomId)) {
      const room = this.rooms.get(roomId)
      
      // 从房间中移除客户端
      room.clients = room.clients.filter(id => id !== socket.id)
      
      // 通知房间内其他客户端有用户离开
      socket.to(roomId).emit('user-left', socket.id)
      
      // 如果房间为空，删除房间
      if (room.clients.length === 0) {
        this.rooms.delete(roomId)
        console.log(`房间 ${roomId} 已删除（无活跃用户）`)
      } else {
        console.log(`房间 ${roomId} 剩余用户: ${room.clients.length}`)
      }
    }
  }

  /**
   * 启动服务器
   * @param {number} port - 监听端口
   */
  start(port = 3001) {
    this.server.listen(port, () => {
      console.log(`🚀 WebRTC信令服务器启动成功`)
      console.log(`📡 Socket.IO服务运行在: http://localhost:${port}`)
      console.log(`🏥 健康检查端点: http://localhost:${port}/health`)
      console.log(`📊 当前活跃房间数: ${this.rooms.size}`)
    })

    // 定期清理过期房间（超过1小时无活动）
    setInterval(() => {
      this.cleanupExpiredRooms()
    }, 60 * 60 * 1000) // 每小时执行一次
  }

  /**
   * 清理过期房间
   */
  cleanupExpiredRooms() {
    const now = new Date()
    const expiredRooms = []
    
    this.rooms.forEach((room, roomId) => {
      const hoursSinceCreated = (now - room.createdAt) / (1000 * 60 * 60)
      if (hoursSinceCreated > 1) {
        expiredRooms.push(roomId)
      }
    })
    
    expiredRooms.forEach(roomId => {
      this.rooms.delete(roomId)
      console.log(`清理过期房间: ${roomId}`)
    })
    
    if (expiredRooms.length > 0) {
      console.log(`清理了 ${expiredRooms.length} 个过期房间`)
    }
  }
}

// 启动信令服务器
const signalingServer = new SignalingServer()
signalingServer.start()

// 优雅关闭处理
process.on('SIGTERM', () => {
  console.log('收到SIGTERM信号，正在关闭服务器...')
  process.exit(0)
})

process.on('SIGINT', () => {
  console.log('收到SIGINT信号，正在关闭服务器...')
  process.exit(0)
})