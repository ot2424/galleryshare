<template>
  <div class="page-shell min-h-screen px-4 py-6 sm:px-6 sm:py-8">
    <div class="mx-auto max-w-7xl">
      <div class="mb-4 flex justify-end"><LanguageSelect /></div>
      <section class="glass-panel rounded-[2rem] p-6 sm:p-8">
        <div class="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div class="max-w-3xl">
            <span class="eyebrow">{{ t('admin.label') }}</span>
            <h1 class="mt-5 text-4xl text-[var(--ink)] sm:text-5xl">{{ t('admin.title') }}</h1>
            <p cla="mt-4 max-w-2xl text-sm leading-7 text-[var(--muted)] sm:text-base">
              {{ t('admin.intro') }}
            </p>
          </div>

          <div cla="flex flex-col gap-3 sm:flex-row">
            <button class="brand-button" @click="showCreateModal = true">{{ t('admin.create') }}</button>
            <button class="secondary-button border-red-200 text-red-700" @click="nukeEverything">
              {{ t('admin.deleteAll') }}
            </button>
          </div>
        </div>
      </section>

      <TrafficPanel />

      <section class="mt-6 grid gap-4 sm:grid-cols-3">
        <div class="soft-card rounded-[1.5rem] p-5">
          <p class="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent-strong)]">{{ t('admin.galleries') }}</p>
          <p class="mt-2 text-4xl font-semibold text-[var(--ink)]">{{ galleries.length }}</p>
          <p class="mt-1 text-sm text-[var(--muted)]">{{ t('admin.activeGalleries') }}</p>
        </div>
        <div class="soft-card rounded-[1.5rem] p-5">
          <p class="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent-strong)]">{{ t('admin.upload') }}</p>
          <p class="mt-2 text-4xl font-semibold text-[var(--ink)]">{{ files.length }}</p>
          <p class="mt-1 text-sm text-[var(--muted)]">{{ t('admin.preparingFiles') }}</p>
        </div>
        <div class="soft-card rounded-[1.5rem] p-5">
          <p class="text-xs font-bold uppercase tracking-[0.2em] text-[var(--accent-strong)]">{{ t('admin.status') }}</p>
          <p class="mt-2 text-xl font-semibold text-[var(--ink)]">{{ uploading ? t('admin.uploading') : t('admin.ready') }}</p>
          <p class="mt-1 text-sm text-[var(--muted)]">{{ uploading ? remainingTime || t('admin.processing') : t('admin.readyToCreate') }}</p>
        </div>
      </section>

      <section class="mt-8">
        <div class="mb-4 flex items-center justify-between">
          <p class="text-sm font-semibold uppercase tracking-[0.18em] text-[var(--accent-strong)]">{{ t('admin.overview') }}</p>
          <p v-if="loading" class="text-sm text-[var(--muted)]">{{ t('admin.loadingShort') }}</p>
        </div>

        <div v-if="loading" class="soft-card rounded-[2rem] p-10 text-center text-[var(--muted)]">
          {{ t('admin.loading') }}
        </div>

        <div v-else-if="galleries.length" class="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
          <article
            v-for="g in galleries"
            :key="g.id"
            class="soft-card relative flex h-full flex-col rounded-[1.75rem] p-5 transition duration-200 hover:-translate-y-1"
            :class="{ 'pointer-events-none opacity-50 grayscale': deleting[g.id] }"
          >
            <div class="flex items-start justify-between gap-3">
              <div>
                <p class="text-xs font-bold uppercase tracking-[0.18em] text-[var(--accent-strong)]">{{ t('admin.gallery') }}</p>
                <h2 class="mt-2 text-3xl text-[var(--ink)]">{{ g.name || t('admin.untitled') }}</h2>
              </div>
              <span class="rounded-full bg-[rgba(185,122,69,0.12)] px-3 py-1 text-xs font-semibold text-[var(--accent-strong)]">
                {{ t('admin.fileCount', { count: g.files.length }) }}
              </span>
            </div>

            <div class="mt-5 space-y-3 text-sm text-[var(--muted)]">
              <p>{{ t('admin.expiry', { date: formatDate(g.expiresAt) }) }}</p>
              <p>{{ t('admin.link', { id: g.id }) }}</p>
            </div>

            <div class="mt-6 grid gap-3 sm:grid-cols-3">
              <button class="secondary-button text-sm" @click="viewGallery(g.id)">{{ t('admin.view') }}</button>
              <button class="secondary-button text-sm" @click="shareGallery(g.id)">{{ t('admin.share') }}</button>
              <button class="secondary-button border-red-200 text-sm text-red-700" @click="deleteGallery(g.id)">{{ t('admin.delete') }}</button>
            </div>

            <div
              v-if="deleting[g.id]"
              class="absolute inset-0 flex flex-col items-center justify-center rounded-[1.75rem] bg-[rgba(255,250,245,0.82)] backdrop-blur-sm"
            >
              <p class="text-base font-semibold text-[var(--ink)]">{{ t('admin.deleting') }}</p>
              <p class="mt-1 text-sm text-[var(--muted)]">{{ t('admin.deletingFiles') }}</p>
            </div>
          </article>
        </div>

        <div v-else class="soft-card rounded-[2rem] p-10 text-center">
          <h2 class="text-3xl text-[var(--ink)]">{{ t('admin.empty') }}</h2>
          <p class="mt-3 text-sm leading-7 text-[var(--muted)]">
            {{ t('admin.emptyBody') }}
          </p>
        </div>
      </section>
    </div>

    <div
      v-if="showCreateModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(21,13,8,0.64)] px-4 backdrop-blur-sm"
    >
      <div
        class="glass-panel w-full max-w-2xl rounded-[2rem] p-6 sm:p-8"
        @drop.prevent="handleDrop"
        @dragover.prevent
      >
        <div class="flex items-start justify-between gap-4">
          <div>
            <span class="eyebrow">{{ t('admin.newGallery') }}</span>
            <h2 class="mt-4 text-4xl text-[var(--ink)]">{{ t('admin.prepareUpload') }}</h2>
          </div>
          <button
            class="flex h-10 w-10 items-center justify-center rounded-full border border-[rgba(111,78,55,0.12)] bg-white/70 text-xl text-[var(--muted)]"
            @click="showCreateModal = false"
            :aria-label="t('admin.closeDialog')"
          >
            x
          </button>
        </div>

        <div class="mt-6 space-y-5">
          <p v-if="pendingUpload" class="text-sm text-[var(--muted)]">
            {{ t('admin.pending', { name: pendingUpload.name }) }}
          </p>
          <p v-if="uploadError" role="alert" class="text-sm text-red-700">{{ uploadError }}</p>
          <input
            v-model="newGalleryName"
            :disabled="uploading || !!pendingUpload"
            :placeholder="t('admin.galleryTitle')"
            class="field-input"
          />

          <button
            class="flex min-h-[12rem] w-full flex-col items-center justify-center rounded-[1.75rem] border border-dashed border-[rgba(111,78,55,0.26)] bg-[rgba(255,251,247,0.72)] px-6 text-center transition hover:border-[rgba(185,122,69,0.55)] hover:bg-white"
            @click="fileInput?.click()"
            :disabled="uploading"
            type="button"
          >
            <span class="text-lg font-semibold text-[var(--ink)]">{{ t('admin.drop') }}</span>
            <span class="mt-2 max-w-md text-sm leading-6 text-[var(--muted)]">
              {{ t('admin.dropBody') }}
            </span>
            <input
              ref="fileInput"
              type="file"
              class="hidden"
              multiple
              @change="handleFiles"
            />
          </button>

          <div v-if="files.length" class="soft-card rounded-[1.5rem] p-5">
            <p class="text-sm font-semibold text-[var(--ink)]">{{ t('admin.selectedCount', { count: files.length }) }}</p>
            <p class="mt-1 text-sm text-[var(--muted)]">{{ t('admin.totalSize', { size: totalSize }) }}</p>
          </div>

          <div v-if="uploading" class="space-y-3">
            <div class="h-3 overflow-hidden rounded-full bg-[rgba(111,78,55,0.12)]">
              <div
                class="h-full rounded-full bg-[linear-gradient(135deg,var(--accent),var(--accent-strong))] transition-all duration-300"
                :style="{ width: uploadProgress + '%' }"
              ></div>
            </div>
            <p class="text-sm text-[var(--muted)]">{{ remainingTime }}</p>
          </div>
        </div>

        <div class="mt-8 flex flex-col gap-3 sm:flex-row sm:justify-end">
          <button
            v-if="uploading"
            class="secondary-button text-red-700"
            @click="cancelUpload"
          >
            {{ t('admin.pause') }}
          </button>
          <button
            v-if="!uploading"
            class="secondary-button"
            @click="showCreateModal = false"
          >
            {{ t('admin.close') }}
          </button>
          <button
            class="brand-button"
            @click="createGallery"
            :disabled="uploading || files.length === 0"
          >
            {{ uploading ? t('admin.uploadInProgress') : pendingUpload ? t('admin.resume') : t('admin.submitUpload') }}
          </button>
        </div>
      </div>
    </div>

    <div
      v-if="showShareModal"
      class="fixed inset-0 z-50 flex items-center justify-center bg-[rgba(21,13,8,0.64)] px-4 backdrop-blur-sm"
    >
      <div class="glass-panel w-full max-w-md rounded-[2rem] p-6 sm:p-8">
        <div class="text-center">
          <span class="eyebrow">{{ t('admin.share') }}</span>
          <h2 class="mt-4 text-4xl text-[var(--ink)]">{{ t('admin.galleryLink') }}</h2>
          <p class="mt-4 break-all text-sm leading-7 text-[var(--muted)]">{{ shareUrl }}</p>
          <div class="soft-card mx-auto mt-6 flex w-fit items-center justify-center rounded-[1.5rem] p-4">
            <img :src="qrCodeUrl" :alt="t('admin.qr')" class="h-44 w-44" />
          </div>
        </div>

        <div class="mt-8 flex justify-center">
          <button class="brand-button" @click="showShareModal = false">{{ t('admin.close') }}</button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup>
