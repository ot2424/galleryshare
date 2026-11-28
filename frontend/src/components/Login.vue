<template>
  <div class="rounded-[1.6rem] bg-[rgba(255,251,247,0.86)] p-6 sm:p-7">
    <span class="eyebrow">{{ t('login.label') }}</span>
    <h1 class="mt-5 text-4xl text-[var(--ink)]">{{ t('login.title') }}</h1>
    <p class="mt-3 text-sm leading-7 text-[var(--muted)]">
      {{ t('login.intro') }}
    </p>

    <LanguageSelect class="mt-4" />

    <div class="mt-6 space-y-4">
      <input
        v-model="username"
        :placeholder="t('login.username')"
        class="field-input"
      />
      <input
        v-model="password"
        type="password"
        :placeholder="t('login.password')"
        class="field-input"
      />
    </div>

    <button
      class="brand-button mt-6 w-full"
      @click="login"
      :disabled="loading"
    >
      {{ loading ? t('login.signingIn') : t('login.submit') }}
    </button>
  </div>
</template>

<script setup>
import LanguageSelect from './LanguageSelect.vue'
import { t } from '../i18n/index.js'
import { ref } from 'vue'
import { useRouter } from 'vue-router'

const username = ref('')
const password = ref('')
const loading = ref(false)
const router = useRouter()

const emit = defineEmits(['loginSuccess'])

const login = async () => {
  loading.value = true
  try {
    const res = await fetch('/api/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: username.value,
        password: password.value
      })
    })

    if (res.ok) {
      const data = await res.json()
      localStorage.setItem('auth', data.token || 'true')
      emit('loginSuccess')
      router.push('/admin')
    } else {
      alert(t('login.invalid'))
    }
  } catch (err) {
    alert(t('login.serverError'))
  } finally {
    loading.value = false
  }
}
</script>
