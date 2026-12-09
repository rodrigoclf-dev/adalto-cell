-- ============================================================
-- MIGRATION: Isolamento de equipe por empresa (RLS + RPC)
-- Projeto: Adalto Cell / Site Da Loja
-- Execute 1x no Supabase SQL Editor, DEPOIS de:
--   migration_autenticacao_multitenant_estabilizacao.sql
-- (precisa da função public.usuario_pertence_empresa, criada em
--  migration_corrigir_rls_usuarios_empresas.sql)
--
-- O QUE FAZ:
--   1. Corrige o erro de sintaxe em gerenciar_usuario_empresa
--      (não altera nenhuma regra de permissão já existente).
--   2. Substitui a policy de SELECT "usuarios_empresas_proprio"
--      (só a própria linha) por uma policy que também permite ver
--      colegas da MESMA empresa em que o usuário tem vínculo ativo,
--      usando a função SECURITY DEFINER usuario_pertence_empresa
--      para evitar recursão de RLS.
--   3. Cria a RPC listar_equipe_empresa(), que devolve a equipe da
--      empresa ATUAL do usuário (nome/e-mail vêm de auth.users, que
--      o cliente não pode consultar direto).
--
-- NÃO altera: RLS de tabelas operacionais, funções superadmin_*,
-- cadastro de empresa, Mercado Pago, dados existentes.
-- ============================================================

-- Garantir a coluna usada por gerenciar_usuario_empresa (idempotente,
-- não sobrescreve se já existir).
alter table public.usuarios_empresas add column if not exists nome_exibicao text;

-- ------------------------------------------------------------
-- 1) Corrige o erro de sintaxe em gerenciar_usuario_empresa
--    (regra de negócio idêntica à versão original; só o SQL quebrado
--    foi corrigido: faltava "and" e a linha usava um alias "d"
--    inexistente).
-- ------------------------------------------------------------
create or replace function public.gerenciar_usuario_empresa(
  p_target_usuario_id uuid,
  p_empresa_id uuid,
  p_papel text,
  p_nome_exibicao text,
  p_ativo boolean
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_caller_id uuid;
  v_caller_papel text;
  v_target_papel_atual text;
  v_count_donos int;
begin
  v_caller_id := auth.uid();
  if v_caller_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  -- 1. Verificar se o chamador tem papel de Dono ou Gerente na empresa solicitada
  select papel into v_caller_papel
  from public.usuarios_empresas
  where usuario_id = v_caller_id
    and empresa_id = p_empresa_id
    and ativo = true;

  if v_caller_papel is null or v_caller_papel not in ('Dono', 'Gerente') then
    raise exception 'Acesso negado: apenas Donos ou Gerentes podem gerenciar usuários.';
  end if;

  -- 2. Validar papel alvo
  if p_papel not in ('Dono', 'Gerente', 'Funcionário', 'Caixa', 'Estoquista') then
    raise exception 'Papel inválido: %', p_papel;
  end if;

  -- 3. Apenas Dono pode promover alguém a Dono ou alterar papel de outro Dono
  select papel into v_target_papel_atual
  from public.usuarios_empresas
  where usuario_id = p_target_usuario_id
    and empresa_id = p_empresa_id;

  if not found then
    raise exception 'Vínculo do usuário com a empresa não encontrado.';
  end if;

  if v_caller_papel != 'Dono' then
    -- Gerente não pode mexer em Donos, nem promover ninguém a Dono/Gerente
    if v_target_papel_atual = 'Dono' or p_papel in ('Dono', 'Gerente') then
      raise exception 'Acesso negado: Gerentes não podem gerenciar Donos ou promover usuários a Dono/Gerente.';
    end if;
  end if;

  -- 4. Impedir que a empresa fique sem nenhum Dono ativo
  if v_target_papel_atual = 'Dono' and (p_papel != 'Dono' or p_ativo = false) then
    select count(*) into v_count_donos
    from public.usuarios_empresas
    where empresa_id = p_empresa_id
      and papel = 'Dono'
      and ativo = true
      and usuario_id != p_target_usuario_id;

    if v_count_donos = 0 then
      raise exception 'Operação negada: a empresa precisa ter pelo menos um Dono ativo.';
    end if;
  end if;

  -- 5. Executar atualização protegida
  update public.usuarios_empresas
  set
    papel = p_papel,
    nome_exibicao = nullif(trim(p_nome_exibicao), ''),
    ativo = p_ativo
  where usuario_id = p_target_usuario_id
    and empresa_id = p_empresa_id;

  return jsonb_build_object(
    'usuario_id', p_target_usuario_id,
    'empresa_id', p_empresa_id,
    'papel', p_papel,
    'ativo', p_ativo,
    'mensagem', 'Usuário atualizado com sucesso.'
  );

exception when others then
  raise exception 'Erro ao gerenciar usuário: %', sqlerrm;
end;
$$;

revoke all on function public.gerenciar_usuario_empresa(uuid, uuid, text, text, boolean) from public, anon;
grant execute on function public.gerenciar_usuario_empresa(uuid, uuid, text, text, boolean) to authenticated;

-- ------------------------------------------------------------
-- 2) Policy de SELECT: própria linha OU colega da mesma empresa
--    (via função SECURITY DEFINER já existente, sem recursão).
-- ------------------------------------------------------------
alter table public.usuarios_empresas enable row level security;
alter table public.usuarios_empresas force row level security;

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

