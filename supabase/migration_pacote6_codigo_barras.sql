-- ============================================================
-- PACOTE 6 — CÓDIGO DE BARRAS E ETIQUETAS
--
-- Só ADICIONA a coluna produtos.codigo_barras (opcional):
--   o código que vem na caixa do produto (EAN) ou um que a loja inventar.
-- Produto sem código usa o código interno, que o sistema calcula pelo id
-- (não precisa gravar nada). O mesmo código não pode repetir dentro da
-- mesma empresa.
--
-- Não mexe em policies, Mercado Pago nem Edge Functions.
-- ============================================================

alter table public.produtos
  add column if not exists codigo_barras text;

create unique index if not exists produtos_codigo_barras_empresa_uk
  on public.produtos (empresa_id, codigo_barras)
  where codigo_barras is not null and codigo_barras <> '';
