<template>
  <v-card
    :class="{ 'hitokoto-handwriting': handwriting }"
    class="hitokoto-card"
    elevation="2"
    border
    rounded="xl"
    :loading="loading"
    height="100%"
    @click="fetchSentence"
  >
    <v-card-text class="pa-6 d-flex flex-column justify-center" style="height: 100%">
      <template v-if="isWord">
        <div class="font-weight-bold mb-2 serif-font" :style="contentStyle">
          {{ sentence }}
        </div>
        <div class="word-meta serif-font" :style="contentStyle">
          <span v-if="author" class="mr-2">{{ author }}</span>
          <span v-if="origin">{{ origin }}</span>
        </div>
      </template>
      <template v-else>
        <div class="font-weight-medium mb-4 serif-font" :style="contentStyle">
          {{ sentence }}
        </div>
        <div class="text-medium-emphasis serif-font" :style="authorStyle">
          <span v-if="author" class="mr-2">{{ author }}</span>
          <span v-if="origin">《{{ origin }}》</span>
        </div>
      </template>
    </v-card-text>
  </v-card>
</template>

<script>
import { SettingsManager, watchSettings } from '@/utils/settings'
import dataProvider from '@/utils/dataProvider'
import axios from 'axios'
import { Base64 } from 'js-base64'
import ENGLISH_WORDS from '@/utils/englishWords'
import LOCAL_SENTENCES from '@/utils/localSentences'
import { checkOnline } from '@/utils/networkStatus'

// 全局敏感词列表，强制生效。
const GLOBAL_SENSITIVE_WORDS_ENCODED = ['6IO4', '5Lmz', '6JCd6I6J', '5rer', '5aW4']

// 解码敏感词列表
const GLOBAL_SENSITIVE_WORDS = GLOBAL_SENSITIVE_WORDS_ENCODED.map((word) => Base64.decode(word))

// 一言字体大小比例（75%的全局字体大小）
const HITOKOTO_FONT_RATIO = 0.75

