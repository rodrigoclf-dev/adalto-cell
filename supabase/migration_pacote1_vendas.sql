-- ============================================================
-- PACOTE 1 — VENDAS (inspirado nas funções comerciais de ERPs)
--
-- 1. Situação da venda (concluída, aguardando entrega, entregue,
--    cancelada, devolvida) + vendedor + desconto na venda.
-- 2. Orçamentos que viram venda (tabela nova `orcamentos`).
-- 3. Devoluções / estorno (tabela nova `devolucoes`).
-- 4. Comissão, meta e limite de desconto por vendedor
--    (tabela nova `vendedores_config`).
-- 5. Proteção no banco: quem não é Dono/Gerente não grava venda
--    com desconto acima do próprio limite, a não ser que o
--    orçamento tenha sido liberado por um Dono/Gerente.
--
-- Não mexe em Mercado Pago, Edge Functions, empresas nem
-- usuarios_empresas. Não muda as policies que já existem.
-- Pode rodar mais de uma vez (if not exists / drop if exists).
-- ============================================================

-- ------------------------------------------------------------
-- 1. Colunas novas em vendas
-- ------------------------------------------------------------
alter table public.vendas
  add column if not exists situacao text not null default 'concluida',
  add column if not exists vendedor_id uuid default auth.uid(),
  add column if not exists desconto numeric not null default 0,
  add column if not exists total_original numeric,
  add column if not exists orcamento_id bigint;

alter table public.vendas drop constraint if exists vendas_situacao_check;
alter table public.vendas add constraint vendas_situacao_check
  check (situacao in ('concluida', 'aguardando_entrega', 'entregue', 'cancelada', 'devolvida'));

alter table public.vendas drop constraint if exists vendas_desconto_check;
alter table public.vendas add constraint vendas_desconto_check check (desconto >= 0);

create index if not exists vendas_vendedor_idx on public.vendas (empresa_id, vendedor_id, criado_em);

-- Financeiro: permitir lançamento automático com origem "devolucao".
alter table public.despesas drop constraint if exists despesas_origem_tipo_check;
alter table public.despesas add constraint despesas_origem_tipo_check
  check (origem_tipo is null or origem_tipo in ('venda', 'compra', 'manual', 'devolucao'));

-- ------------------------------------------------------------
-- 2. Vendedores: comissão, meta e limite de desconto
-- ------------------------------------------------------------
create table if not exists public.vendedores_config (
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  usuario_id uuid not null,
  comissao_percentual numeric not null default 0 check (comissao_percentual between 0 and 100),
  meta_mensal numeric not null default 0 check (meta_mensal >= 0),
  desconto_maximo_percentual numeric not null default 0 check (desconto_maximo_percentual between 0 and 100),
  atualizado_em timestamptz not null default now(),
  primary key (empresa_id, usuario_id)
);

alter table public.vendedores_config enable row level security;

drop policy if exists vendedores_config_select on public.vendedores_config;
create policy vendedores_config_select on public.vendedores_config for select
  using (
    empresa_id in (select minhas_empresas_ids())
    and (
      meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
      or usuario_id = auth.uid()
    )
  );

drop policy if exists vendedores_config_insert on public.vendedores_config;
create policy vendedores_config_insert on public.vendedores_config for insert
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

drop policy if exists vendedores_config_update on public.vendedores_config;
create policy vendedores_config_update on public.vendedores_config for update
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  )
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

drop policy if exists vendedores_config_delete on public.vendedores_config;
create policy vendedores_config_delete on public.vendedores_config for delete
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) = 'Dono'
  );

-- ------------------------------------------------------------
-- 3. Orçamentos
-- ------------------------------------------------------------
create table if not exists public.orcamentos (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  cliente_id bigint references public.clientes(id) on delete set null,
  itens jsonb not null default '[]'::jsonb,
  subtotal numeric not null default 0,
  desconto numeric not null default 0 check (desconto >= 0),
  total numeric not null default 0 check (total >= 0),
  validade date,
  observacao text,
  situacao text not null default 'aberto'
    check (situacao in ('aberto', 'aguardando_liberacao', 'aprovado', 'recusado', 'convertido')),
  venda_id bigint references public.vendas(id) on delete set null,
  vendedor_id uuid default auth.uid(),
  liberado_por uuid,
  liberado_em timestamptz,
  criado_em timestamptz not null default now()
);

create index if not exists orcamentos_empresa_idx on public.orcamentos (empresa_id, criado_em desc);

alter table public.orcamentos enable row level security;

drop policy if exists orcamentos_select on public.orcamentos;
create policy orcamentos_select on public.orcamentos for select
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Caixa', 'Funcionário')
  );

drop policy if exists orcamentos_insert on public.orcamentos;
create policy orcamentos_insert on public.orcamentos for insert
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Caixa', 'Funcionário')
  );

