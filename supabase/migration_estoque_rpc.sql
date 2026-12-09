-- ############################################################
-- MIGRAÇÃO: Controle de Estoque via RPC
-- ############################################################
-- Cria:
--   1. Tabela estoque_movimentacoes (log de todas as entradas/saídas)
--   2. Funções RPC: estoque_saida, estoque_entrada, estoque_ajuste
--   3. RLS na tabela de movimentações
--   4. Permissões de EXECUTE para role authenticated
--
-- NÃO altera:
--   - Tabelas existentes (produtos, vendas, etc.)
--   - Triggers (nenhum é criado)
--   - Edge Functions
--   - Integrações Mercado Pago
-- ############################################################


-- ============================================================
-- 1. TABELA: estoque_movimentacoes
-- ============================================================
CREATE TABLE IF NOT EXISTS public.estoque_movimentacoes (
  id            bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  produto_id    bigint NOT NULL REFERENCES public.produtos(id) ON DELETE RESTRICT,
  tipo          text NOT NULL CHECK (tipo IN ('entrada', 'saida', 'ajuste')),
  quantidade    integer NOT NULL CHECK (quantidade > 0),
  origem_tipo   text NOT NULL CHECK (origem_tipo IN ('venda', 'compra', 'troca', 'ajuste', 'devolucao', 'manual')),
  origem_id     text,
  observacao    text,
  usuario_id    uuid NOT NULL REFERENCES auth.users(id),
  empresa_id    uuid NOT NULL REFERENCES public.empresas(id) ON DELETE CASCADE,
  criado_em     timestamptz NOT NULL DEFAULT now()
);

COMMENT ON TABLE public.estoque_movimentacoes IS 'Log de todas as movimentações de estoque (entradas, saídas e ajustes). Criado pela migration de estoque RPC.';


-- ============================================================
-- 2. ÍNDICES
-- ============================================================
CREATE INDEX IF NOT EXISTS idx_estoque_mov_produto
  ON public.estoque_movimentacoes (produto_id);

CREATE INDEX IF NOT EXISTS idx_estoque_mov_empresa
  ON public.estoque_movimentacoes (empresa_id);

CREATE INDEX IF NOT EXISTS idx_estoque_mov_criado
  ON public.estoque_movimentacoes (criado_em DESC);

-- Impede que a mesma origem (ex: mesma venda) registre estoque duas vezes
CREATE UNIQUE INDEX IF NOT EXISTS idx_estoque_mov_origem
  ON public.estoque_movimentacoes (empresa_id, origem_tipo, origem_id)
  WHERE origem_id IS NOT NULL;


-- ============================================================
-- 3. RLS: estoque_movimentacoes
-- ============================================================
ALTER TABLE public.estoque_movimentacoes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.estoque_movimentacoes FORCE ROW LEVEL SECURITY;

-- SELECT: Dono, Gerente e Estoquista podem ver movimentações da sua empresa
DROP POLICY IF EXISTS "estoque_mov_select_papel" ON public.estoque_movimentacoes;
CREATE POLICY "estoque_mov_select_papel"
  ON public.estoque_movimentacoes FOR SELECT TO authenticated
  USING (
    empresa_id IN (SELECT public.minhas_empresas_ids())
    AND public.meu_papel_na_empresa(empresa_id) IN ('Dono', 'Gerente', 'Estoquista')
  );

-- INSERT: Dono, Gerente e Estoquista only (defense-in-depth; the real insert is via SECURITY DEFINER)
DROP POLICY IF EXISTS "estoque_mov_insert_papel" ON public.estoque_movimentacoes;
CREATE POLICY "estoque_mov_insert_papel"
  ON public.estoque_movimentacoes FOR INSERT TO authenticated
  WITH CHECK (
    usuario_id = auth.uid()
    AND empresa_id IN (SELECT public.minhas_empresas_ids())
    AND public.meu_papel_na_empresa(empresa_id) IN ('Dono', 'Gerente', 'Estoquista')
  );

-- Sem UPDATE nem DELETE: movimentações são imutáveis
-- (qualquer "estorno" deve ser uma nova movimentação de tipo oposto)


