-- ============================================================
-- MIGRAÇÃO: Mão de Obra (serviços cadastráveis da loja)
-- Rode isso 1x no Supabase: Painel > SQL Editor > New query > Run
--
-- Cria a tabela "servicos" usada pela página Mão de Obra:
-- nome, descrição, preço e data. Sem RLS, igual às demais
-- tabelas do app (produtos, clientes, vendas etc.).
-- ============================================================

create table if not exists public.servicos (
  id bigint generated always as identity primary key,
  nome text not null,
  descricao text,
  preco numeric(12,2) not null default 0,
  criado_em timestamptz not null default now()
);

create index if not exists servicos_criado_em_idx on public.servicos (criado_em desc);
create index if not exists servicos_nome_idx on public.servicos (lower(nome));