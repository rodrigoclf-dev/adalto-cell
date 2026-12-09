-- ============================================================
-- MIGRATION: Convite e adição de membros à equipe (por empresa)
-- Projeto: Adalto Cell / Site Da Loja
-- Execute 1x no Supabase SQL Editor, DEPOIS de:
--   migration_isolamento_equipe_por_empresa.sql
-- Migration NOVA e idempotente — não edita nenhuma migration antiga.
--
-- O QUE FAZ:
--   1. convidar_membro_empresa(p_nome, p_email, p_papel)
--      - Roda como o usuário chamador (Dono/Gerente).
--      - Resolve a empresa do chamador NO SERVIDOR (nunca recebe
--        empresa_id do cliente) e valida a permissão exatamente como
--        gerenciar_usuario_empresa() já faz (Dono ou Gerente; Gerente
--        não pode mexer em Dono/Gerente).
--      - Se o e-mail já tem conta no Supabase Auth: vincula/atualiza o
--        vínculo em usuarios_empresas direto (sem duplicar linha, sem
--        mexer no vínculo que esse usuário tenha com OUTRAS empresas).
--      - Se não tem conta: devolve status 'convite_pendente' — quem
--        cria a conta e envia o e-mail é a Edge Function
--        convidar-membro-equipe (só ela tem a service_role key).
--   2. concluir_convite_equipe()
--      - Chamada pelo próprio usuário convidado, já autenticado, depois
--        de definir a senha pelo link do convite.
--      - Lê o destino do convite de auth.users.raw_app_meta_data (NÃO de
--        user_metadata/raw_user_meta_data), porque app_metadata só pode
--        ser escrito pela Admin API (service_role) — o usuário logado
--        NÃO consegue alterar isso sozinho via supabase.auth.updateUser().
--        Isso impede alguém se autoconvidar pra empresa alheia editando
--        o próprio metadata.
--
-- NÃO altera: Mercado Pago, cadastro público de empresa, RLS de tabelas
-- operacionais, superadmin_*, gerenciar_usuario_empresa() (só é chamada,
-- não é redefinida aqui), dados existentes.
-- ============================================================

