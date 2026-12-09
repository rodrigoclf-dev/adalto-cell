// Edge Function: mp-webhook
// Recebe notificações do Mercado Pago e grava pagamentos na empresa correta.
//
// Cada empresa configura no painel do MP o webhook da própria conta apontando
// para /mp-webhook?empresa_id=<uuid-da-empresa>. Assim a função sabe qual
// empresa e qual Access Token usar (configuracoes.mp_mercado_pago_token), sem
// depender de credenciais globais nem de fallback para outras empresas.

import { createClient } from "npm:@supabase/supabase-js@2"

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
}

const STATUS_POINT = {
  approved: "approved",
  processed: "approved",
  paid: "approved",
  settled: "approved",
  pending: "pending",
  in_process: "in_process",
  authorized: "in_process",
  rejected: "rejected",
  cancelled: "cancelled",
  reversed: "cancelled",
}

// Extrai o empresa_id de uma external_reference no formato:
//   "empresa_<uuid>_venda_<id>"  (Pix criado por mp-criar-cobranca)
//   "point_<uuid>_<timestamp>"    (intenção criada por mp-cobrar-maquininha)
function extrairEmpresaIdDeRef(ref) {
  const m = String(ref ?? "").match(
    /(?:empresa|point)_([0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12})/
  )
  return m ? m[1] : null
}

