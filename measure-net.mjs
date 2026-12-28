import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync('.env', 'utf8').split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)
const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_ANON_KEY

const times = []
for (let i = 0; i < 5; i++) {
  const t0 = performance.now()
  const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key } })
  await res.text()
  times.push(Math.round(performance.now() - t0))
}
console.log('RTT до Supabase (5 запросов), мс:', times.join(', '))
console.log('Медиана:', times.sort((a, b) => a - b)[2], 'мс')

const t0 = performance.now()
const anon = await fetch(`${url}/auth/v1/signup`, {
  method: 'POST',
  headers: { apikey: key, 'Content-Type': 'application/json' },
  body: JSON.stringify({}),
})
const body = await anon.json()
console.log('Анонимный вход:', anon.status, Math.round(performance.now() - t0), 'мс')
if (body.access_token) {
  console.log('СЕССИЯ ЕСТЬ, user id:', body.user?.id)
} else {
  console.log('Сессии нет:', JSON.stringify(body).slice(0, 200))
}
