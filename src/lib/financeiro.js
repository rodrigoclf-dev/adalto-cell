import { supabase } from "@/lib/supabase"

// ============================================================
// Módulo Financeiro
//
// Reaproveita duas tabelas já existentes, sem criar nada novo:
//   - public.despesas          -> lançamentos manuais (despesa/receita)
//   - public.notas_promissorias -> contas a receber vindas de vendas parceladas
//
// Não mexe em Estoque, Vendas, Compras ou Mercado Pago.
// ============================================================

export const CATEGORIAS_FINANCEIRO = [
  "Estoque",
  "Contas",
  "Salários",
  "Impostos",
  "Serviços",
  "Vendas",
  "Retirada",
  "Outros",
]

export const FORMAS_PAGAMENTO = [
  "Dinheiro",
  "Pix",
  "Cartão",
  "Transferência",
  "Boleto",
  "Outro",
]

function mensagemErro(error) {
  if (!error) return null
  return error.message || "Erro ao acessar dados financeiros."
}

// Mesmo padrão usado em notas_promissorias: o banco só guarda
// Pendente/Pago. "Vencido" é derivado aqui, comparando com hoje.
export function statusEfetivo(status, dataVencimento) {
  if (status === "Pago") return "Pago"
  if (status === "Pendente" && dataVencimento) {
    const hoje = new Date().toISOString().slice(0, 10)
    if (dataVencimento < hoje) return "Vencido"
  }
  return "Pendente"
}

function lancamentoParaFront(row) {
  return {
    id: row.id,
    tipo: row.tipo, // "despesa" | "receita"
    descricao: row.descricao,
    valor: Number(row.valor),
    categoria: row.categoria,
    formaPagamento: row.forma_pagamento,
    dataVencimento: row.data_vencimento,
    dataPagamento: row.data_pagamento,
    status: row.status,
    statusEfetivo: statusEfetivo(row.status, row.data_vencimento),
    origemTipo: row.origem_tipo ?? null,
    origemId: row.origem_id ?? null,
    criadoEm: row.criado_em,
  }
}

// Código de erro do Postgres pra violação de índice único.
const ERRO_DUPLICADO = "23505"

// ============================================================
// Lançamento automático (venda concluída / compra registrada).
//
// Usa origem_tipo + origem_id (mesmo padrão de estoque_movimentacoes)
// pra nunca duplicar o lançamento se a operação for repetida — se já
// existir, o insert falha por causa do índice único e a função apenas
// retorna { duplicado: true }, sem erro pro chamador.
// ============================================================
export async function criarLancamentoAutomatico({
  empresaId,
  tipo, // "despesa" | "receita"
  descricao,
  valor,
  categoria,
  formaPagamento = null,
  status = "Pago", // "Pago" | "Pendente"
  dataVencimento = null,
  origemTipo, // "venda" | "compra"
  origemId, // id da venda/compra
}) {
  if (!empresaId || !origemTipo || origemId === undefined || origemId === null) {
    return { data: null, error: "Dados insuficientes para lançamento automático.", duplicado: false }
  }
  if (!valor || valor <= 0) {
    // nada a lançar (ex: venda/compra sem valor) — não é erro
    return { data: null, error: null, duplicado: false }
  }

  const { data, error } = await supabase
    .from("despesas")
    .insert({
      empresa_id: empresaId,
      tipo,
      descricao,
      valor,
      categoria,
      forma_pagamento: formaPagamento,
      data_vencimento: dataVencimento,
      status,
      data_pagamento: status === "Pago" ? new Date().toISOString() : null,
      origem_tipo: origemTipo,
      origem_id: String(origemId),
    })
    .select()
    .single()

  if (error) {
    if (error.code === ERRO_DUPLICADO) {
      // já existe lançamento para essa origem — não é erro, só ignora
      return { data: null, error: null, duplicado: true }
    }
    return { data: null, error: mensagemErro(error), duplicado: false }
  }

  return { data: lancamentoParaFront(data), error: null, duplicado: false }
}

// Usado ao excluir uma venda/compra: remove o lançamento financeiro
// correspondente, se existir, pra não deixar dado órfão no Financeiro.
export async function excluirLancamentoPorOrigem(origemTipo, origemId) {
  if (!origemTipo || origemId === undefined || origemId === null) return { error: null }

  const { error } = await supabase
    .from("despesas")
    .delete()
    .eq("origem_tipo", origemTipo)
    .eq("origem_id", String(origemId))

  return { error: mensagemErro(error) }
}

export async function listarLancamentos() {
  const { data, error } = await supabase
    .from("despesas")
    .select("*")
    .order("data_vencimento", { ascending: true, nullsFirst: false })
    .order("criado_em", { ascending: false })

  return {
    data: (data ?? []).map(lancamentoParaFront),
    error: mensagemErro(error),
  }
}

export async function criarLancamento({
  empresaId,
  tipo, // "despesa" | "receita"
  descricao,
  valor,
  categoria,
  formaPagamento = null,
  dataVencimento = null,
  jaPago = false,
}) {
  if (!empresaId) return { data: null, error: "Empresa não identificada. Faça login novamente." }

  const { data, error } = await supabase
    .from("despesas")
    .insert({
      empresa_id: empresaId,
      tipo,
      descricao,
      valor,
      categoria,
      forma_pagamento: formaPagamento,
      data_vencimento: dataVencimento,
      status: jaPago ? "Pago" : "Pendente",
      data_pagamento: jaPago ? new Date().toISOString() : null,
    })
    .select()
    .single()

  return { data: data ? lancamentoParaFront(data) : null, error: mensagemErro(error) }
}

