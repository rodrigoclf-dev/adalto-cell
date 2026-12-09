-- ============================================================
-- MIGRATION: Permissões por cargo (RLS + correção de bug)
-- Matriz FIXA por papel: Dono, Gerente, Caixa, Estoquista, Funcionário
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
--
-- NÃO TOCA em: empresas, usuarios_empresas, Edge Functions do Mercado
-- Pago (mp-webhook, mp-criar-cobranca, mp-cobrar-maquininha,
-- mp-listar-dispositivos), fluxo de convite/cadastro/SuperAdmin.
-- ============================================================

-- ############################################################
-- 1) FUNÇÃO AUXILIAR: meu papel na empresa informada
--    SECURITY DEFINER para não recursar em RLS ao ser usada dentro de
--    outras policies. Só lê a própria linha do chamador (auth.uid()).
-- ############################################################
create or replace function public.meu_papel_na_empresa(p_empresa_id uuid)
returns text
language sql
security definer
stable
set search_path = public
as $$
  select papel
  from public.usuarios_empresas
  where usuario_id = auth.uid()
    and empresa_id = p_empresa_id
    and ativo = true
  limit 1;
$$;

revoke all on function public.meu_papel_na_empresa(uuid) from public, anon;
grant execute on function public.meu_papel_na_empresa(uuid) to authenticated;

-- ############################################################
-- 2) CORREÇÃO DE BUG: gerenciar_usuario_empresa
--    A query que impede a empresa de ficar sem Dono tinha um erro de
--    sintaxe (faltava "and" antes de um alias "d." que nem existia).
--    Mesma lógica de antes, só corrigida — nenhuma regra nova aqui.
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

  select papel into v_caller_papel
  from public.usuarios_empresas
  where usuario_id = v_caller_id
    and empresa_id = p_empresa_id
    and ativo = true;

  if v_caller_papel is null or v_caller_papel not in ('Dono', 'Gerente') then
    raise exception 'Acesso negado: apenas Donos ou Gerentes podem gerenciar usuários.';
  end if;

  if p_papel not in ('Dono', 'Gerente', 'Funcionário', 'Caixa', 'Estoquista') then
    raise exception 'Papel inválido: %', p_papel;
  end if;

  select papel into v_target_papel_atual
  from public.usuarios_empresas
  where usuario_id = p_target_usuario_id
    and empresa_id = p_empresa_id;

  if not found then
    raise exception 'Vínculo do usuário com a empresa não encontrado.';
  end if;

  if v_caller_papel != 'Dono' then
    if v_target_papel_atual = 'Dono' or p_papel in ('Dono', 'Gerente') then
      raise exception 'Acesso negado: Gerentes não podem gerenciar Donos ou promover usuários a Dono/Gerente.';
    end if;
  end if;

  -- CORRIGIDO: antes faltava "and" e havia um alias "d." que não existia
  -- nesta query (bug de sintaxe que provavelmente quebrava em runtime).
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

-- ############################################################
-- 3) REMOVE QUALQUER POLICY EXISTENTE nas tabelas abaixo.
--    Como o histórico de migrations não é totalmente numerado/confiável,
--    não tentamos adivinhar nomes de policies antigas: consultamos o
--    catálogo (pg_policies) e removemos o que existir, de fato, hoje.
--    NÃO inclui: empresas, usuarios_empresas (fora de escopo).
-- ############################################################
do $$
declare
  r record;
  t text;
begin
  foreach t in array array[
    'produtos','categorias','clientes','vendas','venda_itens',
    'compras','compra_itens','despesas','ordens_servico','servicos',
    'notas_promissorias','pagamentos','pagamentos_maquininha',
    'auditoria','configuracoes'
  ] loop
    for r in select policyname from pg_policies where schemaname = 'public' and tablename = t loop
      execute format('drop policy if exists %I on public.%I;', r.policyname, t);
    end loop;
  end loop;
end $$;

