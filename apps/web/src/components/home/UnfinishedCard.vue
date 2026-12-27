<template>
  <v-card
    border
    class="unfinished-card"
    :class="{ 'unfinished-card--collapsed': book.collapsed }"
    rounded="xl"
  >
    <div class="unfinished-card__head">
      <v-icon color="warning" icon="mdi-clipboard-alert-outline" size="small" />
      <span class="unfinished-card__name">{{ book.name }}</span>
      <span class="unfinished-card__count">{{ (book.ids || []).length }} 人未交</span>
      <v-spacer />
      <v-btn
        :icon="book.collapsed ? 'mdi-chevron-down' : 'mdi-chevron-up'"
        size="x-small"
        variant="text"
        :title="book.collapsed ? '展开' : '收起'"
        @click.stop="$emit('toggle-collapse')"
      />
      <v-btn
        icon="mdi-close"
        size="x-small"
        variant="text"
        title="删除此作业本"
        @click.stop="$emit('remove-book')"
      />
    </div>

    <div v-if="book.collapsed" class="unfinished-card__marquee">
      <div class="unfinished-card__track">
        <span v-for="id in book.ids" :key="`a-${id}`" class="unfinished-card__tag">{{ id }}</span>
        <span
          v-for="id in book.ids"
          :key="`b-${id}`"
          class="unfinished-card__tag"
          aria-hidden="true"
        >
          {{ id }}
        </span>
      </div>
    </div>

    <div v-else class="unfinished-card__ids" :style="contentStyle">
      <v-chip
        v-for="id in book.ids"
        :key="id"
        closable
        color="warning"
        size="small"
        variant="tonal"
        @click:close="$emit('remove-id', id)"
      >
        {{ id }}
      </v-chip>
      <input
        v-model="input"
        class="unfinished-card__input"
        placeholder="输入学号，空格分隔"
        @click.stop
        @keydown.enter.prevent="commit"
        @blur="commit"
      />
    </div>
  </v-card>
</template>

<script>
import { parseUnfinishedIds } from '@/utils/unfinished'

export default {
  name: 'UnfinishedCard',
  props: {
    book: {
      type: Object,
      required: true,
    },
    contentStyle: {
      type: Object,
      default: () => ({}),
    },
  },
  emits: ['toggle-collapse', 'remove-book', 'remove-id', 'add-ids'],
  data() {
    return {
      input: '',
    }
  },
  methods: {
    commit() {
      const ids = parseUnfinishedIds(this.input)
      if (!ids.length) {
        this.input = ''
        return
      }
      this.$emit('add-ids', ids)
      this.input = ''
    },
  },
}
</script>

<style scoped>
.unfinished-card {
  display: flex;
  flex-direction: column;
  min-height: 156px;
  padding: 14px 16px;
  background: rgba(var(--v-theme-warning), 0.1);
  border-color: rgba(var(--v-theme-warning), 0.26) !important;
  transition: min-height 0.2s ease;
}

.unfinished-card--collapsed {
  min-height: 0;
  padding: 8px 16px;
}

.unfinished-card__head {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 10px;
}

.unfinished-card--collapsed .unfinished-card__head {
  margin-bottom: 0;
}

.unfinished-card__marquee {
  margin-top: 6px;
  overflow: hidden;
  mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent);
  -webkit-mask-image: linear-gradient(90deg, transparent, #000 6%, #000 94%, transparent);
}

.unfinished-card__track {
  display: inline-flex;
  gap: 14px;
  white-space: nowrap;
  animation: unfinished-marquee 14s linear infinite;
}

.unfinished-card:hover .unfinished-card__track {
  animation-play-state: paused;
}

.unfinished-card__tag {
  font-size: 0.95rem;
  font-variant-numeric: tabular-nums;
  color: rgb(var(--v-theme-warning));
}

@keyframes unfinished-marquee {
  from {
    transform: translateX(0);
  }
  to {
    transform: translateX(-50%);
  }
}

.unfinished-card__name {
  font-size: 1rem;
  font-weight: 700;
}

.unfinished-card__count {
  margin-left: 2px;
  font-size: 0.9rem;
  color: rgba(var(--v-theme-on-surface), 0.7);
  white-space: nowrap;
}

.unfinished-card__ids {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 6px;
  font-size: 1rem;
}

.unfinished-card__input {
  min-width: 110px;
  flex: 1;
  height: 26px;
  padding: 0 8px;
  border: 1px dashed rgba(var(--v-theme-warning), 0.45);
  border-radius: 8px;
  background: transparent;
  color: rgba(var(--v-theme-on-surface), 0.9);
  font-size: 0.9rem;
  outline: none;
}

.unfinished-card__input:focus {
  border-color: rgb(var(--v-theme-warning));
}
</style>