-- ------------------------------------------------------------
-- 3) RPC: equipe da empresa ATUAL do usuário logado.
--    Empresa atual = mesma regra usada no frontend (empresa-context.jsx):
--    o vínculo ativo com acesso_superadmin=true tem prioridade (modo de
--    acesso do Super Admin); senão, o vínculo comum ativo do usuário.
-- ------------------------------------------------------------
create or replace function public.listar_equipe_empresa()
returns table (
  usuario_id uuid,
  empresa_id uuid,
  papel text,
  nome_exibicao text,
  email text,
  ativo boolean
)
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_empresa_id uuid;
begin
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select ue.empresa_id into v_empresa_id
  from public.usuarios_empresas ue
  where ue.usuario_id = v_usuario_id
    and ue.ativo = true
  order by ue.acesso_superadmin desc
  limit 1;

  if v_empresa_id is null then
    raise exception 'Nenhuma empresa vinculada ao usuário atual.';
  end if;

  -- Confirma explicitamente o vínculo antes de retornar qualquer linha
  -- (defesa em profundidade, além da RLS da tabela). usuario_pertence_empresa
  -- já cobre tanto vínculo comum quanto vínculo de acesso administrativo
  -- (não filtra por acesso_superadmin, só por usuario_id/empresa_id/ativo).
  if not public.usuario_pertence_empresa(v_empresa_id) then
    raise exception 'Acesso negado à equipe desta empresa.';
  end if;

  -- Cast explícito em cada coluna: o erro "structure of query does not
  -- match function result type" acontece quando o tipo real da coluna no
  -- banco (ex.: auth.users.email é character varying, não text) não bate
  -- byte a byte com o tipo declarado no RETURNS TABLE. O cast força a
  -- conversão e resolve independentemente do tipo real de origem.
  return query
  select
    ue.usuario_id::uuid,
    ue.empresa_id::uuid,
    ue.papel::text,
    ue.nome_exibicao::text,
    au.email::text,
    ue.ativo::boolean
  from public.usuarios_empresas ue
  join auth.users au on au.id = ue.usuario_id
  where ue.empresa_id = v_empresa_id
    and ue.ativo = true
    and ue.acesso_superadmin = false
  order by (ue.papel = 'Dono') desc, (ue.papel = 'Gerente') desc, coalesce(ue.nome_exibicao, au.email) asc;
end;
$$;

revoke all on function public.listar_equipe_empresa() from public, anon;
grant execute on function public.listar_equipe_empresa() to authenticated;
