-- ============================================================
-- MIGRAÇÃO: Meta de vendas do mês
-- Rode isso 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================

alter table configuracoes
  add column if not exists meta_mensal numeric default 0;

-- Garante que a linha de configurações (id = 1) já existe.
insert into configuracoes (id, nome_loja, cidade, chave_pix)
values (1, 'Minha Loja', 'Cidade', '')
on conflict (id) do nothing;
