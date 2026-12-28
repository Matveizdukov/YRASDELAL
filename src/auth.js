import { supabase, setRememberMe } from './supabase.js'

const AUTH_ERRORS = {
  'Invalid login credentials': 'Неверный email или пароль',
  'User already registered': 'Такой email уже зарегистрирован — войди',
  'Email not confirmed': 'Email не подтверждён — проверь почту',
  'Email rate limit exceeded': 'Лимит писем исчерпан (встроенная почта Supabase — 2 письма в час). Попробуй позже или настрой свой SMTP',
  'New password should be different from the old password.': 'Новый пароль должен отличаться от старого',
}

const ICONS = {
  nodes: `<svg width="34" height="34" viewBox="0 0 24 24" fill="none" stroke="#00f2fe" stroke-width="1.6" stroke-linecap="round"><circle cx="5" cy="18" r="2.2"/><circle cx="12" cy="6" r="2.2"/><circle cx="19" cy="15" r="2.2"/><path d="M6.2 16.1 10.8 8M13.9 7.4l3.6 5.7M7.2 18h9.6"/></svg>`,
  mail: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>`,
  lock: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>`,
  eye: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7Z"/><circle cx="12" cy="12" r="3"/></svg>`,
  eyeOff: `<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3 3l18 18"/><path d="M10.6 5.1A10.9 10.9 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.1 4M6.6 6.6C3.8 8.6 2 12 2 12s3.5 7 10 7c1.8 0 3.4-.5 4.8-1.3"/><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`,
  chart: `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#00f2fe" stroke-width="2" stroke-linecap="round"><path d="M5 20V14"/><path d="M10 20V9"/><path d="M15 20V4"/><path d="M20 20v-8"/></svg>`,
  people: `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#00f2fe" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3"/><path d="M3 20c0-3.3 2.7-6 6-6s6 2.7 6 6"/><circle cx="17" cy="9" r="2.4"/><path d="M16.4 14.2c2.6.4 4.6 2.6 4.6 5.3"/></svg>`,
  checklist: `<svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#00f2fe" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="m3 6 1.6 1.6L7.4 4.8"/><path d="m3 12.5 1.6 1.6 2.8-2.8"/><path d="m3 19 1.6 1.6 2.8-2.8"/><path d="M11 6.5h10"/><path d="M11 13h10"/><path d="M11 19.5h10"/></svg>`,
}

const FEATURES = [
  { icon: ICONS.chart, title: 'Аналитика и отчёты', text: 'Отслеживайте доходы и расходы в реальном времени с помощью умных графиков.' },
  { icon: ICONS.people, title: 'Управление клиентами', text: 'Ведите базу контактов, историю переписок и сделок в одном окне.' },
  { icon: ICONS.checklist, title: 'Контроль задач', text: 'Создавайте проекты, назначайте дедлайны и следите за прогрессом команды.' },
]

