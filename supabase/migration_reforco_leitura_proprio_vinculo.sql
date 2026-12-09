-- ============================================================
-- MIGRATION: Reforço da leitura do próprio vínculo em usuarios_empresas
-- Projeto: Adalto Cell / Site Da Loja
-- Migration NOVA e idempotente — não altera nenhuma migration antiga.
--
-- Isto NÃO muda nenhuma regra de segurança: apenas reaplica, com
-- "drop policy if exists" + "create policy", a MESMA policy já criada em
-- migration_isolamento_equipe_por_empresa.sql. É uma rede de segurança
-- para o caso de essa policy não estar mais ativa como esperado — rodar
-- este arquivo é seguro mesmo se a policy já estiver correta (idempotente).
--
-- Regra reforçada: o usuário sempre pode ler a PRÓPRIA linha em
-- usuarios_empresas, e também pode ler linhas de colegas da MESMA empresa
-- em que tem vínculo ativo (via usuario_pertence_empresa, já existente).
-- ============================================================

alter table public.usuarios_empresas enable row level security;
alter table public.usuarios_empresas force row level security;

drop policy if exists usuarios_empresas_select_equipe on public.usuarios_empresas;
drop policy if exists usuarios_empresas_proprio on public.usuarios_empresas;
drop policy if exists usuarios_empresas_select_seguro on public.usuarios_empresas;
drop policy if exists usuarios_empresas_membros_empresa on public.usuarios_empresas;

create policy usuarios_empresas_select_equipe on public.usuarios_empresas
  for select
  to authenticated
  using (
    usuario_id = auth.uid()
    or public.usuario_pertence_empresa(empresa_id)
  );
