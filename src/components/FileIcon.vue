<template>
  <div class="flex-shrink-0">
    <component 
      :is="iconComponent" 
      class="w-8 h-8"
      :class="iconColor"
    />
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import {
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  FileCode,
  File,
  FileSpreadsheet,
  FileSliders
} from 'lucide-vue-next'

interface Props {
  fileType: string
  fileName?: string
}

const props = defineProps<Props>()

/**
 * 根据文件类型获取对应的图标组件和颜色
 */
const iconInfo = computed(() => {
  const type = props.fileType.toLowerCase()
  const name = props.fileName?.toLowerCase() || ''
  
  // 图片文件
  if (type.startsWith('image/')) {
    return {
      component: FileImage,
      color: 'text-green-500'
    }
  }
  
  // 视频文件
  if (type.startsWith('video/')) {
    return {
      component: FileVideo,
      color: 'text-red-500'
    }
  }
  
  // 音频文件
  if (type.startsWith('audio/')) {
    return {
      component: FileAudio,
      color: 'text-purple-500'
    }
  }
  
  // 文档文件
  if (
    type.includes('text/') ||
    type.includes('application/pdf') ||
    type.includes('application/msword') ||
    type.includes('application/vnd.openxmlformats-officedocument.wordprocessingml') ||
    name.endsWith('.txt') ||
    name.endsWith('.doc') ||
    name.endsWith('.docx') ||
    name.endsWith('.pdf') ||
    name.endsWith('.rtf')
  ) {
    return {
      component: FileText,
      color: 'text-blue-500'
    }
  }
  
  // 表格文件
  if (
    type.includes('application/vnd.ms-excel') ||
    type.includes('application/vnd.openxmlformats-officedocument.spreadsheetml') ||
    name.endsWith('.xls') ||
    name.endsWith('.xlsx') ||
    name.endsWith('.csv')
  ) {
    return {
      component: FileSpreadsheet,
      color: 'text-green-600'
    }
  }
  
  // 演示文稿文件
  if (
    type.includes('application/vnd.ms-powerpoint') ||
    type.includes('application/vnd.openxmlformats-officedocument.presentationml') ||
    name.endsWith('.ppt') ||
    name.endsWith('.pptx')
  ) {
    return {
      component: FileSliders,
      color: 'text-orange-500'
    }
  }
  
  // 压缩文件
  if (
    type.includes('application/zip') ||
    type.includes('application/x-rar') ||
    type.includes('application/x-7z') ||
    type.includes('application/gzip') ||
    name.endsWith('.zip') ||
    name.endsWith('.rar') ||
    name.endsWith('.7z') ||
    name.endsWith('.tar') ||
    name.endsWith('.gz')
  ) {
    return {
      component: FileArchive,
      color: 'text-yellow-600'
    }
  }
  
  // 代码文件
  if (
    type.includes('application/javascript') ||
    type.includes('application/json') ||
    type.includes('text/html') ||
    type.includes('text/css') ||
    name.endsWith('.js') ||
    name.endsWith('.ts') ||
    name.endsWith('.jsx') ||
    name.endsWith('.tsx') ||
    name.endsWith('.vue') ||
    name.endsWith('.html') ||
    name.endsWith('.css') ||
    name.endsWith('.scss') ||
    name.endsWith('.sass') ||
    name.endsWith('.less') ||
    name.endsWith('.json') ||
    name.endsWith('.xml') ||
    name.endsWith('.yaml') ||
    name.endsWith('.yml') ||
    name.endsWith('.py') ||
    name.endsWith('.java') ||
    name.endsWith('.cpp') ||
    name.endsWith('.c') ||
    name.endsWith('.h') ||
    name.endsWith('.php') ||
    name.endsWith('.rb') ||
    name.endsWith('.go') ||
    name.endsWith('.rs') ||
    name.endsWith('.swift') ||
    name.endsWith('.kt') ||
    name.endsWith('.scala') ||
    name.endsWith('.sh') ||
    name.endsWith('.bat') ||
    name.endsWith('.ps1')
  ) {
    return {
      component: FileCode,
      color: 'text-indigo-500'
    }
  }
  
  // 默认文件图标
  return {
    component: File,
    color: 'text-gray-500'
  }
})

const iconComponent = computed(() => iconInfo.value.component)
const iconColor = computed(() => iconInfo.value.color)
</script>