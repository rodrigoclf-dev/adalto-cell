-- ############################################################
-- MIGRAÇÃO: Integração Financeiro ↔ Vendas/Compras
-- ############################################################
-- NÃO cria tabela nova.
-- Acrescenta em public.despesas (já usada pelo módulo Financeiro)
-- as colunas de origem, no mesmo padrão já usado em
-- public.estoque_movimentacoes (origem_tipo + origem_id), para permitir
-- gerar automaticamente:
--   - receita quando uma venda é concluída
--   - despesa (conta a pagar) quando uma compra é registrada
-- sem duplicar lançamento se a operação for repetida.
--
-- NÃO altera:
--   - Estoque / estoque_movimentacoes / RPCs de estoque
--   - Mercado Pago / pagamentos_maquininha
--   - Dados já existentes em despesas (colunas novas são opcionais)
-- ############################################################

ALTER TABLE public.despesas
  ADD COLUMN IF NOT EXISTS origem_tipo text,
  ADD COLUMN IF NOT EXISTS origem_id text;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'despesas_origem_tipo_check'
  ) THEN
    ALTER TABLE public.despesas
      ADD CONSTRAINT despesas_origem_tipo_check
      CHECK (origem_tipo IS NULL OR origem_tipo IN ('venda', 'compra', 'manual'));
  END IF;
END $$;

-- Impede lançamento duplicado para a mesma origem (ex: mesma venda ou
-- mesma compra rodando o insert duas vezes), igual ao índice já usado
-- em estoque_movimentacoes.
CREATE UNIQUE INDEX IF NOT EXISTS idx_despesas_origem
  ON public.despesas (empresa_id, origem_tipo, origem_id)
  WHERE origem_id IS NOT NULL;

COMMENT ON COLUMN public.despesas.origem_tipo IS 'venda | compra | manual — de onde o lançamento veio. NULL para lançamentos manuais antigos.';
COMMENT ON COLUMN public.despesas.origem_id IS 'id da venda/compra que gerou o lançamento automaticamente. Junto com origem_tipo, garante 1 lançamento por operação.';
