// Orçamentos (propostas) de venda. Um orçamento aprovado vira venda com um clique.
// Desconto acima do limite do vendedor fica "aguardando liberação" até o
// Dono/Gerente liberar (o banco também confere isso, ver migration_pacote1_vendas.sql).
import { supabase } from "@/lib/supabase"
import { registrarVenda } from "@/lib/vendas"

export const SITUACOES_ORCAMENTO = {
  aberto: { label: "Em aberto", cor: "var(--signal)" },
  aguardando_liberacao: { label: "Aguardando liberação", cor: "var(--stock)" },
  aprovado: { label: "Aprovado", cor: "var(--success)" },
  recusado: { label: "Recusado", cor: "var(--destructive)" },
  convertido: { label: "Virou venda", cor: "var(--muted-foreground)" },
}

function paraFront(row) {
  return {
    id: row.id,
    clienteId: row.cliente_id,
    itens: Array.isArray(row.itens) ? row.itens : [],
    subtotal: Number(row.subtotal),
    desconto: Number(row.desconto),
    total: Number(row.total),
    validade: row.validade,
    observacao: row.observacao,
    situacao: row.situacao,
    vendaId: row.venda_id,
    vendedorId: row.vendedor_id,
    liberadoPor: row.liberado_por,
    liberadoEm: row.liberado_em,
    criadoEm: row.criado_em,
  }
}

export async function listarOrcamentos() {
  const { data, error } = await supabase.from("orcamentos").select("*").order("criado_em", { ascending: false })
  return { data: (data ?? []).map(paraFront), erro: error?.message ?? null }
}

/** itens no mesmo formato da venda: { produtoId, nome, preco (já com desconto), precoTabela, custoUnitario, quantidade } */
export async function criarOrcamento({ empresaId, clienteId, itens, subtotal, desconto, total, validade, observacao, precisaLiberacao }) {
  if (!empresaId) return { data: null, erro: "Empresa não identificada. Faça login novamente." }
  if (!itens?.length) return { data: null, erro: "Nenhum item." }
  const { data, error } = await supabase
    .from("orcamentos")
    .insert({
      empresa_id: empresaId,
      cliente_id: clienteId ?? null,
      itens,
      subtotal,
      desconto,
      total,
      validade: validade || null,
      observacao: observacao?.trim() || null,
      situacao: precisaLiberacao ? "aguardando_liberacao" : "aberto",
    })
    .select()
    .single()
  if (error) return { data: null, erro: "Erro ao salvar o orçamento: " + error.message }
  return { data: paraFront(data), erro: null }
}

export async function mudarSituacaoOrcamento(id, situacao) {
  const { data, error } = await supabase.from("orcamentos").update({ situacao }).eq("id", id).select().single()
  if (error) return { data: null, erro: error.message }
  return { data: paraFront(data), erro: null }
}

/** Só Dono/Gerente. O banco grava quem liberou e quando. */
export async function liberarDesconto(id, usuarioId) {
  const { data, error } = await supabase
    .from("orcamentos")
    .update({ liberado_por: usuarioId, situacao: "aprovado" })
    .eq("id", id)
    .select()
    .single()
  if (error) return { data: null, erro: error.message }
  return { data: paraFront(data), erro: null }
}

export async function excluirOrcamento(id) {
  const { error } = await supabase.from("orcamentos").delete().eq("id", id)
  return { erro: error ? "Erro ao excluir: " + error.message : null }
}

/** Transforma o orçamento em venda (baixa estoque, entra no Financeiro etc). */
export async function converterEmVenda({ empresaId, orcamento, clienteId, clienteNome, formaPagamento, situacao = "concluida" }) {
  if (orcamento.situacao === "convertido") return { data: null, erro: "Esse orçamento já virou venda." }
  if (orcamento.situacao === "aguardando_liberacao") return { data: null, erro: "Esse orçamento ainda precisa ser liberado pelo gerente." }
  if (orcamento.situacao === "recusado") return { data: null, erro: "Esse orçamento foi recusado." }

  const { data: venda, erro, avisos } = await registrarVenda({
    empresaId,
    clienteId,
    clienteNome,
    formaPagamento,
    itens: orcamento.itens,
    desconto: orcamento.desconto,
    orcamentoId: orcamento.id,
    situacao,
  })
  if (erro) return { data: null, erro }

  const lista = avisos ?? []
  const { data: marcado, error } = await supabase
    .from("orcamentos")
    .update({ situacao: "convertido", venda_id: venda.id, cliente_id: clienteId })
    .eq("id", orcamento.id)
    .select("id")
  if (error || !marcado?.length) lista.push("o orçamento não foi marcado como convertido (peça pro gerente marcar)")
  return { data: venda, erro: null, avisos: lista }
}
