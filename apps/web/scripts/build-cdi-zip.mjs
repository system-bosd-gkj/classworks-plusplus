/* global Buffer */
/**
 * 打包 CDI 桌面壳（Electron 外壳 + Windows 安装脚本）为可下载 zip。
 *
 * 产物：
 *   public/downloads/classworks-cdi.zip
 *   public/downloads/cdi-manifest.json
 *
 * 说明：zip 里不包含网站构建产物（dist 体积大且会随每次构建变化），
 * 使用说明在包内 README.md；未放置 web/ 时桌面壳会打开在线站点。
 */
import { createHash } from 'node:crypto'
import { deflateRawSync } from 'node:zlib'
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const webRoot = path.resolve(here, '..')
const desktopRoot = path.resolve(webRoot, '..', 'desktop')
const outDir = path.join(webRoot, 'public', 'downloads')
const ZIP_NAME = 'classworks-cdi.zip'
const ROOT_IN_ZIP = 'classworks-cdi'

// 固定时间戳，保证内容不变时 zip 字节稳定
const DOS_TIME = 0
const DOS_DATE = ((2024 - 1980) << 9) | (1 << 5) | 1

const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()

function crc32(buffer) {
  let crc = 0xffffffff
  for (const byte of buffer) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function walk(dir, base = dir) {
  if (!fs.existsSync(dir)) return []
  const result = []
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) result.push(...walk(full, base))
    else if (entry.isFile()) result.push({ full, name: path.relative(base, full).split(path.sep).join('/') })
  }
  return result
}

function readDesktopFiles() {
  const files = []
  for (const sub of ['src', 'installer']) {
    for (const item of walk(path.join(desktopRoot, sub))) {
      files.push({ name: `${sub}/${item.name}`, data: fs.readFileSync(item.full) })
    }
  }
  const pkgPath = path.join(desktopRoot, 'package.json')
  if (fs.existsSync(pkgPath)) files.push({ name: 'package.json', data: fs.readFileSync(pkgPath) })
  return files
}

const README = `Classworks++ CDI 桌面壳（Beta）

本压缩包包含 Electron 桌面壳源码与 Windows 安装脚本，不含网站构建产物，也不含 Electron 运行时。

目录结构
  src/        桌面壳入口（main.js / preload.js）
  installer/  Windows 安装 / 卸载脚本
  package.json

运行步骤
  1. 安装 Node.js 20 或更高版本
  2. 解压后进入本目录，执行：npm install --save-dev electron
  3. 离线 U 盘版：把网站构建产物（apps/web 执行 npm run build 后生成的 dist 目录内容）
     复制到本目录下的 web/ 子目录，再执行 npx electron .
     未放置 web/ 时，桌面壳会直接打开在线站点。
  4. Windows 上也可以运行 installer/install.ps1 完成快捷方式安装。

说明
  - 桌面壳只负责窗口、离线资源加载与 F11/F12 快捷键，作业数据保存在浏览器存储目录中；
  - 卸载程序不会删除作业数据；
  - 发布通道与版本信息见 package.json 与程序「帮助 → 关于」。
`

