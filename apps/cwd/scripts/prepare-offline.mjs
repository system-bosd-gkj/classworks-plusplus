/**
 * 把网页版构建产物同步到桌面端：
 *   apps/web/dist  ->  apps/cwd/web        （离线兜底资源）
 *
 * 桌面端图标使用独立的 build/cwd-icon.png，不随网页版图标覆盖。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const here = path.dirname(fileURLToPath(import.meta.url))
const cwdRoot = path.resolve(here, '..')
const webRoot = path.resolve(cwdRoot, '..', 'web')
const distDir = path.join(webRoot, 'dist')
const targetWeb = path.join(cwdRoot, 'web')

function copyDir(source, target) {
  fs.mkdirSync(target, { recursive: true })
  for (const entry of fs.readdirSync(source, { withFileTypes: true })) {
    const from = path.join(source, entry.name)
    const to = path.join(target, entry.name)
    if (entry.isDirectory()) copyDir(from, to)
    else if (entry.isFile()) fs.copyFileSync(from, to)
  }
}

if (fs.existsSync(path.join(distDir, 'index.html'))) {
  fs.rmSync(targetWeb, { recursive: true, force: true })
  copyDir(distDir, targetWeb)
  console.log(`已同步离线资源：${targetWeb}`)
} else {
  console.log('未找到 apps/web/dist，跳过离线资源同步（桌面端将直接加载在线站点）')
}


