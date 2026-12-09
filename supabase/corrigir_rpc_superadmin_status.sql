-- ============================================================
-- CORREÇÃO DA RPC: superadmin_atualizar_status_empresa
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
--
-- PROBLEMA: A função existente no banco possuía nomes de parâmetros
-- diferentes dos enviados pelo frontend, causando o erro:
-- "Could not find the function public.superadmin_atualizar_status_empresa(...)"
--
-- SOLUÇÃO: Recriar a função com os nomes exatos esperados pelo frontend:
--   p_empresa_id, p_novo_status, p_motivo
--
-- PRESERVA:
--   - SECURITY DEFINER
--   - SET search_path = public
--   - validação is_superadmin()
--   - validação de status (pendente, ativa, rejeitada, bloqueada)
--   - atualização de motivo_rejeicao somente quando rejeitada
--   - REVOKE para public/anon
--   - GRANT para authenticated
-- ============================================================

-- 1) Remove a função antiga (qualquer assinatura)
drop function if exists public.superadmin_atualizar_status_empresa(uuid, text, text);
drop function if exists public.superadmin_atualizar_status_empresa(p_empresa_id uuid, p_novo_status text, p_motivo text);

-- 2) Recria com a assinatura exata esperada pelo frontend
create or replace function public.superadmin_atualizar_status_empresa(
  p_empresa_id uuid,
  p_novo_status text,
  p_motivo text default null
)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
begin
  -- 1. Validar que quem chama é SuperAdmin
  if not public.is_superadmin() then
    raise exception 'Acesso negado: somente superadmins podem alterar o status de empresas.';
  end if;

  -- 2. Validar status permitido
  if p_novo_status not in ('pendente', 'ativa', 'rejeitada', 'bloqueada') then
    raise exception 'Status inválido: %', p_novo_status;
  end if;

  -- 3. Atualizar a empresa
  -- Se o novo status for 'rejeitada', salva o motivo_rejeicao.
  -- Para outros status, limpa o motivo_rejeicao (exceto se for bloqueada,
  -- que pode manter um motivo futuro — por ora limpamos para não acumular lixo).
  if p_novo_status = 'rejeitada' then
    update public.empresas
    set status = p_novo_status,
        motivo_rejeicao = coalesce(p_motivo, 'Rejeitada pelo administrador')
    where id = p_empresa_id;
  else
    update public.empresas
    set status = p_novo_status,
        motivo_rejeicao = null
    where id = p_empresa_id;
  end if;

  -- 4. Verificar se alguma linha foi afetada
  if not found then
    raise exception 'Empresa não encontrada: %', p_empresa_id;
  end if;

  return true;
end;
$$;

-- 3) Permissões: somente authenticated pode executar (nunca anon/public)
revoke execute on function public.superadmin_atualizar_status_empresa(uuid, text, text) from public, anon;
grant execute on function public.superadmin_atualizar_status_empresa(uuid, text, text) to authenticated;

-- ============================================================
-- CONSULTA DE VERIFICAÇÃO (rodar depois para confirmar)
-- ============================================================
-- select
--   p.proname,
--   pg_get_function_identity_arguments(p.oid) as argumentos
-- from pg_proc p
-- join pg_namespace n on n.oid = p.pronamespace
-- where n.nspname = 'public'
--   and p.proname = 'superadmin_atualizar_status_empresa';
--
-- Resultado esperado:
--   superadmin_atualizar_status_empresa | uuid, text, text
