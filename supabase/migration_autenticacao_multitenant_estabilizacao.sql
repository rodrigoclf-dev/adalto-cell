-- ============================================================
-- ESTABILIZAÇÃO: cadastro pós-confirmação e isolamento multiempresa
-- Execute esta migration UMA VEZ no Supabase SQL Editor, como owner.
-- Não cria nem altera senhas do Auth.
-- ============================================================

alter table public.usuarios_empresas add column if not exists acesso_superadmin boolean not null default false;
alter table public.usuarios_empresas add column if not exists ativo boolean not null default true;
alter table public.usuarios_empresas add column if not exists papel text not null default 'Funcionário';

-- 1. Fonte única de autorização para dados operacionais.
-- Uma associação comum só concede acesso se a empresa estiver ativa.
-- Um vínculo de suporte do Super Admin é explícito e temporário.
create or replace function public.empresas_operacionais_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public
as $$
  select ue.empresa_id
  from public.usuarios_empresas ue
  join public.empresas e on e.id = ue.empresa_id
  where ue.usuario_id = auth.uid()
    and ue.ativo = true
    and (e.status = 'ativa' or (ue.acesso_superadmin = true and public.is_superadmin()));
$$;

revoke all on function public.empresas_operacionais_ids() from public, anon;
grant execute on function public.empresas_operacionais_ids() to authenticated;

-- Compatibilidade para políticas legadas: agora também respeita o status.
create or replace function public.minhas_empresas_ids()
returns setof uuid
language sql
security definer
stable
set search_path = public
as $$
  select * from public.empresas_operacionais_ids();
$$;

revoke all on function public.minhas_empresas_ids() from public, anon;
grant execute on function public.minhas_empresas_ids() to authenticated;

-- 2. Remove políticas concorrentes de tenant e aplica uma única política
-- para cada tabela operacional. WITH CHECK impede trocar empresa_id em UPDATE.
do $$
declare
  t text;
  p record;
begin
  foreach t in array array[
    'configuracoes', 'clientes', 'produtos', 'categorias', 'vendas',
    'compras', 'despesas', 'ordens_servico', 'pagamentos',
    'pagamentos_maquininha', 'auditoria', 'servicos', 'notas_promissorias'
  ] loop
    if to_regclass('public.' || t) is not null then
      execute format('alter table public.%I enable row level security', t);
      execute format('alter table public.%I force row level security', t);
      for p in
        select policyname from pg_policies
        where schemaname = 'public' and tablename = t
      loop
        execute format('drop policy if exists %I on public.%I', p.policyname, t);
      end loop;
      execute format(
        'create policy %I on public.%I for all to authenticated using (empresa_id in (select public.empresas_operacionais_ids())) with check (empresa_id in (select public.empresas_operacionais_ids()))',
        t || '_tenant_isolado', t
      );
    end if;
  end loop;
end $$;

-- Itens não podem ser acessados sem que o documento-pai seja do tenant atual.
do $$
declare
  p record;
begin
  if to_regclass('public.venda_itens') is not null then
    alter table public.venda_itens enable row level security;
    alter table public.venda_itens force row level security;
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'venda_itens' loop
      execute format('drop policy if exists %I on public.venda_itens', p.policyname);
    end loop;
    create policy venda_itens_tenant_isolado on public.venda_itens for all to authenticated
      using (venda_id in (select id from public.vendas where empresa_id in (select public.empresas_operacionais_ids())))
      with check (venda_id in (select id from public.vendas where empresa_id in (select public.empresas_operacionais_ids())));
  end if;
  if to_regclass('public.compra_itens') is not null then
    alter table public.compra_itens enable row level security;
    alter table public.compra_itens force row level security;
    for p in select policyname from pg_policies where schemaname = 'public' and tablename = 'compra_itens' loop
      execute format('drop policy if exists %I on public.compra_itens', p.policyname);
    end loop;
    create policy compra_itens_tenant_isolado on public.compra_itens for all to authenticated
      using (compra_id in (select id from public.compras where empresa_id in (select public.empresas_operacionais_ids())))
      with check (compra_id in (select id from public.compras where empresa_id in (select public.empresas_operacionais_ids())));
  end if;
end $$;

-- Empresa e associações: usuário comum só vê o próprio vínculo/empresa.
alter table public.empresas enable row level security;
alter table public.empresas force row level security;
drop policy if exists "Permitir select para membros da propria empresa" on public.empresas;
drop policy if exists empresas_membro_isolado on public.empresas;
create policy empresas_membro_isolado on public.empresas for select to authenticated
  using (id in (select empresa_id from public.usuarios_empresas where usuario_id = auth.uid() and ativo = true));

alter table public.usuarios_empresas enable row level security;
alter table public.usuarios_empresas force row level security;
drop policy if exists usuarios_empresas_select_seguro on public.usuarios_empresas;
drop policy if exists usuarios_empresas_update_proprio on public.usuarios_empresas;
create policy usuarios_empresas_proprio on public.usuarios_empresas for select to authenticated
  using (usuario_id = auth.uid());

