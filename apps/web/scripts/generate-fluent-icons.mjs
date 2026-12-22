/**
 * scripts/generate-fluent-icons.mjs
 *
 * 扫描 apps/web/src 下所有 .vue / .js 中使用的 mdi-* 图标名，
 * 将其映射为 Fluent System Icons（@fluentui/svg-icons）的图标基名，
 * 提取 SVG 中 path 的 d 属性，生成 src/utils/fluentIcons.js。
 *
 * 未映射的图标由 FluentIcon.vue 回退到 MDI 字体图标。
 */
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const APP_ROOT = path.resolve(__dirname, '..')
const SRC_DIR = path.join(APP_ROOT, 'src')
const ICON_DIR = path.resolve(APP_ROOT, '../../node_modules/@fluentui/svg-icons/icons')
const OUTPUT_FILE = path.join(SRC_DIR, 'utils', 'fluentIcons.js')

// 手工映射表：mdi 图标名 -> Fluent 图标基名（不含尺寸/风格后缀）
const MANUAL_MAP = {
  // 通用操作
  'mdi-close': 'dismiss',
  'mdi-plus': 'add',
  'mdi-minus': 'subtract',
  'mdi-delete': 'delete',
  'mdi-delete-outline': 'delete',
  'mdi-delete-alert': 'delete',
  'mdi-delete-sweep': 'broom',
  'mdi-pencil': 'edit',
  'mdi-pencil-ruler': 'ruler',
  'mdi-content-save': 'save',
  'mdi-content-save-outline': 'save',
  'mdi-content-copy': 'copy',
  'mdi-content-paste': 'clipboard',
  'mdi-refresh': 'arrow_clockwise',
  'mdi-refresh-circle': 'arrow_clockwise',
  'mdi-refresh-auto': 'arrow_clockwise',
  'mdi-restore': 'arrow_counterclockwise',
  'mdi-backup-restore': 'arrow_counterclockwise',
  'mdi-update': 'arrow_sync',
  'mdi-sync': 'arrow_sync',
  'mdi-magnify': 'search',
  'mdi-eye': 'eye',
  'mdi-check': 'checkmark',
  'mdi-check-circle': 'checkmark_circle',
  'mdi-check-circle-outline': 'checkmark_circle',
  'mdi-close-circle': 'dismiss_circle',
  'mdi-cancel': 'prohibited',
  'mdi-alert': 'warning',
  'mdi-alert-decagram': 'warning',
  'mdi-alert-circle': 'error_circle',
  'mdi-alert-circle-outline': 'error_circle',
  'mdi-information': 'info',
  'mdi-information-outline': 'info',
  'mdi-help': 'question_circle',
  'mdi-help-circle': 'question_circle',
  'mdi-help-circle-outline': 'question_circle',
  'mdi-open-in-new': 'open',
  'mdi-link': 'link',
  'mdi-link-variant': 'link',
  'mdi-connection': 'link',
  'mdi-share': 'share',
  'mdi-share-variant': 'share',
  'mdi-fullscreen': 'full_screen_maximize',
  'mdi-fullscreen-exit': 'full_screen_minimize',
  'mdi-select-all': 'select_all_on',
  'mdi-select-remove': 'dismiss',

  // 设置 / 偏好
  'mdi-cog': 'settings',
  'mdi-cog-outline': 'settings',
  'mdi-cog-off': 'settings',
  'mdi-cog-transfer': 'settings',
  'mdi-cog-refresh': 'arrow_sync',
  'mdi-tune': 'options',
  'mdi-tune-variant': 'options',
  'mdi-palette': 'color',
  'mdi-theme-light-dark': 'dark_theme',
  'mdi-brightness-7': 'weather_sunny',
  'mdi-brightness-2': 'weather_moon',
  'mdi-white-balance-sunny': 'weather_sunny',

  // 时间 / 日历
  'mdi-calendar': 'calendar_ltr',
  'mdi-calendar-blank': 'calendar_empty',
  'mdi-calendar-text': 'calendar_note',
  'mdi-calendar-clock': 'calendar_clock',
  'mdi-calendar-check': 'calendar_checkmark',
  'mdi-calendar-plus': 'calendar_add',
  'mdi-calendar-refresh': 'calendar_sync',
  'mdi-calendar-alert': 'calendar_error',
  'mdi-calendar-lock': 'calendar_lock',
  'mdi-calendar-week': 'calendar_week',
  'mdi-calendar-multiselect': 'calendar_multiple',
  'mdi-timetable': 'calendar_agenda',
  'mdi-clock-outline': 'clock',
  'mdi-clock-alert': 'clock_warning',
  'mdi-clock-alert-outline': 'clock_warning',
  'mdi-clock-start': 'clock',
  'mdi-clock-end': 'clock',
  'mdi-clock-fast': 'clock',
  'mdi-clock-edit-outline': 'clock',
  'mdi-clock-check-outline': 'clock',
  'mdi-clock-time-six-outline': 'clock',
  'mdi-clock-lock': 'clock_lock',
  'mdi-lock-clock': 'clock_lock',
  'mdi-progress-clock': 'clock',
  'mdi-timer': 'timer',
  'mdi-timer-outline': 'timer',
  'mdi-timer-refresh': 'timer',
  'mdi-timer-sand': 'hourglass',
  'mdi-alarm': 'clock_alarm',
  'mdi-history': 'history',

  // 人物 / 账号
  'mdi-account': 'person',
  'mdi-account-outline': 'person',
  'mdi-account-group': 'people',
  'mdi-account-group-outline': 'people',
  'mdi-account-multiple': 'people',
  'mdi-account-plus': 'person_add',
  'mdi-account-check': 'person_available',
  'mdi-account-star': 'person_star',
  'mdi-account-key': 'person_key',
  'mdi-account-question': 'person_question_mark',
  'mdi-account-tie': 'person_briefcase',
  'mdi-account-off': 'person_prohibited',
  'mdi-account-cancel': 'person_delete',
  'mdi-account-multiple-remove-outline': 'person_delete',
  'mdi-login': 'arrow_enter_left',
  'mdi-identifier': 'contact_card',
  'mdi-card-outline': 'contact_card',
  'mdi-card-text-outline': 'contact_card',

  // 传输 / 导入导出
  'mdi-download': 'arrow_download',
  'mdi-download-off': 'arrow_download_off',
  'mdi-upload': 'arrow_upload',
  'mdi-file-upload': 'arrow_upload',
  'mdi-import': 'arrow_import',
  'mdi-file-import-outline': 'arrow_import',
  'mdi-file-export-outline': 'arrow_export',
  'mdi-cloud-download': 'cloud_arrow_down',
  'mdi-cloud-upload': 'cloud_arrow_up',
  'mdi-cloud-check': 'cloud_checkmark',
  'mdi-cloud-sync': 'cloud_sync',
  'mdi-cloud-refresh': 'cloud_sync',
  'mdi-cloud-lock': 'cloud',
  'mdi-cloud-cog': 'cloud',
  'mdi-server': 'server',
  'mdi-server-network': 'server',
  'mdi-network': 'network_check',
  'mdi-ip-network': 'globe',
  'mdi-web': 'globe',
  'mdi-lan-connect': 'plug_connected',
  'mdi-connection-variant': 'link',

  // 数据库 / 存储
  'mdi-database': 'database',
  'mdi-database-alert': 'database',
  'mdi-database-off': 'database',
  'mdi-database-clock': 'database',
  'mdi-database-arrow-up': 'database_arrow_up',
  'mdi-database-import-outline': 'database_arrow_right',
  'mdi-database-export': 'database_arrow_right',
  'mdi-database-cog': 'database_settings',
  'mdi-database-cog-outline': 'database_settings',
  'mdi-database-edit': 'database_settings',
  'mdi-database-sync': 'database_switch',
  'mdi-key': 'key',
  'mdi-key-variant': 'key',
  'mdi-key-chain': 'key_multiple',
  'mdi-lock': 'lock_closed',
  'mdi-lock-outline': 'lock_closed',
  'mdi-lock-alert': 'lock_closed',
  'mdi-lock-open': 'lock_open',
  'mdi-shield-check': 'shield_checkmark',
  'mdi-shield-check-outline': 'shield_checkmark',
  'mdi-shield-key': 'shield_keyhole',
  'mdi-shield-account': 'shield',

  // 文件 / 文档
  'mdi-file-document-outline': 'document',
  'mdi-file-pdf-box': 'document_pdf',
  'mdi-file-delimited-outline': 'document_csv',
  'mdi-file-image-outline': 'image',
  'mdi-text-box': 'textbox',
  'mdi-text-box-outline': 'textbox',
  'mdi-form-textbox': 'textbox',
  'mdi-book': 'book',
  'mdi-book-outline': 'book',
  'mdi-book-multiple': 'book',
  'mdi-book-edit': 'book',
  'mdi-book-open-variant': 'book_open',
  'mdi-book-open-page-variant': 'book_open',
  'mdi-book-open-blank-variant-outline': 'book_open',
  'mdi-notebook': 'notebook',
  'mdi-notebook-outline': 'notebook',
  'mdi-new-box': 'add_square',
  'mdi-package-variant': 'box',
  'mdi-treasure-chest': 'box',
  'mdi-clipboard-alert-outline': 'clipboard_error',
  'mdi-clipboard-text-outline': 'clipboard_text_ltr',
  'mdi-format-list-bulleted': 'text_bullet_list',
  'mdi-format-list-numbered': 'text_number_list_ltr',
  'mdi-list-box': 'text_bullet_list_square',
  'mdi-sort-variant': 'arrow_sort',
  'mdi-sort-alphabetical-variant': 'text_sort_ascending',
  'mdi-sort-alphabetical-ascending': 'text_sort_ascending',
  'mdi-alphabetical': 'text_sort_ascending',
  'mdi-drag-vertical': 're_order_dots_vertical',

  // 排版 / 文字
  'mdi-format-font': 'text_font',
  'mdi-format-size': 'text_font_size',
  'mdi-format-text': 'text_t',
  'mdi-format-color-fill': 'color_fill',
  'mdi-format-size-h1': 'text_header_1',

  // 媒体 / 音频
  'mdi-play': 'play',
  'mdi-play-circle': 'play_circle',
  'mdi-play-circle-outline': 'play_circle',
  'mdi-animation-play': 'play_circle',
  'mdi-pause': 'pause',
  'mdi-stop': 'stop',
  'mdi-record-circle': 'record',
  'mdi-microphone': 'mic',
  'mdi-microphone-outline': 'mic',
  'mdi-microphone-off': 'mic_off',
  'mdi-microphone-question': 'mic',
  'mdi-volume-high': 'speaker_2',
  'mdi-music-note': 'music_note_1',
  'mdi-video': 'video',
  'mdi-video-check': 'video',
  'mdi-image': 'image',
  'mdi-image-area': 'image',
  'mdi-image-plus': 'image_add',
  'mdi-image-search': 'image_search',
  'mdi-camera': 'camera',

  // 方向 / 箭头
  'mdi-arrow-up': 'arrow_up',
  'mdi-arrow-up-bold': 'arrow_up',
  'mdi-arrow-down': 'arrow_down',
  'mdi-arrow-left': 'arrow_left',
  'mdi-arrow-right': 'arrow_right',
  'mdi-arrow-right-bold': 'arrow_right',
  'mdi-arrow-left-drop-circle': 'arrow_circle_left',
  'mdi-arrow-collapse-vertical': 'arrow_minimize_vertical',
  'mdi-arrow-expand-vertical': 'arrow_maximize_vertical',
  'mdi-chevron-up': 'chevron_up',
  'mdi-chevron-down': 'chevron_down',
  'mdi-chevron-left': 'chevron_left',
  'mdi-chevron-right': 'chevron_right',
  'mdi-swap-horizontal': 'arrow_swap',
  'mdi-swap-vertical-bold': 'arrow_bidirectional_up_down',
  'mdi-compare': 'arrow_swap',
  'mdi-shuffle-variant': 'arrow_shuffle',
  'mdi-transit-connection-variant': 'arrow_routing',

  // 天气
  'mdi-weather-sunny': 'weather_sunny',
  'mdi-weather-cloudy': 'weather_cloudy',
  'mdi-weather-rainy': 'weather_rain',
  'mdi-weather-pouring': 'weather_rain_showers_day',
  'mdi-weather-partly-cloudy': 'weather_partly_cloudy_day',
  'mdi-weather-snowy': 'weather_snow',
  'mdi-weather-snowy-heavy': 'weather_snow',
  'mdi-weather-hail': 'weather_hail_day',
  'mdi-weather-fog': 'weather_fog',
  'mdi-weather-windy': 'weather_squalls',
  'mdi-weather-lightning-rainy': 'weather_thunderstorm',
  'mdi-moon-waning-crescent': 'weather_moon',
  'mdi-thermometer': 'temperature',
  'mdi-water-percent': 'water',

  // 开发 / 代码
  'mdi-code-json': 'code',
  'mdi-code-tags': 'code',
  'mdi-code-braces': 'code',
  'mdi-developer-board': 'code_block',
  'mdi-github': 'code',
  'mdi-bug': 'bug',
  'mdi-bug-outline': 'bug',
  'mdi-test-tube': 'beaker',
  'mdi-monitor': 'desktop',
  'mdi-monitor-cellphone': 'desktop',
  'mdi-monitor-shimmer': 'desktop',
  'mdi-laptop': 'laptop',
  'mdi-cellphone-arrow-down': 'phone_arrow_right',
  'mdi-dialpad': 'keyboard',
  'mdi-qqchat': 'chat',

  // 消息 / 沟通
  'mdi-chat': 'chat',
  'mdi-chat-processing': 'chat',
  'mdi-comment-quote': 'comment_quote',
  'mdi-view-grid-outline': 'grid',
  'mdi-file-word-outline': 'document_word',
  'mdi-message-text': 'chat',
  'mdi-message-text-outline': 'chat',
  'mdi-message-outline': 'chat',
  'mdi-message-badge-outline': 'chat',
  'mdi-message-off-outline': 'chat_off',
  'mdi-message-alert': 'chat_warning',
  'mdi-bullhorn': 'megaphone',
  'mdi-email': 'mail',
  'mdi-inbox': 'mail_inbox',
  'mdi-inbox-outline': 'mail_inbox',
  'mdi-send': 'send',
  'mdi-bell': 'alert',
  'mdi-bell-outline': 'alert',
  'mdi-bell-ring': 'alert',
  'mdi-bell-alert': 'alert',
  'mdi-thought-bubble': 'chat',

  // 布局 / 面板
  'mdi-dock-left': 'panel_left',
  'mdi-dock-bottom': 'arrow_minimize',
  'mdi-dots-grid': 'grid_dots',
  'mdi-dots-vertical': 'more_vertical',
  'mdi-widgets-outline': 'grid',
  'mdi-menu': 'navigation',
  'mdi-fit-to-page-outline': 'arrow_fit',

  // 图表
  'mdi-chart-line': 'data_line',
  'mdi-chart-bar': 'data_bar_vertical',
  'mdi-chart-box-outline': 'data_bar_vertical',
  'mdi-chart-arc': 'data_pie',
  'mdi-waveform': 'pulse',
  'mdi-pulse': 'pulse',
  'mdi-speedometer': 'gauge',
  'mdi-speedometer-slow': 'gauge',

  // 状态 / 勾选
  'mdi-checkbox-multiple-marked': 'checkbox_checked',
  'mdi-checkbox-multiple-blank-outline': 'checkbox_unchecked',
  'mdi-checkbox-blank-circle-outline': 'circle',
  'mdi-circle-small': 'circle_small',
  'mdi-circle-half-full': 'circle_half_fill',
  'mdi-star': 'star',
  'mdi-star-circle': 'star',
  'mdi-star-circle-outline': 'star',
  'mdi-heart': 'heart',
  'mdi-flag': 'flag',
  'mdi-tag': 'tag',
  'mdi-tag-multiple-outline': 'tag_multiple',
  'mdi-pin': 'pin',

  // 地点 / 地图
  'mdi-map-marker-radius': 'location',
  'mdi-crosshairs-gps': 'location_target_square',
  'mdi-home': 'home',

  // 教学 / 学习
  'mdi-school': 'hat_graduation',
  'mdi-school-outline': 'hat_graduation',

  // 手感 / 手势
  'mdi-hand-wave': 'hand_wave',
  'mdi-hand-back-left': 'hand_left',
  'mdi-gesture-tap': 'tap_single',
  'mdi-gesture-tap-button': 'tap_single',
  'mdi-gesture-tap-hold': 'tap_double',
  'mdi-gesture-swipe': 'swipe_right',

  // 创作 / 智能化
  'mdi-auto-fix': 'wand',
  'mdi-broom': 'broom',
  'mdi-brain': 'brain',
  'mdi-rocket-launch': 'rocket',
  'mdi-rocket-launch-outline': 'rocket',
  'mdi-flash': 'flash',
  'mdi-flash-alert': 'flash',
  'mdi-lightbulb-outline': 'lightbulb',
  'mdi-eye-outline': 'eye',
  'mdi-eyedropper': 'eyedropper',
  'mdi-emoticon-outline': 'emoji',
  'mdi-leaf': 'leaf_one',
  'mdi-liquid-spot': 'water',
  'mdi-umbrella': 'umbrella',
  'mdi-dice-multiple': 'games',
  'mdi-fountain-pen-tip': 'pen',

  // 其他杂项
  'mdi-rename-box': 'rename',
  'mdi-toggle-switch-outline': 'toggle_right',
  'mdi-numeric': 'number_symbol',
  'mdi-numeric-negative-1': 'number_symbol',
  'mdi-counter': 'number_symbol',
  'mdi-blur': 'blur',
  'mdi-blur-off': 'blur',

  // Vuetify 内置别名图标（下拉、勾选、单选、翻页等），避免依赖 MDI 字体
  'mdi-menu-down': 'chevron_down',
  'mdi-menu-right': 'chevron_right',
  'mdi-checkbox-marked': 'checkbox_checked',
  'mdi-checkbox-blank-outline': 'checkbox_unchecked',
  'mdi-minus-box': 'checkbox_indeterminate',
  'mdi-radiobox-marked': 'radio_button',
  'mdi-radiobox-blank': 'radio_button',
  'mdi-circle': 'circle',
  'mdi-star-outline': 'star',
  'mdi-star-half-full': 'star_half',
  'mdi-cached': 'arrow_sync',
  'mdi-page-first': 'chevron_left',
  'mdi-page-last': 'chevron_right',
  'mdi-unfold-more-horizontal': 'chevron_up_down',
  'mdi-paperclip': 'attach',
  'mdi-backspace': 'backspace',
  'mdi-volume-medium': 'speaker_2',
  'mdi-volume-low': 'speaker_1',
  'mdi-volume-variant-off': 'speaker_mute',
  'mdi-apple-keyboard-command': 'keyboard',
  'mdi-apple-keyboard-control': 'keyboard',
  'mdi-apple-keyboard-shift': 'keyboard',
  'mdi-apple-keyboard-option': 'keyboard',
  'mdi-keyboard-space': 'keyboard',
  'mdi-keyboard-return': 'keyboard',

  // 桌面端自绘标题栏窗口按钮
  'mdi-window-minimize': 'subtract',
  'mdi-window-maximize': 'square',
  'mdi-window-close': 'dismiss',
  'mdi-uuid': 'contact_card',
  'mdi-numeric-1-circle': 'number_circle_1',
  'mdi-numeric-2-circle': 'number_circle_2',
  'mdi-numeric-3-circle': 'number_circle_3',
  'mdi-numeric-4-circle': 'number_circle_4',
  'mdi-numeric-5-circle': 'number_circle_5',
  'mdi-numeric-6-circle': 'number_circle_6',
  'mdi-numeric-7-circle': 'number_circle_7',
  'mdi-numeric-8-circle': 'number_circle_8',
  'mdi-numeric-9-circle': 'number_circle_9',
}

