import { readFileSync } from 'node:fs'

const env = Object.fromEntries(
  readFileSync('.env', 'utf8').split(/\r?\n/)
    .filter((l) => l.includes('=') && !l.trim().startsWith('#'))
    .map((l) => [l.slice(0, l.indexOf('=')).trim(), l.slice(l.indexOf('=') + 1).trim()]),
)
const url = env.VITE_SUPABASE_URL
const key = env.VITE_SUPABASE_ANON_KEY
console.log('URL:', url)
console.log('Key prefix:', key.slice(0, 14), '| length:', key.length)

const pkg = JSON.parse(readFileSync('node_modules/@supabase/supabase-js/package.json', 'utf8'))
console.log('supabase-js version:', pkg.version)

try {
  const res = await fetch(`${url}/auth/v1/health`, { headers: { apikey: key } })
  console.log('AUTH HEALTH:', res.status, await res.text())
} catch (e) {
  console.log('AUTH HEALTH FAILED:', e.cause?.code ?? e.cause?.message ?? e.message)
}

try {
  const res = await fetch(`${url}/rest/v1/clients?select=id&limit=1`, { headers: { apikey: key } })
  console.log('REST clients:', res.status, (await res.text()).slice(0, 200))
} catch (e) {
  console.log('REST FAILED:', e.cause?.code ?? e.cause?.message ?? e.message)
}

try {
  const res = await fetch('http://localhost:5173/src/supabase.js')
  const text = await res.text()
  console.log('DEV SERVER: running')
  console.log('  served supabase.js has real URL:', text.includes(new URL(url).hostname))
  console.log('  served supabase.js has placeholder:', text.includes('https://YOUR-PROJECT.supabase.co'))
} catch (e) {
  console.log('DEV SERVER: not reachable —', e.cause?.code ?? e.message)
}
