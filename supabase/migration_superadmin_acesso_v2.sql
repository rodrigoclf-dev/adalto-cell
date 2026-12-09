-- ============================================================
-- CORREÇÃO DO FLUXO "ACESSAR EMPRESA" (SuperAdmin)
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
--
-- PROBLEMA:
--   Após clicar em "Acessar empresa", o app recarregava e o
--   frontend usava `usuarios_empresas ... limit(1)` SEM ORDER BY.
--   Se o SuperAdmin tinha MAIS DE UM vínculo (vínculos antigos de
--   testes nunca encerrados, ou um vínculo permanente antigo), o
--   limit(1) podia escolher a empresa ERRADA — inclusive uma com
--   status pendente/rejeitada/bloqueada e sem acesso_superadmin.
--   A RotaProtegida então mandava para /empresa-pendente.
--
-- SOLUÇÃO:
--   Garantir a INVARIANTE DE VÍNCULO ÚNICO no banco: ao iniciar o
--   acesso administrativo, apagar primeiro quaisquer vínculos
--   administrativos antigos do SuperAdmin e só então criar/atualizar
--   o vínculo da empresa escolhida. Assim, depois do acesso, existe
--   EXATAMENTE UM vínculo com acesso_superadmin = true — a empresa
--   clicada — e o limit(1) do frontend sempre acha a correta.
--
-- NÃO altera RLS de tabelas transacionais nem dados de empresas.
-- ============================================================

-- ############################################################
-- 1) Recreate: superadmin_iniciar_acesso_empresa(p_empresa_id uuid)
--    - apaga vínculos administrativos antigos do SuperAdmin;
--    - cria/atualiza o vínculo da empresa escolhida com
--      acesso_superadmin = true.
-- ############################################################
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

  -- 4. Cria/atualiza o vínculo da empresa escolhida como administrativo
  insert into public.usuarios_empresas (usuario_id, empresa_id, acesso_superadmin)
  values (v_usuario_id, p_empresa_id, true)
  on conflict (usuario_id, empresa_id)
  do update set acesso_superadmin = true;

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

-- ############################################################
-- 2) superadmin_encerrar_acesso_empresa() permanece como está:
--    remove somente vínculos com acesso_superadmin = true.
--    (se já foi recriada antes, nada é alterado)
-- ############################################################
create or replace function public.superadmin_encerrar_acesso_empresa()
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario_id uuid;
  v_removidos integer;
begin
  v_usuario_id := auth.uid();
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if not public.is_superadmin() then
    raise exception 'Acesso negado: somente superadmins.';
  end if;

  delete from public.usuarios_empresas
  where usuario_id = v_usuario_id
    and acesso_superadmin = true;

  get diagnostics v_removidos = row_count;

  return jsonb_build_object(
    'vinculos_removidos', v_removidos,
    'mensagem', 'Acesso administrativo encerrado.'
  );

exception when others then
  raise exception 'Erro ao encerrar acesso: %', sqlerrm;
end;
$$;

revoke execute on function public.superadmin_encerrar_acesso_empresa() from public, anon;
grant execute on function public.superadmin_encerrar_acesso_empresa() to authenticated;

-- ============================================================
-- VERIFICAÇÕES (rodar depois para confirmar)
-- ============================================================
-- 1. Depois de clicar em Acessar, deve existir no máximo UM vínculo
--    com acesso_superadmin = true, apontando para a empresa clicada:
--    select usuario_id, empresa_id, acesso_superadmin
--    from public.usuarios_empresas
--    where acesso_superadmin = true;
--
-- 2. Nenhum dado de empresa foi alterado:
--    select id, nome, status from public.empresas;
-- ============================================================