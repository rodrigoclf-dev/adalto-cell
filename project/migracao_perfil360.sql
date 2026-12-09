-- ============================================================
-- MIGRAÇÃO: Perfil 360° do cliente (garantias ativas)
-- Rode isso 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================

alter table ordens_servico
  add column if not exists entregue_em timestamptz;

-- Para OS antigas que já estão "Entregue" mas não têm essa data
-- registrada, usamos a data de abertura como aproximação (é a
-- melhor informação que temos pra elas). Novas entregas a partir
-- de agora vão gravar a data real automaticamente.
update ordens_servico
set entregue_em = criado_em
where status = 'Entregue' and entregue_em is null;
