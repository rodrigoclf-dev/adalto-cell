// Edge Function: mp-criar-cobranca
//
// Recebe um venda_id de uma venda já registrada em `vendas` e cria uma
// cobrança Pix real no Mercado Pago (Payments API) para ela.
//
// O Access Token do Mercado Pago fica em configuracoes.mp_mercado_pago_token
// (por empresa) e é buscado aqui no backend — nunca no frontend.
//
// O frontend manda só { venda_id } e recebe de volta o QR Code (copia-e-cola
// + imagem base64) pra mostrar no PixCobrancaDialog, igual já acontece hoje
// com o QR estático gerado por lib/pix.js — só que agora é uma cobrança real,
// com status que muda sozinho quando o webhook confirmar o pagamento.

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
    const { venda_id } = await req.json()

    if (!venda_id) {
      return new Response(JSON.stringify({ erro: "venda_id é obrigatório." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // A função usa service role para falar com o Mercado Pago, portanto o
    // tenant precisa ser resolvido pelo JWT antes de qualquer busca de venda.
    const authHeader = req.headers.get("Authorization")
    const supabaseAuth = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader ?? "" } } }
    )
    const { data: { user } } = await supabaseAuth.auth.getUser()
    if (!user) {
      return new Response(JSON.stringify({ erro: "Não autenticado." }), {
        status: 401, headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }
    const { data: vinculo } = await supabaseAuth
      .from("usuarios_empresas")
      .select("empresa_id, empresas(status)")
      .eq("usuario_id", user.id)
      .eq("ativo", true)
      .limit(1)
      .maybeSingle()
    const empresa = Array.isArray(vinculo?.empresas) ? vinculo.empresas[0] : vinculo?.empresas
    if (!vinculo?.empresa_id || empresa?.status !== "ativa") {
      return new Response(JSON.stringify({ erro: "Usuário sem acesso operacional a uma empresa ativa." }), {
        status: 403, headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }
    const empresaId = vinculo.empresa_id

    // SUPABASE_URL e SUPABASE_SERVICE_ROLE_KEY já vêm prontos por padrão em
    // toda Edge Function — service role ignora RLS, por isso só a função
    // (nunca o frontend) pode gravar em `pagamentos`.
    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    )

    // Busca a venda + o cliente (pra usar nome/e-mail como payer, se tiver).
    const { data: venda, error: erroVenda } = await supabase
      .from("vendas")
      .select("id, total, cliente_id, status_pagamento, empresa_id, clientes ( nome, email )")
      .eq("id", venda_id)
      .eq("empresa_id", empresaId)
      .single()

    if (erroVenda || !venda) {
      return new Response(JSON.stringify({ erro: "Venda não encontrada.", detalhe: erroVenda?.message }), {
        status: 404,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // Se já existe uma cobrança pendente/aprovada pra essa venda, devolve ela
    // em vez de criar outra — evita cobrança duplicada se o vendedor reabrir
    // o modal ou clicar duas vezes.
    const { data: pagamentoExistente } = await supabase
      .from("pagamentos")
      .select("*")
      .eq("venda_id", venda_id)
      .in("status", ["pending", "approved", "in_process"])
      .order("criado_em", { ascending: false })
      .limit(1)
      .maybeSingle()

    if (pagamentoExistente) {
      const payload = pagamentoExistente.payload as Record<string, unknown> | null
      const poi = payload?.point_of_interaction as
        | { transaction_data?: { qr_code?: string; qr_code_base64?: string; ticket_url?: string } }
        | undefined

      return new Response(
        JSON.stringify({
          reutilizada: true,
          payment_id: pagamentoExistente.payment_id,
          status: pagamentoExistente.status,
          qr_code: poi?.transaction_data?.qr_code,
          qr_code_base64: poi?.transaction_data?.qr_code_base64,
          ticket_url: poi?.transaction_data?.ticket_url,
        }),
        { headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    // Credenciais do Mercado Pago da EMPRESA da venda. O Access Token fica
    // em configuracoes.mp_mercado_pago_token (por empresa) e é buscado aqui
    // no backend — nunca é recebido do frontend nem retornado ao navegador.
    const { data: config, error: erroConfig } = await supabase
      .from("configuracoes")
      .select("mp_mercado_pago_token, nome_loja")
      .eq("empresa_id", venda.empresa_id)
      .maybeSingle()

    const mpAccessToken = config?.mp_mercado_pago_token
    if (erroConfig || !mpAccessToken) {
      return new Response(
        JSON.stringify({
          erro: "Mercado Pago não configurado para a empresa desta venda. Configure o Access Token em Configurações > Maquininha & Pix.",
        }),
        { status: 400, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const nomeLoja = config?.nome_loja?.trim() || "Loja"

    // E-mail é obrigatório pra API de Pagamentos do Mercado Pago. A maioria
    // dos clientes cadastrados não tem e-mail (é loja física), então usamos
    // um e-mail genérico de fallback quando não houver.
    const clienteInfo = Array.isArray(venda.clientes) ? venda.clientes[0] : venda.clientes
    const emailPayer = clienteInfo?.email || "cliente@exemplo.com.br"
    const nomePayer = clienteInfo?.nome || "Cliente"

    // external_reference é o que amarra o pagamento do Mercado Pago de volta
    // à venda e à empresa: é isso que o webhook vai usar pra saber qual venda
    // atualizar e qual empresa atribuir.
    const corpoPagamento = {
      transaction_amount: Number(venda.total),
      description: `Venda #${venda.id} - ${nomeLoja}`,
      payment_method_id: "pix",
      external_reference: `empresa_${venda.empresa_id}_venda_${venda.id}`,
      payer: {
        email: emailPayer,
        first_name: nomePayer.split(" ")[0],
      },
    }

    // Idempotency-Key: se essa chamada for repetida por qualquer motivo
    // (retry de rede, por ex.), o Mercado Pago não cria uma segunda cobrança
    // pra mesma venda — devolve a mesma resposta da primeira vez.
    const resposta = await fetch("https://api.mercadopago.com/v1/payments", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${mpAccessToken}`,
        "X-Idempotency-Key": `venda-${venda.id}`,
      },
      body: JSON.stringify(corpoPagamento),
    })

    const dadosMp = await resposta.json()

    if (!resposta.ok) {
      return new Response(
        JSON.stringify({ erro: "Erro ao criar cobrança no Mercado Pago.", detalhe: dadosMp }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const transactionData = dadosMp?.point_of_interaction?.transaction_data ?? {}

    // Grava a cobrança em `pagamentos` e marca a venda como pendente — a
    // partir daqui, é o webhook (Etapa 3) quem confirma o pagamento.
    const { error: erroInsert } = await supabase.from("pagamentos").insert({
      venda_id: venda.id,
      empresa_id: venda.empresa_id,
      gateway: "mercado_pago",
      payment_id: String(dadosMp.id),
      status: dadosMp.status,
      status_detail: dadosMp.status_detail,
      metodo_pagamento: dadosMp.payment_method_id,
      tipo_pagamento: dadosMp.payment_type_id,
      valor_bruto: dadosMp.transaction_amount,
      payload: dadosMp,
    })

    if (erroInsert) {
      return new Response(
        JSON.stringify({ erro: "Cobrança criada no Mercado Pago mas falhou ao salvar no banco.", detalhe: erroInsert.message }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    await supabase
      .from("vendas")
      .update({ status_pagamento: "pendente", forma_pagamento: "pix_mp" })
      .eq("id", venda.id)

    return new Response(
      JSON.stringify({
        reutilizada: false,
        payment_id: dadosMp.id,
        status: dadosMp.status,
        qr_code: transactionData.qr_code,
        qr_code_base64: transactionData.qr_code_base64,
        ticket_url: transactionData.ticket_url,
      }),
      { headers: { ...corsHeaders, "Content-Type": "application/json" } }
    )
  } catch (erro) {
    return new Response(JSON.stringify({ erro: "Erro interno.", detalhe: String(erro) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})