export async function marcarLancamentoComoPago(id) {
  const { data, error } = await supabase
    .from("despesas")
    .update({ status: "Pago", data_pagamento: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single()

  return { data: data ? lancamentoParaFront(data) : null, error: mensagemErro(error) }
}

export async function excluirLancamento(id) {
  const { error } = await supabase.from("despesas").delete().eq("id", id)
  return { error: mensagemErro(error) }
}

// ---- Contas a receber vindas de vendas parceladas (somente leitura) ----
// Reaproveita a tabela notas_promissorias, já usada pela página de
// Notas Promissórias. Não escreve nada além de marcar como paga.

function parcelaParaFront(row) {
  return {
    id: row.id,
    descricao: row.nome_devedor ? `Parcela ${row.numero_parcela}/${row.total_parcelas} — ${row.nome_devedor}` : `Parcela ${row.numero_parcela}/${row.total_parcelas}`,
    valor: Number(row.valor),
    formaPagamento: row.forma_pagamento,
    dataVencimento: row.data_vencimento,
    status: row.status,
    statusEfetivo: statusEfetivo(row.status === "Pago" ? "Pago" : "Pendente", row.data_vencimento),
    origem: "nota_promissoria",
  }
}

export async function listarParcelasAReceber() {
  const { data, error } = await supabase
    .from("notas_promissorias")
    .select("id, nome_devedor, numero_parcela, total_parcelas, valor, forma_pagamento, data_vencimento, status")
    .order("data_vencimento", { ascending: true })

  return {
    data: (data ?? []).map(parcelaParaFront),
    error: mensagemErro(error),
  }
}

// ============================================================
// Filtros e resumo
// ============================================================

export function filtrarPorPeriodoEStatus(itens, { dataInicio, dataFim, status }) {
  return itens.filter((item) => {
    const data = item.dataVencimento || item.criadoEm?.slice(0, 10)

    if (dataInicio && data && data < dataInicio) return false
    if (dataFim && data && data > dataFim) return false
    if (status && status !== "todos" && item.statusEfetivo !== status) return false

    return true
  })
}

export function calcularResumo({ despesas, receitas, parcelas }) {
  const todosAPagar = despesas
  const todosAReceber = [...receitas, ...parcelas]

  const somaAbertos = (itens) =>
    itens
      .filter((i) => i.statusEfetivo !== "Pago")
      .reduce((soma, i) => soma + i.valor, 0)

  const somaPagos = (itens) =>
    itens
      .filter((i) => i.statusEfetivo === "Pago")
      .reduce((soma, i) => soma + i.valor, 0)

  return {
    totalAPagar: somaAbertos(todosAPagar),
    totalAReceber: somaAbertos(todosAReceber),
    totalPago: somaPagos(todosAPagar) + somaPagos(todosAReceber),
    totalPendente: somaAbertos(todosAPagar) + somaAbertos(todosAReceber),
  }
}

// ============================================================
// PACOTE 3 — edição, recorrência e "desfazer pagamento"
// ============================================================

/** Soma meses numa data "AAAA-MM-DD" sem pular pro mês seguinte (31/01 + 1 mês = 28/02). */
export function somarMeses(dataISO, meses) {
  const [a, m, d] = dataISO.split("-").map(Number)
  const alvo = new Date(a, m - 1 + meses, 1)
  const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate()
  alvo.setDate(Math.min(d, ultimoDia))
  return `${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(alvo.getDate()).padStart(2, "0")}`
}

/** Cria o lançamento repetido todo mês (repeticoes vezes). Só o primeiro pode já vir pago. */
export async function criarLancamentosRecorrentes({ empresaId, repeticoes = 1, dataVencimento, descricao, jaPago, ...resto }) {
  const n = Math.max(1, Math.min(60, Number(repeticoes) || 1))
  if (n === 1) {
    const r = await criarLancamento({ empresaId, descricao, dataVencimento, jaPago, ...resto })
    return { data: r.data ? [r.data] : [], error: r.error }
  }
  const base = dataVencimento || new Date().toISOString().slice(0, 10)
  const criados = []
  for (let i = 0; i < n; i++) {
    const r = await criarLancamento({
      empresaId,
      ...resto,
      descricao: `${descricao} (${i + 1}/${n})`,
      dataVencimento: somarMeses(base, i),
      jaPago: i === 0 ? jaPago : false,
    })
    if (r.error) return { data: criados, error: r.error }
    criados.push(r.data)
  }
  return { data: criados, error: null }
}

export async function editarLancamento(id, { descricao, valor, categoria, formaPagamento, dataVencimento, jaPago }) {
  const campos = {
    descricao,
    valor,
    categoria,
    forma_pagamento: formaPagamento,
    data_vencimento: dataVencimento || null,
    status: jaPago ? "Pago" : "Pendente",
  }
  if (!jaPago) campos.data_pagamento = null
  const { data: atual } = await supabase.from("despesas").select("data_pagamento").eq("id", id).maybeSingle()
  if (jaPago && !atual?.data_pagamento) campos.data_pagamento = new Date().toISOString()
  const { data, error } = await supabase.from("despesas").update(campos).eq("id", id).select().single()
  return { data: data ? lancamentoParaFront(data) : null, error: mensagemErro(error) }
}

export async function desfazerPagamento(id) {
  const { data, error } = await supabase
    .from("despesas")
    .update({ status: "Pendente", data_pagamento: null })
    .eq("id", id)
    .select()
    .single()
  return { data: data ? lancamentoParaFront(data) : null, error: mensagemErro(error) }
}
