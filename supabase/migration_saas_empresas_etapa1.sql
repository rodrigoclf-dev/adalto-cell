-- ============================================================
-- ETAPA 1: ESTRUTURA SAAS - EMPRESAS, APROVAÇÃO E CADASTRO SEGURO
-- Execute 1x no Supabase: Painel > SQL Editor > New query > Run
-- ============================================================

-- 1) EVOLUÇÃO DA TABELA empresas
alter table public.empresas
  add column if not exists status text not null default 'pendente',
  add column if not exists plano text default 'gratuito',
  add column if not exists data_vencimento timestamptz,
  add column if not exists dados_responsavel jsonb,
  add column if not exists motivo_rejeicao text;

-- Constraint de Status permitidos
do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'empresas_status_check'
  ) then
    alter table public.empresas
      add constraint empresas_status_check 
      check (status in ('pendente', 'ativa', 'rejeitada', 'bloqueada'));
  end if;
end $$;

-- 2) GARANTIR ADALTO CELL COMO ATIVA (Preservando ID e dados existentes)
update public.empresas 
set status = 'ativa' 
where id = 'a2848271-7844-4130-822a-c2521d268201';

-- 3) CONFIGURAÇÕES E REMOÇÃO SEGURA DE CONSTRAINTS LEGADAS DE ID=1
-- A constraint id_unico (ou similar) que forçava id = 1 é removida para permitir 
-- que novas empresas criem suas próprias linhas de configuração com IDs auto-gerados.
alter table public.configuracoes drop constraint if exists id_unico;
alter table public.configuracoes drop constraint if exists configuracoes_id_check;

-- Garante que a coluna empresa_id existe e é unique em configuracoes
alter table public.configuracoes
  add column if not exists empresa_id uuid references public.empresas(id) on delete cascade;

do $$
begin
  if not exists (
    select 1 from pg_constraint where conname = 'configuracoes_empresa_id_key'
  ) then
    alter table public.configuracoes
      add constraint configuracoes_empresa_id_key unique (empresa_id);
  end if;
end $$;

-- Sincroniza sequence de configuracoes para evitar conflitos futuros
select setval(
  pg_get_serial_sequence('public.configuracoes', 'id'), 
  coalesce((select max(id) from public.configuracoes), 1)
);

-- 4) RLS NA TABELA empresas
alter table public.empresas enable row level security;

-- Membros só podem ler o registro da própria empresa
drop policy if exists "Permitir select para membros da propria empresa" on public.empresas;
create policy "Permitir select para membros da propria empresa"
  on public.empresas for select
  to authenticated
  using (id in (
    select empresa_id from public.usuarios_empresas where usuario_id = auth.uid()
  ));

-- Nenhum usuário comum pode inserir ou atualizar empresas diretamente (proíbe alterar status por conta própria)
drop policy if exists "Permitir insert para usuarios" on public.empresas;
drop policy if exists "Permitir update para usuarios" on public.empresas;

-- 5) FUNÇÃO SEGURA DE CADASTRO DE NOVA EMPRESA (RPC)
create or replace function public.cadastrar_nova_empresa(
  p_nome_empresa text,
  p_dados_responsavel jsonb default null
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_usuario_id uuid;
  v_empresa_id uuid;
  v_nome_limpo text;
  v_resultado jsonb;
begin
  -- Validação de Autenticação
  v_usuario_id := auth.uid();
  if v_usuario_id is null then
    raise exception 'Usuário não autenticado.';
  end if;

  -- Validação de Vínculo pré-existente (1 usuário = 1 empresa no cadastro inicial)
  if exists (select 1 from public.usuarios_empresas where usuario_id = v_usuario_id) then
    raise exception 'Este usuário já possui uma empresa vinculada.';
  end if;

  -- Validação do Nome da Empresa
  if p_nome_empresa is null then
    raise exception 'O nome da empresa não pode ser nulo.';
  end if;

  v_nome_limpo := trim(p_nome_empresa);
  if length(v_nome_limpo) < 2 or length(v_nome_limpo) > 100 then
    raise exception 'O nome da empresa deve ter entre 2 e 100 caracteres.';
  end if;

  -- 1. Cria a nova empresa com status PENDENTE
  insert into public.empresas (nome, status, dados_responsavel)
  values (v_nome_limpo, 'pendente', p_dados_responsavel)
  returning id into v_empresa_id;

  -- 2. Cria o vínculo na tabela associativa
  insert into public.usuarios_empresas (usuario_id, empresa_id)
  values (v_usuario_id, v_empresa_id);

  -- 3. Cria a configuração inicial isolada (Sem copiar dados, tokens ou chaves da Adalto Cell)
  insert into public.configuracoes (
    empresa_id,
    nome_loja,
    garantia_padrao_dias,
    mensagem_recibo,
    forma_pagamento_padrao,
    estoque_minimo,
    meta_mensal
  )
  values (
    v_empresa_id,
    v_nome_limpo,
    90,
    'Obrigado pela preferência!',
    'dinheiro',
    5,
    0
  );

  -- Retorno seguro contendo apenas metadados essenciais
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

-- 6) AJUSTE DE PERMISSÕES DA RPC (Revoga de anon/public e restringe a authenticated)
revoke execute on function public.cadastrar_nova_empresa(text, jsonb) from public, anon;
grant execute on function public.cadastrar_nova_empresa(text, jsonb) to authenticated;
