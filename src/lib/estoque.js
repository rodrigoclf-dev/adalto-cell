import { supabase } from "@/lib/supabase"

// ============================================================
// Camada de acesso ao módulo de Estoque.
//
// Toda escrita passa pelas RPCs:
// estoque_entrada, estoque_saida e estoque_ajuste.
//
// As RPCs já validam empresa_id, papel do usuário,
// estoque negativo e duplicidade.
// ============================================================

const ORIGENS = [
  "venda",
  "compra",
  "troca",
  "ajuste",
  "devolucao",
  "manual",
]

function mensagemErro(error) {
  if (!error) return null
  return error.message || "Erro ao movimentar estoque."
}

export async function registrarEntrada({
  produtoId,
  quantidade,
  origemTipo = "manual",
  origemId = null,
  observacao = null,
}) {
  const { error } = await supabase.rpc("estoque_entrada", {
    p_produto_id: produtoId,
    p_quantidade: quantidade,
    p_origem_tipo: origemTipo,
    p_origem_id: origemId,
    p_observacao: observacao,
  })

  return { error: mensagemErro(error) }
}

export async function registrarSaida({
  produtoId,
  quantidade,
  origemTipo = "manual",
  origemId = null,
  observacao = null,
}) {
  const { error } = await supabase.rpc("estoque_saida", {
    p_produto_id: produtoId,
    p_quantidade: quantidade,
    p_origem_tipo: origemTipo,
    p_origem_id: origemId,
    p_observacao: observacao,
  })

  return { error: mensagemErro(error) }
}

export async function registrarAjuste({
  produtoId,
  novaQuantidade,
  motivo = null,
}) {
  const { error } = await supabase.rpc("estoque_ajuste", {
    p_produto_id: produtoId,
    p_nova_qtd: novaQuantidade,
    p_motivo: motivo,
  })

  return { error: mensagemErro(error) }
}

export async function listarMovimentacoes({
  produtoId = null,
  limite = 200,
} = {}) {
  let query = supabase
    .from("estoque_movimentacoes")
    .select("*")
    .order("criado_em", { ascending: false })
    .limit(limite)

  if (produtoId) {
    query = query.eq("produto_id", produtoId)
  }

  const { data, error } = await query

  return {
    data: data ?? [],
    error: error ? mensagemErro(error) : null,
  }
}

export { ORIGENS }