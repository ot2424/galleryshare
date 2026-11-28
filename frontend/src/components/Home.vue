<template>
  <div class="page-shell relative overflow-hidden">
    <header class="fixed inset-x-0 top-0 z-50 px-4 pt-4 sm:px-6">
      <div class="glass-panel mx-auto flex max-w-7xl items-center justify-between rounded-full px-4 py-3 sm:px-6">
        <a href="#home" class="flex items-center gap-3">
          <div class="flex h-11 w-11 items-center justify-center rounded-full bg-[rgba(185,122,69,0.14)] text-lg font-bold text-[var(--accent-strong)]">
            GS
          </div>
          <div>
            <p class="text-sm font-extrabold uppercase tracking-[0.35em] text-[var(--accent-strong)]">GalleryShare</p>
            <p class="text-xs text-[var(--muted)]">{{ t('home.tagline') }}</p>
          </div>
        </a>

        <nav class="hidden items-center gap-8 text-sm font-semibold text-[var(--muted)] lg:flex">
          <a href="#home" class="transition hover:text-[var(--ink)]">{{ t('home.start') }}</a>
          <a href="#features" class="transition hover:text-[var(--ink)]">{{ t('home.features') }}</a>
          <a href="#workflow" class="transition hover:text-[var(--ink)]">{{ t('home.workflow') }}</a>
          <router-link to="/datenschutz" class="transition hover:text-[var(--ink)]">{{ t('home.privacy') }}</router-link>
        </nav>

        <div class="flex items-center gap-3">
          <LanguageSelect class="hidden lg:block" />
          <button class="brand-button hidden lg:inline-flex" @click="openLogin">{{ t('home.adminLogin') }}</button>
          <button
            class="inline-flex h-11 min-w-11 items-center justify-center rounded-full border border-[rgba(111,78,55,0.14)] bg-white/70 px-4 text-sm font-semibold text-[var(--accent-strong)] lg:hidden"
            @click="toggleMobileMenu"
            :aria-expanded="mobileMenuOpen"
            :aria-label="t('home.toggleNavigation')"
          >
            {{ mobileMenuOpen ? t('home.closeMenu') : t('home.menu') }}
          </button>
        </div>
      </div>

      <transition name="slide-fade">
        <div v-if="mobileMenuOpen" class="glass-panel mx-auto mt-3 max-w-7xl rounded-3xl px-5 py-4 lg:hidden">
          <div class="flex flex-col gap-4 text-sm font-semibold text-[var(--muted)]">
            <a href="#home" @click="mobileMenuOpen = false">{{ t('home.start') }}</a>
            <a href="#features" @click="mobileMenuOpen = false">{{ t('home.features') }}</a>
            <a href="#workflow" @click="mobileMenuOpen = false">{{ t('home.workflow') }}</a>
            <router-link to="/datenschutz" @click="mobileMenuOpen = false">{{ t('home.privacy') }}</router-link>
            <LanguageSelect class="self-start" />
            <button class="brand-button w-full" @click="openLogin">{{ t('home.adminLogin') }}</button>
          </div>
        </div>
      </transition>
    </header>

    <main>
      <section id="home" class="relative min-h-screen px-4 pb-16 pt-28 sm:px-6">
        <div class="absolute inset-0">
          <div
            v-for="(image, index) in images"
            :key="image"
            class="absolute inset-0 bg-cover bg-center transition-opacity duration-[1600ms]"
            :style="{
              backgroundImage: `linear-gradient(rgba(20, 13, 8, 0.48), rgba(20, 13, 8, 0.58)), url(${image})`,
              opacity: currentSlide === index ? 1 : 0
            }"
          ></div>
        </div>

        <div class="relative mx-auto grid min-h-[calc(100vh-8rem)] max-w-7xl items-center gap-10 lg:grid-cols-[1.15fr_0.85fr]">
          <div class="max-w-3xl text-white">
            <span class="eyebrow border-white/20 bg-white/10 text-white">{{ t('home.heroLabel') }}</span>
            <h1 class="mt-6 max-w-3xl text-5xl font-semibold leading-none sm:text-6xl lg:text-7xl">
              {{ t('home.heroTitle') }}
            </h1>
            <p class="mt-6 max-w-2xl text-base leading-7 text-white/82 sm:text-lg">
              {{ t('home.heroBody') }}
            </p>

            <div class="mt-8 flex flex-col gap-3 sm:flex-row">
              <button class="brand-button" @click="openLogin">{{ t('home.adminAction') }}</button>
              <a href="#features" class="secondary-button border-white/25 bg-white/10 text-white backdrop-blur-md">
                {{ t('home.learnMore') }}
              </a>
            </div>

            <div class="mt-10 grid gap-4 sm:grid-cols-3">
              <div class="rounded-3xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <p class="text-3xl font-semibold">48h</p>
                <p class="mt-1 text-sm text-white/72">{{ t('home.availability') }}</p>
              </div>
              <div class="rounded-3xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <p class="text-3xl font-semibold">ZIP</p>
                <p class="mt-1 text-sm text-white/72">{{ t('home.zip') }}</p>
              </div>
              <div class="rounded-3xl border border-white/15 bg-white/10 p-4 backdrop-blur-md">
                <p class="text-3xl font-semibold">QR</p>
                <p class="mt-1 text-sm text-white/72">{{ t('home.qr') }}</p>
              </div>
            </div>
          </div>

          <div class="glass-panel ml-auto max-w-xl rounded-[2rem] p-6 text-[var(--ink)] sm:p-8">
            <p class="eyebrow">{{ t('home.why') }}</p>
            <div class="mt-6 space-y-5">
              <div class="rounded-[1.5rem] bg-white/80 p-5">
                <p class="text-sm font-semibold uppercase tracking-[0.2em] text-[var(--accent-strong)]">{{ t('home.creators') }}</p>
                <p class="mt-2 text-2xl font-semibold">{{ t('home.creatorsBody') }}</p>
              </div>
              <div class="grid gap-4 sm:grid-cols-2">
                <div class="rounded-[1.5rem] bg-[rgba(255,255,255,0.78)] p-5">
                  <p class="text-sm font-semibold text-[var(--accent-strong)]">{{ t('home.secure') }}</p>
                  <p class="mt-2 text-sm leading-6 text-[var(--muted)]">
                    {{ t('home.secureBody') }}
                  </p>
                </div>
                <div class="rounded-[1.5rem] bg-[rgba(255,255,255,0.78)] p-5">
                  <p class="text-sm font-semibold text-[var(--accent-strong)]">{{ t('home.simple') }}</p>
                  <p class="mt-2 text-sm leading-6 text-[var(--muted)]">
                    {{ t('home.simpleBody') }}
                  </p>
                </div>
              </div>
              <div class="rounded-[1.5rem] border border-[rgba(111,78,55,0.12)] bg-[rgba(255,248,242,0.82)] p-5">
                <p class="text-sm leading-6 text-[var(--muted)]">
                  {{ t('home.audience') }}
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="features" class="px-4 py-20 sm:px-6">
        <div class="mx-auto max-w-7xl">
          <div class="flex max-w-2xl flex-col gap-4">
            <span class="eyebrow">{{ t('home.features') }}</span>
            <h2 class="text-4xl text-[var(--ink)] sm:text-5xl">{{ t('home.featuresTitle') }}</h2>
            <p class="text-base leading-7 text-[var(--muted)] sm:text-lg">
              {{ t('home.featuresBody') }}
            </p>
          </div>

          <div class="mt-10 grid gap-6 lg:grid-cols-3">
            <article v-for="feature in featureCards" :key="feature.title" class="soft-card rounded-[2rem] p-7">
              <p class="text-sm font-bold uppercase tracking-[0.22em] text-[var(--accent-strong)]">{{ feature.label }}</p>
              <h3 class="mt-4 text-3xl text-[var(--ink)]">{{ t(feature.title) }}</h3>
              <p class="mt-4 text-sm leading-7 text-[var(--muted)]">{{ t(feature.text) }}</p>
            </article>
          </div>
        </div>
      </section>

      <section id="workflow" class="px-4 py-20 sm:px-6">
        <div class="mx-auto grid max-w-7xl gap-8 lg:grid-cols-[0.9fr_1.1fr]">
          <div class="soft-card rounded-[2rem] p-8">
            <span class="eyebrow">{{ t('home.workflow') }}</span>
            <h2 class="mt-5 text-4xl text-[var(--ink)] sm:text-5xl">{{ t('home.workflowTitle') }}</h2>
            <p class="mt-5 text-base leading-7 text-[var(--muted)]">
              {{ t('home.workflowBody') }}
            </p>
          </div>

          <div class="grid gap-5">
            <div v-for="step in workflowSteps" :key="step.number" class="glass-panel rounded-[2rem] p-6 sm:p-8">
              <div class="flex flex-col gap-4 sm:flex-row sm:items-start">
                <div class="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[rgba(185,122,69,0.14)] text-xl font-extrabold text-[var(--accent-strong)]">
                  {{ step.number }}
                </div>
                <div>
                  <h3 class="text-2xl text-[var(--ink)]">{{ t(step.title) }}</h3>
                  <p class="mt-3 text-sm leading-7 text-[var(--muted)]">{{ t(step.text) }}</p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section id="legal" class="px-4 pb-24 pt-8 sm:px-6">
        <div class="soft-card mx-auto max-w-7xl rounded-[2rem] p-8 sm:p-10">
          <div class="grid gap-8 lg:grid-cols-[1fr_0.8fr]">
            <div>
              <span class="eyebrow">{{ t('home.legal') }}</span>
              <h2 class="mt-5 text-4xl text-[var(--ink)] sm:text-5xl">{{ t('home.legalTitle') }}</h2>
              <p class="mt-5 max-w-2xl text-base leading-7 text-[var(--muted)]">
                {{ t('home.legalBody') }}
              </p>
            </div>

            <div class="rounded-[1.75rem] bg-[rgba(245,233,218,0.7)] p-6">
              <p class="text-sm leading-7 text-[var(--muted)]">
                {{ t('home.legalDetails') }}
              </p>
              <router-link class="secondary-button mt-5 inline-flex" to="/datenschutz">{{ t('home.privacyLink') }}</router-link>
            </div>
          </div>
        </div>
      </section>
    </main>

    <transition name="fade">
      <div
        v-if="showLogin"
        class="fixed inset-0 z-[60] flex items-center justify-center bg-[rgba(21,13,8,0.64)] px-4 backdrop-blur-sm"
        @click.self="closeLogin"
      >
        <div class="glass-panel relative w-full max-w-md rounded-[2rem] p-4 sm:p-5">
          <button
            class="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-[rgba(111,78,55,0.12)] bg-white/70 text-xl text-[var(--muted)] transition hover:text-[var(--ink)]"
            @click="closeLogin"
            :aria-label="t('home.closeLogin')"
          >
            x
          </button>
          <Login @loginSuccess="handleLoginSuccess" />
        </div>
      </div>
    </transition>
  </div>
