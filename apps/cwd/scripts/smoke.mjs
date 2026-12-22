/**
 * 桌面端冒烟测试：以离线模式启动 Electron，加载内置网页资源，
 * 截图并校验主进程输出的 [cwd] smoke ok。
 *
 * 用法：pnpm --filter @classworks/cwd run smoke
 * Linux 无显示器时会自动用 xvfb-run。
 */
import { spawn } from 'node:child_process'
import path from 'node:path'
import fs from 'node:fs'
import os from 'node:os'
import { fileURLToPath } from 'node:url'
import electronPath from 'electron'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const shot = path.join(os.tmpdir(), `cwd-smoke-${Date.now()}.png`)

if (!fs.existsSync(path.join(root, 'web', 'index.html'))) {
  console.error('缺少 apps/cwd/web（离线资源），请先执行 pnpm build:web && pnpm --filter @classworks/cwd run prepare:offline')
  process.exit(1)
}

const args = ['--no-sandbox', '--disable-gpu', '.']
const useXvfb = process.platform === 'linux' && !process.env.DISPLAY
const command = useXvfb ? 'xvfb-run' : electronPath
const commandArgs = useXvfb ? ['-a', electronPath, ...args] : args

const child = spawn(command, commandArgs, {
  cwd: root,
  env: { ...process.env, CWD_FORCE_OFFLINE: '1', CWD_SMOKE: shot },
  stdio: ['ignore', 'pipe', 'pipe'],
})

let output = ''
child.stdout.on('data', (chunk) => {
  output += chunk
  process.stdout.write(chunk)
})
child.stderr.on('data', (chunk) => {
  output += chunk
})

const killer = setTimeout(() => {
  console.error('冒烟测试超时，强制结束')
  child.kill('SIGKILL')
}, 90000)

child.on('close', () => {
  clearTimeout(killer)
  const passed = output.includes('[cwd] smoke ok') && fs.existsSync(shot)
  console.log(passed ? `冒烟测试通过，截图：${shot}` : '冒烟测试失败')
  process.exit(passed ? 0 : 1)
})