export default {
  name: 'HitokotoCard',
  data() {
    return {
      enabled: false,
      refreshInterval: 60,
      kvConfig: {
        sources: ['zhaoyu'],
        sensitiveWords: [],
        hitokotoCategories: [],
      },
      sentence: '',
      author: '',
      origin: '',
      isWord: false,
      loading: false,
      timer: null,
      unwatch: null,
      fontSize: 28, // Will be updated in mounted()
      handwriting: false,
    }
  },
  computed: {
    fontRatio() {
      // 手写体（Inkfree / 华文行楷）字形偏小，按接近作业正文字号显示
      return this.handwriting ? 1 : HITOKOTO_FONT_RATIO
    },
    contentStyle() {
      return {
        'font-size': `${this.fontSize * this.fontRatio}px`,
        'white-space': 'pre-wrap',
        'line-height': this.handwriting ? '1.75' : '1.6',
        'text-align': 'left',
      }
    },
    authorStyle() {
      const AUTHOR_FONT_RATIO = 0.6 // Author font size is 60% of the main font size
      return {
        'font-size': `${this.fontSize * this.fontRatio * AUTHOR_FONT_RATIO}px`,
        'text-align': 'left',
      }
    },
  },
  async mounted() {
    this.restoreCachedSentence()
    this.loadLocalSettings()
    await this.loadKvSettings()

    this.fetchSentence()
    this.startTimer()

    this.unwatch = watchSettings(() => {
      this.loadLocalSettings()
      this.startTimer()
    })
  },
  beforeUnmount() {
    this.stopTimer()
    if (this.unwatch) {
      this.unwatch()
    }
  },
  methods: {
    restoreCachedSentence() {
      try {
        const raw = localStorage.getItem('classworks-last-hitokoto')
        if (!raw) return false
        const data = JSON.parse(raw)
        if (data && data.sentence) {
          this.sentence = data.sentence
          this.author = data.author || ''
          this.origin = data.origin || ''
          this.isWord = Boolean(data.isWord)
          return true
        }
      } catch {
        /* ignore cache errors */
      }
      return false
    },
    saveCachedSentence() {
      try {
        localStorage.setItem(
          'classworks-last-hitokoto',
          JSON.stringify({
            sentence: this.sentence,
            author: this.author,
            origin: this.origin,
            isWord: this.isWord,
          }),
        )
      } catch {
        /* ignore quota errors */
      }
    },
    loadLocalSettings() {
      this.enabled = SettingsManager.getSetting('hitokoto.enabled')
      this.refreshInterval = SettingsManager.getSetting('hitokoto.refreshInterval')
      this.fontSize = SettingsManager.getSetting('font.size')
      this.handwriting = SettingsManager.getSetting('hitokoto.handwriting') === true
    },
    async loadKvSettings() {
      try {
        const res = await dataProvider.loadData('sentence-info')
        let data = res
        if (res && res.data) {
          data = res.data
        }

        if (data) {
          this.kvConfig = {
            sources:
              Array.isArray(data.sources) && data.sources.length > 0 ? data.sources : ['zhaoyu'],
            sensitiveWords: data.sensitiveWords
              ? data.sensitiveWords
                  .split(/[,，]/)
                  .map((w) => w.trim())
                  .filter((w) => w)
              : [],
            jinrishiciToken: data.jinrishiciToken,
            hitokotoCategories: Array.isArray(data.hitokotoCategories)
              ? data.hitokotoCategories
              : [],
            weights:
              data.weights && typeof data.weights === 'object' ? { ...data.weights } : {},
            customLines: String(data.customTxt || '')
              .split(/\r?\n/)
              .map((line) => line.trim())
              .filter(Boolean),
            customName: data.customTxtName || '自定义 TXT',
          }
        }
      } catch (e) {
        console.error('Failed to load sentence-info', e)
      }
    },
    startTimer() {
      if (this.timer) clearInterval(this.timer)
      if (this.refreshInterval > 0) {
        this.timer = setInterval(this.fetchSentence, this.refreshInterval * 1000)
      }
    },
    showEnglishWord() {
      const entry = ENGLISH_WORDS[Math.floor(Math.random() * ENGLISH_WORDS.length)]
      if (!entry) return false
      this.sentence = entry.word
      this.author = entry.phonetic
      this.origin = [entry.pos, entry.meaning].filter(Boolean).join(' ')
      this.isWord = true
      this.saveCachedSentence()
      return true
    },
    showLocalSentence() {
      const entry = LOCAL_SENTENCES[Math.floor(Math.random() * LOCAL_SENTENCES.length)]
      if (!entry) return false
      this.sentence = entry.content
      this.author = entry.author
      this.origin = entry.origin
      this.isWord = false
      this.saveCachedSentence()
      return true
    },
    showCustomSentence() {
      const lines = this.kvConfig.customLines || []
      if (!lines.length) return false
      const content = lines[Math.floor(Math.random() * lines.length)]
      if (!content) return false
      const combinedWords = [...GLOBAL_SENSITIVE_WORDS, ...this.kvConfig.sensitiveWords]
      if (combinedWords.some((word) => word && content.includes(word))) return false
      this.sentence = content
      this.author = ''
      this.origin = this.kvConfig.customName || '自定义 TXT'
      this.isWord = false
      this.saveCachedSentence()
      return true
    },
    pickWeightedSource(pool) {
      const weights = this.kvConfig.weights || {}
      const weighted = pool.map((source) => {
        const value = Number(weights[source])
        return { source, weight: Number.isFinite(value) && value > 0 ? value : 20 }
      })
      const total = weighted.reduce((sum, item) => sum + item.weight, 0)
      if (total <= 0) return pool[Math.floor(Math.random() * pool.length)]
      let roll = Math.random() * total
      for (const item of weighted) {
        roll -= item.weight
        if (roll <= 0) return item.source
      }
      return weighted[weighted.length - 1].source
    },
    async fetchOnlineSource(source) {
      if (source === 'hitokoto') {
        const params = new URLSearchParams()
        const categories = this.kvConfig.hitokotoCategories
        if (Array.isArray(categories) && categories.length > 0) {
          categories.forEach((cat) => params.append('c', cat))
        }
        const url = 'https://v1.hitokoto.cn/' + (params.toString() ? '?' + params.toString() : '')
        const res = await axios.get(url)
        const data = res.data || {}
        return { content: data.hitokoto, author: data.from_who, origin: data.from }
      }
      if (source === 'zhaoyu') {
        const res = await axios.get('https://hub.saintic.com/openservice/sentence/all.json')
        if (res.data?.success) {
          const data = res.data.data || {}
          return {
            content: data.sentence || data.content || data.name,
            author: data.author,
            origin: data.name || data.origin,
          }
        }
        return null
      }
      if (source === 'jinrishici') {
        if (!this.kvConfig.jinrishiciToken) return null
        const res = await axios.get(
          'https://v2.jinrishici.com/one.json?client=npm-sdk/1.0&X-User-Token=' +
            encodeURIComponent(this.kvConfig.jinrishiciToken),
          {},
        )
        if (res.data?.status === 'success') {
          const data = res.data.data || {}
          return {
            content: data.content,
            author: data.origin?.author,
            origin: data.origin?.title,
          }
        }
        return null
      }
      return null
    },
    stopTimer() {
      if (this.timer) clearInterval(this.timer)
    },
    async fetchSentence() {
      if (this.loading) return
      this.loading = true
      try {
        const online = await checkOnline()
        const englishEnabled = SettingsManager.getSetting('hitokoto.englishWords') !== false
        const customAvailable = (this.kvConfig.customLines || []).length > 0

        const available = []
        for (const source of this.kvConfig.sources || []) {
          if (['hitokoto', 'zhaoyu', 'jinrishici'].includes(source)) available.push(source)
        }
        if (englishEnabled) available.push('english')
        if (customAvailable) available.push('custom')

        let pool = online
          ? available
          : available.filter((source) => source === 'english' || source === 'custom')

        if (!pool.length) {
          if (!this.showLocalSentence()) {
            if (!this.restoreCachedSentence()) {
              this.sentence = '获取失败'
              this.author = ''
              this.origin = ''
            }
          }
          return
        }

        const failed = new Set()
        while (pool.some((source) => !failed.has(source))) {
          const remaining = pool.filter((source) => !failed.has(source))
          const source = this.pickWeightedSource(remaining)

          if (source === 'english') {
            if (this.showEnglishWord()) return
            failed.add(source)
            continue
          }
          if (source === 'custom') {
            if (this.showCustomSentence()) return
            failed.add(source)
            continue
          }

          try {
            const result = await this.fetchOnlineSource(source)
            const content = result?.content
            if (!content) {
              failed.add(source)
              continue
            }
            const combinedWords = [...GLOBAL_SENSITIVE_WORDS, ...this.kvConfig.sensitiveWords]
            if (combinedWords.some((word) => word && content.includes(word))) {
              failed.add(source)
              continue
            }
            this.sentence = content
            this.author = result.author || ''
            this.origin = result.origin || '未知'
            this.isWord = false
            this.saveCachedSentence()
            return
          } catch (error) {
            console.warn(`Failed to fetch sentence from ${source}`, error)
            failed.add(source)
          }
        }

        // 所有在线源失败时回退本地诗句 / 英语单词 / 上次缓存
        if (!this.showLocalSentence() && englishEnabled && this.showEnglishWord()) return
        if (!this.sentence || this.sentence === '获取失败') {
          if (!this.restoreCachedSentence()) {
            this.sentence = '获取失败'
            this.author = ''
            this.origin = ''
          }
        }
      } catch (e) {
        console.error('Failed to fetch sentence', e)
        if (!this.sentence || this.sentence === '获取失败') {
          if (!this.restoreCachedSentence()) {
            this.sentence = '获取失败'
            this.author = ''
            this.origin = ''
          }
        }
      } finally {
        this.loading = false
      }
    },
  },
}
</script>

<style scoped>
.hitokoto-card {
  cursor: pointer;
  transition: all 0.3s ease;
}
.hitokoto-card:hover {
  transform: translateY(-2px);
}
.serif-font {
  font-family:
    'Noto Serif SC', 'Source Han Serif SC', 'Source Han Serif', source-han-serif-sc, 'Songti SC',
    'SimSun', 'Hiragino Sans GB', system-ui, serif;
}

/* 手写体：英文 Inkfree，中文华文行楷（回退到楷体/行楷） */
.hitokoto-handwriting .serif-font {
  font-family:
    'Ink Free', 'Inkfree', 'Segoe Print', 'STXingkai', '华文行楷', 'STKaiti', 'KaiTi', '楷体',
    cursive;
}

/* 单词卡的音标 / 词性 / 释义与单词保持相同字号 */
.word-meta {
  opacity: 0.82;
  word-break: break-word;
}

</style>
