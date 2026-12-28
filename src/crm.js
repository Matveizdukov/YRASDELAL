import { supabase } from './supabase.js'
import { flyToClient } from './scene.js'

const STATUS_LABELS = { active: 'В работе', paused: 'Пауза', done: 'Завершён' }

const STATUS_FILTERS = {
  'новые': ['новый', 'новые'],
  'в работе': ['в работе'],
  'оплачен': ['оплачен', 'оплачено'],
}

const state = { clients: [], projects: [], tasks: [], selectedClientId: null, statusFilter: 'all' }
let root = null
let toastTimer = null
let addingCount = 0

// PERF-TEMP: зеркало замеров в console.warn + DOM (инструмент чтения консоли ловит только warn/error)
const __perfLog = (line) => {
  console.warn(line)
  let panel = document.querySelector('#perf-log')
  if (!panel) {
    panel = document.createElement('div')
    panel.id = 'perf-log'
    panel.style.cssText = 'position:fixed;right:8px;bottom:8px;z-index:9999;background:#000c;color:#0f0;font:11px/1.4 monospace;padding:8px;max-width:46vw;max-height:40vh;overflow:auto;margin:0'
    const pre = document.createElement('pre')
    pre.id = 'perf-log-text'
    pre.style.cssText = 'margin:0;white-space:pre-wrap'
    panel.appendChild(pre)
    const cleanup = document.createElement('button')
    cleanup.type = 'button'
    cleanup.textContent = 'cleanup: удалить PERF-TEST'
    cleanup.addEventListener('click', async () => {
      const { error } = await supabase.from('clients').delete().like('name', 'PERF-TEST%')
      __perfLog(error ? `cleanup error: ${error.message}` : 'cleanup: записи PERF-TEST удалены')
      await reload()
    })
    panel.appendChild(cleanup)
    const offlineBtn = document.createElement('button')
    offlineBtn.type = 'button'
    offlineBtn.textContent = 'offline: ON'
    offlineBtn.addEventListener('click', () => {
      const on = offlineBtn.textContent === 'offline: ON'
      if (!navigator.serviceWorker.controller) {
        __perfLog('offline: SW ещё не контролирует страницу, подожди')
        return
      }
      navigator.serviceWorker.controller.postMessage({ type: 'offline', value: on })
      offlineBtn.textContent = on ? 'offline: OFF' : 'offline: ON'
      __perfLog(`offline-эмуляция: ${on ? 'ВКЛ' : 'выкл'}`)
    })
    panel.appendChild(offlineBtn)
    const swOff = document.createElement('button')
    swOff.type = 'button'
    swOff.textContent = 'sw: unregister'
    swOff.addEventListener('click', async () => {
      const regs = await navigator.serviceWorker.getRegistrations()
      for (const r of regs) await r.unregister()
      __perfLog(`sw unregistered: ${regs.length}, controller=${navigator.serviceWorker.controller ? 'yes' : 'null'}`)
    })
    panel.appendChild(swOff)
    document.body.appendChild(panel)
  }
  const pre = panel.querySelector('#perf-log-text')
  pre.textContent = (pre.textContent + '\n' + line).split('\n').slice(-16).join('\n')
}
// PERF-TEMP: длинные JS-задачи (>50 мс блокируют main thread) — анализ flame graph
new PerformanceObserver((list) => {
  for (const entry of list.getEntries()) {
    __perfLog(`LONGTASK: ${Math.round(entry.duration)} мс (JS блокировал main thread)`)
  }
}).observe({ type: 'longtask', buffered: true })

const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (ch) => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[ch]))