// 源码里没有直接出现、由 Vuetify 内部别名使用的图标，也要一并生成
const EXTRA_ICON_NAMES = [
  'mdi-checkbox-marked',
  'mdi-checkbox-blank-outline',
  'mdi-minus-box',
  'mdi-circle',
  'mdi-menu-down',
  'mdi-menu-right',
  'mdi-radiobox-marked',
  'mdi-radiobox-blank',
  'mdi-star-outline',
  'mdi-star-half-full',
  'mdi-cached',
  'mdi-page-first',
  'mdi-page-last',
  'mdi-unfold-more-horizontal',
  'mdi-paperclip',
  'mdi-apple-keyboard-command',
  'mdi-apple-keyboard-control',
  'mdi-keyboard-space',
  'mdi-apple-keyboard-shift',
  'mdi-apple-keyboard-option',
  'mdi-keyboard-return',
  'mdi-backspace',
  'mdi-volume-medium',
  'mdi-volume-low',
  'mdi-volume-variant-off',
  'mdi-numeric-1-circle',
  'mdi-numeric-2-circle',
  'mdi-numeric-3-circle',
  'mdi-numeric-4-circle',
  'mdi-numeric-5-circle',
  'mdi-numeric-6-circle',
  'mdi-numeric-7-circle',
  'mdi-numeric-8-circle',
  'mdi-numeric-9-circle',
]

