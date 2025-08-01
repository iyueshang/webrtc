/**
 * 文件处理Web Worker
 * 用于在后台线程处理文件数据，避免阻塞主线程
 */

// 文件数据存储
const fileBuffers = new Map()

/**
 * 高效的Base64解码
 * @param {string} base64 Base64字符串
 * @returns {Uint8Array} 解码后的Uint8Array
 */
function fastBase64Decode(base64) {
  const binaryString = atob(base64)
  const bytes = new Uint8Array(binaryString.length)
  
  // 使用批量操作优化性能
  const chunkSize = 1024
  for (let i = 0; i < binaryString.length; i += chunkSize) {
    const end = Math.min(i + chunkSize, binaryString.length)
    for (let j = i; j < end; j++) {
      bytes[j] = binaryString.charCodeAt(j)
    }
  }
  
  return bytes
}

/**
 * 处理文件块数据
 * @param {Object} chunkData 文件块数据
 * @returns {Object} 处理结果
 */
function processChunk(chunkData) {
  const { fileName, data, offset, chunkSize, isLast } = chunkData
  const fileData = fileBuffers.get(fileName)
  
  if (!fileData) {
    return { success: false, isComplete: false, fileName, progress: 0 }
  }
  
  try {
    // 优化的数据处理，支持多种数据格式
    let chunk
    
    if (data instanceof ArrayBuffer) {
      // 直接使用ArrayBuffer，性能最优
      chunk = new Uint8Array(data)
    } else if (typeof data === 'string' && data.startsWith('data:')) {
      // 兼容Base64格式
      const base64Data = data.split(',')[1]
      chunk = fastBase64Decode(base64Data)
    } else if (Array.isArray(data)) {
      // 兼容数组格式
      chunk = new Uint8Array(data)
    } else if (typeof data === 'object' && data !== null) {
      // 处理PeerJS转换后的对象格式
      if (data.constructor === ArrayBuffer) {
        chunk = new Uint8Array(data)
      } else if (data.type === 'Buffer' && Array.isArray(data.data)) {
        chunk = new Uint8Array(data.data)
      } else if (data.byteLength !== undefined && data.buffer) {
        chunk = new Uint8Array(data.buffer, data.byteOffset, data.byteLength)
      } else if (Array.isArray(data)) {
        chunk = new Uint8Array(data)
      } else {
        console.error('Worker: 未知的对象数据格式:', data)
        return { success: false, isComplete: false, fileName, progress: 0 }
      }
    } else {
      console.error('Worker: 未知的数据格式:', typeof data, data)
      return { success: false, isComplete: false, fileName, progress: 0 }
    }
    
    // 直接写入预分配的缓冲区
    const targetOffset = offset || fileData.receivedSize
    fileData.view.set(chunk, targetOffset)
    fileData.receivedSize += chunk.length
    
    const progress = (fileData.receivedSize / fileData.info.size) * 100
    
    if (isLast) {
      // 文件接收完成，准备组装
      return { success: true, isComplete: true, fileName, progress: 100 }
    }
    
    return { success: true, isComplete: false, fileName, progress }
  } catch (error) {
    console.error('Worker: 处理文件块失败:', error)
    return { success: false, isComplete: false, fileName, progress: 0 }
  }
}

/**
 * 组装完整文件
 * @param {string} fileName 文件名
 * @returns {Object} 文件Blob和统计信息
 */
function assembleFile(fileName) {
  const fileData = fileBuffers.get(fileName)
  if (!fileData) {
    return { blob: null, stats: null }
  }
  
  try {
    // 创建文件Blob
    const blob = new Blob([fileData.view.slice(0, fileData.receivedSize)], {
      type: fileData.info.type
    })
    
    // 计算统计信息
    const totalTime = (performance.now() - fileData.startTime) / 1000
    const speed = (fileData.info.size / totalTime) / (1024 * 1024)
    
    const stats = {
      fileName,
      size: fileData.info.size,
      receivedSize: fileData.receivedSize,
      speed: speed.toFixed(2),
      totalTime: totalTime.toFixed(2)
    }
    
    // 清理内存
    fileBuffers.delete(fileName)
    
    return { blob, stats }
  } catch (error) {
    console.error('Worker: 组装文件失败:', error)
    return { blob: null, stats: null }
  }
}

/**
 * 初始化文件缓冲区
 * @param {Array} fileInfos 文件信息列表
 */
function initializeFiles(fileInfos) {
  fileInfos.forEach(info => {
    // 预分配内存
    const buffer = new ArrayBuffer(info.size)
    const view = new Uint8Array(buffer)
    
    fileBuffers.set(info.name, {
      info,
      buffer,
      view,
      receivedSize: 0,
      startTime: performance.now()
    })
  })
}

/**
 * 清理所有数据
 */
function clearData() {
  fileBuffers.clear()
}

// 监听主线程消息
self.addEventListener('message', (event) => {
  const { type, payload } = event.data
  
  switch (type) {
    case 'INITIALIZE_FILES': {
      const { fileInfos } = payload
      initializeFiles(fileInfos)
      
      // 通知主线程Worker已准备就绪
      self.postMessage({
        type: 'WORKER_READY'
      })
      break
    }
    
    case 'PROCESS_CHUNK': {
      const { chunkData } = payload
      const result = processChunk(chunkData)
      
      // 发送处理结果回主线程
      self.postMessage({
        type: 'CHUNK_PROCESSED',
        payload: result
      })
      
      // 如果文件接收完成，自动组装文件
      if (result.isComplete) {
        const assembleResult = assembleFile(result.fileName)
        if (assembleResult.blob) {
          self.postMessage({
            type: 'FILE_ASSEMBLED',
            payload: {
              fileName: result.fileName,
              blob: assembleResult.blob,
              stats: assembleResult.stats
            }
          })
        }
      }
      break
    }
    
    case 'ASSEMBLE_FILE': {
      const { fileName } = payload
      const result = assembleFile(fileName)
      
      self.postMessage({
        type: 'FILE_ASSEMBLED',
        payload: {
          fileName,
          blob: result.blob,
          stats: result.stats
        }
      })
      break
    }
    
    case 'CLEAR_DATA': {
      clearData()
      break
    }
    
    default:
      console.warn('Worker: 未知的消息类型:', type)
  }
})

// 通知主线程Worker已加载
self.postMessage({
  type: 'WORKER_READY'
})