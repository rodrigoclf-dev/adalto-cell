-- ============================================================
-- SETUP: Operador (quem realmente fez a ação, além do login)
-- Rode isso 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================

alter table auditoria add column if not exists operador_nome text;
