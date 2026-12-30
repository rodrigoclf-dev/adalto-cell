// Vendas compartilhadas entre páginas (Mão de Obra, Agenda...).
// Uma venda registrada aqui aparece em Vendas, Agenda, Financeiro e Relatórios.
import { supabase } from "@/lib/supabase"
import { registrarEntrada, registrarSaida } from "@/lib/estoque"
import { criarLancamentoAutomatico, excluirLancamentoPorOrigem } from "@/lib/financeiro"

export const LABEL_FORMA_PAGAMENTO = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  credito: "Cartão de crédito",
  debito: "Cartão de débito",
  maquininha: "Maquininha",
  fiado: "Fiado / conta",
}

/** Todas as vendas com itens e nome do cliente (o formato que Agenda/Relatórios usam). */
export async function carregarVendasCompletas() {
  const [vendasRes, clientesRes] = await Promise.all([
    supabase.from("vendas").select("*, venda_itens(*)").order("criado_em", { ascending: false }),
    supabase.from("clientes").select("id, nome"),
  ])
  if (vendasRes.error) return { data: null, erro: vendasRes.error.message }
  const nomes = new Map((clientesRes.data ?? []).map((c) => [c.id, c.nome]))
  return {
    data: vendasRes.data.map((row) => ({
      id: row.id,
      clienteId: row.cliente_id,
      clienteNome: nomes.get(row.cliente_id) ?? "Cliente removido",
      itens: (row.venda_itens ?? []).map((item) => ({
        itemId: item.id,
        produtoId: item.produto_id,
        nome: item.nome_produto,
        preco: Number(item.preco_unitario),
        custoUnitario: item.custo_unitario != null ? Number(item.custo_unitario) : 0,
        quantidade: item.quantidade,
      })),
      total: Number(row.total),
      formaPagamento: row.forma_pagamento,
      data: row.criado_em,
      ...camposExtrasDaVenda(row),
    })),
    erro: null,
  }
}

/**
 * Registra uma venda completa: venda + itens + receita no Financeiro + baixa de estoque + total do cliente.
 * itens = [{ produtoId (null p/ serviço), nome, preco, custoUnitario, quantidade }]
 */
export async function registrarVenda({ empresaId, clienteId, clienteNome, formaPagamento, itens, desconto = 0, orcamentoId = null, situacao = "concluida" }) {
  if (!empresaId) return { data: null, erro: "Empresa não identificada. Faça login novamente." }
  if (!clienteId) return { data: null, erro: "Escolha o cliente." }
  if (!itens?.length) return { data: null, erro: "Nenhum item." }
  const total = itens.reduce((s, i) => s + Number(i.preco) * Number(i.quantidade), 0)

  const { data: venda, error } = await supabase
    .from("vendas")
    .insert({
      cliente_id: clienteId, total, forma_pagamento: formaPagamento, empresa_id: empresaId,
      desconto: Math.max(0, Number(desconto) || 0), orcamento_id: orcamentoId, situacao,
    })
    .select()
    .single()
  if (error) return { data: null, erro: "Erro ao registrar a venda: " + error.message }

  const { error: erroItens } = await supabase.from("venda_itens").insert(
    itens.map((i) => ({
      venda_id: venda.id,
      produto_id: i.produtoId ?? null,
      nome_produto: i.nome,
      preco_unitario: i.preco,
      custo_unitario: i.custoUnitario ?? 0,
      quantidade: i.quantidade,
      empresa_id: empresaId,
    }))
  )
  if (erroItens) {
    // Sem itens a venda fica capenga: desfaz.
    await supabase.from("vendas").delete().eq("id", venda.id)
    return { data: null, erro: "Erro ao salvar os itens: " + erroItens.message }
  }

  const avisos = []
  const { error: erroFin } = await criarLancamentoAutomatico({
    empresaId,
    tipo: "receita",
    descricao: `Venda #${venda.id}${clienteNome ? " — " + clienteNome : ""}`,
    valor: total,
    categoria: "Vendas",
    formaPagamento: LABEL_FORMA_PAGAMENTO[formaPagamento] ?? formaPagamento,
    status: formaPagamento === "fiado" ? "Pendente" : "Pago",
    origemTipo: "venda",
    origemId: venda.id,
  })
  if (erroFin) avisos.push("não entrou no Financeiro")

  for (const i of itens) {
    if (!i.produtoId) continue
    const { error: e } = await registrarSaida({
      produtoId: i.produtoId, quantidade: i.quantidade, origemTipo: "venda",
      origemId: `${venda.id}:${i.produtoId}`, observacao: `Venda #${venda.id}`,
    })
    if (e) avisos.push(`estoque de "${i.nome}" não baixou`)
  }

  const { data: cli } = await supabase.from("clientes").select("total_compras").eq("id", clienteId).maybeSingle()
  await supabase.from("clientes").update({ total_compras: Number(cli?.total_compras ?? 0) + total }).eq("id", clienteId)

  return { data: { ...venda, total }, erro: null, avisos }
}

