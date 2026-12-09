-- ============================================================
-- MIGRATION: Prioridade do convite de equipe + categoria da empresa
-- Projeto: Adalto Cell / Site Da Loja
-- Migration NOVA e idempotente — não edita nenhuma migration antiga.
--
-- PARTE 1 — Trava de segurança contra empresa duplicada por convidado
-- ------------------------------------------------------------------
-- Mesmo com a correção no frontend (empresa-context.jsx passa a checar
-- convite ANTES de cadastro), reforçamos aqui, no banco, que quem tem um
-- convite de equipe pendente (app_metadata.convite_empresa_id) NUNCA
-- consegue criar uma empresa nova por cadastrar_nova_empresa() ou
-- concluir_cadastro_empresa() — nem por bug de frontend, nem por chamada
-- manual. app_metadata só é gravável pela Admin API (Edge Function),
-- então é uma fonte confiável para essa checagem.
--
-- PARTE 2 — Categoria/tipo da empresa
-- ------------------------------------------------------------------
-- Não existia nenhum campo de categoria/tipo em `empresas` (conferido:
-- nenhuma migration anterior cria isso). Adiciona a coluna e propaga nas
-- funções de cadastro/listagem/edição relevantes.
-- ============================================================

-- ------------------------------------------------------------
-- PARTE 1a: reforço em concluir_cadastro_empresa()
-- ------------------------------------------------------------
create or replace function public.concluir_cadastro_empresa()
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_metadata jsonb;
  v_app_metadata jsonb;
  v_nome_empresa text;
  v_nome_responsavel text;
  v_telefone text;
  v_categoria text;
  v_empresa_id uuid;
begin
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  -- Trava: usuário com convite de equipe pendente nunca cria empresa nova
  -- por aqui — precisa concluir o convite (concluir_convite_equipe()).
  select raw_app_meta_data into v_app_metadata from auth.users where id = v_usuario_id;
  if nullif(v_app_metadata ->> 'convite_empresa_id', '') is not null then
    raise exception 'Este usuário possui um convite de equipe pendente. Conclua o convite em vez de cadastrar uma nova empresa.';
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
  v_categoria := nullif(trim(v_metadata ->> 'categoria'), '');
  if v_categoria is null or v_categoria not in ('Loja', 'Assistência Técnica', 'Restaurante', 'Bar/Boteco', 'Serviços', 'Outro') then
    v_categoria := 'Outro';
  end if;

  if v_nome_empresa is null or char_length(v_nome_empresa) < 2 or char_length(v_nome_empresa) > 100 then
    raise exception 'Dados de cadastro da empresa ausentes ou inválidos.';
  end if;

  insert into public.empresas (nome, status, dados_responsavel, categoria)
  values (
    v_nome_empresa,
    'pendente',
    jsonb_build_object('nome', coalesce(v_nome_responsavel, ''), 'telefone', coalesce(v_telefone, ''), 'email', (select email from auth.users where id = v_usuario_id)),
    v_categoria
  )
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

-- ------------------------------------------------------------
-- PARTE 1b: reforço em cadastrar_nova_empresa() (fluxo antigo, sessão
-- imediata) + novo parâmetro p_categoria (com default, não quebra quem
-- ainda chamar só com os 2 argumentos antigos).
-- ------------------------------------------------------------
create or replace function public.cadastrar_nova_empresa(
  p_nome_empresa text,
  p_dados_responsavel jsonb default null,
  p_categoria text default 'Outro'
)
returns jsonb
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_usuario_id uuid;
  v_empresa_id uuid;
  v_nome_limpo text;
  v_categoria_valida text;
  v_app_metadata jsonb;
  v_resultado jsonb;
