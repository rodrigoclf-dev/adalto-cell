-- ============================================================
-- MIGRAÇÃO: Pagamentos via Mercado Pago (Pix real)
-- Rode isso 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================

-- 1) Colunas de status de pagamento na tabela de vendas
alter table public.vendas
  add column if not exists status_pagamento text default 'nao_pago',
  add column if not exists forma_pagamento text;

-- 2) Tabela de pagamentos.
--    venda_id é bigint de propósito: é o mesmo tipo do id da tabela vendas
--    (bigint gerado automaticamente pelo Supabase), não uuid.
create table if not exists public.pagamentos (
  id bigint generated always as identity primary key,
  venda_id bigint not null references public.vendas(id) on delete cascade,
  gateway text not null default 'mercado_pago',
  payment_id text not null unique,
  status text not null,
  status_detail text,
  metodo_pagamento text,
  tipo_pagamento text,
  valor_bruto numeric(12,2) not null,
  payload jsonb,
  criado_em timestamptz not null default now(),
  atualizado_em timestamptz not null default now()
);

create index if not exists idx_pagamentos_venda_id on public.pagamentos (venda_id);

-- Só pode existir uma cobrança pendente por venda (evita cobrança duplicada)
create unique index if not exists idx_pagamentos_pending_unique
  on public.pagamentos (venda_id)
  where status in ('pending', 'in_process', 'authorized');

-- 3) Atualiza atualizado_em automaticamente
create or replace function public.tg_set_atualizado_em()
returns trigger as $$
begin
  new.atualizado_em = now();
  return new;
end;
$$ language plpgsql;

drop trigger if exists trg_pagamentos_atualizado on public.pagamentos;
create trigger trg_pagamentos_atualizado
  before update on public.pagamentos
  for each row execute function public.tg_set_atualizado_em();

-- 4) RLS: usuários logados podem LER pagamentos (pra tela atualizar o status
--    sozinha), mas só a Edge Function (service_role) grava — o front nunca
--    pode inserir/editar pagamentos por conta própria.
alter table public.pagamentos enable row level security;

create policy "Usuários logados podem ler pagamentos"
  on public.pagamentos for select
  to authenticated
  using (true);
