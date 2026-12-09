-- ============================================================
-- MIGRAÇÃO: novos campos de Configurações da Loja + Sobre
-- Rode isso 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================

alter table configuracoes
  add column if not exists whatsapp text,
  add column if not exists instagram text,
  add column if not exists endereco text,
  add column if not exists horario_funcionamento text,
  add column if not exists garantia_padrao_dias integer default 90,
  add column if not exists logo_url text;

-- Garante que a linha de configurações (id = 1) já existe.
-- Se já existir, esse insert não faz nada (ON CONFLICT).
insert into configuracoes (id, nome_loja, cidade, chave_pix)
values (1, 'Minha Loja', 'Cidade', '')
on conflict (id) do nothing;

-- ============================================================
-- BUCKET DE STORAGE PARA A LOGO (fazer pelo painel, não por SQL)
-- ============================================================
-- 1. No Supabase: menu lateral "Storage" > "New bucket"
-- 2. Nome do bucket: assets
-- 3. Marcar como "Public bucket" (assim a logo aparece sem precisar de login)
-- 4. Criar.
-- Pronto — o app já sobe a logo pra esse bucket sozinho.
