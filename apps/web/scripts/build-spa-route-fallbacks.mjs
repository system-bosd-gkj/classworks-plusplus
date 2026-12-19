/* global Buffer */
// 构建后为 SPA 静态路由生成 index.html 副本。
// 部署层（FunctionWeb 静态服务）只按精确路径匹配，没有 history 回退，
// 直接在地址栏访问或刷新 /download 等深层链接会 404；生成同名目录下的
// index.html 后即可由服务端直接返回应用壳，再由前端路由接管。
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const pagesDir = path.resolve('src/pages')
const distDir = path.resolve('dist')
const indexHtml = await readFile(path.join(distDir, 'index.html'))

async function collectRoutes(dir, prefix = []) {
  const entries = await readdir(dir, { withFileTypes: true })
  const routes = []
  for (const entry of entries) {
    if (entry.isDirectory()) {
      routes.push(...(await collectRoutes(path.join(dir, entry.name), [...prefix, entry.name])))
      continue
    }
    if (!entry.name.endsWith('.vue')) continue
    const name = entry.name.slice(0, -'.vue'.length)
    const segments = name === 'index' ? prefix : [...prefix, name]
    if (segments.length === 0) continue
    // 动态路由（[id] 等）无法预生成，保持现有行为
    if (segments.some((segment) => segment.startsWith('['))) continue
    routes.push(segments)
  }
  return routes
}

const routes = await collectRoutes(pagesDir)
for (const segments of routes) {
  const targetDir = path.join(distDir, ...segments)
  await mkdir(targetDir, { recursive: true })
  await writeFile(path.join(targetDir, 'index.html'), indexHtml)
}

console.log(
  `已生成 ${routes.length} 个 SPA 路由回退页面: ${routes.map((s) => `/${s.join('/')}`).join(', ')}`,
)
