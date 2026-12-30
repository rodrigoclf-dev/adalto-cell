import { supabase } from "@/lib/supabase"

// ============================================================
// Abertura e fechamento de caixa (Pacote 3)
//
// Tabelas: caixas (um turno) e caixa_movimentos (sangria/suprimento).
// O dinheiro esperado na gaveta é calculado a partir do que já existe:
//   + troco da abertura
//   + vendas em dinheiro do turno (valor original, antes de devolução)
//   - devoluções estornadas em dinheiro no turno
//   + receitas manuais recebidas em dinheiro no turno
//   - despesas pagas em dinheiro no turno (menos as de devolução, já contadas)
//   + suprimentos - sangrias
// ============================================================

function erroTxt(error) {
  return error ? error.message || "Erro ao acessar o caixa." : null
}

function caixaParaFront(row) {
  return {
    id: row.id,
    situacao: row.situacao,
    valorAbertura: Number(row.valor_abertura) || 0,
    abertoPor: row.aberto_por,
    abertoEm: row.aberto_em,
    valorEsperado: row.valor_esperado == null ? null : Number(row.valor_esperado),
    valorContado: row.valor_contado == null ? null : Number(row.valor_contado),
    resumo: row.resumo ?? null,
    observacao: row.observacao ?? "",
    fechadoPor: row.fechado_por,
    fechadoEm: row.fechado_em,
  }
}

const cents = (n) => Math.round((Number(n) || 0) * 100) / 100

export const NOMES_FORMA = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  credito: "Cartão de crédito",
  debito: "Cartão de débito",
  cartao: "Cartão",
  fiado: "Fiado",
  parcelado: "Parcelado",
  mercadopago: "Mercado Pago",
  maquininha: "Maquininha",
  outro: "Não informado",
}

export async function buscarCaixaAberto() {
  const { data, error } = await supabase
    .from("caixas")
    .select("*")
    .eq("situacao", "aberto")
    .order("aberto_em", { ascending: false })
    .limit(1)
    .maybeSingle()
  return { data: data ? caixaParaFront(data) : null, error: erroTxt(error) }
}

export async function listarCaixasFechados(limite = 30) {
  const { data, error } = await supabase
    .from("caixas")
    .select("*")
    .eq("situacao", "fechado")
    .order("fechado_em", { ascending: false })
    .limit(limite)
  return { data: (data ?? []).map(caixaParaFront), error: erroTxt(error) }
}

export async function abrirCaixa({ empresaId, valorAbertura }) {
  const { data, error } = await supabase
    .from("caixas")
    .insert({ empresa_id: empresaId, valor_abertura: cents(valorAbertura) })
    .select()
    .single()
  if (error?.code === "23505") return { data: null, error: "Já tem um caixa aberto. Atualize a página." }
  return { data: data ? caixaParaFront(data) : null, error: erroTxt(error) }
}

export async function listarMovimentos(caixaId) {
  const { data, error } = await supabase
    .from("caixa_movimentos")
    .select("*")
    .eq("caixa_id", caixaId)
    .order("criado_em", { ascending: true })
  return {
    data: (data ?? []).map((m) => ({
      id: m.id,
      tipo: m.tipo,
      valor: Number(m.valor),
      motivo: m.motivo ?? "",
      criadoEm: m.criado_em,
    })),
    error: erroTxt(error),
  }
}

export async function lancarMovimento({ empresaId, caixaId, tipo, valor, motivo }) {
  const { data, error } = await supabase
    .from("caixa_movimentos")
    .insert({ empresa_id: empresaId, caixa_id: caixaId, tipo, valor: cents(valor), motivo: motivo || null })
    .select()
    .single()
  return {
    data: data ? { id: data.id, tipo: data.tipo, valor: Number(data.valor), motivo: data.motivo ?? "", criadoEm: data.criado_em } : null,
    error: erroTxt(error),
  }
}

