-- ============================================================
-- MIGRAÇÃO v2: Configurações — Identidade, Vendas/Recibo,
-- Maquininha/Pix e redes sociais
-- Rode isso 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================

alter table configuracoes
  -- Identidade da loja
  add column if not exists slogan text,
  add column if not exists cnpj text,
  add column if not exists email_comercial text,
  -- Redes sociais / contato
  add column if not exists facebook text,
  add column if not exists tiktok text,
  -- Vendas & Recibo
  add column if not exists forma_pagamento_padrao text default 'dinheiro',
  add column if not exists mensagem_recibo text default 'Obrigado pela preferência!',
  -- Maquininha / Pix (webhook + estado)
  add column if not exists mp_webhook_url text,
  add column if not exists mp_valor_cartao_custo numeric default 0;

-- Garante que a linha de configurações (id = 1) já existe.
insert into configuracoes (id, nome_loja, cidade, chave_pix)
values (1, 'Minha Loja', 'Cidade', '')
on conflict (id) do nothing;