-- ------------------------------------------------------------
-- 1) convidar_membro_empresa: cria vínculo direto (usuário já existe)
--    ou sinaliza que precisa de convite (usuário não existe no Auth).
-- ------------------------------------------------------------
create or replace function public.convidar_membro_empresa(
  p_nome text,
  p_email text,
  p_papel text
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_caller_id uuid := auth.uid();
  v_empresa_id uuid;
  v_caller_papel text;
  v_target_id uuid;
  v_email_normalizado text := lower(trim(coalesce(p_email, '')));
  v_ja_vinculado boolean;
begin
  if v_caller_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  if v_email_normalizado = '' or v_email_normalizado !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then
    raise exception 'E-mail inválido.';
  end if;

  if p_papel not in ('Dono', 'Gerente', 'Funcionário', 'Caixa', 'Estoquista') then
    raise exception 'Papel inválido: %', p_papel;
  end if;

  -- Empresa e papel do chamador são resolvidos aqui dentro, nunca recebidos
  -- do cliente — mesma regra usada em listar_equipe_empresa().
  select ue.empresa_id, ue.papel into v_empresa_id, v_caller_papel
  from public.usuarios_empresas ue
  where ue.usuario_id = v_caller_id
    and ue.ativo = true
  order by ue.acesso_superadmin desc
  limit 1;

  if v_empresa_id is null then
    raise exception 'Nenhuma empresa vinculada ao usuário atual.';
  end if;

  if v_caller_papel is null or v_caller_papel not in ('Dono', 'Gerente') then
    raise exception 'Acesso negado: apenas Donos ou Gerentes podem adicionar membros.';
  end if;

  -- Mesma regra de gerenciar_usuario_empresa(): Gerente não promove/gerencia Dono/Gerente.
  if v_caller_papel != 'Dono' and p_papel in ('Dono', 'Gerente') then
    raise exception 'Acesso negado: Gerentes não podem adicionar Donos ou Gerentes.';
  end if;

  select id into v_target_id
  from auth.users
  where lower(email) = v_email_normalizado
  limit 1;

  if v_target_id is not null then
    select exists(
      select 1 from public.usuarios_empresas
      where usuario_id = v_target_id and empresa_id = v_empresa_id
    ) into v_ja_vinculado;

    -- Impede duplicar vínculo para a mesma empresa; não mexe em vínculos
    -- que esse usuário tenha com outras empresas (empresa_id é fixo aqui).
    insert into public.usuarios_empresas (usuario_id, empresa_id, papel, nome_exibicao, ativo, acesso_superadmin)
    values (v_target_id, v_empresa_id, p_papel, nullif(trim(p_nome), ''), true, false)
    on conflict (usuario_id, empresa_id)
    do update set papel = excluded.papel, nome_exibicao = excluded.nome_exibicao, ativo = true;

    return jsonb_build_object(
      'status', case when v_ja_vinculado then 'atualizado' else 'vinculado' end,
      'usuario_id', v_target_id,
      'empresa_id', v_empresa_id,
      'papel', p_papel,
      'mensagem', case when v_ja_vinculado
        then 'Usuário já pertencia à empresa; papel atualizado.'
        else 'Usuário já possuía conta no sistema e foi vinculado à empresa.'
      end
    );
  end if;

  -- Não existe conta com esse e-mail: quem cria a conta e envia o convite
  -- é a Edge Function (precisa da Admin API / service_role).
  return jsonb_build_object(
    'status', 'convite_pendente',
    'usuario_id', null,
    'empresa_id', v_empresa_id,
    'papel', p_papel,
    'mensagem', 'Usuário não encontrado no Auth; é necessário enviar convite.'
  );
exception when others then
  raise exception 'Erro ao adicionar/convidar membro: %', sqlerrm;
end;
$$;

revoke all on function public.convidar_membro_empresa(text, text, text) from public, anon;
grant execute on function public.convidar_membro_empresa(text, text, text) to authenticated;

-- ------------------------------------------------------------
-- 2) concluir_convite_equipe: o próprio convidado conclui o vínculo,
--    já autenticado, usando dados gravados em app_metadata pela Edge
--    Function no momento do convite (app_metadata não é editável pelo
--    usuário comum, só pela Admin API/service_role).
-- ------------------------------------------------------------
create or replace function public.concluir_convite_equipe()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_metadata jsonb;
  v_empresa_id uuid;
  v_papel text;
  v_nome text;
begin
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select raw_app_meta_data into v_metadata from auth.users where id = v_usuario_id;

  begin
    v_empresa_id := nullif(v_metadata ->> 'convite_empresa_id', '')::uuid;
  exception when others then
    v_empresa_id := null;
  end;

  if v_empresa_id is null then
    return jsonb_build_object('vinculado', false, 'mensagem', 'Nenhum convite pendente para este usuário.');
  end if;

  if not exists (select 1 from public.empresas where id = v_empresa_id) then
    raise exception 'Empresa do convite não encontrada.';
  end if;

  if exists (select 1 from public.usuarios_empresas where usuario_id = v_usuario_id and empresa_id = v_empresa_id) then
    return jsonb_build_object('vinculado', true, 'empresa_id', v_empresa_id, 'mensagem', 'Convite já havia sido concluído anteriormente.');
  end if;

  v_papel := coalesce(nullif(v_metadata ->> 'convite_papel', ''), 'Funcionário');
  v_nome := nullif(trim(v_metadata ->> 'convite_nome'), '');

  if v_papel not in ('Dono', 'Gerente', 'Funcionário', 'Caixa', 'Estoquista') then
    v_papel := 'Funcionário';
  end if;

  insert into public.usuarios_empresas (usuario_id, empresa_id, papel, nome_exibicao, ativo, acesso_superadmin)
  values (v_usuario_id, v_empresa_id, v_papel, v_nome, true, false)
  on conflict (usuario_id, empresa_id)
  do update set ativo = true, papel = excluded.papel, nome_exibicao = coalesce(excluded.nome_exibicao, usuarios_empresas.nome_exibicao);

  return jsonb_build_object('vinculado', true, 'empresa_id', v_empresa_id, 'papel', v_papel, 'mensagem', 'Convite concluído: vínculo com a empresa criado.');
exception when others then
  raise exception 'Erro ao concluir convite: %', sqlerrm;
end;
$$;

revoke all on function public.concluir_convite_equipe() from public, anon;
grant execute on function public.concluir_convite_equipe() to authenticated;
