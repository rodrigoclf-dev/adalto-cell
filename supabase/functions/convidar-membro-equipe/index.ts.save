// Edge Function: convidar-membro-equipe
//
// Adiciona um membro à equipe da empresa do usuário autenticado (Dono/Gerente).
//
// Fluxo:
//   1. Valida o JWT de quem está chamando (cliente anon + Authorization).
//   2. Chama a RPC convidar_membro_empresa(nome, email, papel) usando ESSE
//      mesmo JWT — é o Postgres quem decide, com segurança, se a empresa/papel
//      do chamador permite a ação. Esta função nunca decide isso sozinha.
//   3. Se a RPC disser que o e-mail já tem conta (status "vinculado" ou
//      "atualizado"), o vínculo já foi criado no passo 2 — não precisa da
//      Admin API, retorna sucesso direto.
//   4. Se a RPC disser "convite_pendente" (e-mail sem conta no Auth), SÓ
//      AQUI usamos a service_role key (nunca exposta ao frontend) para:
//        a) supabase.auth.admin.inviteUserByEmail(...) — cria a conta e
//           dispara o e-mail de convite do próprio Supabase.
//        b) supabase.auth.admin.updateUserById(..., { app_metadata }) —
//           grava para qual empresa/papel é o convite. Usamos app_metadata
//           (não user_metadata) de propósito: só a Admin API consegue
//           escrever nele, o usuário convidado não pode alterar sozinho
//           depois de logado. Isso é o que impede alguém se autoconvidar
//           pra outra empresa editando o próprio perfil.
//   5. Quando o convidado aceitar o convite e definir senha, o app chama
//      a RPC concluir_convite_equipe() (feito em empresa-context.jsx),
//      que lê esse app_metadata e cria o vínculo em usuarios_empresas.

import { createClient } from "npm:@supabase/supabase-js@2"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const { nome, email, papel } = await req.json()

    if (!email || typeof email !== "string") {
      return new Response(JSON.stringify({ erro: "E-mail é obrigatório." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }
    if (!papel || typeof papel !== "string") {
      return new Response(JSON.stringify({ erro: "Papel é obrigatório." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // Cliente com o JWT de quem chamou — a RPC roda com a identidade e as
    // permissões desse usuário (auth.uid()), igual às outras funções do projeto.
    const authHeader = req.headers.get("Authorization")
    const supabaseAuth = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader ?? "" } } }
    )

    const { data: { user } } = await supabaseAuth.auth.getUser()
    if (!user) {
      return new Response(JSON.stringify({ erro: "Não autenticado." }), {
        status: 401,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // Passo 1: deixa o Postgres decidir tudo (empresa do chamador, permissão,
    // se o e-mail já existe). O resultado é a única fonte de verdade.
    const { data: resultado, error: erroRpc } = await supabaseAuth.rpc("convidar_membro_empresa", {
      p_nome: nome ?? null,
      p_email: email,
      p_papel: papel,
    })

    if (erroRpc) {
      return new Response(JSON.stringify({ erro: erroRpc.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    if (resultado?.status !== "convite_pendente") {
      // Usuário já existia e já foi vinculado/atualizado pela própria RPC.
      return new Response(JSON.stringify({ ...resultado, convite_enviado: false }), {
        status: 200,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // Passo 2: e-mail sem conta — SÓ AQUI usa a service_role, e só para
    // criar a conta via convite oficial do Supabase (nunca senha nem login direto).
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    )

    const origem = req.headers.get("origin")
    const redirectTo = origem ? `${origem}/redefinir-senha` : undefined

    const { data: convidado, error: erroConvite } = await supabaseAdmin.auth.admin.inviteUserByEmail(
      email,
      redirectTo ? { redirectTo } : undefined
    )

    if (erroConvite || !convidado?.user) {
      return new Response(
        JSON.stringify({ erro: erroConvite?.message ?? "Não foi possível enviar o convite." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // app_metadata só é gravável pela Admin API — o convidado não consegue
    // alterar isso sozinho depois de logado.
    const { error: erroMetadata } = await supabaseAdmin.auth.admin.updateUserById(convidado.user.id, {
      app_metadata: {
        convite_empresa_id: resultado.empresa_id,
        convite_papel: resultado.papel,
        convite_nome: nome ?? null,
      },
    })

    if (erroMetadata) {
      return new Response(JSON.stringify({ erro: erroMetadata.message }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    return new Response(
      JSON.stringify({
        status: "convite_enviado",
        usuario_id: convidado.user.id,
        empresa_id: resultado.empresa_id,
        papel: resultado.papel,
        convite_enviado: true,
        mensagem: "Convite enviado por e-mail.",
      }),
      { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    )
  } catch (err) {
    return new Response(JSON.stringify({ erro: String(err?.message ?? err) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})