/** Exclui a venda desfazendo tudo: estoque volta, receita sai do Financeiro, total do cliente diminui. */
export async function excluirVendaCompleta(venda) {
  const { error } = await supabase.from("vendas").delete().eq("id", venda.id)
  if (error) return { erro: "Erro ao excluir venda: " + error.message }
  await excluirLancamentoPorOrigem("venda", venda.id)
  for (const i of venda.itens ?? []) {
    if (!i.produtoId) continue
    await registrarEntrada({
      produtoId: i.produtoId, quantidade: i.quantidade, origemTipo: "devolucao",
      origemId: `${venda.id}:${i.produtoId}`, observacao: `Estorno da venda #${venda.id} (exclusão)`,
    })
  }
  if (venda.clienteId) {
    const { data: cli } = await supabase.from("clientes").select("total_compras").eq("id", venda.clienteId).maybeSingle()
    await supabase.from("clientes").update({ total_compras: Math.max(0, Number(cli?.total_compras ?? 0) - Number(venda.total)) }).eq("id", venda.clienteId)
  }
  return { erro: null }
}

// ============================================================
// PACOTE 1 — situação da venda, cancelamento e devolução
// ============================================================

export const SITUACOES_VENDA = {
  concluida: { label: "Concluída", cor: "var(--success)" },
  aguardando_entrega: { label: "Aguardando entrega", cor: "var(--stock)" },
  entregue: { label: "Entregue", cor: "var(--signal)" },
  cancelada: { label: "Cancelada", cor: "var(--destructive)" },
  devolvida: { label: "Devolvida", cor: "var(--muted-foreground)" },
}

export const FORMAS_ESTORNO = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  cartao: "Estorno no cartão",
  credito_loja: "Crédito / vale na loja",
}

/** Campos novos da venda (situação, vendedor, desconto, devolução). Usado por todas as telas. */
export function camposExtrasDaVenda(row) {
  const total = Number(row.total ?? 0)
  const totalOriginal = row.total_original != null ? Number(row.total_original) : total
  return {
    situacao: row.situacao ?? "concluida",
    vendedorId: row.vendedor_id ?? null,
    desconto: Number(row.desconto ?? 0),
    totalOriginal,
    valorDevolvido: Math.max(0, totalOriginal - total),
    orcamentoId: row.orcamento_id ?? null,
  }
}

/** Venda que entra na conta de faturamento/ticket médio (cancelada não conta). */
export function vendaConta(venda) {
  return venda.situacao !== "cancelada"
}

export async function mudarSituacaoVenda(vendaId, situacao) {
  if (!SITUACOES_VENDA[situacao]) return { erro: "Situação inválida." }
  const { error } = await supabase.from("vendas").update({ situacao }).eq("id", vendaId)
  return { erro: error ? "Erro ao mudar a situação: " + error.message : null }
}

/**
 * Devolve itens de uma venda (ou cancela ela inteira).
 * itensDevolver = [{ itemId, produtoId, nome, preco, quantidade }] (quantidade = quanto volta)
 * Faz: registra a devolução, baixa a quantidade dos itens, diminui o total da
 * venda (o valor antigo fica em total_original), devolve o estoque, acerta o
 * Financeiro e o total gasto do cliente.
 */