export function renderAuth(root) {
  root.innerHTML = `
    <div class="bg-blobs"><span></span><span></span><span></span></div>
    <div class="auth-screen">
      <div class="glass auth-card">
        <h1 class="auth-logo">${ICONS.nodes}<span>FreelanceCRM</span></h1>
        <p class="auth-subtitle">Клиенты, проекты и задачи — в одном месте</p>
        <div class="tabs">
          <button type="button" class="tab active" data-mode="signin">Вход</button>
          <button type="button" class="tab" data-mode="signup">Регистрация</button>
        </div>
        <form id="auth-form" class="stack">
          <div class="input-wrap">
            <span class="input-icon">${ICONS.mail}</span>
            <input type="email" name="email" required placeholder="Введите email" autocomplete="email">
          </div>
          <div class="input-wrap">
            <span class="input-icon">${ICONS.lock}</span>
            <input type="password" name="password" required minlength="6" placeholder="Введите пароль" autocomplete="current-password">
            <button type="button" class="input-eye" id="toggle-password" aria-label="Показать пароль">${ICONS.eye}</button>
          </div>
          <div class="auth-options">
            <label class="remember"><input type="checkbox" name="remember" checked>Запомнить меня</label>
          </div>
          <button class="btn-primary btn-glow" type="submit">Войти</button>
          <p class="form-message" role="alert"></p>
        </form>
        <p class="auth-switch"><span id="switch-hint">Нет аккаунта?</span> <button type="button" class="link-cyan strong" id="switch-mode">Зарегистрироваться</button></p>
      </div>
      <section class="welcome">
        <h1>Добро пожаловать в&nbsp;FreelanceCRM</h1>
        <p class="welcome-sub">Автоматизируйте рутину и фокусируйтесь на главном</p>
        <div class="feature-list">
          ${FEATURES.map((f) => `
          <div class="feature-card">
            <span class="feature-icon">${f.icon}</span>
            <div>
              <h3>${f.title}</h3>
              <p>${f.text}</p>
            </div>
          </div>`).join('')}
        </div>
      </section>
    </div>`

  let mode = 'signin'
  const form = root.querySelector('#auth-form')
  const submitBtn = form.querySelector('button[type="submit"]')
  const message = form.querySelector('.form-message')
  const tabs = root.querySelectorAll('.tab')
  const switchHint = root.querySelector('#switch-hint')
  const switchBtn = root.querySelector('#switch-mode')
  const passwordInput = form.elements.password
  const eyeBtn = root.querySelector('#toggle-password')

  function setMode(next) {
    mode = next
    tabs.forEach((t) => t.classList.toggle('active', t.dataset.mode === mode))
    submitBtn.textContent = mode === 'signin' ? 'Войти' : 'Создать аккаунт'
    switchHint.textContent = mode === 'signin' ? 'Нет аккаунта?' : 'Уже есть аккаунт?'
    switchBtn.textContent = mode === 'signin' ? 'Зарегистрироваться' : 'Войти'
    passwordInput.autocomplete = mode === 'signin' ? 'current-password' : 'new-password'
    message.textContent = ''
    message.className = 'form-message'
  }

  tabs.forEach((tab) => tab.addEventListener('click', () => setMode(tab.dataset.mode)))
  switchBtn.addEventListener('click', () => setMode(mode === 'signin' ? 'signup' : 'signin'))

  eyeBtn.addEventListener('click', () => {
    const show = passwordInput.type === 'password'
    passwordInput.type = show ? 'text' : 'password'
    eyeBtn.innerHTML = show ? ICONS.eyeOff : ICONS.eye
    eyeBtn.setAttribute('aria-label', show ? 'Скрыть пароль' : 'Показать пароль')
  })

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    message.textContent = ''
    message.className = 'form-message'
    const email = form.elements.email.value.trim()
    const password = form.elements.password.value
    setRememberMe(form.elements.remember.checked)
    submitBtn.disabled = true
    try {
      const { error } = mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password })
      if (error) throw error
      if (mode === 'signup') {
        message.classList.add('ok')
        message.textContent = 'Аккаунт создан — выполняю вход…'
      }
    } catch (err) {
      message.classList.add('error')
      message.textContent = AUTH_ERRORS[err.message] ?? err.message
    } finally {
      submitBtn.disabled = false
    }
  })
}

export function renderRecovery(root, onDone) {
  root.innerHTML = `
    <div class="bg-blobs"><span></span><span></span><span></span></div>
    <div class="center-screen">
      <div class="glass auth-card">
        <h1 class="auth-logo">${ICONS.nodes}<span>FreelanceCRM</span></h1>
        <p class="auth-subtitle">Придумай новый пароль для входа</p>
        <form id="recovery-form" class="stack">
          <div class="input-wrap">
            <span class="input-icon">${ICONS.lock}</span>
            <input type="password" name="password" required minlength="6" placeholder="Новый пароль" autocomplete="new-password">
          </div>
          <div class="input-wrap">
            <span class="input-icon">${ICONS.lock}</span>
            <input type="password" name="confirm" required minlength="6" placeholder="Повтори пароль" autocomplete="new-password">
          </div>
          <button class="btn-primary btn-glow" type="submit">Сохранить пароль</button>
          <p class="form-message" role="alert"></p>
        </form>
      </div>
    </div>`

  const form = root.querySelector('#recovery-form')
  const submitBtn = form.querySelector('button[type="submit"]')
  const message = form.querySelector('.form-message')

  form.addEventListener('submit', async (e) => {
    e.preventDefault()
    message.textContent = ''
    message.className = 'form-message'
    const password = form.elements.password.value
    const confirm = form.elements.confirm.value
    if (password !== confirm) {
      message.classList.add('error')
      message.textContent = 'Пароли не совпадают'
      return
    }
    submitBtn.disabled = true
    const { error } = await supabase.auth.updateUser({ password })
    if (error) {
      submitBtn.disabled = false
      message.classList.add('error')
      message.textContent = AUTH_ERRORS[error.message] ?? error.message
      return
    }
    message.classList.add('ok')
    message.textContent = 'Пароль обновлён — войди с новым паролем'
    await supabase.auth.signOut()
    onDone()
  })
}