import TrafficPanel from './TrafficPanel.vue'
import LanguageSelect from './LanguageSelect.vue'
import { language, t } from '../i18n/index.js'
import { uploadMultipart, uploadDirect } from '../lib/upload.js'
import { loadUploadSession, saveUploadSession, clearUploadSession, fileIdentity, matchUploadFiles } from '../lib/uploadSession.js'
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'

const galleries = ref([])
const loading = ref(false)
const showCreateModal = ref(false)
const showShareModal = ref(false)
const newGalleryName = ref('')
const files = ref([])
const uploadProgress = ref(0)
const uploading = ref(false)
const remainingTime = ref('')
const fileInput = ref(null)
const deleting = ref({})
const shareUrl = ref('')
const qrCodeUrl = ref('')
const router = useRouter()
const uploadAbortController = ref(null)
const pendingUpload = ref(null)
const uploadError = ref('')
const DIRECT_UPLOAD_CONCURRENCY = 3

const fetchGalleries = async () => {
  loading.value = true
  try {
    const res = await fetch('/api/admin/galleries')
    galleries.value = await res.json()
  } finally {
    loading.value = false
  }
}

const formatDate = (timestamp) => {
  const d = new Date(timestamp)
  return d.toLocaleString(language.value)
}

const handleFiles = (e) => {
  files.value = Array.from(e.target.files)
}