-- ############################################################
-- 4) POLÍTICAS NOVAS — separadas por operação, com checagem de papel.
--    Isolamento entre empresas continua garantido (empresa_id in
--    minhas_empresas_ids()) e agora soma-se a checagem de papel.
-- ############################################################

-- ---------- produtos ----------
-- ver: todos os papéis · criar/editar: Dono, Gerente, Estoquista · excluir: Dono, Gerente
create policy "produtos_select_papel" on public.produtos for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));
create policy "produtos_insert_papel" on public.produtos for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista'));
create policy "produtos_update_papel" on public.produtos for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista'));
create policy "produtos_delete_papel" on public.produtos for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));

-- ---------- categorias ----------
-- ver/criar: Dono, Gerente, Estoquista · editar: Dono, Gerente · excluir: Dono
create policy "categorias_select_papel" on public.categorias for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista'));
create policy "categorias_insert_papel" on public.categorias for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista'));
create policy "categorias_update_papel" on public.categorias for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "categorias_delete_papel" on public.categorias for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');

-- ---------- clientes ----------
-- ver: todos · criar: Dono, Gerente, Caixa, Funcionário · editar/excluir: Dono, Gerente
create policy "clientes_select_papel" on public.clientes for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));
create policy "clientes_insert_papel" on public.clientes for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa','Funcionário'));
create policy "clientes_update_papel" on public.clientes for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "clientes_delete_papel" on public.clientes for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));

-- ---------- vendas ----------
-- ver: Dono, Gerente, Caixa, Funcionário · criar: Dono, Gerente, Caixa · editar/excluir: Dono, Gerente
create policy "vendas_select_papel" on public.vendas for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa','Funcionário'));
create policy "vendas_insert_papel" on public.vendas for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "vendas_update_papel" on public.vendas for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "vendas_delete_papel" on public.vendas for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));

-- ---------- venda_itens (segue as mesmas regras de vendas, via join) ----------
create policy "venda_itens_select_papel" on public.venda_itens for select to authenticated
  using (venda_id in (
    select id from public.vendas
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa','Funcionário')
  ));
create policy "venda_itens_insert_papel" on public.venda_itens for insert to authenticated
  with check (venda_id in (
    select id from public.vendas
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa')
  ));
create policy "venda_itens_update_papel" on public.venda_itens for update to authenticated
  using (venda_id in (
    select id from public.vendas
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente')
  ))
  with check (venda_id in (
    select id from public.vendas
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente')
  ));
create policy "venda_itens_delete_papel" on public.venda_itens for delete to authenticated
  using (venda_id in (
    select id from public.vendas
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente')
  ));

-- ---------- compras ----------
-- ver/criar: Dono, Gerente, Estoquista · editar: Dono, Gerente · excluir: Dono
create policy "compras_select_papel" on public.compras for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista'));
create policy "compras_insert_papel" on public.compras for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista'));
create policy "compras_update_papel" on public.compras for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "compras_delete_papel" on public.compras for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');

-- ---------- compra_itens (segue as mesmas regras de compras, via join) ----------
create policy "compra_itens_select_papel" on public.compra_itens for select to authenticated
  using (compra_id in (
    select id from public.compras
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista')
  ));
create policy "compra_itens_insert_papel" on public.compra_itens for insert to authenticated
  with check (compra_id in (
    select id from public.compras
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista')
  ));
create policy "compra_itens_update_papel" on public.compra_itens for update to authenticated
  using (compra_id in (
    select id from public.compras
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente')
  ))
  with check (compra_id in (
    select id from public.compras
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente')
  ));
create policy "compra_itens_delete_papel" on public.compra_itens for delete to authenticated
  using (compra_id in (
    select id from public.compras
    where empresa_id in (select public.minhas_empresas_ids())
      and public.meu_papel_na_empresa(empresa_id) = 'Dono'
  ));

