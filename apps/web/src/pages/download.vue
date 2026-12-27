<template>
  <div class="cdi-page">
    <v-container class="py-8" max-width="980">
      <div class="d-flex align-center mb-6">
        <v-btn icon="mdi-arrow-left" variant="text" @click="$router.push('/')" />
        <div class="ml-2">
          <h1 class="text-h5 font-weight-bold mb-0">Classworks++ CDI 桌面版</h1>
          <div class="text-body-2 text-medium-emphasis">
            Windows 11 风格桌面壳 · 离线 U 盘可用 · 窗口 / 全屏 / 关于面板
          </div>
        </div>
      </div>

      <v-card border class="mb-4 cdi-card" rounded="xl">
        <v-card-text>
          <div class="d-flex flex-wrap align-center gap-4">
            <div class="cdi-logo">C++</div>
            <div class="flex-grow-1">
              <div class="text-subtitle-1 font-weight-bold">
                Classworks++ CDI
                <v-chip class="ml-2" color="primary" size="small" variant="tonal">
                  {{ manifest.channel || 'CDI Beta' }}
                </v-chip>
              </div>
              <div class="text-body-2 text-medium-emphasis">
                版本 {{ manifest.version || '1.0.0' }} ·
                {{ formatSize(manifest.size) }} ·
                {{ manifest.files || 0 }} 个文件
              </div>
            </div>
            <v-btn
              color="primary"
              prepend-icon="mdi-download"
              rounded="xl"
              size="large"
              @click="downloadZip"
            >
              下载 zip
            </v-btn>
          </div>

          <v-expansion-panels class="mt-4" variant="accordion">
            <v-expansion-panel title="SHA-256 校验值">
              <v-expansion-panel-text>
                <div class="sha-row">
                  <code class="sha-text">{{ manifest.sha256 || '构建后生成' }}</code>
                  <v-btn
                    :disabled="!manifest.sha256"
                    icon="mdi-content-copy"
                    size="small"
                    variant="text"
                    @click="copySha"
                  />
                </div>
              </v-expansion-panel-text>
            </v-expansion-panel>
          </v-expansion-panels>
        </v-card-text>
      </v-card>

      <v-row>
        <v-col cols="12" md="7">
          <v-card border rounded="xl">
            <v-card-title class="text-subtitle-1">使用步骤</v-card-title>
            <v-card-text class="text-body-2 cdi-steps">
              <ol>
                <li>安装 Node.js 20 或更高版本。</li>
                <li>解压 zip，进入 <code>classworks-cdi</code> 目录。</li>
                <li>执行 <code>npm install --save-dev electron</code>。</li>
                <li>
                  离线 U 盘版：把网站构建产物（<code>apps/web</code> 执行
                  <code>npm run build</code> 后的 <code>dist</code> 内容）复制到
                  <code>web/</code> 子目录。
                </li>
                <li>执行 <code>npx electron .</code>；Windows 也可运行 <code>installer/install.ps1</code>。</li>
              </ol>
              <p class="mt-3 mb-0 text-medium-emphasis">
                未放置 <code>web/</code> 时，桌面壳会直接打开在线站点，联网即可使用。
              </p>
            </v-card-text>
          </v-card>
        </v-col>

        <v-col cols="12" md="5">
          <v-card border rounded="xl">
            <v-card-title class="text-subtitle-1">说明</v-card-title>
            <v-card-text class="text-body-2">
              <p>桌面壳只负责窗口、离线资源加载与 F11 / F12 快捷键。</p>
              <p>作业数据保存在本机浏览器存储目录，卸载程序不会删除。</p>
              <p class="mb-0">当前渠道为 Beta，接口与安装方式可能调整。</p>
            </v-card-text>
          </v-card>
        </v-col>
      </v-row>

      <div class="text-caption text-medium-emphasis mt-6">
        也可以直接使用在线版：
        <a class="text-primary" href="/" @click.prevent="$router.push('/')">classworksgong.pages.dev</a>
      </div>
    </v-container>
  </div>
</template>

<script>
import { CDI_MANIFEST, CDI_ZIP_BASE64 } from '@/generated/cdiArchive.js'

export default {
  name: 'CdiDownloadPage',
  data() {
    return {
      manifest: { ...CDI_MANIFEST },
    }
  },
  methods: {
    downloadZip() {
      const binary = atob(CDI_ZIP_BASE64)
      const bytes = new Uint8Array(binary.length)
      for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i)
      const blob = new Blob([bytes], { type: 'application/zip' })
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = this.manifest.file || 'classworks-cdi.zip'
      document.body.appendChild(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
    },
    formatSize(bytes) {
      const size = Number(bytes) || 0
      if (!size) return '构建后生成'
      if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`
      return `${(size / 1024 / 1024).toFixed(2)} MB`
    },
    async copySha() {
      try {
        await navigator.clipboard.writeText(this.manifest.sha256)
        this.$message?.success?.('已复制', 'SHA-256 校验值已复制到剪贴板')
      } catch {
        this.$message?.error?.('复制失败', '请手动选择文本复制')
      }
    },
  },
}
</script>

<style scoped>
.cdi-page {
  min-height: 100vh;
}
.cdi-card {
  backdrop-filter: blur(18px);
}
.cdi-logo {
  width: 64px;
  height: 64px;
  border-radius: 16px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-weight: 700;
  font-size: 1.2rem;
  color: #fff;
  background: linear-gradient(135deg, #4cc2ff, #0067c0 72%);
  box-shadow: 0 8px 22px rgba(0, 103, 192, 0.35);
}
.cdi-steps ol {
  padding-left: 1.2rem;
}
.cdi-steps li {
  margin-bottom: 8px;
}
.sha-row {
  display: flex;
  align-items: center;
  gap: 8px;
}
.sha-text {
  word-break: break-all;
  font-size: 0.8rem;
}
</style>
