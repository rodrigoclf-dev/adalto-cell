-- ============================================================
-- PACOTE 3 — FINANCEIRO: ABERTURA E FECHAMENTO DE CAIXA
--
-- 1. `caixas`: cada turno de caixa (abriu com X, fechou contando Y).
--    Só pode ter UM caixa aberto por empresa.
-- 2. `caixa_movimentos`: sangria (tirou dinheiro da gaveta) e
--    suprimento (colocou troco) durante o turno.
--
-- O valor esperado na gaveta é calculado no site a partir das vendas
-- em dinheiro, devoluções em dinheiro e despesas pagas em dinheiro do
-- período — nada disso é duplicado aqui.
--
-- Não mexe em Mercado Pago, Edge Functions, empresas nem
-- usuarios_empresas. Não muda policies que já existem.
-- ============================================================

create table if not exists public.caixas (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  situacao text not null default 'aberto' check (situacao in ('aberto', 'fechado')),
  valor_abertura numeric not null default 0 check (valor_abertura >= 0),
  aberto_por uuid default auth.uid(),
  aberto_em timestamptz not null default now(),
  valor_esperado numeric,
  valor_contado numeric check (valor_contado is null or valor_contado >= 0),
  resumo jsonb,
  observacao text,
  fechado_por uuid,
  fechado_em timestamptz
);

create unique index if not exists caixas_um_aberto_por_empresa
  on public.caixas (empresa_id) where situacao = 'aberto';
create index if not exists caixas_empresa_idx on public.caixas (empresa_id, aberto_em desc);

alter table public.caixas enable row level security;

drop policy if exists caixas_select on public.caixas;
create policy caixas_select on public.caixas for select
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Caixa')
  );

drop policy if exists caixas_insert on public.caixas;
create policy caixas_insert on public.caixas for insert
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Caixa')
    and situacao = 'aberto'
  );

-- Caixa fechado vira histórico: só o Dono/Gerente mexem depois.
drop policy if exists caixas_update on public.caixas;
create policy caixas_update on public.caixas for update
  using (
    empresa_id in (select minhas_empresas_ids())
    and (
      meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
      or (meu_papel_na_empresa(empresa_id) = 'Caixa' and situacao = 'aberto')
    )
  )
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Caixa')
  );

drop policy if exists caixas_delete on public.caixas;
create policy caixas_delete on public.caixas for delete
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) = 'Dono'
  );

create table if not exists public.caixa_movimentos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  caixa_id bigint not null references public.caixas(id) on delete cascade,
  tipo text not null check (tipo in ('sangria', 'suprimento')),
  valor numeric not null check (valor > 0),
  motivo text,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);

create index if not exists caixa_movimentos_caixa_idx on public.caixa_movimentos (caixa_id);

alter table public.caixa_movimentos enable row level security;

drop policy if exists caixa_movimentos_select on public.caixa_movimentos;
create policy caixa_movimentos_select on public.caixa_movimentos for select
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Caixa')
  );

-- Só dá pra lançar sangria/suprimento num caixa aberto da mesma empresa.
drop policy if exists caixa_movimentos_insert on public.caixa_movimentos;
create policy caixa_movimentos_insert on public.caixa_movimentos for insert
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Caixa')
    and caixa_id in (
      select c.id from public.caixas c
      where c.empresa_id = caixa_movimentos.empresa_id and c.situacao = 'aberto'
    )
  );

drop policy if exists caixa_movimentos_delete on public.caixa_movimentos;
create policy caixa_movimentos_delete on public.caixa_movimentos for delete
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );
