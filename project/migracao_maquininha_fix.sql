-- ============================================================
-- CORREÇÃO: aba Maquininha não mostrava os pagamentos
-- Causa: a tabela tinha RLS só p/ authenticated, mas o site roda
-- com a chave anon (sem login) — a tela nunca lia nada, nem o
-- realtime entregava eventos. E a tabela não estava na publicação
-- supabase_realtime (a atualização ao vivo nunca disparava).
-- ============================================================

-- 1) Realtime: incluir a tabela na publicação padrão do Supabase
alter publication supabase_realtime add table public.pagamentos_maquininha;

-- 2) RLS: permitir que o app (anon) leia os pagamentos que chegam
create policy "Anon pode ler pagamentos_maquininha"
  on public.pagamentos_maquininha for select
  to anon
  using (true);

-- 3) RLS: permitir que o app (anon) vincule o pagamento à venda
--    (update só em venda_id — quem grava valor/status é o webhook)
create policy "Anon pode vincular maquininha a venda"
  on public.pagamentos_maquininha for update
  to anon
  using (true)
  with check (true);