/** Calcula o que entrou e saiu no turno [desde, ate]. */
export async function calcularResumoCaixa({ caixa, movimentos, ate = null }) {
  const desde = caixa.abertoEm
  const limite = ate ?? new Date().toISOString()

  const [resVendas, resDev, resLanc] = await Promise.all([
    supabase
      .from("vendas")
      .select("total, total_original, forma_pagamento, situacao")
      .gte("criado_em", desde)
      .lte("criado_em", limite),
    supabase
      .from("devolucoes")
      .select("valor, forma_estorno")
      .gte("criado_em", desde)
      .lte("criado_em", limite),
    supabase
      .from("despesas")
      .select("tipo, valor, forma_pagamento, origem_tipo")
      .eq("status", "Pago")
      .gte("data_pagamento", desde)
      .lte("data_pagamento", limite),
  ])

  const erro = resVendas.error || resDev.error || resLanc.error
  if (erro) return { data: null, error: erroTxt(erro) }

  const porForma = {}
  let qtdVendas = 0
  let vendasDinheiro = 0
  for (const v of resVendas.data ?? []) {
    const forma = v.forma_pagamento || "outro"
    const original = Number(v.total_original ?? v.total) || 0
    if (forma === "dinheiro") vendasDinheiro += original
    if (v.situacao === "cancelada") continue
    qtdVendas += 1
    porForma[forma] = (porForma[forma] ?? 0) + (Number(v.total) || 0)
  }

  const devolucoesDinheiro = (resDev.data ?? [])
    .filter((d) => d.forma_estorno === "dinheiro")
    .reduce((s, d) => s + Number(d.valor || 0), 0)

  let receitasDinheiro = 0
  let despesasDinheiro = 0
  for (const l of resLanc.data ?? []) {
    if (l.forma_pagamento !== "Dinheiro") continue
    if (l.tipo === "receita" && l.origem_tipo !== "venda") receitasDinheiro += Number(l.valor || 0)
    if (l.tipo === "despesa" && l.origem_tipo !== "devolucao") despesasDinheiro += Number(l.valor || 0)
  }

  const suprimentos = movimentos.filter((m) => m.tipo === "suprimento").reduce((s, m) => s + m.valor, 0)
  const sangrias = movimentos.filter((m) => m.tipo === "sangria").reduce((s, m) => s + m.valor, 0)

  const esperado =
    caixa.valorAbertura + vendasDinheiro - devolucoesDinheiro + receitasDinheiro - despesasDinheiro + suprimentos - sangrias

  return {
    data: {
      abertura: cents(caixa.valorAbertura),
      vendasDinheiro: cents(vendasDinheiro),
      devolucoesDinheiro: cents(devolucoesDinheiro),
      receitasDinheiro: cents(receitasDinheiro),
      despesasDinheiro: cents(despesasDinheiro),
      suprimentos: cents(suprimentos),
      sangrias: cents(sangrias),
      esperado: cents(esperado),
      qtdVendas,
      totalVendido: cents(Object.values(porForma).reduce((s, n) => s + n, 0)),
      porForma: Object.fromEntries(Object.entries(porForma).map(([k, n]) => [k, cents(n)])),
    },
    error: null,
  }
}

export async function fecharCaixa({ caixa, valorContado, resumo, observacao, usuarioId }) {
  const { data, error } = await supabase
    .from("caixas")
    .update({
      situacao: "fechado",
      valor_contado: cents(valorContado),
      valor_esperado: resumo.esperado,
      resumo,
      observacao: observacao || null,
      fechado_por: usuarioId ?? null,
      fechado_em: new Date().toISOString(),
    })
    .eq("id", caixa.id)
    .eq("situacao", "aberto")
    .select()
  if (error) return { data: null, error: erroTxt(error) }
  if (!data?.length) return { data: null, error: "Esse caixa já foi fechado por outra pessoa. Atualize a página." }
  return { data: caixaParaFront(data[0]), error: null }
}
