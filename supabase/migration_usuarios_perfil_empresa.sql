-- ============================================================
-- MIGRAÇÃO: Adiciona perfil/cargo e nome de exibição por empresa
-- na tabela usuarios_empresas (Etapa 5 - Parte 1)
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
-- O QUE FAZ:
--   1. Adiciona as colunas papel, nome_exibicao e ativo em usuarios_empresas.
--   2. Adiciona constraint CHECK em papel para aceitar apenas:
--      'Dono', 'Gerente', 'Funcionário', 'Caixa', 'Estoquista'.
--   3. Mantém idênticos os dados atuais, acesso_superadmin e RLS.
-- ============================================================

-- 1. Adicionar colunas caso não existam
alter table public.usuarios_empresas
  add column if not exists papel text not null default 'Funcionário',
  add column if not exists nome_exibicao text,
  add column if not exists ativo boolean not null default true;

-- 2. Garantir constraint CHECK para os papéis permitidos
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'usuarios_empresas_papel_check'
  ) then
    alter table public.usuarios_empresas
      add constraint usuarios_empresas_papel_check
      check (papel in ('Dono', 'Gerente', 'Funcionário', 'Caixa', 'Estoquista'));
  end if;
end $$;

-- 3. Índices para performance nas futuras consultas por empresa e status
create index if not exists idx_usuarios_empresas_empresa_ativo
  on public.usuarios_empresas (empresa_id, ativo);

-- ============================================================
-- VERIFICAÇÕES (rodar no SQL Editor após executar a migration):
--   select * from public.usuarios_empresas;
-- ============================================================
