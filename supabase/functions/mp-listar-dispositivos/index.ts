// Edge Function: mp-listar-dispositivos
// Lista os dispositivos Point conectados à conta do Mercado Pago da EMPRESA
// do usuário autenticado. O Access Token vem de configuracoes (por empresa),
// nunca do frontend.

import { createClient } from "npm:@supabase/supabase-js@2"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const authHeader = req.headers.get("Authorization")
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader ?? "" } } }
    )

    const { data: { user } } = await supabase.auth.getUser()
    if (!user) {
      return new Response(
        JSON.stringify({ erro: "Não autenticado." }),
        { status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const { data: vinculo, error: erroVinculo } = await supabase
      .from("usuarios_empresas")
      .select("empresa_id, empresas(status)")
      .eq("usuario_id", user.id)
      .eq("ativo", true)
      .limit(1)
      .maybeSingle()

    const empresaId = vinculo?.empresa_id
    const empresa = Array.isArray(vinculo?.empresas) ? vinculo.empresas[0] : vinculo?.empresas
    if (erroVinculo || !empresaId || empresa?.status !== "ativa") {
      return new Response(
        JSON.stringify({ erro: "Usuário sem acesso operacional a uma empresa ativa." }),
        { status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    )
    const { data: config } = await supabaseAdmin
      .from("configuracoes")
      .select("mp_mercado_pago_token")
      .eq("empresa_id", empresaId)
      .maybeSingle()

    const mpAccessToken = config?.mp_mercado_pago_token
    if (!mpAccessToken) {
      return new Response(
        JSON.stringify({
          erro: "Mercado Pago não configurado para esta empresa. Configure o Access Token em Configurações > Maquininha & Pix.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const resposta = await fetch("https://api.mercadopago.com/point/integration-api/devices", {
      headers: {
        Authorization: `Bearer ${mpAccessToken}`,
      },
    })

    const dados = await resposta.json()

    if (!resposta.ok) {
      return new Response(
        JSON.stringify({ erro: "Erro ao listar dispositivos na API da MP.", detalhe: dados }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    return new Response(
      JSON.stringify({ sucesso: true, dispositivos: dados.devices ?? dados }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    )
  } catch (erro) {
    return new Response(
      JSON.stringify({ erro: "Erro interno.", detalhe: String(erro) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    )
  }
})
