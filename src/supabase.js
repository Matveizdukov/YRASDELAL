import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY

const isPlaceholder = (value) =>
  !value || value.includes('YOUR-PROJECT') || value === 'your-anon-key'

export const configError = isPlaceholder(url) || isPlaceholder(anonKey)

const REMEMBER_KEY = 'freelancecrm-remember'

export const setRememberMe = (value) => localStorage.setItem(REMEMBER_KEY, value ? '1' : '0')

// «Запомнить меня»: сессия в localStorage, иначе только до закрытия вкладки (sessionStorage)
const authStorage = {
  getItem: (key) => sessionStorage.getItem(key) ?? localStorage.getItem(key),
  setItem: (key, value) => {
    const remember = localStorage.getItem(REMEMBER_KEY) !== '0'
    const [primary, secondary] = remember ? [localStorage, sessionStorage] : [sessionStorage, localStorage]
    secondary.removeItem(key)
    primary.setItem(key, value)
  },
  removeItem: (key) => {
    localStorage.removeItem(key)
    sessionStorage.removeItem(key)
  },
}

// Same-origin прокси /supabase (Vite в dev, Netlify в prod): прямой HTTP/2
// до supabase.co блокируется сетью, прокси ходит по рабочему HTTP/1.1.
// На GitHub Pages серверного прокси нет — только прямой URL.
const supabaseUrl = window.location.hostname.endsWith('github.io')
  ? url
  : `${window.location.origin}/supabase`

export const supabase = configError ? null : createClient(supabaseUrl, anonKey, { auth: { storage: authStorage } })
