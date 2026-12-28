/* global Buffer */
// 构建后为 SPA 静态路由生成 index.html 副本。
// 部署层（FunctionWeb 静态服务）只按精确路径匹配，没有 history 回退，
// 直接在地址栏访问或刷新 /download 等深层链接会 404；生成同名目录下的
// index.html 后即可由服务端直接返回应用壳，再由前端路由接管。
// 对 /download、/settings 这类需要被搜索引擎单独收录的页面，
// 副本会改写各自的 title / description / canonical / og:url，避免与首页重复。
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const SITE = 'https://classworksgong.pages.dev'
const pagesDir = path.resolve('src/pages')
const distDir = path.resolve('dist')
const indexHtml = await readFile(path.join(distDir, 'index.html'), 'utf8')

// 路由（不带尾斜杠）→ 独立的 title / description
const ROUTE_META = {
  '/download': {
    title: '下载 Classworks++ 作业板｜班级大屏作业板小工具（Windows / macOS / Linux / Android）',
    description:
      '下载 Classworks++ 作业板：开源免费的班级大屏作业板小工具，支持 Windows、macOS、Linux、Android 与网页版，含安装说明、桌面端与历史版本下载。',
  },
  '/settings': {
    title: '作业板设置｜Classworks++ 班级大屏配置与云端同步',
    description:
      'Classworks++ 作业板设置页：配置班级作业板的数据源、云端同步、服务器地址与界面选项，让作业板在班级大屏和手机上保持同步。',
  },
}

function escapeAttr(value) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/"/g, '&quot;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
}

function applyRouteMeta(html, routeKey) {
  const meta = ROUTE_META[routeKey]
  if (!meta) return html
  const canonical = `${SITE}${routeKey}/`
  const title = escapeAttr(meta.title)
  const description = escapeAttr(meta.description)
  return html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${title}</title>`)
    .replace(/(<link rel="canonical" href=")[^"]*(")/, `$1${canonical}$2`)
    .replace(/(<meta [^>]*name="description"[^>]*content=")[^"]*(")/, `$1${description}$2`)
    .replace(/(<meta [^>]*property="og:title"[^>]*content=")[^"]*(")/, `$1${title}$2`)
    .replace(/(<meta [^>]*property="og:description"[^>]*content=")[^"]*(")/, `$1${description}$2`)
    .replace(/(<meta [^>]*property="og:url"[^>]*content=")[^"]*(")/, `$1${canonical}$2`)
    .replace(/(<meta [^>]*name="twitter:title"[^>]*content=")[^"]*(")/, `$1${title}$2`)
    .replace(/(<meta [^>]*name="twitter:description"[^>]*content=")[^"]*(")/, `$1${description}$2`)
}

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
  await writeFile(
    path.join(targetDir, 'index.html'),
    applyRouteMeta(indexHtml, `/${segments.join('/')}`),
  )
}

console.log(
  `已生成 ${routes.length} 个 SPA 路由回退页面: ${routes.map((s) => `/${s.join('/')}`).join(', ')}`,
)
