import { defineConfig, loadEnv } from 'vite'

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // HTTP/2 до supabase.co теряется в сети (стримы висят до таймаута),
  // поэтому браузер ходит через same-origin прокси, а Node — по HTTP/1.1.
  const proxy = {
    '/supabase': {
      target: env.VITE_SUPABASE_URL,
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/supabase/, ''),
    },
  }
  return { server: { proxy }, preview: { proxy } }
})