const today = () => {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

const formatDate = (date) =>
  new Date(`${date}T00:00:00`).toLocaleDateString('ru-RU', { day: 'numeric', month: 'short' })

export async function renderApp(appRoot, session) {
  root = appRoot
  state.selectedClientId = null
  state.statusFilter = 'all'
  root.innerHTML = `
    <div class="bg-blobs"><span></span><span></span><span></span></div>
    <div class="app">
      <header class="glass topbar">
        <h1 class="logo">Freelance<span>CRM</span></h1>
        <div class="topbar-right">
          <span class="muted user-email">${esc(session.user.email)}</span>
          <button class="btn-ghost" id="logout">Выйти</button>
        </div>
      </header>
      <div class="glass panel stats-bar">
        <span class="stats-label">Заработано в этом месяце</span>
        <span class="stats-value" id="month-total">0 ₽</span>
      </div>
      <div class="layout">
        <aside class="glass panel clients-panel">
          <h2>Клиенты</h2>
          <form id="client-form" class="stack" novalidate>
            <div class="field">
              <input name="name" required placeholder="Имя клиента" maxlength="120">
              <p class="field-error" id="name-error"></p>
            </div>
            <input name="contact" placeholder="Контакт (email, Telegram…)" maxlength="200">
            <input name="project" placeholder="Проект" maxlength="160">
            <input name="status" placeholder="Статус" list="status-suggestions" maxlength="60">
            <div class="field">
              <input name="amount" type="number" step="1" min="1" placeholder="Сумма">
              <p class="field-error" id="amount-error"></p>
            </div>
            <button class="btn-primary" type="submit" disabled>Добавить клиента</button>
          </form>
          <div class="filter-bar" id="filter-bar">
            <button class="filter-btn active" data-filter="all">Все</button>
            <button class="filter-btn" data-filter="новые">Новые</button>
            <button class="filter-btn" data-filter="в работе">В работе</button>
            <button class="filter-btn" data-filter="оплачен">Оплачен</button>
          </div>
          <ul class="client-list" id="client-list"></ul>
        </aside>
        <section class="content" id="content"></section>
      </div>
    </div>
    <div class="toast" id="toast" hidden></div>
    <datalist id="status-suggestions">
      <option value="Новый"></option>
      <option value="В работе"></option>
      <option value="Оплачен"></option>
    </datalist>`

  root.querySelector('#logout').addEventListener('click', () => supabase.auth.signOut())
  const clientForm = root.querySelector('#client-form')
  clientForm.addEventListener('submit', onAddClient)
  for (const field of ['name', 'amount']) {
    clientForm.elements[field].addEventListener('input', () => validateClientForm(true))
    clientForm.elements[field].addEventListener('blur', () => validateClientForm(true))
  }
  validateClientForm(false)
  root.querySelectorAll('.filter-btn').forEach((btn) => btn.addEventListener('click', () => {
    state.statusFilter = btn.dataset.filter
    root.querySelectorAll('.filter-btn').forEach((b) => b.classList.toggle('active', b === btn))
    renderClients()
  }))

  const content = root.querySelector('#content')
  content.addEventListener('click', onContentClick)
  content.addEventListener('submit', onContentSubmit)
  content.addEventListener('change', onContentChange)

  await reload()
}

async function reload() {
  const __r0 = performance.now() // PERF-TEMP
  console.time('reload: 3 SELECT (clients+projects+tasks)') // PERF-TEMP
  const [clients, projects, tasks] = await Promise.all([
    supabase.from('clients').select('*').order('created_at'),
    supabase.from('projects').select('*').order('created_at'),
    supabase.from('tasks').select('*').order('created_at'),
  ])
  const __r1 = performance.now() // PERF-TEMP
  console.timeEnd('reload: 3 SELECT (clients+projects+tasks)') // PERF-TEMP
  __perfLog(`reload: 3 SELECT = ${Math.round(__r1 - __r0)} мс`) // PERF-TEMP
  const error = clients.error || projects.error || tasks.error
  if (error) {
    toast(`Не удалось загрузить данные: ${error.message}`, true)
    return
  }
  state.clients = clients.data
  state.projects = projects.data
  state.tasks = tasks.data
  if (!state.clients.some((c) => c.id === state.selectedClientId)) {
    state.selectedClientId = state.clients[0]?.id ?? null
  }
  const __r2 = performance.now() // PERF-TEMP
  console.time('reload: render (clients+content+stats)') // PERF-TEMP
  renderClients()
  renderContent()
  renderStats()
  console.timeEnd('reload: render (clients+content+stats)') // PERF-TEMP
  __perfLog(`reload: render = ${(performance.now() - __r2).toFixed(1)} мс`) // PERF-TEMP
}

function renderStats() {
  const now = new Date()
  const total = state.clients.reduce((sum, client) => {
    const status = (client.status ?? '').trim().toLowerCase()
    const created = new Date(client.created_at)
    const paid = STATUS_FILTERS['оплачен'].includes(status)
    const thisMonth = created.getFullYear() === now.getFullYear() && created.getMonth() === now.getMonth()
    return paid && thisMonth ? sum + (client.amount ?? 0) : sum
  }, 0)
  root.querySelector('#month-total').textContent = `${total.toLocaleString('ru-RU')} ₽`
}

function validateClientForm(showErrors) {
  const form = root.querySelector('#client-form')
  const nameInput = form.elements.name
  const amountInput = form.elements.amount
  const nameError = nameInput.value.trim().length >= 2 ? '' : 'Имя: минимум 2 символа'
  const amountRaw = amountInput.value
  const amount = Number(amountRaw)
  const amountError = amountRaw === '' || (Number.isInteger(amount) && amount > 0)
    ? ''
    : 'Сумма: целое число больше 0'
  nameInput.classList.toggle('invalid', showErrors && !!nameError)
  root.querySelector('#name-error').textContent = showErrors ? nameError : ''
  amountInput.classList.toggle('invalid', showErrors && !!amountError)
  root.querySelector('#amount-error').textContent = showErrors ? amountError : ''
  const submitBtn = form.querySelector('button[type="submit"]')
  submitBtn.disabled = !!nameError || !!amountError || addingCount > 0
  submitBtn.innerHTML = addingCount > 0
    ? '<span class="spinner" aria-hidden="true"></span>Добавляю…'
    : 'Добавить клиента'
  return !nameError && !amountError
}

function onAddClient(e) {
  e.preventDefault()
  if (addingCount > 0) return
  if (!validateClientForm(true)) return
  const form = e.currentTarget
  const amountRaw = form.elements.amount.value
  const payload = {
    name: form.elements.name.value.trim(),
    contact: form.elements.contact.value.trim() || null,
    project: form.elements.project.value.trim() || null,
    status: form.elements.status.value.trim() || null,
    amount: amountRaw === '' ? null : Number(amountRaw),
  }
  form.reset()
  addClient(payload)
}

async function addClient(payload) {
  const __t0 = performance.now() // PERF-TEMP
  console.time('A: до первого await') // PERF-TEMP
  const tempId = `pending-${crypto.randomUUID()}`
  state.clients.push({ id: tempId, ...payload, created_at: new Date().toISOString(), pending: true })
  addingCount++
  validateClientForm(false)
  renderClients()
  renderStats()
  const __tA = performance.now() // PERF-TEMP
  console.timeEnd('A: до первого await') // PERF-TEMP
  __perfLog(`A: клик → строка pending в списке = ${(__tA - __t0).toFixed(1)} мс`) // PERF-TEMP
  console.time('B: фоновый insert') // PERF-TEMP
  // Зависший без ответа запрос должен доходить до ветки ошибки, иначе кнопка заблокирована навсегда
  const controller = new AbortController()
  const timeoutId = setTimeout(() => controller.abort(), 15000)
  const { data, error } = await supabase.from('clients')
    .insert(payload)
    .select()
    .single()
    .abortSignal(controller.signal)
  clearTimeout(timeoutId)
  const __tB = performance.now() // PERF-TEMP
  console.timeEnd('B: фоновый insert') // PERF-TEMP
  __perfLog(`B: фоновый insert = ${(__tB - __tA).toFixed(1)} мс (уже после отрисовки)`) // PERF-TEMP
  for (const en of performance.getEntriesByType('resource')) { // PERF-TEMP
    if (!en.name.includes('supabase') || en.startTime < __tA) continue
    const path = en.name.replace(/^https?:\/\/[^/]+/, '').split('?')[0].slice(0, 45)
    __perfLog(`NET ${path} | total: ${Math.round(en.duration)} мс`)
  }
  addingCount--
  const idx = state.clients.findIndex((c) => c.id === tempId)
  if (error) {
    if (idx !== -1) state.clients.splice(idx, 1)
    validateClientForm(false)
    renderClients()
    renderStats()
    toast(`Не удалось добавить клиента: ${error.message}`, true, () => addClient(payload))
    return
  }
  if (idx !== -1) state.clients[idx] = data
  else if (!state.clients.some((c) => c.id === data.id)) state.clients.push(data)
  state.selectedClientId = data.id
  validateClientForm(false)
  renderClients()
  renderContent()
  renderStats()
  __perfLog(`C: подтверждение pending → серверная запись = ${(performance.now() - __tB).toFixed(1)} мс`) // PERF-TEMP
}

function matchesFilter(client) {
  if (state.statusFilter === 'all') return true
  const status = (client.status ?? '').trim().toLowerCase()
  return STATUS_FILTERS[state.statusFilter].includes(status)
}

function renderClients() {
  const list = root.querySelector('#client-list')
  const visible = state.clients.filter(matchesFilter)
  if (!visible.length) {
    list.innerHTML = state.clients.length
      ? '<li class="muted empty">Нет клиентов с этим статусом</li>'
      : '<li class="muted empty">Пока нет клиентов</li>'
    return
  }
  list.innerHTML = visible.map((client) => {
    const count = state.projects.filter((p) => p.client_id === client.id).length
    return `
      <li class="client-row ${client.pending ? 'pending' : ''}">
        <button class="client-item ${client.id === state.selectedClientId ? 'active' : ''}" data-id="${client.id}" ${client.pending ? 'disabled' : ''}>
          <span class="client-name">${esc(client.name)}</span>
          <span class="client-meta">${client.pending ? 'сохранение…' : `проектов: ${count}`}</span>
        </button>
        ${client.pending ? '' : `
        <button class="client-delete" data-id="${client.id}" title="Удалить клиента">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/></svg>
        </button>`}
      </li>`
  }).join('')
  list.querySelectorAll('.client-item').forEach((btn) => btn.addEventListener('click', () => {
    state.selectedClientId = btn.dataset.id
    renderClients()
    renderContent()
    const header = root.querySelector('.client-header')
    if (header) flyToClient(header.getBoundingClientRect())
  }))
  list.querySelectorAll('.client-delete').forEach((btn) => btn.addEventListener('click', () => {
    const client = state.clients.find((c) => c.id === btn.dataset.id)
    if (client) onListDelete(client, btn.closest('.client-row'))
  }))
}

async function onListDelete(client, rowEl) {
  if (!confirm(`Удалить клиента «${client.name}» вместе со всеми проектами и задачами?`)) return
  const { error } = await supabase.from('clients').delete().eq('id', client.id)
  if (error) {
    toast(error.message, true)
    return
  }
  rowEl.classList.add('removing')
  setTimeout(reload, 250)
}

function renderContent() {
  const content = root.querySelector('#content')
  const client = state.clients.find((c) => c.id === state.selectedClientId)
  if (!client) {
    content.innerHTML = `
      <div class="glass panel empty-state">
        <h2>Пока нет клиентов. Добавьте первого</h2>
        <p class="muted">Слева укажи имя и контакт — здесь появятся его проекты и задачи.</p>
      </div>`
    return
  }
  const projects = state.projects.filter((p) => p.client_id === client.id)
  content.innerHTML = `
    <div class="glass panel client-header">
      <div class="client-header-top">
        <div>
          <h2>${esc(client.name)}</h2>
          ${client.contact ? `<p class="muted">${esc(client.contact)}</p>` : ''}
        </div>
        <button class="btn-danger" data-action="delete-client">Удалить клиента</button>
      </div>
      <div class="client-fields">
        <label>Проект
          <input data-action="client-field" data-field="project" value="${esc(client.project)}" placeholder="Название проекта" maxlength="160">
        </label>
        <label>Статус
          <input data-action="client-field" data-field="status" value="${esc(client.status)}" placeholder="Например: в работе" list="status-suggestions" maxlength="60">
        </label>
        <label>Сумма
          <input data-action="client-field" data-field="amount" type="number" step="1" min="0" value="${client.amount ?? ''}" placeholder="0">
        </label>
      </div>
    </div>
    <form class="glass panel add-project" id="add-project">
      <input name="title" required placeholder="Новый проект" maxlength="160">
      <input name="deadline" type="date" title="Дедлайн проекта">
      <button class="btn-primary" type="submit">Добавить проект</button>
    </form>
    ${projects.length
      ? projects.map(projectCard).join('')
      : '<div class="glass panel empty-state"><p class="muted">У клиента пока нет проектов</p></div>'}`
}

function projectCard(project) {
  const tasks = state.tasks.filter((t) => t.project_id === project.id)
  const doneCount = tasks.filter((t) => t.is_done).length
  return `
    <article class="glass panel project-card">
      <header class="project-head">
        <div>
          <h3>${esc(project.title)}</h3>
          <p class="muted">${project.deadline ? `Дедлайн: ${formatDate(project.deadline)}` : 'Без дедлайна'} · задачи: ${doneCount}/${tasks.length}</p>
        </div>
        <div class="project-actions">
          <select class="status status-${project.status}" data-action="project-status" data-id="${project.id}">
            ${Object.entries(STATUS_LABELS).map(([value, label]) =>
              `<option value="${value}" ${value === project.status ? 'selected' : ''}>${label}</option>`).join('')}
          </select>
          <button class="btn-icon" data-action="delete-project" data-id="${project.id}" title="Удалить проект">✕</button>
        </div>
      </header>
      ${tasks.length ? `<ul class="task-list">${tasks.map(taskRow).join('')}</ul>` : ''}
      <form class="add-task" data-action="add-task" data-id="${project.id}">
        <input name="title" required placeholder="Новая задача" maxlength="200">
        <input name="deadline" type="date" title="Дедлайн задачи">
        <button class="btn-primary btn-small" type="submit">Добавить</button>
      </form>
    </article>`
}

function taskRow(task) {
  const overdue = task.deadline && !task.is_done && task.deadline < today()
  return `
    <li class="task ${task.is_done ? 'done' : ''}">
      <input type="checkbox" data-action="task-toggle" data-id="${task.id}" ${task.is_done ? 'checked' : ''}>
      <span class="task-title">${esc(task.title)}</span>
      ${task.deadline ? `<span class="task-date ${overdue ? 'overdue' : ''}">${formatDate(task.deadline)}</span>` : ''}
      <button class="btn-icon" data-action="delete-task" data-id="${task.id}" title="Удалить задачу">✕</button>
    </li>`
}

async function onContentClick(e) {
  const btn = e.target.closest('button[data-action]')
  if (!btn) return
  const { action, id } = btn.dataset
  if (action === 'delete-client') {
    if (!confirm('Удалить клиента вместе со всеми проектами и задачами?')) return
    await run(() => supabase.from('clients').delete().eq('id', state.selectedClientId))
  } else if (action === 'delete-project') {
    if (!confirm('Удалить проект и все его задачи?')) return
    await run(() => supabase.from('projects').delete().eq('id', id))
  } else if (action === 'delete-task') {
    await run(() => supabase.from('tasks').delete().eq('id', id))
  }
}

async function onContentSubmit(e) {
  e.preventDefault()
  const form = e.target
  const title = form.elements.title.value.trim()
  if (!title) return
  const deadline = form.elements.deadline.value || null
  if (form.id === 'add-project') {
    await run(() => supabase.from('projects').insert({ client_id: state.selectedClientId, title, deadline }))
  } else if (form.dataset.action === 'add-task') {
    await run(() => supabase.from('tasks').insert({ project_id: form.dataset.id, title, deadline }))
  }
}

async function onContentChange(e) {
  const el = e.target
  if (el.dataset.action === 'project-status') {
    await run(() => supabase.from('projects').update({ status: el.value }).eq('id', el.dataset.id))
  } else if (el.dataset.action === 'task-toggle') {
    await run(() => supabase.from('tasks').update({ is_done: el.checked }).eq('id', el.dataset.id))
  } else if (el.dataset.action === 'client-field') {
    const field = el.dataset.field
    let value = el.value.trim()
    if (field === 'amount') {
      value = value === '' ? null : Number(value)
      if (value !== null && (!Number.isInteger(value) || value <= 0)) {
        toast('Сумма: целое число больше 0', true)
        renderContent()
        return
      }
    } else {
      value = value || null
    }
    await run(() => supabase.from('clients').update({ [field]: value }).eq('id', state.selectedClientId))
  }
}

async function run(query) {
  const { error } = await query()
  if (error) toast(error.message, true)
  await reload()
}

function toast(message, isError = false, onRetry = null) {
  const el = root.querySelector('#toast')
  el.textContent = message
  el.classList.toggle('error', isError)
  if (onRetry) {
    const btn = document.createElement('button')
    btn.type = 'button'
    btn.className = 'toast-retry'
    btn.textContent = 'Повторить'
    btn.addEventListener('click', () => {
      clearTimeout(toastTimer)
      el.hidden = true
      onRetry()
    })
    el.appendChild(btn)
  }
  el.hidden = false
  clearTimeout(toastTimer)
  toastTimer = setTimeout(() => { el.hidden = true }, onRetry ? 8000 : 3500)
}
