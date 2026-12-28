-- Новые проекты Supabase не выдают права API-ролям на таблицы, созданные через SQL Editor.
-- Выполни в Supabase → SQL Editor → Run (один раз, после schema.sql).
-- Данные защищены RLS: каждый пользователь видит только свои строки.

grant usage on schema public to anon, authenticated;

grant select, insert, update, delete
on public.clients, public.projects, public.tasks
to authenticated;
