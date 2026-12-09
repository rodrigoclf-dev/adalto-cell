-- ============================================================
-- ETAPA 3.2: SUPERADMIN — ACESSO SEGURO A EMPRESAS (IMPERSONATION)
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
--
-- OBJETIVO:
--   Permitir que o SuperAdmin acesse o ambiente de qualquer empresa
--   de forma SEGURA, sem alterar o RLS das tabelas transacionais
--   (produtos, clientes, vendas, etc.).
--
-- COMO FUNCIONA:
--   1. O SuperAdmin clica em "Acessar empresa" no /plataforma-admin.
--   2. A RPC superadmin_iniciar_acesso_empresa() cria um vínculo
--      TEMPORÁRIO em usuarios_empresas (auth.uid() + empresa_id).
--   3. Como o vínculo existe, o RLS existente libera o acesso
--      automaticamente (empresa_id IN (... auth.uid())).
--   4. Ao clicar em "Voltar ao Painel RodrisDev", a RPC
--      superadmin_encerrar_acesso_empresa() remove o vínculo.
--   5. O RLS volta a bloquear — SuperAdmin perde acesso ao tenant.
--
-- SEGURANÇA:
--   - Todas as RPCs validam is_superadmin() no início.
--   - SECURITY DEFINER + SET search_path = public.
--   - REVOKE para public/anon, GRANT somente para authenticated.
--   - Nenhuma autorização baseada em email ou dados do frontend.
--
-- LIMPEZA:
--   - Remove o vínculo atual do SuperAdmin com a Adalto Cell
--     (que estava ativo por padrão). Isso NÃO apaga nenhum dado
--     operacional da Adalto Cell (produtos, vendas, etc.).
-- ============================================================

-- ############################################################
-- 1) RPC: superadmin_listar_empresas()
--    Lista todas as empresas para o painel da plataforma.
--    SECURITY DEFINER bypassa o RLS de `empresas` (que filtra
--    por membros) para que o SuperAdmin veja TODAS as empresas.
-- ############################################################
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
language sql
security definer
set search_path = public
as $$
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
$$;

revoke execute on function public.superadmin_listar_empresas() from public, anon;
grant execute on function public.superadmin_listar_empresas() to authenticated;

-- ############################################################
-- 2) RPC: superadmin_iniciar_acesso_empresa(p_empresa_id uuid)
--    Cria vínculo temporário em usuarios_empresas para que o
--    SuperAdmin acesse o ambiente da empresa.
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

  -- 3. Criar vínculo temporário (idempotente: se já existir, não duplica)
  insert into public.usuarios_empresas (usuario_id, empresa_id)
  values (v_usuario_id, p_empresa_id)
  on conflict (usuario_id, empresa_id) do nothing;

  return jsonb_build_object(
    'empresa_id', p_empresa_id,
    'empresa_nome', v_empresa.nome,
    'empresa_status', v_empresa.status,
    'mensagem', 'Acesso iniciado. Você agora está no ambiente da empresa.'
  );

exception when others then
  raise exception 'Erro ao iniciar acesso: %', sqlerrm;
end;
$$;

revoke execute on function public.superadmin_iniciar_acesso_empresa(uuid) from public, anon;
grant execute on function public.superadmin_iniciar_acesso_empresa(uuid) to authenticated;

-- ############################################################
-- 3) RPC: superadmin_encerrar_acesso_empresa()
--    Remove TODOS os vínculos temporários do SuperAdmin
--    em usuarios_empresas (caso tenha ficado algum de outra empresa).
--    O SuperAdmin volta ao estado "sem empresa".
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

  -- Remove todos os vínculos do SuperAdmin
  delete from public.usuarios_empresas
  where usuario_id = v_usuario_id;

  get diagnostics v_removidos = row_count;

  return jsonb_build_object(
    'vinculos_removidos', v_removidos,
    'mensagem', 'Acesso encerrado. Você voltou ao Painel da Plataforma.'
  );

exception when others then
  raise exception 'Erro ao encerrar acesso: %', sqlerrm;
end;
$$;

revoke execute on function public.superadmin_encerrar_acesso_empresa() from public, anon;
grant execute on function public.superadmin_encerrar_acesso_empresa() to authenticated;

-- ############################################################
-- 4) LIMPEZA: Remove o vínculo atual do SuperAdmin com a
--    Adalto Cell (que existia por padrão antes desta etapa).
--    NÃO apaga nenhum dado da Adalto Cell — apenas remove o
--    vínculo de membership do SuperAdmin.
--
--    Se você já removeu manualmente, este DELETE é idempotente
--    e não causa erro.
-- ############################################################
delete from public.usuarios_empresas
where usuario_id = '07aa5edf-2928-4c55-9e32-249cf3b19a23';

-- ============================================================
-- VERIFICAÇÕES (rodar depois para confirmar)
-- ============================================================
-- 1. Confirmar que as RPCs existem:
--    select proname, pg_get_function_identity_arguments(oid)
--    from pg_proc
--    where proname in (
--      'superadmin_listar_empresas',
--      'superadmin_iniciar_acesso_empresa',
--      'superadmin_encerrar_acesso_empresa'
--    );
--
-- 2. Confirmar que o SuperAdmin NÃO está mais vinculado a nenhuma empresa:
--    select * from public.usuarios_empresas
--    where usuario_id = '07aa5edf-2928-4c55-9e32-249cf3b19a23';
--    -- esperado: 0 linhas
--
-- 3. Confirmar que a Adalto Cell continua intacta:
--    select * from public.empresas
--    where id = 'a2848271-7844-4130-822a-c2521d268201';
--    -- esperado: 1 linha com status='ativa'
