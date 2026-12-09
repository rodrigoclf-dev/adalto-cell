-- ============================================================
-- MIGRATION: Blindagem Completa Multi-Tenant e RLS
-- Projeto: Site Da Loja (C:\Site Da Loja)
-- ============================================================

-- 1. FUNÇÃO AUXILIAR DE SEGURANÇA
-- Retorna os IDs das empresas às quais o usuário autenticado tem acesso ativo
create or replace function public.minhas_empresas_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public
as $$
  select empresa_id
  from public.usuarios_empresas
  where usuario_id = auth.uid()
    and ativo = true;
$$;

grant execute on function public.minhas_empresas_ids() to authenticated;


-- 2. HABILITAR E FORÇAR RLS EM TODAS AS TABELAS DE DADOS DA EMPRESA
alter table public.empresas enable row level security;
alter table public.empresas force row level security;

alter table public.usuarios_empresas enable row level security;
alter table public.usuarios_empresas force row level security;

alter table public.configuracoes enable row level security;
alter table public.configuracoes force row level security;

alter table public.clientes enable row level security;
alter table public.clientes force row level security;

alter table public.produtos enable row level security;
alter table public.produtos force row level security;

alter table public.categorias enable row level security;
alter table public.categorias force row level security;

alter table public.vendas enable row level security;
alter table public.vendas force row level security;

alter table public.venda_itens enable row level security;
alter table public.venda_itens force row level security;

alter table public.compras enable row level security;
alter table public.compras force row level security;

alter table public.compra_itens enable row level security;
alter table public.compra_itens force row level security;

alter table public.despesas enable row level security;
alter table public.despesas force row level security;

alter table public.ordens_servico enable row level security;
alter table public.ordens_servico force row level security;

alter table public.pagamentos enable row level security;
alter table public.pagamentos force row level security;

alter table public.pagamentos_maquininha enable row level security;
alter table public.pagamentos_maquininha force row level security;


-- 3. POLICIES PARA TABELA "vendas"
drop policy if exists "vendas_tenant_select" on public.vendas;
drop policy if exists "vendas_tenant_insert" on public.vendas;
drop policy if exists "vendas_tenant_update" on public.vendas;
drop policy if exists "vendas_tenant_delete" on public.vendas;

create policy "vendas_tenant_select" on public.vendas
  for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));

create policy "vendas_tenant_insert" on public.vendas
  for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "vendas_tenant_update" on public.vendas
  for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "vendas_tenant_delete" on public.vendas
  for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));


-- 4. POLICIES PARA TABELA "venda_itens" (herda permissão via venda associada)
drop policy if exists "venda_itens_tenant_select" on public.venda_itens;
drop policy if exists "venda_itens_tenant_insert" on public.venda_itens;
drop policy if exists "venda_itens_tenant_update" on public.venda_itens;
drop policy if exists "venda_itens_tenant_delete" on public.venda_itens;

create policy "venda_itens_tenant_select" on public.venda_itens
  for select to authenticated
  using (venda_id in (select id from public.vendas));

create policy "venda_itens_tenant_insert" on public.venda_itens
  for insert to authenticated
  with check (venda_id in (select id from public.vendas));

create policy "venda_itens_tenant_update" on public.venda_itens
  for update to authenticated
  using (venda_id in (select id from public.vendas))
  with check (venda_id in (select id from public.vendas));

create policy "venda_itens_tenant_delete" on public.venda_itens
  for delete to authenticated
  using (venda_id in (select id from public.vendas));


-- 5. POLICIES PARA TABELA "clientes"
drop policy if exists "clientes_tenant_select" on public.clientes;
drop policy if exists "clientes_tenant_insert" on public.clientes;
drop policy if exists "clientes_tenant_update" on public.clientes;
drop policy if exists "clientes_tenant_delete" on public.clientes;

create policy "clientes_tenant_select" on public.clientes
  for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));

create policy "clientes_tenant_insert" on public.clientes
  for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "clientes_tenant_update" on public.clientes
  for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "clientes_tenant_delete" on public.clientes
  for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));


-- 6. POLICIES PARA TABELA "produtos"
drop policy if exists "produtos_tenant_select" on public.produtos;
drop policy if exists "produtos_tenant_insert" on public.produtos;
drop policy if exists "produtos_tenant_update" on public.produtos;
drop policy if exists "produtos_tenant_delete" on public.produtos;

create policy "produtos_tenant_select" on public.produtos
  for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));

create policy "produtos_tenant_insert" on public.produtos
  for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "produtos_tenant_update" on public.produtos
  for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "produtos_tenant_delete" on public.produtos
  for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));