// 需要优先取实心版本的图标
const FILLED_PREFERRED = new Set(['mdi-radiobox-marked'])

// 自动转换规则：把 mdi 名（去掉 mdi- 前缀，- 换成 _）按顺序尝试转为 Fluent 基名
const AUTO_RULES = [
  (base) => base,
  (base) => base.replace(/_outline$/, ''),
  (base) => base.replace(/_variant$/, ''),
  (base) => base.replace(/_variant_outline$/, ''),
  (base) => base.replace(/_outline_variant$/, ''),
  (base) => base.replace(/_box_outline$/, ''),
  (base) => base.replace(/_box$/, ''),
  (base) => base.replace(/_circle_outline$/, '_circle'),
  (base) => base.replace(/_outline_circle$/, '_circle'),
  (base) => base.replace(/_multiple$/, ''),
  (base) => base.replace(/_multiple_outline$/, ''),
]

const MDI_PATTERN = /mdi-[a-z0-9-]+/g

function walk(dir, files = []) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name)
    if (entry.isDirectory()) {
      walk(full, files)
    } else if (entry.isFile() && /\.(vue|js)$/.test(entry.name) && full !== OUTPUT_FILE) {
      // 跳过生成产物本身，否则被删除的图标会残留
      files.push(full)
    }
  }
  return files
}

