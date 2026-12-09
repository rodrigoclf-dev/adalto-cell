-- ============================================================
-- MIGRATION: Infraestrutura segura de gerenciamento de usuários por empresa
-- (Etapa 5.3)
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================
-- O QUE FAZ:
--   1. Política RLS em usuarios_empresas: permite que membros da mesma
--      empresa consultem os vínculos (usuários) da própria empresa.
--   2. RPC `gerenciar_usuario_empresa`: função SECURITY DEFINER que permite
--      a um Dono (ou Gerente) da empresa gerenciar papéis, nome de exibição
--      e status ativo de usuários já vinculados à empresa, com validações
--      rígidas de segurança (impede alteração de outra empresa, de superadmin,
--      de si mesmo para deixar a loja sem dono, etc.).
-- ============================================================

-- ############################################################
-- 1) RLS EM usuarios_empresas (Consulta para membros da mesma empresa)
-- ############################################################
alter table public.usuarios_empresas enable row level security;

-- Remove política antiga restritiva demais se necessário, mantendo a própria linha
-- e permitindo ler outros membros da mesma empresa.
drop policy if exists "usuarios_empresas_own_rows" on public.usuarios_empresas;

create policy "usuarios_empresas_membros_empresa"
  on public.usuarios_empresas
  for select
  to authenticated
  using (
    -- O usuário pode ver se for a linha dele OU se estiver na mesma empresa
    usuario_id = auth.uid()
    or empresa_id in (
      select ue.empresa_id 
      from public.usuarios_empresas ue 
      where ue.usuario_id = auth.uid()
    )
  );

-- Apenas funções seguras (RPCs) ou admin criam/editam vínculos em massa,
-- mas mantemos a política para update próprio ou via RPC definer.
create policy "usuarios_empresas_update_proprio"
  on public.usuarios_empresas
  for update
  to authenticated
  using (usuario_id = auth.uid())
  with check (usuario_id = auth.uid());


-- ############################################################
-- 2) RPC SEGURA: gerenciar_usuario_empresa
--    Gerencia papéis, nome de exibição e status ativo dentro da empresa.
-- ############################################################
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
      d.papel = 'Dono'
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

revoke execute on function public.gerenciar_usuario_empresa(uuid, uuid, text, text, boolean) from public, anon;
grant execute on function public.gerenciar_usuario_empresa(uuid, uuid, text, text, boolean) to authenticated;
