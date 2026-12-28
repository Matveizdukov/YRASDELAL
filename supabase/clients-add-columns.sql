-- Таблица clients уже создана через schema.sql (RLS-политики действуют на всю строку,
-- новые колонки автоматически защищены теми же политиками).
-- Выполни в Supabase → SQL Editor → Run.

alter table public.clients
  add column if not exists project text,
  add column if not exists status text,
  add column if not exists amount integer;