const handleDrop = (e) => {
  if (!uploading.value && e.dataTransfer?.files?.length) {
    files.value = Array.from(e.dataTransfer.files)
  }
}

const totalSize = computed(() => {
  const totalBytes = files.value.reduce((sum, f) => sum + f.size, 0)
  return (totalBytes / 1024 / 1024).toLocaleString(language.value, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
  })
})

const updateUploadProgress = (uploadedBytes, totalBytes, startTime, recoveredBytes) => {
  uploadProgress.value = totalBytes ? Math.min(99, Math.floor(uploadedBytes / totalBytes * 100)) : 0

  if (uploadedBytes >= totalBytes) {
    remainingTime.value = t('admin.confirmingFiles')
    return
  }

  const elapsed = (Date.now() - startTime) / 1000
  if (elapsed > 0 && uploadedBytes > recoveredBytes) {
    const bytesPerSecond = (uploadedBytes - recoveredBytes) / elapsed
    const remainingBytes = Math.max(0, totalBytes - uploadedBytes)
    const eta = remainingBytes / bytesPerSecond
    remainingTime.value = t('admin.eta', {
      time: formatRemainingTime(eta),
      speed: (bytesPerSecond * 8 / 1e6).toLocaleString(language.value, {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
      })
    })
  } else {
    remainingTime.value = t('admin.uploadOngoing')
  }
}

