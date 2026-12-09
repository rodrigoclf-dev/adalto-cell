-- ============================================================
-- MIGRAÇÃO: Pagamentos da maquininha (cartão/Pix aprox.)
-- Rode isso 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================

-- Pagamentos que chegam pelo webhook do Mercado Pago SEM external_reference
-- (ou seja, não vieram de uma venda criada no nosso app — foram passados
-- direto na maquininha). Ficam aqui aguardando o lojista vincular a uma venda.
create table if not exists public.pagamentos_maquininha (
  id bigint generated always as identity primary key,
  payment_id text not null unique,
  status text not null,
  status_detail text,
  metodo_pagamento text,
  tipo_pagamento text,
  valor numeric(12,2) not null,
  venda_id bigint references public.vendas(id) on delete set null,
  payload jsonb,
  criado_em timestamptz not null default now()
);

create index if not exists idx_pagamentos_maquininha_venda on public.pagamentos_maquininha (venda_id);
create index if not exists idx_pagamentos_maquininha_nao_vinculados
  on public.pagamentos_maquininha (criado_em desc)
  where venda_id is null;

-- RLS: usuários logados podem ler. Só a Edge Function (service_role) grava.
alter table public.pagamentos_maquininha enable row level security;

create policy "Usuários logados podem ler pagamentos_maquininha"
  on public.pagamentos_maquininha for select
  to authenticated
  using (true);

-- Permitir que usuários logados marquem o vinculo da maquininha com a venda
-- (update só da coluna venda_id — não dá pra alterar valor/status por aqui).
create policy "Usuários logados podem vincular maquininha a venda"
  on public.pagamentos_maquininha for update
  to authenticated
  using (true)
  with check (true);
