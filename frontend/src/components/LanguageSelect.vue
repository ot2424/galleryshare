<template>
  <select
    class="rounded-full border border-[rgba(111,78,55,0.2)] bg-white px-3 py-2 text-sm font-semibold text-[var(--ink)]"
    :aria-label="t('common.language')"
    :value="language"
    @change="setLanguage($event.target.value)"
  >
    <option v-for="{ code, name } in languages" :key="code" :value="code" :lang="code">
      {{ name }}
    </option>
  </select>
</template>

<script setup>
import { language, languages, setLanguage, t } from '../i18n/index.js'
</script>
