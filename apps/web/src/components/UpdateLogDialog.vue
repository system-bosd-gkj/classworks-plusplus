<template>
  <v-dialog v-model="visible" max-width="520">
    <v-card rounded="xl">
      <v-card-title class="d-flex align-center">
        <v-icon class="mr-2" color="primary"> mdi-update </v-icon>
        更新日志
        <v-spacer />
        <v-btn icon="mdi-close" variant="text" @click="close" />
      </v-card-title>
      <v-card-subtitle v-if="version">当前版本：{{ version }}</v-card-subtitle>
      <v-card-text>
        <ul class="update-log-list">
          <li v-for="(item, index) in changelog" :key="index">{{ item }}</li>
        </ul>
      </v-card-text>
      <v-card-actions>
        <v-btn color="primary" variant="text" @click="disableForever">不再显示</v-btn>
        <v-spacer />
        <v-btn color="primary" variant="flat" @click="close">关闭</v-btn>
      </v-card-actions>
    </v-card>
  </v-dialog>
</template>

<script>
export default {
  name: 'UpdateLogDialog',
  props: {
    modelValue: Boolean,
    version: {
      type: String,
      default: '',
    },
    changelog: {
      type: Array,
      default: () => [],
    },
  },
  emits: ['update:modelValue', 'disable'],
  computed: {
    visible: {
      get() {
        return this.modelValue
      },
      set(value) {
        this.$emit('update:modelValue', value)
      },
    },
  },
  methods: {
    close() {
      this.$emit('update:modelValue', false)
    },
    disableForever() {
      this.$emit('disable')
      this.$emit('update:modelValue', false)
    },
  },
}
</script>

<style scoped>
.update-log-list {
  margin: 0;
  padding-left: 20px;
  line-height: 1.8;
}

.update-log-list li {
  margin-bottom: 4px;
}
</style>
