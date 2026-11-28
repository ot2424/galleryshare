import { readonly, ref } from 'vue'
import de from './de.js'
import en from './en.js'
import tr from './tr.js'

const messages = { de, en, tr }
const storageKey = 'galleryshare-language'
const currentLanguage = ref('de')

export const languages = [
  { code: 'de', name: 'Deutsch' },
  { code: 'en', name: 'English' },
  { code: 'tr', name: 'Türkçe' }
]

export const language = readonly(currentLanguage)

export function initializeLanguage() {
  try {
    const saved = localStorage.getItem(storageKey)
    if (Object.hasOwn(messages, saved)) currentLanguage.value = saved
  } catch {
    // The default is still usable when browser storage is unavailable.
  }
  document.documentElement.lang = currentLanguage.value
}

export function setLanguage(code) {
  if (!Object.hasOwn(messages, code)) return
  currentLanguage.value = code
  document.documentElement.lang = code
  try {
    localStorage.setItem(storageKey, code)
  } catch {
    // Keep the selection for the current page session.
  }
}

export function t(key, params = {}) {
  const [section, name] = key.split('.')
  const template = messages[currentLanguage.value][section]?.[name] ?? de[section]?.[name] ?? key
  return template.replace(/\{(\w+)\}/g, (placeholder, name) => params[name] ?? placeholder)
}
