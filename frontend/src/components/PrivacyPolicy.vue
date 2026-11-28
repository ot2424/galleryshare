<template>
  <div class="page-shell min-h-screen px-4 py-8 sm:px-6 sm:py-10">
    <div class="mx-auto max-w-5xl">
      <div class="mb-4 flex justify-end"><LanguageSelect /></div>
      <section class="glass-panel rounded-[2rem] p-6 sm:p-8">
        <div class="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
          <div class="max-w-3xl">
            <span class="eyebrow">{{ t('privacy.label') }}</span>
            <h1 class="mt-5 text-4xl text-[var(--ink)] sm:text-5xl">{{ t('privacy.title') }}</h1>
            <p class="mt-5 text-base leading-7 text-[var(--muted)]">
              {{ t('privacy.intro') }}
            </p>
          </div>

          <router-link class="secondary-button" to="/">{{ t('privacy.home') }}</router-link>
        </div>
      </section>

      <section class="mt-6 grid gap-6">
        <article class="soft-card rounded-[1.75rem] p-6 sm:p-8">
          <h2 class="text-2xl text-[var(--ink)]">{{ t('privacy.controller') }}</h2>
          <div class="mt-4 space-y-4 text-sm leading-7 text-[var(--muted)] sm:text-base">
            <p>
              {{ t('privacy.controllerBody') }}
            </p>
            <p>
              Onur Toraman<br />
              {{ t('privacy.email') }}: onur.t@aol.com
            </p>
          </div>
        </article>

        <article class="soft-card rounded-[1.75rem] p-6 sm:p-8">
          <h2 class="text-2xl text-[var(--ink)]">{{ t('privacy.purpose') }}</h2>
          <div class="mt-4 space-y-4 text-sm leading-7 text-[var(--muted)] sm:text-base">
            <p>
              {{ t('privacy.purposeBody') }}
            </p>
            <p>
              {{ t('privacy.purposeDetails') }}
            </p>
          </div>
        </article>

        <article class="soft-card rounded-[1.75rem] p-6 sm:p-8">
          <h2 class="text-2xl text-[var(--ink)]">{{ t('privacy.data') }}</h2>
          <div class="mt-4 space-y-4 text-sm leading-7 text-[var(--muted)] sm:text-base">
            <p>
              {{ t('privacy.connectionData') }}
            </p>
            <p>
              {{ t('privacy.galleryData') }}
            </p>
          </div>
        </article>

        <article class="soft-card rounded-[1.75rem] p-6 sm:p-8">
          <h2 class="text-2xl text-[var(--ink)]">{{ t('privacy.legalBases') }}</h2>
          <div class="mt-4 space-y-4 text-sm leading-7 text-[var(--muted)] sm:text-base">
            <p>
              {{ t('privacy.contractAndInterest') }}
            </p>
            <p>
              {{ t('privacy.consent') }}
            </p>
          </div>
        </article>

        <article class="soft-card rounded-[1.75rem] p-6 sm:p-8">
          <h2 class="text-2xl text-[var(--ink)]">{{ t('privacy.hosting') }}</h2>
          <div class="mt-4 space-y-4 text-sm leading-7 text-[var(--muted)] sm:text-base">
            <p>
              {{ t('privacy.hostingBody') }}
            </p>
            <p>
              {{ t('privacy.providers') }}
            </p>
            <p>
              {{ t('privacy.processors') }}
            </p>
          </div>
        </article>

        <article class="soft-card rounded-[1.75rem] p-6 sm:p-8">
          <h2 class="text-2xl text-[var(--ink)]">{{ t('privacy.retention') }}</h2>
          <div class="mt-4 space-y-4 text-sm leading-7 text-[var(--muted)] sm:text-base">
            <p>
              {{ t('privacy.retentionBody') }}
            </p>
            <p>
              {{ t('privacy.logs') }}
            </p>
          </div>
        </article>

        <article class="soft-card rounded-[1.75rem] p-6 sm:p-8">
          <h2 class="text-2xl text-[var(--ink)]">{{ t('privacy.protection') }}</h2>
          <div class="mt-4 space-y-4 text-sm leading-7 text-[var(--muted)] sm:text-base">
            <p>
              {{ t('privacy.safeguards') }}
            </p>
            <p>
              {{ t('privacy.linkSafety') }}
            </p>
          </div>
        </article>

        <article class="soft-card rounded-[1.75rem] p-6 sm:p-8">
          <h2 class="text-2xl text-[var(--ink)]">{{ t('privacy.rights') }}</h2>
          <div class="mt-4 space-y-4 text-sm leading-7 text-[var(--muted)] sm:text-base">
            <p>
              {{ t('privacy.rightsBody') }}
            </p>
            <p>
              {{ t('privacy.objections') }}
            </p>
          </div>
        </article>

        <article class="soft-card rounded-[1.75rem] p-6 sm:p-8">
          <h2 class="text-2xl text-[var(--ink)]">{{ t('privacy.updates') }}</h2>
          <div class="mt-4 space-y-4 text-sm leading-7 text-[var(--muted)] sm:text-base">
            <p>
              {{ t('privacy.updatesBody') }}
            </p>
            <p>
              {{ t('privacy.templateNote') }}
            </p>
          </div>
        </article>
      </section>
    </div>
  </div>
</template>

<script setup>
import LanguageSelect from './LanguageSelect.vue'
import { t } from '../i18n/index.js'
</script>