function collectIconNames(files) {
  const counts = new Map()
  for (const file of files) {
    const content = fs.readFileSync(file, 'utf8')
    const matches = content.match(MDI_PATTERN)
    if (!matches) continue
    for (const name of matches) {
      counts.set(name, (counts.get(name) ?? 0) + 1)
    }
  }
  return counts
}

function findIconFile(baseName, preferFilled = false) {
  const suffixes = preferFilled
    ? ['_24_filled.svg', '_24_regular.svg', '_20_filled.svg', '_20_regular.svg']
    : ['_24_regular.svg', '_24_filled.svg', '_20_regular.svg', '_20_filled.svg']
  for (const suffix of suffixes) {
    const file = path.join(ICON_DIR, `${baseName}${suffix}`)
    if (fs.existsSync(file)) return file
  }
  return null
}

function extractPathData(file) {
  const svg = fs.readFileSync(file, 'utf8')
  // 单个 Fluent 图标可能由多个 <path> 组成，需要全部拼接，否则会丢失图形
  const matches = [...svg.matchAll(/<path[^>]*\sd="([^"]+)"/g)]
  if (!matches.length) throw new Error(`无法从 ${file} 提取 path 的 d 属性`)
  return matches.map((m) => m[1]).join('')
}

function resolveIcon(mdiName) {
  const manual = MANUAL_MAP[mdiName]
  if (manual) {
    const file = findIconFile(manual, FILLED_PREFERRED.has(mdiName))
    if (file) return { baseName: manual, d: extractPathData(file) }
  }
  const base = mdiName.replace(/^mdi-/, '').replace(/-/g, '_')
  for (const rule of AUTO_RULES) {
    const candidate = rule(base)
    if (!candidate) continue
    const file = findIconFile(candidate)
    if (file) return { baseName: candidate, d: extractPathData(file) }
  }
  return null
}

