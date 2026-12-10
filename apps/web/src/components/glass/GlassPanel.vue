<template>
  <liquid-glass
    v-if="liquid"
    :blur-radius-px="blurRadiusPx"
    :edge-map-max-px="edgeMapMaxPx"
    class="glass-panel"
  >
    <slot />
  </liquid-glass>
  <div v-else class="glass-panel">
    <slot />
  </div>
</template>

<script>
import LiquidGlass from './LiquidGlass.vue'
import { getSetting, watchSettings } from '@/utils/settings'

export default {
  name: 'GlassPanel',
  components: { LiquidGlass },
  props: {
    blurRadiusPx: {
      type: Number,
      default: 14,
    },
    edgeMapMaxPx: {
      type: Number,
      default: 28,
    },
  },
  data() {
    return {
      liquid: getSetting('theme.style') === 'liquid',
    }
  },
  mounted() {
    this.unwatch = watchSettings((_, event) => {
      const key = event?.detail?.key
      if (!key || key === 'theme.style') {
        this.liquid = getSetting('theme.style') === 'liquid'
      }
    })
  },
  beforeUnmount() {
    if (this.unwatch) this.unwatch()
  },
}
</script>

<style scoped>
.glass-panel {
  border-radius: inherit;
}
</style>
