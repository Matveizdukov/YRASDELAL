import './style.css'
import { supabase, configError } from './supabase.js'
import { renderAuth, renderRecovery } from './auth.js'
import { renderApp } from './crm.js'
import { initScene } from './scene.js'

const root = document.querySelector('#app')

initScene()
initDebugPanel()

function initDebugPanel() {
  const panel = document.createElement('div')
  panel.className = 'debug-panel'
  panel.innerHTML = '<div class="debug-title">Отладка</div><div class="debug-log"></div>'
  document.body.appendChild(panel)
  const log = panel.querySelector('.debug-log')
  const addLine = (text) => {
    const line = document.createElement('div')
    line.className = 'debug-line'
    line.textContent = text
    log.appendChild(line)
    while (log.children.length > 30) log.firstChild.remove()
    log.scrollTop = log.scrollHeight
  }
  if (typeof PerformanceObserver !== 'undefined' && PerformanceObserver.supportedEntryTypes?.includes('longtask')) {
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) {
        addLine(`LONGTASK ${Math.round(entry.duration)} мс @ ${Math.round(entry.startTime)} мс`)
      }
    }).observe({ entryTypes: ['longtask'] })
    addLine('Ожидание longtask…')
  } else {
    addLine('longtask не поддерживается этим браузером')
  }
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
  let recovering = false
  supabase.auth.onAuthStateChange((event, session) => {
    if (event === 'PASSWORD_RECOVERY') {
      recovering = true
      renderRecovery(root, () => {
        recovering = false
        currentKey = 'auth'
        renderAuth(root)
      })
      return
    }
    if (recovering) return
    if (!['INITIAL_SESSION', 'SIGNED_IN', 'SIGNED_OUT'].includes(event)) return
    const key = session ? session.user.id : 'auth'
    if (key === currentKey) return
    currentKey = key
    if (session) renderApp(root, session)
    else renderAuth(root)
  })
}