async function runGalleryUpload(signal) {
  let session = loadUploadSession()
  pendingUpload.value = session
  let selectedFiles = [...files.value]
  if (session) {
    selectedFiles = matchUploadFiles(session.files, selectedFiles)
    if (!selectedFiles) throw new Error(t('admin.sameFiles'))
  } else {
    const name = newGalleryName.value || t('admin.gallery')
    const response = await fetch('/api/create-gallery', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name }), signal
    })
    if (!response.ok) throw new Error(t('admin.createError'))
    const { galleryId, expiresAt } = await response.json()
    session = { galleryId, expiresAt, name, files: selectedFiles.map(file => ({ identity: fileIdentity(file) })) }
    saveUploadSession(session)
    pendingUpload.value = session
  }

  const { galleryId } = session
  const totalBytes = selectedFiles.reduce((sum, file) => sum + file.size, 0)
  const startTime = Date.now()
  let uploadedBytes = 0
  let recoveredBytes = 0
  const metrics = { retries: 0, queueMs: 0, signMs: 0 }
  const reportBytes = (bytes, source) => {
    uploadedBytes += bytes
    if (source === 'recovered') recoveredBytes += bytes
    updateUploadProgress(uploadedBytes, totalBytes, startTime, recoveredBytes)
  }

  await runWithConcurrency(selectedFiles, DIRECT_UPLOAD_CONCURRENCY, async (file, uploadPosition) => {
    const entry = session.files[uploadPosition]
    if (entry.registered) {
      reportBytes(file.size, 'recovered')
      return
    }

    const resume = {
      record: entry.upload,
      save(upload) {
        entry.upload = upload
        saveUploadSession(session)
      },
      measure(metric, value) { metrics[metric] += value }
    }
    const upload = file.size >= 64 * 1024 * 1024 ? uploadMultipart : uploadDirect
    const key = await upload(file, galleryId, signal, reportBytes, resume)
    const registerRes = await fetch('/api/register-file', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' }, signal,
      body: JSON.stringify({
        galleryId, key, originalname: file.name, sizeBytes: file.size,
        lastModified: file.lastModified, uploadPosition
      })
    })
    if (!registerRes.ok) throw new Error(t('admin.registerError'))
    entry.registered = true
    saveUploadSession(session)
  }, () => uploadAbortController.value?.abort())

  remainingTime.value = t('admin.finalizing')
  const finalizeRes = await fetch('/api/finalize-gallery', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' }, signal,
    body: JSON.stringify({ galleryId, fileCount: selectedFiles.length })
  })
  if (!finalizeRes.ok) throw new Error(t('admin.finalizeError'))

  const durationMs = Date.now() - startTime
  console.info('GalleryShare Upload', {
    ...metrics, durationMs, recoveredBytes, uploadedBytes: uploadedBytes - recoveredBytes
  })
  clearUploadSession()
  pendingUpload.value = null
  uploadProgress.value = 100
  remainingTime.value = t('admin.done')
  showCreateModal.value = false
  newGalleryName.value = ''
  files.value = []
  if (fileInput.value) fileInput.value.value = ''
  await fetchGalleries()
}

