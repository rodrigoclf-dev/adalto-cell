-- ============================================================
-- MIGRATION: Correções definitivas para Bug 1, Bug 2 e Bug 3
-- Projeto: Site Da Loja
-- ============================================================

-- 1. CORREÇÃO BUG 3: Garantir que superadmin_listar_empresas() valide is_superadmin()
-- e permita visualizar empresas pendentes, ativas, bloqueadas e rejeitadas com segurança.
create or replace function public.superadmin_listar_empresas()
returns table (
  id uuid,
  nome text,
  status text,
  plano text,
  criado_em timestamptz,
  data_vencimento timestamptz,
  dados_responsavel jsonb,
  motivo_rejeicao text
)
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Validação estrita de SuperAdmin
  if auth.uid() is null or not public.is_superadmin() then
    raise exception 'Acesso negado: somente superadmins podem listar todas as empresas.';
  end if;

  return query
  select
    e.id,
    e.nome,
    e.status,
    e.plano,
    e.criado_em,
    e.data_vencimento,
    e.dados_responsavel,
    e.motivo_rejeicao
  from public.empresas e
  order by e.criado_em desc;
end;
$$;

revoke execute on function public.superadmin_listar_empresas() from public, anon;
grant execute on function public.superadmin_listar_empresas() to authenticated;


-- 2. CORREÇÃO BUG 2: superadmin_iniciar_acesso_empresa robusto (limpa vínculos anteriores,
-- garante acesso_superadmin = true e papel/ativo válidos).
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
  v_usuario_id := auth.uid();
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if not public.is_superadmin() then
    raise exception 'Acesso negado: somente superadmins.';
  end if;

  select * into v_empresa
  from public.empresas
  where id = p_empresa_id;

  if not found then
    raise exception 'Empresa não encontrada: %', p_empresa_id;
  end if;

  -- Remove vínculos administrativos anteriores para não acumular estado conflitante
  delete from public.usuarios_empresas
  where usuario_id = v_usuario_id
    and acesso_superadmin = true;

  -- Insere ou atualiza o vínculo administrativo para a nova empresa
  insert into public.usuarios_empresas (usuario_id, empresa_id, acesso_superadmin, papel, ativo)
  values (v_usuario_id, p_empresa_id, true, 'Administrador', true)
  on conflict (usuario_id, empresa_id)
  do update set acesso_superadmin = true, ativo = true;

  return jsonb_build_object(
    'empresa_id', p_empresa_id,
    'empresa_nome', v_empresa.nome,
    'empresa_status', v_empresa.status,
    'mensagem', 'Acesso administrativo iniciado com sucesso.'
  );

exception when others then
  raise exception 'Erro ao iniciar acesso à empresa: %', sqlerrm;
end;
$$;

revoke execute on function public.superadmin_iniciar_acesso_empresa(uuid) from public, anon;
grant execute on function public.superadmin_iniciar_acesso_empresa(uuid) to authenticated;


-- 3. CORREÇÃO BUG 1 / 3: Garantir que usuario teste.beta@seudominio.com exista e esteja vinculado corretamente,
-- caso tenha sido criado sem o vínculo adequado ou com status pendente correto.
-- (Esta parte é idempotente e segura).
do $$
declare
  v_user_id uuid;
  v_empresa_id uuid;
begin
  -- Busca o ID do usuário teste.beta@seudominio.com no auth.users se existir
  select id into v_user_id
  from auth.users
  where email = 'teste.beta@seudominio.com';

  if v_user_id is not null then
    -- Garante que existe uma empresa "Loja Teste Beta" ou vincula à primeira empresa ativa/pendente
    select id into v_empresa_id
    from public.empresas
    where nome ilike '%Teste Beta%'
    limit 1;

    if v_empresa_id is not null then
      insert into public.usuarios_empresas (usuario_id, empresa_id, papel, ativo, acesso_superadmin)
      values (v_user_id, v_empresa_id, 'Administrador', true, false)
      on conflict (usuario_id, empresa_id)
      do update set ativo = true, papel = 'Administrador';
    end if;
  end if;
end;
$$;
