// Inventário: conta o estoque de verdade e acerta a diferença no sistema.
// O acerto passa pela RPC estoque_ajuste (mesma do ajuste manual), então
// fica registrado em estoque_movimentacoes com o motivo "Inventário #id".
import { supabase } from "@/lib/supabase"
import { registrarAjuste } from "@/lib/estoque"

export const SITUACOES_INVENTARIO = {
  em_contagem: { label: "Em contagem", cor: "var(--stock)" },
  finalizado: { label: "Finalizado", cor: "var(--success)" },
  cancelado: { label: "Cancelado", cor: "var(--muted-foreground)" },
}

function paraFront(row) {
  return {
    id: row.id,
    descricao: row.descricao ?? "",
    situacao: row.situacao,
    itens: Array.isArray(row.itens) ? row.itens : [],
    criadoPor: row.criado_por,
    criadoEm: row.criado_em,
    finalizadoEm: row.finalizado_em,
  }
}

export function resumoInventario(inv) {
  const contados = inv.itens.filter((i) => i.contado !== null && i.contado !== undefined && i.contado !== "")
  const comDiferenca = contados.filter((i) => Number(i.contado) !== Number(i.sistema))
  return {
    total: inv.itens.length,
    contados: contados.length,
    comDiferenca: comDiferenca.length,
    sobra: comDiferenca.reduce((s, i) => s + Math.max(0, Number(i.contado) - Number(i.sistema)), 0),
    falta: comDiferenca.reduce((s, i) => s + Math.max(0, Number(i.sistema) - Number(i.contado)), 0),
  }
}

export async function listarInventarios() {
  const { data, error } = await supabase.from("inventarios").select("*").order("criado_em", { ascending: false })
  return { data: (data ?? []).map(paraFront), erro: error?.message ?? null }
}

/** Começa uma contagem com a foto do estoque atual dos produtos escolhidos. */
export async function iniciarInventario({ empresaId, descricao, produtos }) {
  if (!empresaId) return { data: null, erro: "Empresa não identificada. Faça login novamente." }
  if (!produtos?.length) return { data: null, erro: "Nenhum produto pra contar." }
  const itens = produtos.map((p) => ({ produtoId: p.id, nome: p.nome, categoria: p.categoria ?? null, sistema: Number(p.estoque ?? 0), contado: null }))
  const { data, error } = await supabase
    .from("inventarios")
    .insert({ empresa_id: empresaId, descricao: descricao?.trim() || null, itens })
    .select()
    .single()
  if (error) return { data: null, erro: "Erro ao começar o inventário: " + error.message }
  return { data: paraFront(data), erro: null }
}

export async function salvarContagem(inv) {
  const { data, error } = await supabase.from("inventarios").update({ itens: inv.itens }).eq("id", inv.id).select().single()
  if (error) return { data: null, erro: "Erro ao salvar a contagem: " + error.message }
  return { data: paraFront(data), erro: null }
}

export async function cancelarInventario(id) {
  const { error } = await supabase.from("inventarios").update({ situacao: "cancelado" }).eq("id", id)
  return { erro: error?.message ?? null }
}

/**
 * Finaliza: pra cada produto contado com diferença, ajusta o estoque pro valor contado.
 * A diferença é aplicada em cima do estoque ATUAL (se vendeu algo durante a contagem,
 * a venda não some): novo = atual + (contado - sistema).
 */
export async function finalizarInventario({ inv, usuarioId }) {
  const contados = inv.itens.filter((i) => i.contado !== null && i.contado !== undefined && i.contado !== "")
  const comDiferenca = contados.filter((i) => Number(i.contado) !== Number(i.sistema))
  const ids = comDiferenca.map((i) => i.produtoId)

  const avisos = []
  if (ids.length) {
    const { data: atuais, error } = await supabase.from("produtos").select("id, estoque").in("id", ids)
    if (error) return { erro: "Erro ao ler o estoque atual: " + error.message }
    for (const item of comDiferenca) {
      const atual = atuais.find((p) => p.id === item.produtoId)
      if (!atual) {
        avisos.push(`"${item.nome}" não existe mais`)
        continue
      }
      const novo = Math.max(0, Number(atual.estoque) + (Number(item.contado) - Number(item.sistema)))
      const { error: e } = await registrarAjuste({
        produtoId: item.produtoId,
        novaQuantidade: novo,
        motivo: `Inventário #${inv.id}: sistema ${item.sistema}, contado ${item.contado}`,
      })
      if (e) avisos.push(`"${item.nome}": ${e}`)
    }
  }

  const { error } = await supabase
    .from("inventarios")
    .update({ itens: inv.itens, situacao: "finalizado", finalizado_por: usuarioId ?? null, finalizado_em: new Date().toISOString() })
    .eq("id", inv.id)
  if (error) avisos.push("o inventário não foi marcado como finalizado")
  return { erro: null, avisos, ajustados: comDiferenca.length }
}
