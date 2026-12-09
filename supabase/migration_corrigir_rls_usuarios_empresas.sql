-- ============================================================
-- MIGRATION: Corrige recursão infinita na RLS de usuarios_empresas (Etapa 5.3)
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
-- DIAGNÓSTICO:
-- A policy `usuarios_empresas_membros_empresa` fazia um SELECT direto
-- em `usuarios_empresas` para validar o `empresa_id`, o que disparava
-- novamente a RLS da mesma tabela, gerando loop infinito (HTTP 500).
--
-- CORREÇÃO:
-- 1. Criar função auxiliar SECURITY DEFINER (`usuario_pertence_empresa`)
--    que bypassa o RLS de forma segura apenas para checar o vínculo.
-- 2. Remover a policy recursiva.
-- 3. Criar a nova policy SELECT utilizando a função.
-- ============================================================

-- 1. Função auxiliar SECURITY DEFINER para verificar vínculo sem recursão
create or replace function public.usuario_pertence_empresa(p_empresa_id uuid)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Retorna true se o usuário autenticado possui vínculo ativo com a empresa
  return exists (
    select 1
    from public.usuarios_empresas
    where usuario_id = auth.uid()
      and empresa_id = p_empresa_id
      and ativo = true
  );
end;
$$;

revoke execute on function public.usuario_pertence_empresa(uuid) from public, anon;
grant execute on function public.usuario_pertence_empresa(uuid) to authenticated;

-- 2. Garantir RLS habilitado
alter table public.usuarios_empresas enable row level security;

-- 3. Remover policy recursiva anterior
drop policy if exists "usuarios_empresas_membros_empresa" on public.usuarios_empresas;
drop policy if exists "usuarios_empresas_own_rows" on public.usuarios_empresas;

-- 4. Criar policy SELECT segura utilizando a função SECURITY DEFINER
create policy "usuarios_empresas_select_seguro"
  on public.usuarios_empresas
  for select
  to authenticated
  using (
    usuario_id = auth.uid()
    or public.usuario_pertence_empresa(empresa_id)
  );

-- 5. Preservar policy de update próprio
drop policy if exists "usuarios_empresas_update_proprio" on public.usuarios_empresas;

create policy "usuarios_empresas_update_proprio"
  on public.usuarios_empresas
  for update
  to authenticated
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());
