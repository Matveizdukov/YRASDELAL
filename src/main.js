import './style.css'
import { supabase, configError } from './supabase.js'
import { renderAuth } from './auth.js'
import { renderApp } from './crm.js'
import { initScene } from './scene.js'

const root = document.querySelector('#app')

initScene()

// PERF-TEMP: регистрация offline-эмулятора для проверки ошибки/ретрая
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('/__offline-sw.js').catch(() => {})
}

if (configError) {
  root.innerHTML = `
    <div class="bg-blobs"><span></span><span></span><span></span></div>
    <div class="center-screen">
      <div class="glass panel config-error">
        <h2>Нет подключения к Supabase</h2>
        <p>Открой файл <code>.env</code> в корне проекта (если его нет — скопируй <code>.env.example</code>) и подставь реальные значения вместо плейсхолдеров:</p>
        <pre>VITE_SUPABASE_URL=...
VITE_SUPABASE_ANON_KEY=...</pre>
        <p>Значения — в Supabase → Project Settings → API. После этого перезапусти <code>npm run dev</code>.</p>
      </div>
    </div>`
} else {
  let currentKey = null
  supabase.auth.onAuthStateChange((event, session) => {
    if (!['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT'].includes(event)) return
    const key = session ? session.user.id : 'auth'
    if (key === currentKey) return
    currentKey = key
    if (session) renderApp(root, session)
    else renderAuth(root)
  })
}