-- Dono/Gerente editam qualquer orçamento; Caixa/Funcionário só os próprios.
drop policy if exists orcamentos_update on public.orcamentos;
create policy orcamentos_update on public.orcamentos for update
  using (
    empresa_id in (select minhas_empresas_ids())
    and (
      meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
      or (meu_papel_na_empresa(empresa_id) in ('Caixa', 'Funcionário') and vendedor_id = auth.uid())
    )
  )
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Caixa', 'Funcionário')
  );

drop policy if exists orcamentos_delete on public.orcamentos;
create policy orcamentos_delete on public.orcamentos for delete
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

-- Só Dono/Gerente liberam desconto. Quem não é gestor não consegue se
-- "auto-liberar" nem mudar um orçamento já liberado.
create or replace function public.orcamentos_proteger_liberacao()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_papel text := meu_papel_na_empresa(new.empresa_id);
begin
  if v_papel in ('Dono', 'Gerente') then
    if new.liberado_por is not null and (tg_op = 'INSERT' or old.liberado_por is null) then
      new.liberado_por := auth.uid();
      new.liberado_em := now();
    end if;
    return new;
  end if;

  if tg_op = 'INSERT' then
    new.liberado_por := null;
    new.liberado_em := null;
    if new.situacao not in ('aberto', 'aguardando_liberacao') then
      new.situacao := 'aberto';
    end if;
    return new;
  end if;

  -- UPDATE feito por Caixa/Funcionário
  if new.liberado_por is distinct from old.liberado_por
     or new.liberado_em is distinct from old.liberado_em then
    raise exception 'Só o Dono ou o Gerente pode liberar desconto.';
  end if;
  if old.situacao = 'aguardando_liberacao' and new.situacao not in ('aguardando_liberacao', 'recusado') then
    raise exception 'Esse orçamento ainda precisa ser liberado pelo gerente.';
  end if;
  if old.liberado_por is not null
     and (new.desconto is distinct from old.desconto or new.itens is distinct from old.itens or new.total is distinct from old.total) then
    raise exception 'Orçamento já liberado não pode ter itens ou desconto alterados.';
  end if;
  return new;
end;
$$;

drop trigger if exists orcamentos_proteger_liberacao on public.orcamentos;
create trigger orcamentos_proteger_liberacao
  before insert or update on public.orcamentos
  for each row execute function public.orcamentos_proteger_liberacao();

-- ------------------------------------------------------------
-- 4. Devoluções
-- ------------------------------------------------------------
create table if not exists public.devolucoes (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  venda_id bigint not null references public.vendas(id) on delete cascade,
  itens jsonb not null default '[]'::jsonb,
  valor numeric not null default 0 check (valor >= 0),
  motivo text,
  forma_estorno text,
  cancelamento boolean not null default false,
  criado_por uuid default auth.uid(),
  criado_em timestamptz not null default now()
);

create index if not exists devolucoes_venda_idx on public.devolucoes (venda_id);
create index if not exists devolucoes_empresa_idx on public.devolucoes (empresa_id, criado_em desc);

alter table public.devolucoes enable row level security;

drop policy if exists devolucoes_select on public.devolucoes;
create policy devolucoes_select on public.devolucoes for select
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente', 'Caixa', 'Funcionário')
  );

drop policy if exists devolucoes_insert on public.devolucoes;
create policy devolucoes_insert on public.devolucoes for insert
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
    and venda_id in (select v.id from public.vendas v where v.empresa_id = devolucoes.empresa_id)
  );
-- Sem update/delete: devolução é histórico. Some junto se a venda for excluída.

-- ------------------------------------------------------------
-- 5. Limite de desconto na venda (proteção de verdade)
-- ------------------------------------------------------------
create or replace function public.vendas_checar_desconto()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_papel text;
  v_limite numeric;
  v_bruto numeric;
  v_pct numeric;
begin
  if coalesce(new.desconto, 0) <= 0 then
    return new;
  end if;

  v_papel := meu_papel_na_empresa(new.empresa_id);
  if v_papel in ('Dono', 'Gerente') then
    return new;
  end if;

  v_bruto := coalesce(new.total, 0) + new.desconto;
  if v_bruto <= 0 then
    return new;
  end if;
  v_pct := new.desconto / v_bruto * 100;

  select desconto_maximo_percentual into v_limite
  from public.vendedores_config
  where empresa_id = new.empresa_id and usuario_id = auth.uid();

  if v_pct <= coalesce(v_limite, 0) + 0.01 then
    return new;
  end if;

  if new.orcamento_id is not null and exists (
    select 1 from public.orcamentos o
    where o.id = new.orcamento_id
      and o.empresa_id = new.empresa_id
      and o.liberado_por is not null
      and o.desconto + 0.01 >= new.desconto
  ) then
    return new;
  end if;

  raise exception 'Desconto acima do seu limite de % por cento. Peça a liberação do gerente.', coalesce(v_limite, 0);
end;
$$;

drop trigger if exists vendas_checar_desconto on public.vendas;
create trigger vendas_checar_desconto
  before insert on public.vendas
  for each row execute function public.vendas_checar_desconto();