function buildZip(entries) {
  const chunks = []
  const central = []
  let offset = 0

  for (const entry of entries) {
    const nameBuf = Buffer.from(entry.name, 'utf8')
    const compressed = deflateRawSync(entry.data, { level: 9 })
    const crc = crc32(entry.data)

    const local = Buffer.alloc(30)
    local.writeUInt32LE(0x04034b50, 0)
    local.writeUInt16LE(20, 4)
    local.writeUInt16LE(0x0800, 6) // UTF-8 文件名
    local.writeUInt16LE(8, 8) // deflate
    local.writeUInt16LE(DOS_TIME, 10)
    local.writeUInt16LE(DOS_DATE, 12)
    local.writeUInt32LE(crc, 14)
    local.writeUInt32LE(compressed.length, 18)
    local.writeUInt32LE(entry.data.length, 22)
    local.writeUInt16LE(nameBuf.length, 26)
    local.writeUInt16LE(0, 28)

    chunks.push(local, nameBuf, compressed)

    const dir = Buffer.alloc(46)
    dir.writeUInt32LE(0x02014b50, 0)
    dir.writeUInt16LE(20, 4)
    dir.writeUInt16LE(20, 6)
    dir.writeUInt16LE(0x0800, 8)
    dir.writeUInt16LE(8, 10)
    dir.writeUInt16LE(DOS_TIME, 12)
    dir.writeUInt16LE(DOS_DATE, 14)
    dir.writeUInt32LE(crc, 16)
    dir.writeUInt32LE(compressed.length, 20)
    dir.writeUInt32LE(entry.data.length, 24)
    dir.writeUInt16LE(nameBuf.length, 28)
    dir.writeUInt16LE(0, 30)
    dir.writeUInt16LE(0, 32)
    dir.writeUInt16LE(0, 34)
    dir.writeUInt16LE(0, 36)
    dir.writeUInt32LE(0, 38)
    dir.writeUInt32LE(offset, 42)
    central.push(dir, nameBuf)

    offset += local.length + nameBuf.length + compressed.length
  }

  const centralBuf = Buffer.concat(central)
  const end = Buffer.alloc(22)
  end.writeUInt32LE(0x06054b50, 0)
  end.writeUInt16LE(0, 4)
  end.writeUInt16LE(0, 6)
  end.writeUInt16LE(entries.length, 8)
  end.writeUInt16LE(entries.length, 10)
  end.writeUInt32LE(centralBuf.length, 12)
  end.writeUInt32LE(offset, 16)
  end.writeUInt16LE(0, 20)

  return Buffer.concat([...chunks, centralBuf, end])
}

function main() {
  if (!fs.existsSync(desktopRoot)) {
    console.warn('[cdi] 未找到 apps/desktop，跳过 CDI 打包')
    return
  }
  const version = JSON.parse(fs.readFileSync(path.join(desktopRoot, 'package.json'), 'utf8')).version
  const entries = readDesktopFiles().map((file) => ({
    name: `${ROOT_IN_ZIP}/${file.name}`,
    data: file.data,
  }))
  entries.push({ name: `${ROOT_IN_ZIP}/README.md`, data: Buffer.from(README, 'utf8') })

  const zip = buildZip(entries)
  fs.mkdirSync(outDir, { recursive: true })
  const zipPath = path.join(outDir, ZIP_NAME)
  fs.writeFileSync(zipPath, zip)

  const manifest = {
    name: 'Classworks++ CDI',
    channel: 'CDI-202612-Beta-1',
    version,
    file: ZIP_NAME,
    size: zip.length,
    sha256: createHash('sha256').update(zip).digest('hex'),
    files: entries.length,
  }
  fs.writeFileSync(path.join(outDir, 'cdi-manifest.json'), `${JSON.stringify(manifest, null, 2)}\n`)

  // 同时内嵌到前端代码中，下载时直接本地生成 Blob，避免经 CDN 下载小文件卡慢
  const generatedDir = path.join(webRoot, 'src', 'generated')
  fs.mkdirSync(generatedDir, { recursive: true })
  fs.writeFileSync(
    path.join(generatedDir, 'cdiArchive.js'),
    `/* eslint-disable */\n// 此文件由 apps/web/scripts/build-cdi-zip.mjs 自动生成，请勿手动修改\nexport const CDI_MANIFEST = ${JSON.stringify(manifest, null, 2)}\nexport const CDI_ZIP_BASE64 = '${zip.toString('base64')}'\n`,
  )

  console.log(
    `[cdi] ${ZIP_NAME}: ${entries.length} 个文件, ${(zip.length / 1024).toFixed(1)} KB, sha256=${manifest.sha256.slice(0, 12)}…`,
  )
}

main()
