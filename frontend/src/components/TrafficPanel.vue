<template>
  <section class="soft-card mt-6 rounded-[1.5rem] p-5">
    <h2 class="text-xl font-semibold">{{ t('traffic.title') }}</h2>
    <RouterLink v-if="error === 401" class="underline" to="/login">{{ t('traffic.login') }}</RouterLink>
    <p v-else-if="error" role="alert">{{ t('traffic.error') }}</p>
    <template v-else-if="data">
      <p v-if="data.blocked" role="alert" class="text-red-700 font-semibold">{{ t('traffic.blocked') }}</p>
      <p v-else>{{ t('traffic.stop', { amount: volume(data.stopBytes) }) }}</p>
      <div class="mt-3 flex flex-wrap items-baseline justify-between gap-2">
        <p class="text-2xl font-semibold">{{ volume(data.bytes) }} / {{ volume(limit) }} · {{ percent }}</p>
        <p role="status" class="font-semibold" :class="tone">
          {{ t(ratio >= 1 ? 'traffic.over' : ratio >= 0.8 ? 'traffic.warning' : 'traffic.left',
            { amount: volume(Math.abs(limit - data.bytes)) }) }}
        </p>
      </div>
      <div class="my-3 h-2 overflow-hidden rounded-full bg-black/10" aria-hidden="true">
        <div class="h-full bg-current" :class="tone" :style="{ width: Math.min(100, ratio * 100) + '%' }"></div>
      </div>
      <p class="text-sm text-[var(--muted)]">
        {{ data.month }} UTC · {{ data.device }} · {{ t('traffic.times', { start: date(data.since), end: date(data.at) }) }}
      </p>
    </template>
    <p v-else>{{ t('admin.loadingShort') }}</p>
  </section>
</template>

<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue'
import { language, t } from '../i18n/index.js'

const data = ref(null)
const error = ref(null)
const limit = computed(() => data.value.limitTB * 1e12)
const ratio = computed(() => data.value.bytes / limit.value)
const percent = computed(() => ratio.value.toLocaleString(language.value, { style: 'percent', maximumFractionDigits: 2 }))
const tone = computed(() => data.value.blocked ? 'text-red-700' : ratio.value >= 0.8 ? 'text-amber-700' : 'text-emerald-700')
function volume(bytes) {
  const unit = bytes >= 1e12 ? 4 : bytes >= 1e9 ? 3 : bytes >= 1e6 ? 2 : bytes >= 1e3 ? 1 : 0
  return (bytes / 1000 ** unit).toLocaleString(language.value, { maximumFractionDigits: 3 }) + ' ' + ['B', 'kB', 'MB', 'GB', 'TB'][unit]
}
function date(ms) {
  return new Date(ms).toLocaleString(language.value, { dateStyle: 'short', timeStyle: 'short', timeZone: 'UTC' })
}

let timer
async function refresh() {
  try {
    const response = await fetch('/api/admin/traffic', { signal: AbortSignal.timeout(15000) })
    if (!response.ok) {
      error.value = response.status
      return
    }
    data.value = await response.json()
    error.value = null
  } catch {
    error.value = 503
  }
}
onMounted(() => {
  refresh()
  timer = setInterval(refresh, 10000)
})
onUnmounted(() => clearInterval(timer))
</script>
