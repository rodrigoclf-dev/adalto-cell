// Edge Function: mp-cobrar-maquininha
// Envia uma intenção de pagamento para a maquininha Point (ex: Point Smart 2)
// acender na loja e pedir o cartão do cliente (Débito, Crédito ou Pix).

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
    const { device_id, amount, payment_type, installments } = await req.json()

    if (!device_id || !amount) {
      return new Response(
        JSON.stringify({ erro: "device_id e amount são obrigatórios." }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const mpAccessToken = Deno.env.get("MP_ACCESS_TOKEN")
    if (!mpAccessToken) {
      return new Response(
        JSON.stringify({ erro: "MP_ACCESS_TOKEN não configurado nos Secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // Corpo da Intenção de Pagamento para a Point API
    // Na Point Smart 2, se enviarmos o type errado ou se o device estiver em modo PDV,
    // ele pode rejeitar. Vou usar o formato mais compatível.
    // Corpo da Intenção de Pagamento para a Point API
    // A Point do Mercado Pago exige o 'amount' em CENTAVOS (inteiro, ex: 100 = R$ 1,00)
    const valorEmCentavos = Math.round(Number(amount) * 100)

    const corpoIntencao: any = {
      amount: valorEmCentavos,
      description: "Venda Adalto Cell",
      payment: {
        installments: Number(installments) || 1,
        type: "credit_card",
      },
      additional_info: {
        external_reference: `venda-${Date.now()}`,
        print_on_terminal: true,
      },
    }

    // Endpoint oficial do Mercado Pago Point para disparar cobrança no device
    const resposta = await fetch(
      `https://api.mercadopago.com/point/integration-api/devices/${device_id}/payment-intents`,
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