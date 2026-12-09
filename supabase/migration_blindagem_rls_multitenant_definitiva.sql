-- ============================================================
-- MIGRATION DEFINITIVA DE BLINDAGEM MULTI-TENANT E TABELAS AUXILIARES
-- Projeto: Site Da Loja
-- ============================================================

-- 1. Função de Tenant Isolada e Segura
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

-- 2. Habilitar e Forçar RLS em TODAS as Tabelas Operacionais e Auxiliares do SaaS
do $$
declare
  t text;
begin
  foreach t in array array[
    'empresas', 'usuarios_empresas', 'configuracoes', 'clientes',
    'produtos', 'categorias', 'vendas', 'venda_itens', 'compras',
    'compra_itens', 'despesas', 'ordens_servico', 'pagamentos', 
    'pagamentos_maquininha', 'auditoria', 'servicos', 'notas_promissorias'
  ] loop
    execute format('alter table public.%I enable row level security;', t);
    execute format('alter table public.%I force row level security;', t);
  end loop;
end $$;

-- 3. Assegurar coluna empresa_id nas tabelas que porventura possam não ter (idempotente)
alter table public.auditoria add column if not exists empresa_id uuid references public.empresas(id) on delete cascade;
alter table public.servicos add column if not exists empresa_id uuid references public.empresas(id) on delete cascade;
alter table public.notas_promissorias add column if not exists empresa_id uuid references public.empresas(id) on delete cascade;

-- 4. Limpeza de TODAS as políticas antigas ou concorrentes
drop policy if exists "vendas_tenant_select" on public.vendas;
drop policy if exists "vendas_tenant_insert" on public.vendas;
drop policy if exists "vendas_tenant_update" on public.vendas;
drop policy if exists "vendas_tenant_delete" on public.vendas;
drop policy if exists "vendas_tenant_strict" on public.vendas;
drop policy if exists "vendas_tenant_all" on public.vendas;

drop policy if exists "venda_itens_tenant_select" on public.venda_itens;
drop policy if exists "venda_itens_tenant_insert" on public.venda_itens;
drop policy if exists "venda_itens_tenant_update" on public.venda_itens;
drop policy if exists "venda_itens_tenant_delete" on public.venda_itens;
drop policy if exists "venda_itens_tenant_strict" on public.venda_itens;
drop policy if exists "venda_itens_tenant_all" on public.venda_itens;

drop policy if exists "clientes_tenant_select" on public.clientes;
drop policy if exists "clientes_tenant_insert" on public.clientes;
drop policy if exists "clientes_tenant_update" on public.clientes;
drop policy if exists "clientes_tenant_delete" on public.clientes;
drop policy if exists "clientes_tenant_strict" on public.clientes;
drop policy if exists "clientes_tenant_all" on public.clientes;

drop policy if exists "produtos_tenant_select" on public.produtos;
drop policy if exists "produtos_tenant_insert" on public.produtos;
drop policy if exists "produtos_tenant_update" on public.produtos;
drop policy if exists "produtos_tenant_delete" on public.produtos;
drop policy if exists "produtos_tenant_strict" on public.produtos;
drop policy if exists "produtos_tenant_all" on public.produtos;

-- 5. Aplicação de Políticas Restritivas Definitivas Unificadas (CRUD Completo)
create policy "vendas_tenant_strict" on public.vendas
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "venda_itens_tenant_strict" on public.venda_itens
  for all to authenticated
  using (venda_id in (select id from public.vendas where empresa_id in (select public.minhas_empresas_ids())))
  with check (venda_id in (select id from public.vendas where empresa_id in (select public.minhas_empresas_ids())));

create policy "clientes_tenant_strict" on public.clientes
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "produtos_tenant_strict" on public.produtos
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "categorias_tenant_strict" on public.categorias
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "compras_tenant_strict" on public.compras
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "compra_itens_tenant_strict" on public.compra_itens
  for all to authenticated
  using (compra_id in (select id from public.compras where empresa_id in (select public.minhas_empresas_ids())))
  with check (compra_id in (select id from public.compras where empresa_id in (select public.minhas_empresas_ids())));

create policy "despesas_tenant_strict" on public.despesas
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "ordens_servico_tenant_strict" on public.ordens_servico
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "pagamentos_tenant_strict" on public.pagamentos
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "pagamentos_maquininha_tenant_strict" on public.pagamentos_maquininha
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "auditoria_tenant_strict" on public.auditoria
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "servicos_tenant_strict" on public.servicos
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));

create policy "notas_promissorias_tenant_strict" on public.notas_promissorias
  for all to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()))
  with check (empresa_id in (select public.minhas_empresas_ids()));