</template>

<script setup>
import LanguageSelect from './LanguageSelect.vue'
import { t } from '../i18n/index.js'
import { onMounted, onUnmounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import Login from './Login.vue'

const router = useRouter()
const showLogin = ref(false)
const mobileMenuOpen = ref(false)

const images = [
  'https://images.pexels.com/photos/307008/pexels-photo-307008.jpeg',
  'https://images.pexels.com/photos/169198/pexels-photo-169198.jpeg',
  'https://images.pexels.com/photos/265722/pexels-photo-265722.jpeg',
  'https://images.pexels.com/photos/325185/pexels-photo-325185.jpeg'
]

const featureCards = [
  {
    label: '01',
    title: 'home.featurePrivate',
    text: 'home.featurePrivateBody'
  },
  {
    label: '02',
    title: 'home.featureTemporary',
    text: 'home.featureTemporaryBody'
  },
  {
    label: '03',
    title: 'home.featureSharing',
    text: 'home.featureSharingBody'
  }
]

const workflowSteps = [
  {
    number: '01',
    title: 'home.stepCreate',
    text: 'home.stepCreateBody'
  },
  {
    number: '02',
    title: 'home.stepShare',
    text: 'home.stepShareBody'
  },
  {
    number: '03',
    title: 'home.stepDownload',
    text: 'home.stepDownloadBody'
  }
]

const currentSlide = ref(0)
let slideInterval

onMounted(() => {
  slideInterval = setInterval(() => {
    currentSlide.value = (currentSlide.value + 1) % images.length
  }, 4800)
})

onUnmounted(() => {
  clearInterval(slideInterval)
})

const closeLogin = () => {
  showLogin.value = false
}

const openLogin = () => {
  showLogin.value = true
  mobileMenuOpen.value = false
}

const toggleMobileMenu = () => {
  mobileMenuOpen.value = !mobileMenuOpen.value
}

const handleLoginSuccess = () => {
  closeLogin()
  router.push('/admin')
}
</script>

<style scoped>
.fade-enter-active,
.fade-leave-active {
  transition: opacity 0.25s ease;
}

.fade-enter-from,
.fade-leave-to {
  opacity: 0;
}

.slide-fade-enter-active,
.slide-fade-leave-active {
  transition: opacity 0.22s ease, transform 0.22s ease;
}

.slide-fade-enter-from,
.slide-fade-leave-to {
  opacity: 0;
  transform: translateY(-12px);
}
</style>