-- ============================================================
-- 4. FUNÇÃO: estoque_saida
-- ============================================================
-- Decrementa estoque de um produto e registra movimentação.
-- Valida: estoque suficiente, pertencimento à empresa, duplicidade.
-- Usa FOR UPDATE para prevenir race conditions.
-- Bloqueia estoque negativo via RAISE EXCEPTION.
CREATE OR REPLACE FUNCTION public.estoque_saida(
  p_produto_id   bigint,
  p_quantidade   integer,
  p_origem_tipo  text,
  p_origem_id    text DEFAULT NULL,
  p_observacao   text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empresa_id    uuid;
  v_estoque_atual integer;
  v_papel         text;
BEGIN
  -- Validações de entrada
  IF p_quantidade <= 0 THEN
    RAISE EXCEPTION 'Quantidade deve ser maior que zero';
  END IF;

  IF p_origem_tipo NOT IN ('venda', 'compra', 'troca', 'ajuste', 'devolucao', 'manual') THEN
    RAISE EXCEPTION 'origem_tipo inválido: %', p_origem_tipo;
  END IF;

  -- Verifica que o produto existe, pertence a empresa do usuário E valida cargo
  SELECT p.empresa_id, public.meu_papel_na_empresa(p.empresa_id)
    INTO v_empresa_id, v_papel
    FROM public.produtos p
   WHERE p.id = p_produto_id
     AND p.empresa_id IN (SELECT public.minhas_empresas_ids());

  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'Produto não encontrado ou sem acesso';
  END IF;

  -- Controle de acesso: apenas Dono, Gerente e Estoquista podem dar baixa em estoque
  IF v_papel NOT IN ('Dono', 'Gerente', 'Estoquista') THEN
    RAISE EXCEPTION 'Acesso negado: apenas Dono, Gerente ou Estoquista podem alterar estoque';
  END IF;

  -- Impede duplicidade de origem
  IF p_origem_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.estoque_movimentacoes
       WHERE empresa_id = v_empresa_id
         AND origem_tipo = p_origem_tipo AND origem_id = p_origem_id
    ) THEN
      RAISE EXCEPTION 'Movimentação já registrada para esta origem (%: %)', p_origem_tipo, p_origem_id;
    END IF;
  END IF;

  -- Row-level lock + leitura do estoque atual
  SELECT p.estoque INTO v_estoque_atual
    FROM public.produtos p
   WHERE p.id = p_produto_id
     FOR UPDATE;

  -- Bloqueia estoque negativo
  IF v_estoque_atual < p_quantidade THEN
    RAISE EXCEPTION 'Estoque insuficiente para %. Disponível: %, Solicitado: %',
      (SELECT nome FROM public.produtos WHERE id = p_produto_id),
      v_estoque_atual,
      p_quantidade;
  END IF;

  -- Atualiza estoque
  UPDATE public.produtos
     SET estoque = estoque - p_quantidade
   WHERE id = p_produto_id;

  -- Registra movimentação
  INSERT INTO public.estoque_movimentacoes
    (produto_id, tipo, quantidade, origem_tipo, origem_id, observacao, usuario_id, empresa_id)
  VALUES
    (p_produto_id, 'saida', p_quantidade, p_origem_tipo, p_origem_id, p_observacao, auth.uid(), v_empresa_id);
END;
$$;