// Extrai o venda_id de uma external_reference. Suporta:
//   "123"                          (formato legado)
//   "empresa_<uuid>_venda_123"     (novo formato do Pix)
// Retorna null se não houver venda associada (ex: intenção avulsa da Point).
function extrairVendaId(externalReference) {
  const s = String(externalReference ?? "")
  const m = s.match(/venda[_-]?(\d+)\s*$/)
  if (m) return Number(m[1])
  const n = Number(s)
  return Number.isNaN(n) ? null : n
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders })
  }

  try {
    const url = new URL(req.url)
    const queryTopic = url.searchParams.get("topic") || url.searchParams.get("type")
    const queryId = url.searchParams.get("id") || url.searchParams.get("data.id")

    let body = {}
    try {
      body = await req.json()
    } catch {
      // Se for IPN via GET ou POST sem JSON no corpo, body fica vazio e pegamos via query params
    }

    console.log("[mp-webhook] req recebida - query:", { queryTopic, queryId }, "body:", JSON.stringify(body))

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    )

    // Empresa dona deste webhook: vem na query (?empresa_id=) ou, se o
    // pagamento foi criado por uma das nossas funções, na external_reference.
    const empresaId =
      url.searchParams.get("empresa_id") ||
      extrairEmpresaIdDeRef(body?.external_reference) ||
      extrairEmpresaIdDeRef(body?.data?.external_reference) ||
      extrairEmpresaIdDeRef(body?.payment?.external_reference)

    // ---- TRATAMENTO IPN (GET ou query params com topic/id) ----
    const topic = queryTopic || body?.topic || body?.type
    const paymentIdStr = queryId || body?.id || body?.data?.id

    // Se for teste do IPN com ID fictício (ex: "123456"), retorna 200 pra aprovar o teste no painel da MP
    if (paymentIdStr === "123456") {
      return new Response(
        JSON.stringify({ recebido: true, teste_ipn: "ok", status: "approved" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // ---- FORMATO LEGADO DA MAQUININHA (Integrações Point) ----
    const pagamentoLegado = body?.payment ?? body?.data?.payment
    if (pagamentoLegado?.id) {
      const valorBruto = Number(body?.amount) ?? 0
      const valor = Number.isInteger(valorBruto) && valorBruto >= 100 ? valorBruto / 100 : valorBruto

      const statusNormalizado =
        STATUS_POINT[pagamentoLegado.state] ??
        STATUS_POINT[body?.state] ??
        pagamentoLegado.state ??
        "pending"

      const { error } = await supabase
        .from("pagamentos_maquininha")
        .upsert(
          {
            payment_id: String(pagamentoLegado.id),
            empresa_id: empresaId,
            status: statusNormalizado,
            status_detail: body?.state ?? pagamentoLegado.status_detail,
            metodo_pagamento: pagamentoLegado.type ?? pagamentoLegado.payment_method?.id,
            tipo_pagamento: pagamentoLegado.type ?? pagamentoLegado.payment_method?.type,
            valor,
            payload: body,
          },
          { onConflict: "payment_id" }
        )

      if (error) {
        console.error("[mp-webhook] erro ao gravar pagamento legado da Point:", error.message)
        return new Response(
          JSON.stringify({ erro: "Falha ao gravar pagamento.", detalhe: error.message }),
          { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        )
      }

      return new Response(
        JSON.stringify({ recebido: true, tipo: "maquininha", status: "ok", gravados: 1, empresa_id: empresaId }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // ---- Caminho 2: order/point ----
    const tipoNotificacao = body?.type
    if (tipoNotificacao === "order" || tipoNotificacao === "point" || topic === "merchant_order") {
      const pagamentos =
        body?.data?.transactions?.payments ??
        body?.data?.payments ??
        (paymentIdStr ? [{ id: paymentIdStr, status: body?.data?.status, amount: body?.data?.amount }] : [])

      if (!Array.isArray(pagamentos) || pagamentos.length === 0) {
        return new Response(
          JSON.stringify({ recebido: true, tipo: tipoNotificacao || topic, ignorado: "sem pagamentos" }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        )
      }

      let gravados = 0
      for (const p of pagamentos) {
        const { id: paymentId, status, status_detail, payment_method, amount } = p ?? {}
        if (!paymentId) continue

        const { error } = await supabase
          .from("pagamentos_maquininha")
          .upsert(
            {
              payment_id: String(paymentId),
              empresa_id: empresaId,
              status: STATUS_POINT[status] ?? status ?? "pending",
              status_detail: status_detail,
              metodo_pagamento: payment_method?.id ?? payment_method?.type,
              tipo_pagamento: payment_method?.type ?? payment_method?.id,
              valor: Number(amount) || 0,
              payload: body,
            },
            { onConflict: "payment_id" }
          )

        if (!error) gravados++
      }

      return new Response(
        JSON.stringify({ recebido: true, tipo: "maquininha", status: "ok", gravados, empresa_id: empresaId }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // ---- Caminho 1: type = "payment" ou topic = "payment" ----
    const targetPaymentId = paymentIdStr || (body?.type === "payment" ? body?.data?.id : null)

    if (!targetPaymentId) {
      return new Response(
        JSON.stringify({ recebido: true, ignorado: "evento sem payment_id" }),
        { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // Consultar o pagamento na API do MP exige o Access Token da empresa
    // dona do pagamento. Sem empresa identificável não há como escolher o
    // token certo — retorna erro claro (nunca usa token de outra empresa).
    if (!empresaId) {
      return new Response(
        JSON.stringify({
          erro: "Não foi possível identificar a empresa deste pagamento. Configure o webhook do MP com ?empresa_id=<uuid-da-empresa>.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const { data: config } = await supabase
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

    const resposta = await fetch(`https://api.mercadopago.com/v1/payments/${targetPaymentId}`, {
      headers: { Authorization: `Bearer ${mpAccessToken}` },
    })

    if (!resposta.ok) {
      // Se o ID for de teste ou não existir na API (ex: 123456 do painel IPN), retorna 200 para o IPN não falhar
      if (resposta.status === 404 || targetPaymentId === "123456") {
        return new Response(
          JSON.stringify({ recebido: true, aviso: "ID de pagamento não encontrado na API do MP (provavelmente teste IPN)." }),
          { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } }
        )
      }
      const detalhe = await resposta.text()
      return new Response(
        JSON.stringify({ erro: "Falha ao consultar pagamento.", detalhe }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const pagamento = await resposta.json()
    const vendaId = extrairVendaId(pagamento.external_reference)

    if (vendaId) {
      await supabase.from("pagamentos").upsert(
        {
          venda_id: vendaId,
          empresa_id: empresaId,
          gateway: "mercado_pago",
          payment_id: String(pagamento.id),
          status: pagamento.status,
          status_detail: pagamento.status_detail,
          metodo_pagamento: pagamento.payment_method_id,
          tipo_pagamento: pagamento.payment_type_id,
          valor_bruto: pagamento.transaction_amount,
          payload: pagamento,
        },
        { onConflict: "payment_id" }
      )

      if (pagamento.status === "approved") {
        await supabase.from("vendas").update({ status_pagamento: "pago" }).eq("id", vendaId)
      }

      return new Response(
        JSON.stringify({ recebido: true, tipo: "venda", status: pagamento.status, empresa_id: empresaId }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // Maquininha avulsa via API
    await supabase.from("pagamentos_maquininha").upsert(
      {
        payment_id: String(pagamento.id),
        empresa_id: empresaId,
        status: pagamento.status,
        status_detail: pagamento.status_detail,
        metodo_pagamento: pagamento.payment_method_id,
        tipo_pagamento: pagamento.payment_type_id,
        valor: pagamento.transaction_amount,
        payload: pagamento,
      },
      { onConflict: "payment_id" }
    )

    return new Response(
      JSON.stringify({ recebido: true, tipo: "maquininha", status: pagamento.status, empresa_id: empresaId }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    )
  } catch (erro) {
    return new Response(JSON.stringify({ erro: "Erro interno.", detalhe: String(erro) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})