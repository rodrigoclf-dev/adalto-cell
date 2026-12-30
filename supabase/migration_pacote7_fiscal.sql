-- ============================================================
-- PACOTE 7 — DADOS FISCAIS (preparação pra nota fiscal)
--
-- Só ADICIONA colunas (todas opcionais). Não emite nota: isso precisa de
-- certificado digital e de um serviço emissor (pago). Aqui ficam guardados
-- os dados que a nota vai pedir, pra quando a loja contratar.
--
-- configuracoes (dados da empresa na nota; o cnpj já existia):
--   razao_social, inscricao_estadual, inscricao_municipal,
--   regime_tributario (mei | simples | simples_excesso | normal),
--   cep, logradouro, numero, complemento, bairro, municipio,
--   codigo_municipio (IBGE, 7 dígitos), uf
-- produtos (dados do item na nota):
--   ncm (8 dígitos), cest (7 dígitos), cfop (4 dígitos),
--   origem (0 a 8), unidade (UN, CX, KG...), csosn (Simples) / cst
--
-- Não mexe em policies, Mercado Pago nem Edge Functions.
-- ============================================================

alter table public.configuracoes
  add column if not exists razao_social text,
  add column if not exists inscricao_estadual text,
  add column if not exists inscricao_municipal text,
  add column if not exists regime_tributario text
    check (regime_tributario is null or regime_tributario in ('mei', 'simples', 'simples_excesso', 'normal')),
  add column if not exists cep text,
  add column if not exists logradouro text,
  add column if not exists numero text,
  add column if not exists complemento text,
  add column if not exists bairro text,
  add column if not exists municipio text,
  add column if not exists codigo_municipio text,
  add column if not exists uf text;

alter table public.produtos
  add column if not exists ncm text,
  add column if not exists cest text,
  add column if not exists cfop text,
  add column if not exists origem smallint check (origem is null or origem between 0 and 8),
  add column if not exists unidade text,
  add column if not exists csosn text;
