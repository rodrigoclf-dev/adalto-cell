-- ============================================================
-- MIGRATION: Exclusão permanente de empresa (somente SuperAdmin)
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
-- NUNCA é executada pelo app direto: o frontend NÃO faz
-- `delete from empresas`. A exclusão acontece exclusivamente por
-- esta RPC (SECURITY DEFINER), que:
--   1. Valida public.is_superadmin()
--   2. Valida que a empresa existe
--   3. Impede excluir empresa com acesso administrativo ativo
--      (qualquer SuperAdmin acessando ela no momento)
--   4. Apaga os dados relacionados na ordem correta de dependência
--      (filhos primeiro), funcionando com OU sem ON DELETE CASCADE
--   5. Exclui a empresa e retorna sucesso/erro de forma clara
-- Tudo roda dentro de uma transação (rollback automático em erro).
--
-- NÃO altera RLS das tabelas transacionais nem dados de empresas.
-- ============================================================

create or replace function public.superadmin_excluir_empresa(
  p_empresa_id uuid
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_empresa record;
  v_acesso_ativo integer;
begin
  -- 1. Validar SuperAdmin
  if auth.uid() is null then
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

  -- 3. Impedir exclusão enquanto existir acesso administrativo ativo
  --    para essa empresa (o SuperAdmin atual ou qualquer outro).
  select count(*) into v_acesso_ativo
  from public.usuarios_empresas
  where empresa_id = p_empresa_id
    and acesso_superadmin = true;

  if v_acesso_ativo > 0 then
    raise exception 'Não é possível excluir a empresa "%" enquanto houver acesso administrativo ativo. Volte ao Painel RodrisDev antes.', v_empresa.nome;
  end if;

  -- 4. Remover dados relacionados na ordem de dependência
  --    (filhos que referenciam outras tabelas primeiro).
  delete from public.venda_itens
  where empresa_id = p_empresa_id;

  delete from public.pagamentos
  where empresa_id = p_empresa_id;

  delete from public.pagamentos_maquininha
  where empresa_id = p_empresa_id;

  delete from public.notas_promissorias
  where empresa_id = p_empresa_id;

  delete from public.vendas
  where empresa_id = p_empresa_id;

  delete from public.compras
  where empresa_id = p_empresa_id;

  delete from public.despesas
  where empresa_id = p_empresa_id;

  delete from public.servicos
  where empresa_id = p_empresa_id;

  delete from public.ordens_servico
  where empresa_id = p_empresa_id;

  delete from public.auditoria
  where empresa_id = p_empresa_id;

  delete from public.produtos
  where empresa_id = p_empresa_id;

  delete from public.categorias
  where empresa_id = p_empresa_id;

  delete from public.clientes
  where empresa_id = p_empresa_id;

  delete from public.usuarios_empresas
  where empresa_id = p_empresa_id;

  delete from public.configuracoes
  where empresa_id = p_empresa_id;

  -- 5. Excluir a empresa
  delete from public.empresas
  where id = p_empresa_id;

  return jsonb_build_object(
    'empresa_id', p_empresa_id,
    'empresa_nome', v_empresa.nome,
    'mensagem', 'Empresa e todos os dados relacionados foram excluídos permanentemente.'
  );

exception when others then
  raise exception 'Erro ao excluir empresa: %', sqlerrm;
end;
$$;

revoke execute on function public.superadmin_excluir_empresa(uuid) from public, anon;
grant execute on function public.superadmin_excluir_empresa(uuid) to authenticated;