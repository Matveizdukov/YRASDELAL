import { readFileSync } from 'node:fs'
import { randomBytes } from 'node:crypto'

const env = Object.fromEntries(
  readFileSync('.env', 'utf8').split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)
const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_ANON_KEY
const email = 'belfalet+crmtest@gmail.com'
const password = randomBytes(12).toString('base64url') + 'Aa1!'

const api = (path, options = {}, token) => fetch(url + path, {
  ...options,
  headers: {
    apikey: key,
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...options.headers,
  },
})

const signupRes = await api('/auth/v1/signup', { method: 'POST', body: JSON.stringify({ email, password }) })
const signup = await signupRes.json()
console.log('SIGNUP:', signupRes.status)
if (!signup.access_token) {
  console.log('Нет сессии:', JSON.stringify(signup).slice(0, 300))
  process.exit(0)
}
const token = signup.access_token
console.log('Сессия получена, user id:', signup.user?.id)

let res = await api('/rest/v1/clients?select=id', {}, token)
console.log('SELECT clients:', res.status, (await res.text()).slice(0, 200))

res = await api('/rest/v1/clients', {
  method: 'POST',
  headers: { Prefer: 'return=representation' },
  body: JSON.stringify({ name: 'SELFTEST — будет удалён', project: 'SELFTEST', status: 'тест', amount: 123 }),
}, token)
const inserted = await res.json()
console.log('INSERT client:', res.status)
const row = Array.isArray(inserted) ? inserted[0] : inserted
if (row?.id) {
  console.log('  user_id проставился автоматически:', row.user_id === signup.user?.id)
  console.log('  новые колонки на месте:', row.project === 'SELFTEST' && row.status === 'тест' && row.amount === 123)

  res = await api(`/rest/v1/clients?id=eq.${row.id}`, { method: 'PATCH', body: JSON.stringify({ contact: 'selftest' }) }, token)
  console.log('UPDATE client:', res.status)

  res = await api(`/rest/v1/clients?id=eq.${row.id}`, { method: 'DELETE' }, token)
  console.log('DELETE client:', res.status)
} else {
  console.log('  вставка не удалась:', JSON.stringify(inserted).slice(0, 300))
}

res = await api('/auth/v1/user', { method: 'DELETE' }, token)
console.log('DELETE test user:', res.status, (await res.text()).slice(0, 150))