-- ---------- despesas ----------
-- ver/criar: Dono, Gerente, Caixa (Agenda/"gasto rápido" do Caixa depende
-- disto — precisa bater com o módulo Agenda) · editar: Dono, Gerente · excluir: Dono
create policy "despesas_select_papel" on public.despesas for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "despesas_insert_papel" on public.despesas for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "despesas_update_papel" on public.despesas for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "despesas_delete_papel" on public.despesas for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');

-- ---------- ordens_servico (assistência) ----------
-- ver: todos · criar: Dono, Gerente, Estoquista, Funcionário
-- editar: Dono, Gerente, Funcionário · excluir: Dono, Gerente
create policy "ordens_servico_select_papel" on public.ordens_servico for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));
create policy "ordens_servico_insert_papel" on public.ordens_servico for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Estoquista','Funcionário'));
create policy "ordens_servico_update_papel" on public.ordens_servico for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Funcionário'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Funcionário'));
create policy "ordens_servico_delete_papel" on public.ordens_servico for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));

-- ---------- servicos (mão de obra) ----------
-- ver: Dono, Gerente, Funcionário · criar/editar: Dono, Gerente · excluir: Dono
create policy "servicos_select_papel" on public.servicos for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Funcionário'));
create policy "servicos_insert_papel" on public.servicos for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "servicos_update_papel" on public.servicos for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "servicos_delete_papel" on public.servicos for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');

-- ---------- notas_promissorias ----------
-- ver: Dono, Gerente, Caixa · criar/editar: Dono, Gerente · excluir: Dono
create policy "notas_promissorias_select_papel" on public.notas_promissorias for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "notas_promissorias_insert_papel" on public.notas_promissorias for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "notas_promissorias_update_papel" on public.notas_promissorias for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "notas_promissorias_delete_papel" on public.notas_promissorias for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');

-- ---------- pagamentos e pagamentos_maquininha ----------
-- ver/criar/editar: Dono, Gerente, Caixa · excluir: Dono
-- (Edge Functions do Mercado Pago usam service_role e não passam por RLS —
-- nenhum impacto nelas.)
create policy "pagamentos_select_papel" on public.pagamentos for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "pagamentos_insert_papel" on public.pagamentos for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "pagamentos_update_papel" on public.pagamentos for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "pagamentos_delete_papel" on public.pagamentos for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');

create policy "pagamentos_maquininha_select_papel" on public.pagamentos_maquininha for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "pagamentos_maquininha_insert_papel" on public.pagamentos_maquininha for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "pagamentos_maquininha_update_papel" on public.pagamentos_maquininha for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'))
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente','Caixa'));
create policy "pagamentos_maquininha_delete_papel" on public.pagamentos_maquininha for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');

-- ---------- auditoria (log imutável) ----------
-- inserir: qualquer papel autenticado da própria empresa (toda ação de
-- qualquer cargo gera um registro) · ver: só Dono/Gerente ·
-- editar/excluir: NINGUÉM (sem policy de update/delete = bloqueado por
-- padrão com RLS forçado; log de auditoria não deve ser alterável).
create policy "auditoria_select_papel" on public.auditoria for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) in ('Dono','Gerente'));
create policy "auditoria_insert_papel" on public.auditoria for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids()));

-- ---------- configuracoes ----------
-- ver: todos os papéis (logo/nome da loja/alerta de estoque aparecem pra
-- equipe inteira no sidebar — não é dado sensível) · criar/editar/excluir: só Dono.
-- O botão de "Configurações" (edição) já fica escondido no menu para quem
-- não é Dono/Gerente; isto aqui só garante que a leitura básica não quebra.
create policy "configuracoes_select_papel" on public.configuracoes for select to authenticated
  using (empresa_id in (select public.minhas_empresas_ids()));
create policy "configuracoes_insert_papel" on public.configuracoes for insert to authenticated
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');
create policy "configuracoes_update_papel" on public.configuracoes for update to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono')
  with check (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');
create policy "configuracoes_delete_papel" on public.configuracoes for delete to authenticated
  using (empresa_id in (select public.minhas_empresas_ids())
    and public.meu_papel_na_empresa(empresa_id) = 'Dono');
