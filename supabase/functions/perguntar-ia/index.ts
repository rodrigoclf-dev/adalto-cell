// Edge Function: perguntar-ia
//
// Recebe uma pergunta em português sobre a loja (ex: "quanto o Rodrigo já gastou"),
// busca os dados reais no banco (Supabase) e manda tudo pro Gemini montar a resposta.
//
// A chave do Gemini fica só aqui (variável de ambiente GEMINI_API_KEY), nunca no
// frontend. O frontend só manda a pergunta e recebe a resposta pronta.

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
    const { pergunta, historico } = await req.json()

    if (!pergunta || typeof pergunta !== "string") {
      return new Response(JSON.stringify({ erro: "Pergunta vazia." }), {
        status: 400,
        headers: { ...corsHeaders, "Content-Type": "application/json" },
      })
    }

    // Primeiro valida o JWT e resolve o tenant pelo cliente com RLS. A chave
    // administrativa só é usada depois, sempre filtrada pelo tenant validado.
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

    const supabase = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!
    )

    // Busca um resumo dos dados da loja. Mantemos enxuto (não manda o banco
    // inteiro) pra ficar rápido e barato.
    const [clientes, produtos, vendas, ordens, despesas] = await Promise.all([
      supabase.from("clientes").select("id, nome, telefone").eq("empresa_id", empresaId),
      supabase.from("produtos").select("id, nome, estoque, preco, preco_custo").eq("empresa_id", empresaId),
      supabase
        .from("vendas")
        .select("id, cliente_id, total, criado_em, venda_itens(quantidade, preco_unitario, nome_produto)")
        .eq("empresa_id", empresaId)
        .order("criado_em", { ascending: false })
        .limit(300),
      supabase
        .from("ordens_servico")
        .select("id, cliente_id, aparelho, status, valor_orcado, valor_final, criado_em")
        .eq("empresa_id", empresaId)
        .order("criado_em", { ascending: false })
        .limit(150),
      supabase
        .from("despesas")
        .select("id, descricao, valor, criado_em")
        .eq("empresa_id", empresaId)
        .order("criado_em", { ascending: false })
        .limit(150),
    ])

    // Mapa id -> nome do cliente, pra facilitar o Gemini cruzar as vendas
    // com o nome da pessoa (as tabelas guardam só o cliente_id).
    const nomesClientes = Object.fromEntries(
      (clientes.data ?? []).map((c) => [c.id, c.nome])
    )

    const vendasComNome = (vendas.data ?? []).map((v) => ({
      ...v,
      cliente_nome: nomesClientes[v.cliente_id] ?? "Avulsos",
    }))
    const ordensComNome = (ordens.data ?? []).map((o) => ({
      ...o,
      cliente_nome: nomesClientes[o.cliente_id] ?? "Avulsos",
    }))

    // Importante: o servidor da Edge Function roda em UTC, mas a loja é no
    // horário de Brasília (UTC-3). Se calculássemos "hoje" com UTC puro,
    // à noite (a partir de ~21h em Brasília) o servidor já entenderia que
    // é o dia seguinte, e a IA erraria vendas "de hoje". Por isso usamos o
    // fuso America/Sao_Paulo explicitamente aqui.
    const agoraBrasilia = new Date().toLocaleString("sv-SE", {
      timeZone: "America/Sao_Paulo",
    }) // formato "AAAA-MM-DD HH:mm:ss"
    const dataHojeBrasilia = agoraBrasilia.slice(0, 10)

    const manualDoSistema = `Regras de como o sistema calcula as coisas (use isso pra explicar
diferenças entre telas, se perguntarem):
- "Lucro"/"margem" de uma venda = soma de (preço de venda − custo) de cada item vendido.
- "Saldo do dia" (Dashboard) e "Lucro" (Agenda) = lucro das vendas do dia MENOS as despesas
  operacionais do dia (aluguel, contas etc., tabela despesas). Compras de estoque NÃO entram
  nessa conta: o custo de um produto comprado só afeta o lucro quando ele é vendido (já embutido
  no cálculo acima) — descontar a compra de novo seria contar o mesmo custo duas vezes.
- "Faturamento"/"total vendido" = soma do campo total das vendas, sem descontar nada (bruto).
- Ordens de serviço (assistência técnica) têm valor_orcado (o que foi combinado com o cliente
  como custo do reparo) e valor_final (o que realmente foi cobrado ao entregar).`

    const contexto = {
      data_hoje: dataHojeBrasilia,
      hora_atual_brasilia: agoraBrasilia,
      observacao_fuso:
        "Todos os campos criado_em abaixo estão em UTC. Para saber se algo é 'de hoje', converta criado_em para o fuso America/Sao_Paulo (UTC-3) e compare com data_hoje.",
      clientes: clientes.data ?? [],
      produtos: produtos.data ?? [],
      vendas_recentes: vendasComNome,
      ordens_servico_recentes: ordensComNome,
      despesas_recentes: despesas.data ?? [],
    }

    const geminiKey = Deno.env.get("GEMINI_API_KEY")
    if (!geminiKey) {
      return new Response(
        JSON.stringify({ erro: "GEMINI_API_KEY não configurada nos Secrets da função." }),
        { status: 500, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const prompt = `Você é o Ibys, o assistente da loja "Adalto Cell" (assistência técnica e venda de
celulares). Responda em português, de forma direta, natural e conversacional — como se estivesse
batendo um papo com o dono da loja, não devolvendo um relatório. Pode usar 1-2 frases a mais pra
contextualizar quando ajudar a explicar o "porquê" de um número, não só o número seco.

Use os DADOS DA LOJA e o MANUAL DO SISTEMA abaixo para responder. Se a pergunta for sobre como o
sistema calcula algo (ex: "por que o lucro está diferente aqui e ali"), explique usando o manual.
Se for sobre números (vendas, clientes, estoque, ordens de serviço, despesas), calcule usando os
dados. Só diga que não é possível responder se a informação realmente não estiver em nenhum dos
dois — e nesse caso, diga o que você teria precisado saber. Nunca invente números. Valores em
reais, formate como R$ 0,00.

IMPORTANTE SOBRE DATAS: o campo "data_hoje" já está no fuso de Brasília (America/Sao_Paulo).
Todos os timestamps "criado_em" nos dados estão em UTC — subtraia 3 horas deles (ou converta
para America/Sao_Paulo) antes de decidir se um evento é "de hoje", "de ontem" etc.

MANUAL DO SISTEMA:
${manualDoSistema}

DADOS DA LOJA:
${JSON.stringify(contexto)}`

    // Monta o histórico da conversa (se veio do frontend) + a pergunta atual,
    // pra o Ibys lembrar do que já foi perguntado nesse mesmo chat.
    const contents = [
      { role: "user", parts: [{ text: prompt }] },
      { role: "model", parts: [{ text: "Entendido! Pode perguntar." }] },
      ...(Array.isArray(historico)
        ? historico.map((m) => ({
            role: m.autor === "usuario" ? "user" : "model",
            parts: [{ text: m.texto }],
          }))
        : []),
      { role: "user", parts: [{ text: pergunta }] },
    ]

    const resposta = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-flash-latest:generateContent?key=${geminiKey}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents }),
      }
    )

    const dadosResposta = await resposta.json()

    if (!resposta.ok) {
      return new Response(
        JSON.stringify({ erro: "Erro ao consultar o Gemini.", detalhe: dadosResposta }),
        { status: 502, headers: { ...corsHeaders, "Content-Type": "application/json" } }
      )
    }

    const texto =
      dadosResposta?.candidates?.[0]?.content?.parts?.[0]?.text ??
      "Não consegui gerar uma resposta agora."

    return new Response(JSON.stringify({ resposta: texto }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  } catch (erro) {
    return new Response(JSON.stringify({ erro: "Erro interno.", detalhe: String(erro) }), {
      status: 500,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    })
  }
})