-- 3. Finaliza o cadastro depois de o e-mail ter sido confirmado.
-- Os dados sobrevivem à confirmação porque ficam em raw_user_meta_data,
-- e não dependem de sessionStorage/localStorage do navegador.
create or replace function public.concluir_cadastro_empresa()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_metadata jsonb;
  v_nome_empresa text;
  v_nome_responsavel text;
  v_telefone text;
  v_empresa_id uuid;
begin
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select raw_user_meta_data into v_metadata
  from auth.users
  where id = v_usuario_id and email_confirmed_at is not null;
  if v_metadata is null then
    raise exception 'Confirme o e-mail antes de concluir o cadastro.';
  end if;

  if exists (select 1 from public.usuarios_empresas where usuario_id = v_usuario_id) then
    select empresa_id into v_empresa_id from public.usuarios_empresas where usuario_id = v_usuario_id limit 1;
    return jsonb_build_object('empresa_id', v_empresa_id, 'mensagem', 'Cadastro já concluído.');
  end if;

  v_nome_empresa := nullif(trim(v_metadata ->> 'nome_empresa'), '');
  v_nome_responsavel := nullif(trim(v_metadata ->> 'nome_responsavel'), '');
  v_telefone := nullif(trim(v_metadata ->> 'telefone'), '');
  if v_nome_empresa is null or char_length(v_nome_empresa) < 2 or char_length(v_nome_empresa) > 100 then
    raise exception 'Dados de cadastro da empresa ausentes ou inválidos.';
  end if;

  insert into public.empresas (nome, status, dados_responsavel)
  values (v_nome_empresa, 'pendente', jsonb_build_object('nome', coalesce(v_nome_responsavel, ''), 'telefone', coalesce(v_telefone, ''), 'email', (select email from auth.users where id = v_usuario_id)))
  returning id into v_empresa_id;

  insert into public.usuarios_empresas (usuario_id, empresa_id, papel, ativo, acesso_superadmin)
  values (v_usuario_id, v_empresa_id, 'Dono', true, false);

  insert into public.configuracoes (empresa_id, nome_loja, garantia_padrao_dias, mensagem_recibo, forma_pagamento_padrao, estoque_minimo, meta_mensal)
  values (v_empresa_id, v_nome_empresa, 90, 'Obrigado pela preferência!', 'dinheiro', 5, 0);

  return jsonb_build_object('empresa_id', v_empresa_id, 'status', 'pendente', 'mensagem', 'Cadastro recebido. Aguardando aprovação.');
end;
$$;

revoke all on function public.concluir_cadastro_empresa() from public, anon;
grant execute on function public.concluir_cadastro_empresa() to authenticated;

-- 4. Super Admin: a listagem inclui e-mail, responsável, data e status.
-- A coluna de e-mail altera o tipo de retorno da RPC anterior.
drop function if exists public.superadmin_listar_empresas();
create or replace function public.superadmin_listar_empresas()
returns table (id uuid, nome text, status text, plano text, criado_em timestamptz,
  data_vencimento timestamptz, dados_responsavel jsonb, motivo_rejeicao text, email_responsavel text)
language plpgsql security definer set search_path = public, auth
as $$
begin
  if auth.uid() is null or not public.is_superadmin() then raise exception 'Acesso negado: somente superadmins.'; end if;
  return query
  select e.id, e.nome, e.status, e.plano, e.criado_em, e.data_vencimento, e.dados_responsavel, e.motivo_rejeicao,
    coalesce(e.dados_responsavel ->> 'email', au.email)
  from public.empresas e
  left join public.usuarios_empresas ue on ue.empresa_id = e.id and ue.ativo = true and ue.acesso_superadmin = false
  left join auth.users au on au.id = ue.usuario_id
  order by e.criado_em desc;
end;
$$;

revoke all on function public.superadmin_listar_empresas() from public, anon;
grant execute on function public.superadmin_listar_empresas() to authenticated;

-- 5. Status changes are server-side only and rejection always records a reason.
create or replace function public.superadmin_atualizar_status_empresa(p_empresa_id uuid, p_novo_status text, p_motivo text default null)
returns boolean language plpgsql security definer set search_path = public
as $$
begin
  if auth.uid() is null or not public.is_superadmin() then raise exception 'Acesso negado: somente superadmins.'; end if;
  if p_novo_status not in ('pendente', 'ativa', 'rejeitada', 'bloqueada') then raise exception 'Status inválido.'; end if;
  if p_novo_status = 'rejeitada' and nullif(trim(p_motivo), '') is null then raise exception 'Informe o motivo da recusa.'; end if;
  update public.empresas set status = p_novo_status,
    motivo_rejeicao = case when p_novo_status = 'rejeitada' then trim(p_motivo) else null end
  where id = p_empresa_id;
  if not found then raise exception 'Empresa não encontrada.'; end if;
  return true;
end;
$$;

revoke all on function public.superadmin_atualizar_status_empresa(uuid, text, text) from public, anon;
grant execute on function public.superadmin_atualizar_status_empresa(uuid, text, text) to authenticated;
