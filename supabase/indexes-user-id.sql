-- Индексы на user_id для RLS-политик (auth.uid() = user_id).
-- Без них каждый SELECT делает sequential scan по всей таблице.
-- Выполни в Supabase → SQL Editor → Run (один раз).

CREATE INDEX IF NOT EXISTS idx_clients_user_id ON public.clients (user_id);
CREATE INDEX IF NOT EXISTS idx_projects_user_id ON public.projects (user_id);
CREATE INDEX IF NOT EXISTS idx_tasks_user_id ON public.tasks (user_id);
