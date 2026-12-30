-- ============================================================
-- PACOTE 4 — PREÇOS
--
-- 1. listas_preco: "Atacado", "Revenda"... um ajuste em % sobre o preço
--    normal (ex: -10 = 10% mais barato) + preço fixo por produto opcional
--    (lista_preco_itens).
-- 2. clientes.lista_preco_id: cliente que sempre compra numa lista.
-- 3. precos_historico: guarda sozinho toda mudança de preço/custo de
--    produto (trigger). Não grava nada quando só o estoque muda.
--
-- Não mexe em Mercado Pago, Edge Functions nem nas policies que já existem.
-- ============================================================

create table if not exists public.listas_preco (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  nome text not null check (length(trim(nome)) > 0),
  ajuste_percentual numeric not null default 0 check (ajuste_percentual >= -90 and ajuste_percentual <= 500),
  ativo boolean not null default true,
  criado_em timestamptz not null default now()
);

create unique index if not exists listas_preco_nome_unico
  on public.listas_preco (empresa_id, lower(trim(nome)));

alter table public.listas_preco enable row level security;

drop policy if exists listas_preco_select on public.listas_preco;
create policy listas_preco_select on public.listas_preco for select
  using (empresa_id in (select minhas_empresas_ids()));

drop policy if exists listas_preco_insert on public.listas_preco;
create policy listas_preco_insert on public.listas_preco for insert
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

drop policy if exists listas_preco_update on public.listas_preco;
create policy listas_preco_update on public.listas_preco for update
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  )
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

drop policy if exists listas_preco_delete on public.listas_preco;
create policy listas_preco_delete on public.listas_preco for delete
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

create table if not exists public.lista_preco_itens (
  lista_id bigint not null references public.listas_preco(id) on delete cascade,
  produto_id bigint not null references public.produtos(id) on delete cascade,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  preco numeric not null check (preco >= 0),
  primary key (lista_id, produto_id)
);

alter table public.lista_preco_itens enable row level security;

drop policy if exists lista_preco_itens_select on public.lista_preco_itens;
create policy lista_preco_itens_select on public.lista_preco_itens for select
  using (empresa_id in (select minhas_empresas_ids()));

-- Só lança item numa lista da mesma empresa.
drop policy if exists lista_preco_itens_insert on public.lista_preco_itens;
create policy lista_preco_itens_insert on public.lista_preco_itens for insert
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
    and lista_id in (select l.id from public.listas_preco l where l.empresa_id = lista_preco_itens.empresa_id)
  );

drop policy if exists lista_preco_itens_update on public.lista_preco_itens;
create policy lista_preco_itens_update on public.lista_preco_itens for update
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  )
  with check (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

drop policy if exists lista_preco_itens_delete on public.lista_preco_itens;
create policy lista_preco_itens_delete on public.lista_preco_itens for delete
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

alter table public.clientes
  add column if not exists lista_preco_id bigint references public.listas_preco(id) on delete set null;

-- ---------------- Histórico de preço ----------------

create table if not exists public.precos_historico (
  id bigint generated always as identity primary key,
  empresa_id uuid not null references public.empresas(id) on delete cascade,
  produto_id bigint not null references public.produtos(id) on delete cascade,
  preco_antes numeric,
  preco_depois numeric,
  custo_antes numeric,
  custo_depois numeric,
  alterado_por uuid default auth.uid(),
  alterado_em timestamptz not null default now()
);

create index if not exists precos_historico_produto_idx on public.precos_historico (produto_id, alterado_em desc);
create index if not exists precos_historico_empresa_idx on public.precos_historico (empresa_id, alterado_em desc);

alter table public.precos_historico enable row level security;

-- Só lê (Dono/Gerente). Ninguém grava direto: quem grava é o trigger.
drop policy if exists precos_historico_select on public.precos_historico;
create policy precos_historico_select on public.precos_historico for select
  using (
    empresa_id in (select minhas_empresas_ids())
    and meu_papel_na_empresa(empresa_id) in ('Dono', 'Gerente')
  );

create or replace function public.produtos_registrar_preco()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.preco is distinct from old.preco or new.preco_custo is distinct from old.preco_custo then
    insert into public.precos_historico (empresa_id, produto_id, preco_antes, preco_depois, custo_antes, custo_depois, alterado_por)
    values (new.empresa_id, new.id, old.preco, new.preco, old.preco_custo, new.preco_custo, auth.uid());
  end if;
  return new;
end;
$$;

revoke all on function public.produtos_registrar_preco() from public, anon, authenticated;

drop trigger if exists produtos_registrar_preco on public.produtos;
create trigger produtos_registrar_preco
  after update of preco, preco_custo on public.produtos
  for each row execute function public.produtos_registrar_preco();