const createGallery = async () => {
  if (!files.value.length || uploading.value) return
  uploading.value = true
  uploadError.value = ''
  uploadProgress.value = 0
  remainingTime.value = t('admin.starting')
  uploadAbortController.value = new AbortController()
  const { signal } = uploadAbortController.value

  try {
    if (navigator.locks) {
      await navigator.locks.request('galleryshare-upload', { ifAvailable: true }, async lock => {
        if (!lock) throw new Error(t('admin.otherTab'))
        await runGalleryUpload(signal)
      })
    } else {
      await runGalleryUpload(signal)
    }
  } catch (error) {
    uploadError.value = error.name === 'AbortError'
      ? t('admin.paused')
      : error.message || t('admin.uploadError')
  } finally {
    uploading.value = false
    uploadAbortController.value = null
  }
}

const cancelUpload = () => {
  uploadAbortController.value?.abort()
}

const deleteGallery = async (id) => {
  deleting.value = { ...deleting.value, [id]: true }
  try {
    const res = await fetch(`/api/admin/gallery/${id}`, { method: 'DELETE' })
    if (!res.ok) {
      alert(t('admin.deleteIncomplete'))
      return
    }
    galleries.value = galleries.value.filter((g) => g.id !== id)
    if (pendingUpload.value?.galleryId === id) {
      clearUploadSession()
      pendingUpload.value = null
    }
  } catch {
    alert(t('admin.deleteError'))
  } finally {
    deleting.value = { ...deleting.value, [id]: false }
  }
}

const viewGallery = (id) => {
  router.push(`/gallery/${id}`)
}

const shareGallery = (id) => {
  shareUrl.value = `${window.location.origin}/gallery/${id}`
  qrCodeUrl.value = `https://api.qrserver.com/v1/create-qr-code/?size=200x200&data=${encodeURIComponent(
    shareUrl.value
  )}`
  showShareModal.value = true
}

const nukeEverything = async () => {
  const typed = prompt(t('admin.confirmDeleteAll'))
  if (typed !== 'DELETE_EVERYTHING') return

  try {
    const res = await fetch('/api/admin/nuke', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-admin-secret': 'Ruya24'
      },
      body: JSON.stringify({ confirm: 'DELETE_EVERYTHING' })
    })

    if (!res.ok) {
      alert(t('admin.deleteAllError'))
      return
    }

    const json = await res.json()
    alert(t('admin.deletedAll', { r2: json.r2Deleted, bunny: json.bunnyDeleted }))
    await fetchGalleries()
  } catch (e) {
    console.error(e)
    alert(t('admin.networkError'))
  }
}

onMounted(() => {
  try { pendingUpload.value = loadUploadSession() }
  catch { uploadError.value = t('admin.resumeError') }
  fetchGalleries()
})

async function runWithConcurrency(items, concurrency, worker, onError) {
  const limit = Math.max(1, Math.min(concurrency, items.length || 1))
  let currentIndex = 0
  let failure
  async function next() {
    while (!failure && currentIndex < items.length) {
      const index = currentIndex++
      try { await worker(items[index], index) }
      catch (error) {
        if (!failure) { failure = error; onError?.() }
      }
    }
  }
  await Promise.all(Array.from({ length: limit }, () => next()))
  if (failure) throw failure
}

function formatRemainingTime(seconds) {
  const safeSeconds = Math.max(0, Math.ceil(seconds))

  if (safeSeconds < 60) {
    return t('admin.seconds', { seconds: safeSeconds })
  }

  const minutes = Math.floor(safeSeconds / 60)
  const remainingSeconds = safeSeconds % 60

  if (remainingSeconds === 0) {
    return t('admin.minutes', { minutes })
  }

  return t('admin.minutesSeconds', { minutes, seconds: remainingSeconds })
}
</script>
