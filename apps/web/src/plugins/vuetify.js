/**
 * plugins/vuetify.js
 *
 * Framework documentation: https://vuetifyjs.com`
 */

// Styles
import '@mdi/font/css/materialdesignicons.css'
import 'vuetify/styles'

// Composables
import { createVuetify } from 'vuetify'

// 图标组件：Fluent System Icons（未映射的图标回退 MDI）
import FluentIcon from '@/components/common/FluentIcon.vue'

// https://vuetifyjs.com/en/introduction/why-vuetify/#feature-guides
export default createVuetify({
  theme: {
    defaultTheme: 'dark',
  },
  icons: {
    defaultSet: 'cw',
    sets: {
      cw: { component: FluentIcon },
    },
  },
})
