/**
 * 作业看板导出：CSV / TXT / PNG。
 * 只处理当前日期、当前屏幕上可见的作业条目，不依赖后端。
 */

function collectRows(items) {
  return (items || [])
    .filter((item) => item && item.type !== 'exam' && item.type !== 'attendance')
    .map((item) => {
      const content = String(item.data?.content || '').trim()
      if (!content) return null
      return {
        subject: String(item.name || '').trim(),
        content,
        lines: content
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean),
      }
    })
    .filter(Boolean)
}

function csvCell(value) {
  const text = String(value ?? '')
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.appendChild(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export function exportBoardCsv(items, dateString) {
  const rows = collectRows(items)
  const lines = [['科目', '序号', '作业内容'].map(csvCell).join(',')]
  for (const row of rows) {
    row.lines.forEach((line, index) => {
      lines.push([row.subject, index + 1, line].map(csvCell).join(','))
    })
  }
  // 带 BOM，Excel 打开中文不乱码
  downloadBlob(
    new Blob(['\ufeff' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }),
    `Classworks-${dateString || 'today'}.csv`,
  )
  return rows.length
}

export function exportBoardTxt(items, dateString) {
  const rows = collectRows(items)
  const out = [`Classworks++ 作业（${dateString || ''}）`, '='.repeat(32)]
  for (const row of rows) {
    out.push('', `【${row.subject}】`)
    row.lines.forEach((line, index) => out.push(`${index + 1}. ${line}`))
  }
  if (!rows.length) out.push('', '（今天没有作业）')
  downloadBlob(
    new Blob([out.join('\r\n')], { type: 'text/plain;charset=utf-8' }),
    `Classworks-${dateString || 'today'}.txt`,
  )
  return rows.length
}

export function exportBoardPng(items, dateString) {
  const rows = collectRows(items)
  const width = 1400
  const padding = 56
  const lineHeight = 34
  const subjectGap = 22
  const titleHeight = 120

  const measureCanvas = document.createElement('canvas')
  const measureCtx = measureCanvas.getContext('2d')
  const bodyFont = '26px "Microsoft YaHei", "PingFang SC", sans-serif'
  const subjectFont = 'bold 32px "Microsoft YaHei", "PingFang SC", sans-serif'
  measureCtx.font = bodyFont

  const maxTextWidth = width - padding * 2 - 46
  const blocks = rows.map((row) => {
    const wrapped = []
    for (const line of row.lines) {
      let current = ''
      for (const char of `${row.lines.indexOf(line) + 1}. ${line}`) {
        if (measureCtx.measureText(current + char).width > maxTextWidth) {
          wrapped.push(current)
          current = char
        } else {
          current += char
        }
      }
      if (current) wrapped.push(current)
    }
    return { subject: row.subject, lines: wrapped }
  })

  const bodyHeight = blocks.reduce(
    (sum, block) => sum + 52 + block.lines.length * lineHeight + subjectGap,
    0,
  )
  const height = Math.max(420, titleHeight + bodyHeight + padding)

  const canvas = document.createElement('canvas')
  const dpr = Math.min(2, window.devicePixelRatio || 1)
  canvas.width = width * dpr
  canvas.height = height * dpr
  const ctx = canvas.getContext('2d')
  ctx.scale(dpr, dpr)

  ctx.fillStyle = '#f7f8fa'
  ctx.fillRect(0, 0, width, height)

  ctx.fillStyle = '#111418'
  ctx.font = 'bold 44px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText('Classworks++ 作业', padding, padding + 34)
  ctx.fillStyle = '#6b7280'
  ctx.font = '24px "Microsoft YaHei", "PingFang SC", sans-serif'
  ctx.fillText(dateString || '', padding, padding + 74)
  ctx.strokeStyle = '#d7dbe2'
  ctx.beginPath()
  ctx.moveTo(padding, padding + 96)
  ctx.lineTo(width - padding, padding + 96)
  ctx.stroke()

  let y = titleHeight
  if (!blocks.length) {
    ctx.fillStyle = '#6b7280'
    ctx.font = bodyFont
    ctx.fillText('今天没有作业。', padding, y + 30)
  }
  for (const block of blocks) {
    ctx.fillStyle = '#0b6bcb'
    ctx.font = subjectFont
    ctx.fillText(block.subject, padding, y + 30)
    y += 52
    ctx.fillStyle = '#1f2937'
    ctx.font = bodyFont
    for (const line of block.lines) {
      ctx.fillText(line, padding + 10, y)
      y += lineHeight
    }
    y += subjectGap
    ctx.strokeStyle = '#e5e7eb'
    ctx.beginPath()
    ctx.moveTo(padding, y - 10)
    ctx.lineTo(width - padding, y - 10)
    ctx.stroke()
  }

  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error('图片生成失败'))
        return
      }
      downloadBlob(blob, `Classworks-${dateString || 'today'}.png`)
      resolve(rows.length)
    }, 'image/png')
  })
}