function main() {
  if (!fs.existsSync(ICON_DIR)) {
    console.error(`未找到 Fluent 图标目录：${ICON_DIR}`)
    process.exit(1)
  }

  const files = walk(SRC_DIR)
  const counts = collectIconNames(files)
  for (const name of EXTRA_ICON_NAMES) {
    if (!counts.has(name)) counts.set(name, 1)
  }

  // 先解析全部图标，再按名称排序输出，保证生成结果稳定
  const mapped = new Map()
  const unmapped = []
  for (const name of [...counts.keys()].sort()) {
    const resolved = resolveIcon(name)
    if (resolved) {
      mapped.set(name, resolved.d)
    } else {
      unmapped.push(name)
    }
  }

  const entries = [...mapped.entries()]
    .map(([name, d]) => `  ${JSON.stringify(name)}: ${JSON.stringify(d)},`)
    .join('\n')

  const output = `/**
 * 由 scripts/generate-fluent-icons.mjs 生成，勿手改。
 * 未映射图标回退 MDI（@mdi/font）。
 * 生成命令：pnpm --filter @classworks/web run icons:fluent
 */
export const FLUENT_ICON_PATHS = {
${entries}
}

export const FLUENT_ICON_MAPPED_COUNT = ${mapped.size}
`

  fs.mkdirSync(path.dirname(OUTPUT_FILE), { recursive: true })
  fs.writeFileSync(OUTPUT_FILE, output, 'utf8')

  const sortedByFreq = [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  const unmappedByFreq = sortedByFreq.map(([name]) => name).filter((name) => unmapped.includes(name))

  console.log(`识别到 mdi 图标总数：${counts.size}`)
  console.log(`成功映射：${mapped.size}`)
  console.log(`未映射：${unmapped.length}`)
  if (unmappedByFreq.length) {
    console.log(`未映射清单（前 40 个，按使用频率）：\n  ${unmappedByFreq.slice(0, 40).join('\n  ')}`)
  }
  console.log(`输出文件：${path.relative(APP_ROOT, OUTPUT_FILE)}`)
}

main()
