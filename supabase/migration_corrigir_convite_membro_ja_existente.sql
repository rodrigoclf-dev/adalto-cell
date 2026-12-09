-- ============================================================
-- MIGRATION: convidar_membro_empresa não deve sobrescrever cargo de quem
-- já é membro da empresa
-- Projeto: Adalto Cell / Site Da Loja
-- Migration NOVA e idempotente — não edita nenhuma migration antiga.
--
-- CAUSA DO BUG:
-- A versão anterior de convidar_membro_empresa() sempre fazia:
--   insert ... on conflict (usuario_id, empresa_id)
--   do update set papel = excluded.papel, ...
-- Isso tinha dois problemas:
--   1) Se o usuário JÁ era membro da empresa, o cargo dele era
--      sobrescrito pelo valor do formulário (ex.: "Funcionário" padrão),
--      mesmo que já fosse "Caixa" ou qualquer outro cargo definido antes.
--   2) Dependia de existir um índice/constraint único exatamente em
--      (usuario_id, empresa_id) para o ON CONFLICT funcionar — se esse
--      índice não existir (ou tiver outro formato) no banco real, o
--      Postgres recusa a operação com erro de sintaxe/constraint, que é
--      exatamente o "Edge Function returned a non-2xx status code"
--      relatado ao tentar adicionar a Josiane de novo.
--
-- CORREÇÃO: substitui o ON CONFLICT por uma checagem explícita (SELECT
-- antes de decidir), removendo a dependência de qualquer constraint e
-- implementando os 3 casos pedidos:
--   A) já é membro desta empresa -> não mexe em nada, só avisa sucesso;
--   B) tem conta mas não é membro desta empresa -> vincula com o cargo
--      escolhido no formulário;
--   C) não tem conta -> devolve 'convite_pendente' (igual antes).
-- ============================================================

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
  v_papel_atual text;
  v_ativo_atual boolean;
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

  -- CASO C: e-mail sem conta no Auth. Quem cria a conta e envia o convite
  -- é a Edge Function (precisa da Admin API / service_role).
  if v_target_id is null then
    return jsonb_build_object(
      'status', 'convite_pendente',
      'usuario_id', null,
      'empresa_id', v_empresa_id,
      'papel', p_papel,
      'mensagem', 'Usuário não encontrado no Auth; é necessário enviar convite.'
    );
  end if;

  -- Já tem conta: verifica se já é membro DESTA empresa antes de decidir
  -- qualquer coisa (sem ON CONFLICT — checagem explícita e segura).
  select papel, ativo into v_papel_atual, v_ativo_atual
  from public.usuarios_empresas
  where usuario_id = v_target_id and empresa_id = v_empresa_id;

  if found then
    -- CASO A: já é membro desta empresa. NÃO mexe no cargo, NÃO duplica
    -- vínculo, NÃO reenvia convite. Só reativa se estivesse desativado —
    -- isso não conta como "alterar o cargo".
    if not v_ativo_atual then
      update public.usuarios_empresas
      set ativo = true
      where usuario_id = v_target_id and empresa_id = v_empresa_id;
    end if;

    return jsonb_build_object(
      'status', 'ja_membro',
      'usuario_id', v_target_id,
      'empresa_id', v_empresa_id,
      'papel', v_papel_atual,
      'mensagem', 'Este usuário já faz parte da equipe desta empresa.'
    );
  end if;

  -- CASO B: tem conta, mas ainda não é membro desta empresa. Vincula com o
  -- cargo escolhido no formulário. Não mexe em vínculos que esse usuário
  -- tenha com OUTRAS empresas (o insert é isolado por empresa_id).
  insert into public.usuarios_empresas (usuario_id, empresa_id, papel, nome_exibicao, ativo, acesso_superadmin)
  values (v_target_id, v_empresa_id, p_papel, nullif(trim(p_nome), ''), true, false);

  return jsonb_build_object(
    'status', 'vinculado',
    'usuario_id', v_target_id,
    'empresa_id', v_empresa_id,
    'papel', p_papel,
    'mensagem', 'Usuário já possuía conta no sistema e foi vinculado à empresa.'
  );
exception when others then
  raise exception 'Erro ao adicionar/convidar membro: %', sqlerrm;
end;
$$;

revoke all on function public.convidar_membro_empresa(text, text, text) from public, anon;
grant execute on function public.convidar_membro_empresa(text, text, text) to authenticated;
