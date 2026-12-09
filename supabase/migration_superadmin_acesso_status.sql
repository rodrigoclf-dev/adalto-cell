-- ============================================================
-- CORREÇÃO: SuperAdmin pode acessar empresa de QUALQUER status
-- (ativa/pendente/rejeitada/bloqueada) sem perder a proteção
-- de status para usuários comuns.
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
--
-- O QUE FAZ:
--   1. Adiciona acesso_superadmin boolean em usuarios_empresas:
--      marca explicitamente um vínculo criado pelo SuperAdmin
--      (modo de acesso administrativo). O status da empresa NÃO
--      bloqueia o SuperAdmin nesse modo.
--   2. Recria superadmin_iniciar_acesso_empresa() para gravar
--      acesso_superadmin = true no vínculo temporário.
--   3. Recria superadmin_encerrar_acesso_empresa() para remover
--      somente vínculos de acesso administrativo (não mexe em
--      vínculos comuns/legítimos).
--   4. Ativa RLS em usuarios_empresas (cada usuário só enxerga e
--      só altera os PRÓPRIOS vínculos). As RPCs usam SECURITY
--      DEFINER e continuam funcionando normalmente.
--
-- NÃO altera RLS de tabelas transacionais (produtos, clientes,
-- vendas etc.) nem dados de nenhuma empresa.
-- ============================================================

-- ############################################################
-- 1) Coluna que marca vínculo de acesso administrativo
-- ############################################################
alter table public.usuarios_empresas
  add column if not exists acesso_superadmin boolean not null default false;

-- ############################################################
-- 2) RLS em usuarios_empresas
--    Impede que um usuário comum crie/altere vínculos de outras
--    empresas pelo navegador (Teste 6). Cada usuário só pode ler
--    e escrever os próprios vínculos.
-- ############################################################
alter table public.usuarios_empresas enable row level security;

drop policy if exists "usuarios_empresas_own_rows" on public.usuarios_empresas;
create policy "usuarios_empresas_own_rows"
  on public.usuarios_empresas
  for all
  to authenticated
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());

-- ############################################################
-- 3) RPC: superadmin_iniciar_acesso_empresa(p_empresa_id uuid)
--    Cria/atualiza o vínculo marcando acesso_superadmin = true.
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

  -- 3. Criar/atualizar vínculo temporário marcado como acesso administrativo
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
-- 4) RPC: superadmin_encerrar_acesso_empresa()
--    Remove somente os vínculos de acesso administrativo do
--    SuperAdmin (não apaga vínculos comuns).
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
-- 1. Vínculos e a marca de acesso administrativo:
--    select usuario_id, empresa_id, acesso_superadmin
--    from public.usuarios_empresas;
--
-- 2. A Loja Teste Beta continua pendente (NÃO foi alterada):
--    select id, nome, status from public.empresas;
--    -- esperado: Loja Teste Beta com status = 'pendente'
--
-- 3. RLS ativo em usuarios_empresas:
--    select relname, relrowsecurity from pg_class
--    where relname = 'usuarios_empresas';
--    -- esperado: relrowsecurity = t
-- ============================================================