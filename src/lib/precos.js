import { supabase } from "@/lib/supabase"

// ============================================================
// Preços (Pacote 4): listas de preço, reajuste em massa e histórico.
// ============================================================

const cents = (n) => Math.round((Number(n) || 0) * 100) / 100

function erroTxt(error) {
  if (!error) return null
  if (error.code === "23505") return "Já existe uma lista com esse nome."
  return error.message || "Erro ao acessar preços."
}

function listaParaFront(row) {
  const itens = {}
  for (const i of row.lista_preco_itens ?? []) itens[i.produto_id] = Number(i.preco)
  return {
    id: row.id,
    nome: row.nome,
    ajustePercentual: Number(row.ajuste_percentual) || 0,
    ativo: row.ativo,
    itens, // { [produtoId]: preço fixo }
  }
}

export async function listarListasPreco({ soAtivas = false } = {}) {
  let q = supabase.from("listas_preco").select("*, lista_preco_itens(produto_id, preco)").order("nome")
  if (soAtivas) q = q.eq("ativo", true)
  const { data, error } = await q
  return { data: (data ?? []).map(listaParaFront), error: erroTxt(error) }
}

export async function salvarListaPreco({ empresaId, lista }) {
  const campos = {
    nome: lista.nome.trim(),
    ajuste_percentual: Number(lista.ajustePercentual) || 0,
    ativo: lista.ativo !== false,
  }
  const q = lista.id
    ? supabase.from("listas_preco").update(campos).eq("id", lista.id)
    : supabase.from("listas_preco").insert({ ...campos, empresa_id: empresaId })
  const { data, error } = await q.select("*, lista_preco_itens(produto_id, preco)").single()
  return { data: data ? listaParaFront(data) : null, error: erroTxt(error) }
}

export async function excluirListaPreco(id) {
  const { error } = await supabase.from("listas_preco").delete().eq("id", id)
  return { error: erroTxt(error) }
}

/** Preço fixo de um produto numa lista. preco null = tira o preço fixo (volta pro %). */
export async function salvarPrecoFixo({ empresaId, listaId, produtoId, preco }) {
  if (preco == null || preco === "") {
    const { error } = await supabase.from("lista_preco_itens").delete().eq("lista_id", listaId).eq("produto_id", produtoId)
    return { error: erroTxt(error) }
  }
  const { error } = await supabase
    .from("lista_preco_itens")
    .upsert({ lista_id: listaId, produto_id: produtoId, empresa_id: empresaId, preco: cents(preco) }, { onConflict: "lista_id,produto_id" })
  return { error: erroTxt(error) }
}

/** Preço de um produto numa lista: preço fixo se tiver, senão o preço normal com o ajuste %. */
export function precoNaLista(produto, lista) {
  const base = Number(produto?.preco) || 0
  if (!lista || !produto) return base
  const fixo = lista.itens?.[produto.id]
  if (fixo != null) return fixo
  return cents(base * (1 + lista.ajustePercentual / 100))
}

export async function definirListaDoCliente(clienteId, listaId) {
  const { error } = await supabase.from("clientes").update({ lista_preco_id: listaId ?? null }).eq("id", clienteId)
  return { error: erroTxt(error) }
}

// ---------------- Reajuste em massa ----------------

export const ARREDONDAMENTOS = {
  nenhum: { label: "Não arredondar", aplicar: (v) => cents(v) },
  inteiro: { label: "Real cheio (R$ 35,00)", aplicar: (v) => Math.max(0, Math.round(v)) },
  noventa: { label: "Terminar em ,90 (R$ 34,90)", aplicar: (v) => Math.max(0.9, Math.ceil(v - 0.9) + 0.9) },
  noventaNove: { label: "Terminar em ,99 (R$ 34,99)", aplicar: (v) => Math.max(0.99, Math.ceil(v - 0.99) + 0.99) },
  cinco: { label: "De 5 em 5 reais (R$ 35,00)", aplicar: (v) => Math.max(5, Math.round(v / 5) * 5) },
}

/**
 * Calcula o preço novo.
 *  modo "percentual": preço atual + X%  (X negativo = baixa)
 *  modo "margem":     preço = custo / (1 - margem%)  (margem sobre o preço de venda)
 *  modo "markup":     preço = custo * (1 + markup%)
 */
export function calcularPrecoNovo(produto, { modo, valor, arredondamento = "nenhum" }) {
  const v = Number(valor) || 0
  const custo = Number(produto.precoCusto) || 0
  let novo
  if (modo === "percentual") novo = (Number(produto.preco) || 0) * (1 + v / 100)
  else if (modo === "margem") {
    if (!custo || v >= 100) return null
    novo = custo / (1 - v / 100)
  } else if (modo === "markup") {
    if (!custo) return null
    novo = custo * (1 + v / 100)
  } else return null
  if (!(novo > 0)) return null
  const arred = ARREDONDAMENTOS[arredondamento] ?? ARREDONDAMENTOS.nenhum
  return cents(arred.aplicar(novo))
}

/** Grava os preços novos em lotes. alteracoes = [{ id, preco }] */
export async function aplicarReajuste(alteracoes, onProgresso) {
  const falhas = []
  const LOTE = 15
  for (let i = 0; i < alteracoes.length; i += LOTE) {
    const lote = alteracoes.slice(i, i + LOTE)
    const res = await Promise.all(
      lote.map((a) => supabase.from("produtos").update({ preco: a.preco }).eq("id", a.id).select("id"))
    )
    res.forEach((r, j) => {
      if (r.error || !r.data?.length) falhas.push(lote[j].id)
    })
    onProgresso?.(Math.min(i + LOTE, alteracoes.length))
  }
  return { ok: alteracoes.length - falhas.length, falhas }
}

// ---------------- Histórico ----------------

export async function listarHistoricoPrecos({ produtoId = null, limite = 200 } = {}) {
  let q = supabase
    .from("precos_historico")
    .select("id, produto_id, preco_antes, preco_depois, custo_antes, custo_depois, alterado_por, alterado_em, produtos(nome)")
    .order("alterado_em", { ascending: false })
    .limit(limite)
  if (produtoId) q = q.eq("produto_id", produtoId)
  const { data, error } = await q
  return {
    data: (data ?? []).map((r) => ({
      id: r.id,
      produtoId: r.produto_id,
      produtoNome: r.produtos?.nome ?? `Produto #${r.produto_id}`,
      precoAntes: r.preco_antes == null ? null : Number(r.preco_antes),
      precoDepois: r.preco_depois == null ? null : Number(r.preco_depois),
      custoAntes: r.custo_antes == null ? null : Number(r.custo_antes),
      custoDepois: r.custo_depois == null ? null : Number(r.custo_depois),
      alteradoPor: r.alterado_por,
      alteradoEm: r.alterado_em,
    })),
    error: erroTxt(error),
  }
}