begin
  v_usuario_id := auth.uid();
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  -- Mesma trava de concluir_cadastro_empresa(): convite de equipe pendente
  -- tem prioridade sobre cadastro de empresa nova.
  select raw_app_meta_data into v_app_metadata from auth.users where id = v_usuario_id;
  if nullif(v_app_metadata ->> 'convite_empresa_id', '') is not null then
    raise exception 'Este usuário possui um convite de equipe pendente. Conclua o convite em vez de cadastrar uma nova empresa.';
  end if;

  if exists (select 1 from public.usuarios_empresas where usuario_id = v_usuario_id) then
    raise exception 'Este usuário já possui uma empresa vinculada.';
  end if;

  if p_nome_empresa is null then
    raise exception 'O nome da empresa não pode ser nulo.';
  end if;

  v_nome_limpo := trim(p_nome_empresa);
  if length(v_nome_limpo) < 2 or length(v_nome_limpo) > 100 then
    raise exception 'O nome da empresa deve ter entre 2 e 100 caracteres.';
  end if;

  v_categoria_valida := p_categoria;
  if v_categoria_valida is null or v_categoria_valida not in ('Loja', 'Assistência Técnica', 'Restaurante', 'Bar/Boteco', 'Serviços', 'Outro') then
    v_categoria_valida := 'Outro';
  end if;

  insert into public.empresas (nome, status, dados_responsavel, categoria)
  values (v_nome_limpo, 'pendente', p_dados_responsavel, v_categoria_valida)
  returning id into v_empresa_id;

  insert into public.usuarios_empresas (usuario_id, empresa_id, papel, ativo, acesso_superadmin)
  values (v_usuario_id, v_empresa_id, 'Dono', true, false);

  insert into public.configuracoes (
    empresa_id, nome_loja, garantia_padrao_dias, mensagem_recibo,
    forma_pagamento_padrao, estoque_minimo, meta_mensal
  )
  values (v_empresa_id, v_nome_limpo, 90, 'Obrigado pela preferência!', 'dinheiro', 5, 0);

  v_resultado := jsonb_build_object(
    'empresa_id', v_empresa_id,
    'status', 'pendente',
    'mensagem', 'Empresa cadastrada com sucesso. Aguardando aprovação da administração.'
  );

  return v_resultado;

exception when others then
  raise exception 'Erro ao cadastrar empresa: %', sqlerrm;
end;
$$;

revoke execute on function public.cadastrar_nova_empresa(text, jsonb, text) from public, anon;
grant execute on function public.cadastrar_nova_empresa(text, jsonb, text) to authenticated;

-- ------------------------------------------------------------
-- PARTE 2a: coluna categoria em empresas
-- Ordem segura: adiciona nullable -> preenche quem já existe -> só então
-- trava NOT NULL + DEFAULT. Assim nenhuma linha existente quebra, e nada
-- é apagado ou sobrescrito além da própria coluna nova.
-- ------------------------------------------------------------
alter table public.empresas add column if not exists categoria text;
update public.empresas set categoria = 'Outro' where categoria is null;
alter table public.empresas alter column categoria set default 'Outro';
alter table public.empresas alter column categoria set not null;

-- ------------------------------------------------------------
-- PARTE 2b: RPC para o Dono/Gerente editar a categoria da PRÓPRIA
-- empresa (empresas não tem policy de UPDATE direta — escrita só via RPC,
-- mesmo padrão do resto do projeto).
-- ------------------------------------------------------------
create or replace function public.atualizar_categoria_empresa(p_categoria text)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario_id uuid := auth.uid();
  v_empresa_id uuid;
  v_papel text;
  v_categoria_valida text;
begin
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  select ue.empresa_id, ue.papel into v_empresa_id, v_papel
  from public.usuarios_empresas ue
  where ue.usuario_id = v_usuario_id
    and ue.ativo = true
  order by ue.acesso_superadmin desc
  limit 1;

  if v_empresa_id is null then
    raise exception 'Nenhuma empresa vinculada ao usuário atual.';
  end if;

  if v_papel is null or v_papel not in ('Dono', 'Gerente') then
    raise exception 'Acesso negado: apenas Donos ou Gerentes podem alterar a categoria da empresa.';
  end if;

  v_categoria_valida := p_categoria;
  if v_categoria_valida is null or v_categoria_valida not in ('Loja', 'Assistência Técnica', 'Restaurante', 'Bar/Boteco', 'Serviços', 'Outro') then
    raise exception 'Categoria inválida: %', p_categoria;
  end if;

  update public.empresas set categoria = v_categoria_valida where id = v_empresa_id;

  return jsonb_build_object('empresa_id', v_empresa_id, 'categoria', v_categoria_valida);
end;
$$;

revoke all on function public.atualizar_categoria_empresa(text) from public, anon;
grant execute on function public.atualizar_categoria_empresa(text) to authenticated;

-- ------------------------------------------------------------
-- PARTE 2c: superadmin_listar_empresas() precisa incluir categoria.
-- Muda o formato de retorno (RETURNS TABLE), por isso dropa antes de
-- recriar — CREATE OR REPLACE não permite mudar o formato de retorno.
-- ------------------------------------------------------------
drop function if exists public.superadmin_listar_empresas();

create function public.superadmin_listar_empresas()
returns table (
  id uuid,
  nome text,
  status text,
  plano text,
  criado_em timestamptz,
  data_vencimento timestamptz,
  dados_responsavel jsonb,
  motivo_rejeicao text,
  categoria text
)
language plpgsql
security definer
set search_path = public
as $$
begin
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
    e.motivo_rejeicao,
    e.categoria
  from public.empresas e
  order by e.criado_em desc;
end;
$$;

revoke execute on function public.superadmin_listar_empresas() from public, anon;
grant execute on function public.superadmin_listar_empresas() to authenticated;
