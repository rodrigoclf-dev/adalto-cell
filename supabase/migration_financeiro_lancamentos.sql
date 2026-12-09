-- ############################################################
-- MIGRAÇÃO: Módulo Financeiro (contas a pagar / contas a receber)
-- ############################################################
-- NÃO cria tabela nova.
-- Reaproveita a tabela public.despesas já existente (usada hoje por
-- Agenda, Compras e Gasto Rápido), apenas ACRESCENTANDO colunas novas,
-- todas com DEFAULT/NULLABLE para não quebrar nenhum insert já existente.
--
-- Depois desta migração, public.despesas passa a representar
-- "lançamentos financeiros" em geral:
--   tipo = 'despesa'  -> conta a pagar
--   tipo = 'receita'  -> conta a receber / recebida (lançamento manual)
--
-- Contas a receber vindas de vendas parceladas continuam na tabela
-- já existente public.notas_promissorias (não duplicado aqui).
--
-- NÃO altera:
--   - Estoque / estoque_movimentacoes / RPCs de estoque
--   - Vendas, Compras, produtos
--   - Mercado Pago / pagamentos_maquininha
--   - RLS já existente em despesas (é proteção por linha, não por coluna)
-- ############################################################

ALTER TABLE public.despesas
  ADD COLUMN IF NOT EXISTS tipo text NOT NULL DEFAULT 'despesa',
  ADD COLUMN IF NOT EXISTS status text NOT NULL DEFAULT 'Pago',
  ADD COLUMN IF NOT EXISTS data_vencimento date,
  ADD COLUMN IF NOT EXISTS data_pagamento timestamptz DEFAULT now(),
  ADD COLUMN IF NOT EXISTS forma_pagamento text;

-- Garante os valores válidos (não falha se já existir)
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'despesas_tipo_check'
  ) THEN
    ALTER TABLE public.despesas
      ADD CONSTRAINT despesas_tipo_check CHECK (tipo IN ('despesa', 'receita'));
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM pg_constraint WHERE conname = 'despesas_status_check'
  ) THEN
    ALTER TABLE public.despesas
      ADD CONSTRAINT despesas_status_check CHECK (status IN ('Pendente', 'Pago'));
  END IF;
END $$;

-- Índices para os filtros de período/status do módulo Financeiro
CREATE INDEX IF NOT EXISTS idx_despesas_empresa_tipo
  ON public.despesas (empresa_id, tipo);

CREATE INDEX IF NOT EXISTS idx_despesas_vencimento
  ON public.despesas (empresa_id, data_vencimento);

CREATE INDEX IF NOT EXISTS idx_despesas_status
  ON public.despesas (empresa_id, status);

COMMENT ON COLUMN public.despesas.tipo IS 'despesa (conta a pagar) ou receita (conta a receber/recebida), lançamento manual do módulo Financeiro';
COMMENT ON COLUMN public.despesas.status IS 'Pendente ou Pago. "Vencido" é calculado no front (Pendente + data_vencimento no passado), mesmo padrão usado em notas_promissorias';
COMMENT ON COLUMN public.despesas.data_vencimento IS 'Data de vencimento do lançamento (opcional)';
COMMENT ON COLUMN public.despesas.data_pagamento IS 'Data em que o lançamento foi efetivamente pago/recebido';
COMMENT ON COLUMN public.despesas.forma_pagamento IS 'Dinheiro, Pix, Cartão, Transferência, Boleto, Outro';
