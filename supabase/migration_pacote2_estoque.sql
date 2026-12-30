-- ============================================================
-- PACOTE 2 — ESTOQUE E COMPRAS
--
-- 1. Cadastro de fornecedores (tabela nova `fornecedores`).
-- 2. Compra ligada ao fornecedor (compras.fornecedor_id; o texto
--    antigo `fornecedor` continua igual).
-- 3. Estoque mínimo por produto e fornecedor preferido
--    (produtos.estoque_minimo / produtos.fornecedor_id).
--    estoque_minimo vazio = usa o padrão da loja (configuracoes).
-- 4. Inventário / contagem de estoque (tabela nova `inventarios`).
--    Os ajustes continuam passando pela RPC estoque_ajuste.
--
-- Não mexe em Mercado Pago, Edge Functions, empresas nem
-- usuarios_empresas. Não muda policies que já existem.
-- Pode rodar mais de uma vez.
-- ============================================================

-- ------------------------------------------------------------
-- 1. Fornecedores
-- ------------------------------------------------------------
create table if not exists public.fornecedores (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  documento text,
  telefone text,
  email text,
  cidade text,
  contato text,
  prazo_entrega_dias integer check (prazo_entrega_dias is null or prazo_entrega_dias >= 0),
  observacao text,
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create unique index if not exists fornecedores_nome_unico
  on public.fornecedores (empresa_id, lower(trim(nome)));

alter table public.fornecedores enable row level security;

-- Funcionário precisa ver a lista pra escolher na hora de lançar compra.
drop policy if exists fornecedores_select on public.fornecedores;
create policy fornecedores_select on public.fornecedores for select
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Estoquista', 'Funcionário')
  );

drop policy if exists fornecedores_insert on public.fornecedores;
create policy fornecedores_insert on public.fornecedores for insert
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Estoquista')
  );

drop policy if exists fornecedores_update on public.fornecedores;
create policy fornecedores_update on public.fornecedores for update
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Estoquista')
  )
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Estoquista')
  );

drop policy if exists fornecedores_delete on public.fornecedores;
create policy fornecedores_delete on public.fornecedores for delete
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

-- ------------------------------------------------------------
-- 2. Compra -> fornecedor
-- ------------------------------------------------------------
alter table public.compras
  add column if not exists fornecedor_id bigint references public.fornecedores(id) on delete set null;

create index if not exists compras_fornecedor_idx on public.compras (fornecedor_id);

-- ------------------------------------------------------------
-- 3. Produto: estoque mínimo e fornecedor preferido
-- ------------------------------------------------------------
alter table public.produtos
  add column if not exists estoque_minimo integer check (estoque_minimo is null or estoque_minimo >= 0),
  add column if not exists fornecedor_id bigint references public.fornecedores(id) on delete set null;

-- ------------------------------------------------------------
-- 4. Inventário (contagem)
-- ------------------------------------------------------------
-- itens = [{ produtoId, nome, sistema, contado }]
--   sistema = estoque no momento em que a contagem começou
--   contado = o que a pessoa contou (null = ainda não contou)
create table if not exists public.inventarios (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  descricao text,
  situacao text not null default 'em_contagem' check (situacao in ('em_contagem', 'finalizado', 'cancelado')),
  itens jsonb not null default '[]'::jsonb,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now(),
  finalizado_por uuid,
  finalizado_em timestamptz
);

create index if not exists inventarios_empresa_idx on public.inventarios (empresa_id, criado_em desc);

alter table public.inventarios enable row level security;

drop policy if exists inventarios_select on public.inventarios;
create policy inventarios_select on public.inventarios for select
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Estoquista')
  );

drop policy if exists inventarios_insert on public.inventarios;
create policy inventarios_insert on public.inventarios for insert
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Estoquista')
  );

-- Inventário finalizado não pode mais ser mexido (é histórico).
drop policy if exists inventarios_update on public.inventarios;
create policy inventarios_update on public.inventarios for update
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Estoquista')
    and situacao = 'em_contagem'
  )
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Estoquista')
  );

drop policy if exists inventarios_delete on public.inventarios;
create policy inventarios_delete on public.inventarios for delete
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
    and situacao <> 'finalizado'
  );
