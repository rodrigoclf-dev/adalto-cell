-- ============================================================
-- SETUP: Auditoria (log de quem alterou o quê)
-- Rode isso 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================

create table if not exists auditoria (
  id bigint generated always as identity primary key,
  criado_em timestamptz not null default now(),
  acao text not null,              -- 'criar' | 'editar' | 'excluir' | 'status'
  entidade text not null,          -- 'produto' | 'venda' | 'cliente' | 'ordem_servico'
  entidade_id text,
  entidade_nome text,
  alteracoes jsonb,                -- { "preco": { "de": 20, "para": 25 } }
  usuario_id uuid,
  usuario_email text
);

create index if not exists auditoria_criado_em_idx on auditoria (criado_em desc);
create index if not exists auditoria_entidade_idx on auditoria (entidade);

alter table auditoria enable row level security;

-- Qualquer usuário logado pode ver e inserir registros de auditoria.
-- (é um log interno da loja, não dado sensível de cliente)
create policy "Usuários logados podem ler auditoria"
  on auditoria for select
  to authenticated
  using (true);

create policy "Usuários logados podem inserir auditoria"
  on auditoria for insert
  to authenticated
  with check (true);

-- Ninguém pode editar ou apagar registros de auditoria (nem pelo app) —
-- isso é o que garante que o log é confiável.
