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
        produtoId: item.produto_id,
        nome: item.nome_produto,
        preco: Number(item.preco_unitario),
        custoUnitario: item.custo_unitario != null ? Number(item.custo_unitario) : 0,
        quantidade: item.quantidade,
      })),
      total: Number(row.total),
      formaPagamento: row.forma_pagamento,
      data: row.criado_em,
    })),
    erro: null,
  }
}

/**
 * Registra uma venda completa: venda + itens + receita no Financeiro + baixa de estoque + total do cliente.
 * itens = [{ produtoId (null p/ serviço), nome, preco, custoUnitario, quantidade }]
 */
export async function registrarVenda({ empresaId, clienteId, clienteNome, formaPagamento, itens }) {
  if (!empresaId) return { data: null, erro: "Empresa não identificada. Faça login novamente." }
  if (!clienteId) return { data: null, erro: "Escolha o cliente." }
  if (!itens?.length) return { data: null, erro: "Nenhum item." }
  const total = itens.reduce((s, i) => s + Number(i.preco) * Number(i.quantidade), 0)

  const { data: venda, error } = await supabase
    .from("vendas")
    .insert({ cliente_id: clienteId, total, forma_pagamento: formaPagamento, empresa_id: empresaId })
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
