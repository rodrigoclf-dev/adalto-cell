// Edge Function: mp-listar-dispositivos
// Lista os dispositivos Point conectados à conta do Mercado Pago do token atual.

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
    const mpAccessToken = Deno.env.get("MP_ACCESS_TOKEN")
    if (!mpAccessToken) {
      return new Response(
        JSON.stringify({ erro: "MP_ACCESS_TOKEN não configurado nos Secrets." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // Endpoint oficial do Mercado Pago para listar dispositivos Point do usuário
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