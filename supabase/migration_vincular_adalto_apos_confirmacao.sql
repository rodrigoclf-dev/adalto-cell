-- Execute SOMENTE depois de confirmar rodrigoclferreiira@gmail.com no Supabase Auth.
-- A validação é atômica: em caso de falha, nenhum vínculo é alterado.
do $$
declare
  v_adalto uuid;
  v_operacional uuid;
  v_super uuid;
begin
  select id into v_adalto from public.empresas where nome ilike 'Adalto Cell' order by criado_em limit 1;
  select id into v_super from auth.users where lower(email) = 'rodrigoferreira9427@gmail.com';
  select id into v_operacional from auth.users
  where lower(email) = 'rodrigoclferreiira@gmail.com' and email_confirmed_at is not null;

  if v_adalto is null then raise exception 'Empresa Adalto Cell não encontrada.'; end if;
  if v_super is null then raise exception 'Conta Super Admin não encontrada no Auth.'; end if;
  if v_operacional is null then raise exception 'A conta operacional não existe ou ainda não foi confirmada.'; end if;

  -- Desenvolvedor não possui vínculo permanente nem sessão de suporte aberta.
  delete from public.usuarios_empresas where usuario_id = v_super;

  -- A conta operacional só pode ter a Adalto Cell como tenant.
  delete from public.usuarios_empresas where usuario_id = v_operacional and empresa_id <> v_adalto;
  insert into public.usuarios_empresas (usuario_id, empresa_id, papel, ativo, acesso_superadmin)
  values (v_operacional, v_adalto, 'Dono', true, false)
  on conflict (usuario_id, empresa_id)
  do update set papel = 'Dono', ativo = true, acesso_superadmin = false;
end $$;
