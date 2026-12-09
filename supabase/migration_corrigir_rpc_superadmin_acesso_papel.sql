-- ============================================================
-- MIGRATION: Corrige superadmin_iniciar_acesso_empresa incluindo papel válido
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
-- DIAGNÓSTICO:
-- A RPC `superadmin_iniciar_acesso_empresa` fazia INSERT em `usuarios_empresas`
-- informando apenas `usuario_id`, `empresa_id` e `acesso_superadmin = true`.
-- Como a coluna `papel` recebeu o CHECK `usuarios_empresas_papel_check`
-- (permitindo apenas 'Dono', 'Gerente', 'Funcionário', 'Caixa', 'Estoquista')
-- e a coluna é `NOT NULL DEFAULT 'Funcionário'`, a ausência explícita na
-- cláusula `INSERT` (ou `DO UPDATE`) feria a restrição ou tentava valores nulos/default
-- incompatíveis, gerando a violação de constraint.
--
-- CORREÇÃO:
-- Passamos a definir explicitamente `papel = 'Dono'` (ou outro papel válido
-- permitido pelo check) nos comandos `INSERT` e `DO UPDATE` da RPC de início de acesso.
-- ============================================================

create or replace function public.superadmin_iniciar_acesso_empresa(
  p_empresa_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario_id uuid;
  v_empresa record;
begin
  -- 1. Validar SuperAdmin
  v_usuario_id := auth.uid();
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if not public.is_superadmin() then
    raise exception 'Acesso negado: somente superadmins.';
  end if;

  -- 2. Validar que a empresa existe
  select * into v_empresa
  from public.empresas
  where id = p_empresa_id;

  if not found then
    raise exception 'Empresa não encontrada: %', p_empresa_id;
  end if;

  -- 3. Invariante de vínculo único: remove vínculos administrativos
  --    antigos (de acessos anteriores que não foram encerrados).
  delete from public.usuarios_empresas
  where usuario_id = v_usuario_id
    and acesso_superadmin = true;

  -- 4. Cria/atualiza o vínculo da empresa escolhida como administrativo,
  --    fornecendo um `papel` válido ('Dono') exigido pela constraint CHECK.
  insert into public.usuarios_empresas (usuario_id, empresa_id, acesso_superadmin, papel, ativo)
  values (v_usuario_id, p_empresa_id, true, 'Dono', true)
  on conflict (usuario_id, empresa_id)
  do update set 
    acesso_superadmin = true,
    papel = 'Dono',
    ativo = true;

  return jsonb_build_object(
    'empresa_id', p_empresa_id,
    'empresa_nome', v_empresa.nome,
    'empresa_status', v_empresa.status,
    'mensagem', 'Acesso administrativo iniciado.'
  );

exception when others then
  raise exception 'Erro ao iniciar acesso: %', sqlerrm;
end;
$$;

revoke execute on function public.superadmin_iniciar_acesso_empresa(uuid) from public, anon;
grant execute on function public.superadmin_iniciar_acesso_empresa(uuid) to authenticated;
