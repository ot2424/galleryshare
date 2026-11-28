<template>
  <div class="page-shell flex min-h-screen items-center justify-center px-4 py-8">
    <div class="glass-panel max-w-2xl rounded-[2rem] p-8 text-center sm:p-10">
      <div class="mb-5"><LanguageSelect /></div>
      <span class="eyebrow">404</span>
      <h1 class="mt-5 text-5xl text-[var(--ink)] sm:text-6xl">{{ t('notFound.title') }}</h1>
      <p class="mt-5 text-sm leading-7 text-[var(--muted)] sm:text-base">
        {{ t('notFound.body') }}
      </p>
      <router-link to="/" class="brand-button mt-8">
        {{ t('notFound.home') }}
      </router-link>
    </div>
  </div>
</template>

<script setup>
import LanguageSelect from './LanguageSelect.vue'
import { t } from '../i18n/index.js'
</script>
