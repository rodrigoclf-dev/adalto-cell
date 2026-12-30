-- ============================================================
-- PACOTE 5 — SERVIÇOS (ordens de serviço mais completas)
--
-- Só ADICIONA colunas em ordens_servico (todas opcionais):
--   tecnico_id        quem está consertando (usuário da equipe)
--   previsao_entrega  data prometida pro cliente
--   imei              IMEI ou número de série
--   senha_aparelho    senha/padrão pra testar (NÃO vai pro link público:
--                     a função rastreio_os escolhe os campos a dedo)
--   acessorios        o que o cliente deixou junto (capinha, chip, carregador)
--   checklist         estado do aparelho na entrada (lista de itens marcados)
--   itens             peças e serviços usados [{tipo, produtoId, servicoId, nome, quantidade, preco, custo}]
--   garantia_dias     prazo de garantia do conserto
--   garantia_ate      calculado na entrega
--   os_origem_id      quando é retorno em garantia de outra OS
--
-- Não mexe em policies, Mercado Pago, Edge Functions nem na função
-- pública de acompanhamento.
-- ============================================================

alter table public.ordens_servico
  add column if not exists tecnico_id uuid,
  add column if not exists previsao_entrega date,
  add column if not exists imei text,
  add column if not exists senha_aparelho text,
  add column if not exists acessorios text,
  add column if not exists checklist jsonb not null default '[]'::jsonb,
  add column if not exists itens jsonb not null default '[]'::jsonb,
  add column if not exists garantia_dias integer check (garantia_dias is null or garantia_dias >= 0),
  add column if not exists garantia_ate date,
  add column if not exists os_origem_id bigint references public.ordens_servico(id) on delete set null;

create index if not exists ordens_servico_tecnico_idx on public.ordens_servico (tecnico_id);
create index if not exists ordens_servico_origem_idx on public.ordens_servico (os_origem_id);
