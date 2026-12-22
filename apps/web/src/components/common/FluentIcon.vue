<template>
  <svg
    v-if="path"
    class="cw-fluent-icon"
    viewBox="0 0 24 24"
    fill="currentColor"
    aria-hidden="true"
  >
    <path :d="path" />
  </svg>
  <i v-else class="mdi" :class="String(icon || '').trim()" aria-hidden="true" />
</template>

<script setup>
import { computed } from 'vue'
// 由 scripts/generate-fluent-icons.mjs 生成
import { FLUENT_ICON_PATHS } from '@/utils/fluentIcons'

const props = defineProps({
  icon: {
    type: String,
    required: true,
  },
})

// 未映射的图标返回空字符串，模板回退到 MDI 字体图标
// 模板里 <v-icon> mdi-xxx </v-icon> 的文本会带首尾空格，这里统一去掉
const path = computed(() => FLUENT_ICON_PATHS[String(props.icon || '').trim()] ?? '')
</script>

<style scoped>
.cw-fluent-icon {
  width: 1em;
  height: 1em;
  display: block;
  flex: none;
}
</style>
