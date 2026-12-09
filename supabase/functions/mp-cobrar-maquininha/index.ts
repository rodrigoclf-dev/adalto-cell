// Edge Function: mp-cobrar-maquininha
// Envia uma intenção de pagamento para a maquininha Point da EMPRESA do
// usuário autenticado.
//
// O Access Token do Mercado Pago vem da configuração da própria empresa
// (configuracoes.mp_mercado_pago_token), identificada pelo JWT do usuário
// via usuarios_empresas. O token NUNCA é exposto ao frontend nem recebido
// na requisição — a função busca no backend com service role.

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
    const { amount, payment_type, installments } = await req.json()

    if (!amount) {
      return new Response(
        JSON.stringify({ erro: "amount é obrigatório." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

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

    // Empresa do usuário autenticado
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

    // Credenciais da própria empresa (service role ignora RLS)
    const supabaseAdmin = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    )
    const { data: config } = await supabaseAdmin
      .from("configuracoes")
      .select("mp_mercado_pago_token, mp_device_id, nome_loja")
      .eq("empresa_id", empresaId)
      .maybeSingle()

    const mpAccessToken = config?.mp_mercado_pago_token
    const deviceId = config?.mp_device_id

    if (!mpAccessToken) {
      return new Response(
        JSON.stringify({
          erro: "Mercado Pago não configurado para esta empresa. Configure o Access Token em Configurações > Maquininha & Pix.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }
    if (!deviceId) {
      return new Response(
        JSON.stringify({
          erro: "Configure o ID da Maquininha (S/N) em Configurações > Maquininha & Pix antes de cobrar.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // Corpo da Intenção de Pagamento para a Point API (formato compatível já
    // usado antes — a lógica de pagamento foi preservada).
    const valorEmCentavos = Math.round(Number(amount) * 100)
    const nomeLoja = config?.nome_loja?.trim() || "Loja"

    const corpoIntencao: any = {
      amount: valorEmCentavos,
      description: `Venda ${nomeLoja}`,
      payment: {
        installments: Number(installments) || 1,
        type: "credit_card",
      },
      additional_info: {
        external_reference: `point_${empresaId}_${Date.now()}`,
        print_on_terminal: true,
      },
    }

    const resposta = await fetch(
      `https://api.mercadopago.com/point/integration-api/devices/${deviceId}/payment-intents`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${mpAccessToken}`,
        },
        body: JSON.stringify(corpoIntencao),
      }
    )

    const dadosMp = await resposta.json()

    console.log("[mp-cobrar-maquininha] Resposta MP:", JSON.stringify(dadosMp))

    if (!resposta.ok) {
      return new Response(
        JSON.stringify({ erro: "Falha ao enviar cobrança para a maquininha.", status: resposta.status, detalhe: dadosMp }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    return new Response(
      JSON.stringify({
        sucesso: true,
        payment_intent_id: dadosMp.id ?? dadosMp.payment_intent_id,
        status: dadosMp.status,
        detalhes: dadosMp,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    )
  } catch (erro) {
    return new Response(
      JSON.stringify({ erro: "Erro interno ao cobrar na maquininha.", detalhe: String(erro) }),
      { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
    )
  }
})
