# Freelance Mini-CRM

Мини-CRM для фрилансера: клиенты → проекты → задачи.
Стек: чистый HTML/CSS/JS + Vite (dev-сервер и сборка), Supabase (база и авторизация), Netlify (деплой).

## Запуск локально

1. `npm install`
2. Скопируй `.env.example` в `.env` и подставь значения из Supabase → Project Settings → API:
   - `VITE_SUPABASE_URL`
   - `VITE_SUPABASE_ANON_KEY`
3. В Supabase → SQL Editor выполни `supabase/schema.sql` (таблицы + RLS), затем `supabase/grants.sql` (права API-ролям — новые проекты Supabase не выдают их автоматически).
4. В Supabase → Authentication → Providers включи Email. Для быстрого старта можно отключить «Confirm email».
5. `npm run dev` → открой адрес из терминала (обычно http://localhost:5173).

## Деплой на Netlify

1. Залей репозиторий на GitHub (`.env` в `.gitignore`, секреты не попадают в код).
2. В Netlify: Add new site → Import from GitHub. Настройки сборки уже в `netlify.toml` (`npm run build`, publish `dist`).
3. В Site settings → Environment variables добавь `VITE_SUPABASE_URL` и `VITE_SUPABASE_ANON_KEY`.
4. После деплоя добавь URL сайта в Supabase → Authentication → URL Configuration (Site URL).

## Прокси к Supabase

Браузер обращается к Supabase только через same-origin путь `/supabase`
(`vite.config.js` в dev, редирект-прокси в `netlify.toml` в prod).
Причина: HTTP/2 до `supabase.co` теряется в сети (запросы висят до таймаута),
а прокси ходит по HTTP/1.1, который работает стабильно.

## Структура

- `src/supabase.js` — клиент Supabase, ключи только из `import.meta.env`
- `vite.config.js` — прокси `/supabase` → `VITE_SUPABASE_URL` (dev и preview)
- `src/auth.js` — вход/регистрация (email + пароль)
- `src/crm.js` — клиенты, проекты, задачи (CRUD)
- `src/style.css` — glassmorphism-дизайн
- `supabase/schema.sql` — таблицы clients / projects / tasks + RLS по `auth.uid()`
