-- ============================================================
-- MIGRAÇÃO: Mercado Pago / Maquininha MULTIEMPRESA
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
--
-- O QUE FAZ:
--   1. Torna `configuracoes` multiempresa (empresa_id único por empresa + RLS).
--   2. Adiciona credenciais do Mercado Pago POR EMPRESA em configuracoes
--      (mp_mercado_pago_token, mp_mercado_pago_public_key).
--   3. Adiciona empresa_id em pagamentos_maquininha e pagamentos com RLS
--      por empresa (isolamento real entre lojas).
--   4. Cria a RPC segura obter_configuracoes_login() para a tela de login.
--   5. Faz backfill dos dados atuais para a Adalto Cell (NÃO apaga nada).
--
-- NÃO apaga nem altera as credenciais atuais. Elas continuam valendo para a
-- Adalto Cell assim que o Access Token atual for copiado para a config dela
-- (passo manual no final deste arquivo).
-- ============================================================

-- ############################################################
-- 1) CONFIGURAÇÕES MULTIEMPRESA
-- ############################################################

-- 1.1 Coluna empresa_id (FK para empresas)
alter table public.configuracoes
  add column if not exists empresa_id uuid references public.empresas(id) on delete cascade;

-- 1.2 Backfill: associa a linha atual (id = 1) à Adalto Cell. Se por acaso a
--     coluna já tiver sido populada, não duplica nada.
update public.configuracoes
set empresa_id = 'a2848271-7844-4130-822a-c2521d268201'
where empresa_id is null;

-- 1.3 NOT NULL + UNIQUE (uma configuração por empresa)
do $$
begin
  if exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'configuracoes'
      and column_name = 'empresa_id' and is_nullable = 'YES'
  ) then
    alter table public.configuracoes alter column empresa_id set not null;
  end if;
end $$;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'configuracoes_empresa_id_key'
  ) then
    alter table public.configuracoes
      add constraint configuracoes_empresa_id_key unique (empresa_id);
  end if;
end $$;

create index if not exists configuracoes_empresa_id_idx on public.configuracoes (empresa_id);

-- 1.4 RLS em configuracoes
alter table public.configuracoes enable row level security;

drop policy if exists "Permitir select para membros da empresa em configuracoes" on public.configuracoes;
drop policy if exists "Permitir insert para membros da empresa em configuracoes" on public.configuracoes;
drop policy if exists "Permitir update para membros da empresa em configuracoes" on public.configuracoes;
drop policy if exists "Permitir delete para membros da empresa em configuracoes" on public.configuracoes;

create policy "Permitir select para membros da empresa em configuracoes"
  on public.configuracoes for select
  to authenticated
  using (empresa_id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()));

create policy "Permitir insert para membros da empresa em configuracoes"
  on public.configuracoes for insert
  to authenticated
  with check (empresa_id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()));

create policy "Permitir update para membros da empresa em configuracoes"
  on public.configuracoes for update
  to authenticated
  using (empresa_id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()))
  with check (empresa_id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()));

create policy "Permitir delete para membros da empresa em configuracoes"
  on public.configuracoes for delete
  to authenticated
  using (empresa_id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()));

-- ############################################################
-- 2) CREDENCIAIS DO MERCADO PAGO POR EMPRESA
--    (uma conta MP para cada empresa — nunca compartilhar)
-- ############################################################
alter table public.configuracoes
  add column if not exists mp_mercado_pago_token text,
  add column if not exists mp_mercado_pago_public_key text;

-- ############################################################
-- 3) RPC SEGURA PARA A TELA DE LOGIN
--    Expõe apenas nome_loja e logo_url (sem token/chaves).
-- ############################################################
create or replace function public.obter_configuracoes_login()
returns table (nome_loja text, logo_url text)
language sql
security definer
set search_path = public
as $$
  select nome_loja, logo_url
  from public.configuracoes
  where empresa_id = 'a2848271-7844-4130-822a-c2521d268201'
  limit 1;
$$;

grant execute on function public.obter_configuracoes_login() to anon, authenticated;

-- ############################################################
-- 4) PAGAMENTOS DA MAQUININHA (webhook) POR EMPRESA
-- ############################################################
alter table public.pagamentos_maquininha
  add column if not exists empresa_id uuid references public.empresas(id) on delete cascade;

-- Backfill: pagamentos antigos (era single-tenant) pertencem à Adalto Cell
update public.pagamentos_maquininha
set empresa_id = 'a2848271-7844-4130-822a-c2521d268201'
where empresa_id is null;

create index if not exists idx_pagamentos_maquininha_empresa
  on public.pagamentos_maquininha (empresa_id);

-- RLS: remove as policies antigas de leitura liberada (anon/using(true))
drop policy if exists "Usuários logados podem ler pagamentos_maquininha" on public.pagamentos_maquininha;
drop policy if exists "Usuários logados podem vincular maquininha a venda" on public.pagamentos_maquininha;
drop policy if exists "Anon pode ler pagamentos_maquininha" on public.pagamentos_maquininha;
drop policy if exists "Anon pode vincular maquininha a venda" on public.pagamentos_maquininha;

-- SELECT: só os pagamentos da própria empresa
create policy "Membros da empresa leem pagamentos_maquininha"
  on public.pagamentos_maquininha for select
  to authenticated
  using (empresa_id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()));

-- UPDATE: só a própria empresa pode vincular o pagamento a uma venda
create policy "Membros da empresa vinculam maquininha a venda"
  on public.pagamentos_maquininha for update
  to authenticated
  using (empresa_id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()))
  with check (empresa_id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()));

-- ############################################################
-- 5) PAGAMENTOS (Pix real) POR EMPRESA
-- ############################################################
alter table public.pagamentos
  add column if not exists empresa_id uuid references public.empresas(id) on delete cascade;

-- Backfill: herda a empresa da venda; sobras (sem venda) vão pra Adalto Cell
update public.pagamentos p
set empresa_id = v.empresa_id
from public.vendas v
where p.venda_id = v.id and p.empresa_id is null;

update public.pagamentos
set empresa_id = 'a2848271-7844-4130-822a-c2521d268201'
where empresa_id is null;

create index if not exists idx_pagamentos_empresa on public.pagamentos (empresa_id);

drop policy if exists "Usuários logados podem ler pagamentos" on public.pagamentos;

create policy "Membros da empresa leem pagamentos"
  on public.pagamentos for select
  to authenticated
  using (empresa_id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()));

-- ############################################################
-- PASSO MANUAL (importante para NÃO interromper a Adalto Cell):
-- ############################################################
-- As Edge Functions agora buscam o Access Token em
-- configuracoes.mp_mercado_pago_token (por empresa) — não usam mais o
-- Secret global MP_ACCESS_TOKEN.
--
-- Para a Adalto Cell continuar cobrando na maquininha, copie o valor do
-- Access Token atual (Painel Supabase > Edge Functions > Secrets >
-- MP_ACCESS_TOKEN) para o campo "Access Token do Mercado Pago" em
-- Configurações > Maquininha & Pix da Adalto Cell. O mesmo vale para a
-- Public Key e para o ID da maquininha (mp_device_id já existente).
--
-- Cada nova empresa cadastra as PRÓPRIAS credenciais do Mercado Pago no
-- mesmo local — sem herdar nada da Adalto Cell.
-- ============================================================