REVOKE ALL ON FUNCTION public.estoque_saida(bigint, integer, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.estoque_saida(bigint, integer, text, text, text) TO authenticated;


-- ============================================================
-- 5. FUNÇÃO: estoque_entrada
-- ============================================================
-- Incrementa estoque de um produto e registra movimentação.
-- Valida: pertencimento à empresa, duplicidade.
-- Usa FOR UPDATE para prevenir race conditions.
CREATE OR REPLACE FUNCTION public.estoque_entrada(
  p_produto_id   bigint,
  p_quantidade   integer,
  p_origem_tipo  text,
  p_origem_id    text DEFAULT NULL,
  p_observacao   text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empresa_id uuid;
  v_papel      text;
BEGIN
  IF p_quantidade <= 0 THEN
    RAISE EXCEPTION 'Quantidade deve ser maior que zero';
  END IF;

  IF p_origem_tipo NOT IN ('venda', 'compra', 'troca', 'ajuste', 'devolucao', 'manual') THEN
    RAISE EXCEPTION 'origem_tipo inválido: %', p_origem_tipo;
  END IF;

  -- Verifica pertencimento à empresa E cargo do usuário
  SELECT p.empresa_id, public.meu_papel_na_empresa(p.empresa_id)
    INTO v_empresa_id, v_papel
    FROM public.produtos p
   WHERE p.id = p_produto_id
     AND p.empresa_id IN (SELECT public.minhas_empresas_ids());

  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'Produto não encontrado ou sem acesso';
  END IF;

  -- Controle de acesso: apenas Dono, Gerente e Estoquista podem entrada de estoque
  IF v_papel NOT IN ('Dono', 'Gerente', 'Estoquista') THEN
    RAISE EXCEPTION 'Acesso negado: apenas Dono, Gerente ou Estoquista podem alterar estoque';
  END IF;

  -- Impede duplicidade
  IF p_origem_id IS NOT NULL THEN
    IF EXISTS (
      SELECT 1 FROM public.estoque_movimentacoes
       WHERE empresa_id = v_empresa_id
         AND origem_tipo = p_origem_tipo AND origem_id = p_origem_id
    ) THEN
      RAISE EXCEPTION 'Movimentação já registrada para esta origem (%: %)', p_origem_tipo, p_origem_id;
    END IF;
  END IF;

  -- Row-level lock
  PERFORM 1 FROM public.produtos
   WHERE id = p_produto_id FOR UPDATE;

  -- Atualiza estoque
  UPDATE public.produtos
     SET estoque = estoque + p_quantidade
   WHERE id = p_produto_id;

  -- Registra movimentação
  INSERT INTO public.estoque_movimentacoes
    (produto_id, tipo, quantidade, origem_tipo, origem_id, observacao, usuario_id, empresa_id)
  VALUES
    (p_produto_id, 'entrada', p_quantidade, p_origem_tipo, p_origem_id, p_observacao, auth.uid(), v_empresa_id);
END;
$$;

REVOKE ALL ON FUNCTION public.estoque_entrada(bigint, integer, text, text, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.estoque_entrada(bigint, integer, text, text, text) TO authenticated;


-- ============================================================
-- 6. FUNÇÃO: estoque_ajuste
-- ============================================================
-- Define estoque de um produto em valor absoluto.
-- Restrito a Dono, Gerente e Estoquista (mesma matriz de produtos).
-- Registra movimentação apenas se houve mudança real.
CREATE OR REPLACE FUNCTION public.estoque_ajuste(
  p_produto_id   bigint,
  p_nova_qtd     integer,
  p_motivo       text DEFAULT NULL
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_empresa_id    uuid;
  v_estoque_atual integer;
  v_diferenca     integer;
  v_papel         text;
BEGIN
  IF p_nova_qtd < 0 THEN
    RAISE EXCEPTION 'Estoque não pode ser negativo';
  END IF;

  -- Verifica pertencimento à empresa E cargo do usuário
  SELECT p.empresa_id, p.estoque, public.meu_papel_na_empresa(p.empresa_id)
    INTO v_empresa_id, v_estoque_atual, v_papel
    FROM public.produtos p
   WHERE p.id = p_produto_id
     AND p.empresa_id IN (SELECT public.minhas_empresas_ids());

  IF v_empresa_id IS NULL THEN
    RAISE EXCEPTION 'Produto não encontrado ou sem acesso';
  END IF;

  -- Controle de acesso: apenas Dono, Gerente e Estoquista podem ajustar
  IF v_papel NOT IN ('Dono', 'Gerente', 'Estoquista') THEN
    RAISE EXCEPTION 'Acesso negado: apenas Dono, Gerente ou Estoquista podem ajustar estoque manualmente';
  END IF;

  -- Row-level lock
  SELECT p.estoque INTO v_estoque_atual
    FROM public.produtos p
   WHERE p.id = p_produto_id
     FOR UPDATE;

  v_diferenca := p_nova_qtd - v_estoque_atual;

  -- Atualiza estoque
  UPDATE public.produtos
     SET estoque = p_nova_qtd
   WHERE id = p_produto_id;

  -- Registra movimentação apenas se houve mudança real
  IF v_diferenca != 0 THEN
    INSERT INTO public.estoque_movimentacoes
      (produto_id, tipo, quantidade, origem_tipo, observacao, usuario_id, empresa_id)
    VALUES
      (p_produto_id,
       CASE WHEN v_diferenca > 0 THEN 'entrada' ELSE 'saida' END,
       abs(v_diferenca),
       'ajuste',
       COALESCE(p_motivo, 'Ajuste manual'),
       auth.uid(),
       v_empresa_id);
  END IF;
END;
$$;

REVOKE ALL ON FUNCTION public.estoque_ajuste(bigint, integer, text) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.estoque_ajuste(bigint, integer, text) TO authenticated;