export async function registrarDevolucao({ empresaId, venda, itensDevolver, motivo, formaEstorno, cancelamento = false }) {
  if (!empresaId) return { data: null, erro: "Empresa não identificada. Faça login novamente." }
  const itens = (itensDevolver ?? []).filter((i) => Number(i.quantidade) > 0)
  if (!itens.length) return { data: null, erro: "Escolha pelo menos um item pra devolver." }
  if (venda.situacao === "cancelada") return { data: null, erro: "Essa venda já foi cancelada." }

  for (const i of itens) {
    const original = venda.itens.find((v) => v.itemId === i.itemId)
    if (!original || Number(i.quantidade) > Number(original.quantidade)) {
      return { data: null, erro: `Quantidade de "${i.nome}" maior do que a vendida.` }
    }
  }

  // No cancelamento devolve o total inteiro (evita sobrar centavo de arredondamento).
  const valor = cancelamento
    ? Number(venda.total)
    : Math.round(Math.min(Number(venda.total), itens.reduce((s, i) => s + Number(i.preco) * Number(i.quantidade), 0)) * 100) / 100

  const { data: dev, error } = await supabase
    .from("devolucoes")
    .insert({
      empresa_id: empresaId,
      venda_id: venda.id,
      itens: itens.map((i) => ({ produtoId: i.produtoId ?? null, nome: i.nome, preco: Number(i.preco), quantidade: Number(i.quantidade) })),
      valor,
      motivo: motivo?.trim() || null,
      forma_estorno: formaEstorno ?? null,
      cancelamento,
    })
    .select()
    .single()
  if (error) return { data: null, erro: "Erro ao registrar a devolução: " + error.message }

  const avisos = []

  // Itens: diminui a quantidade vendida (assim relatórios e ranking ficam certos)
  const novosItens = venda.itens.map((v) => {
    const d = itens.find((i) => i.itemId === v.itemId)
    return d ? { ...v, quantidade: Number(v.quantidade) - Number(d.quantidade) } : v
  })
  for (const i of itens) {
    const novo = novosItens.find((v) => v.itemId === i.itemId)
    const { error: e } = await supabase.from("venda_itens").update({ quantidade: novo.quantidade }).eq("id", i.itemId)
    if (e) avisos.push(`item "${i.nome}" não foi atualizado`)
  }

  const novoTotal = cancelamento ? 0 : Math.max(0, Math.round((Number(venda.total) - valor) * 100) / 100)
  const tudoDevolvido = novosItens.every((v) => Number(v.quantidade) <= 0)
  const situacao = cancelamento ? "cancelada" : tudoDevolvido ? "devolvida" : venda.situacao
  const totalOriginal = venda.totalOriginal ?? venda.total
  const { error: erroVenda } = await supabase
    .from("vendas")
    .update({ total: novoTotal, total_original: totalOriginal, situacao })
    .eq("id", venda.id)
  if (erroVenda) avisos.push("o total da venda não foi atualizado")

  // Estoque volta
  for (const i of itens) {
    if (!i.produtoId) continue
    const { error: e } = await registrarEntrada({
      produtoId: i.produtoId, quantidade: Number(i.quantidade), origemTipo: "devolucao",
      origemId: `dev${dev.id}:${i.produtoId}`,
      observacao: `${cancelamento ? "Cancelamento" : "Devolução"} da venda #${venda.id}`,
    })
    if (e) avisos.push(`estoque de "${i.nome}" não voltou`)
  }

  // Financeiro: venda fiado (a receber) só diminui o valor a receber;
  // venda já paga gera uma saída de estorno (menos quando vira crédito na loja).
  const { data: receita } = await supabase
    .from("despesas")
    .select("id, valor, status")
    .eq("origem_tipo", "venda")
    .eq("origem_id", String(venda.id))
    .maybeSingle()
  if (receita && receita.status === "Pendente") {
    const { error: e } = await supabase
      .from("despesas")
      .update({ valor: Math.max(0, Number(receita.valor) - valor) })
      .eq("id", receita.id)
    if (e) avisos.push("o valor a receber no Financeiro não foi ajustado")
  } else if (formaEstorno !== "credito_loja" && valor > 0) {
    const { error: e } = await criarLancamentoAutomatico({
      empresaId,
      tipo: "despesa",
      descricao: `${cancelamento ? "Cancelamento" : "Devolução"} da venda #${venda.id}${venda.clienteNome ? " — " + venda.clienteNome : ""}`,
      valor,
      categoria: "Devoluções",
      formaPagamento: FORMAS_ESTORNO[formaEstorno] ?? formaEstorno ?? null,
      status: "Pago",
      origemTipo: "devolucao",
      origemId: dev.id,
    })
    if (e) avisos.push("o estorno não entrou no Financeiro")
  }

  if (venda.clienteId && valor > 0) {
    const { data: cli } = await supabase.from("clientes").select("total_compras").eq("id", venda.clienteId).maybeSingle()
    await supabase.from("clientes").update({ total_compras: Math.max(0, Number(cli?.total_compras ?? 0) - valor) }).eq("id", venda.clienteId)
  }

  return {
    data: { ...venda, itens: novosItens, total: novoTotal, totalOriginal, valorDevolvido: totalOriginal - novoTotal, situacao },
    erro: null,
    avisos,
  }
}

/** Histórico de devoluções de uma venda. */
export async function listarDevolucoes(vendaId) {
  const { data, error } = await supabase
    .from("devolucoes")
    .select("*")
    .eq("venda_id", vendaId)
    .order("criado_em", { ascending: false })
  return { data: data ?? [], erro: error?.message ?? null }
}
