import { useState, useEffect } from "react"
import { useSearchParams, Link } from "react-router-dom"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Search, ShoppingCart, ChevronDown, Trash2, Receipt, Printer, Wrench, MessageCircle, Zap, X, ArrowUpRight, Undo2, Ban, PackageCheck, FileText } from "lucide-react"
import { SaleFormDialog } from "@/components/sale-form-dialog"
import { VendaRapidaDialog } from "@/components/venda-rapida-dialog"
import { TrocaDialog } from "@/components/troca-dialog"
import { PixCobrancaDialog } from "@/components/pix-cobranca-dialog"
import { supabase } from "@/lib/supabase"
import { imprimirRecibo, textoRecibo } from "@/lib/recibo"
import { linkWhatsApp } from "@/lib/whatsapp"
import { useCustoVisibility } from "@/contexts/custo-visibility"
import { registrarAuditoria } from "@/lib/auditoria"
import { registrarSaida, registrarEntrada } from "@/lib/estoque"
import { criarLancamentoAutomatico, excluirLancamentoPorOrigem } from "@/lib/financeiro"
import { camposExtrasDaVenda, vendaConta, mudarSituacaoVenda, SITUACOES_VENDA } from "@/lib/vendas"
import { criarOrcamento } from "@/lib/orcamentos"
import { meuLimiteDesconto } from "@/lib/comissoes"
import { DevolucaoDialog } from "@/components/devolucao-dialog"
import { useOperador, usePermissao } from "@/contexts/operador-context"
import { MODULOS } from "@/lib/permissoes"

const LABEL_FORMA_PAGAMENTO = {
  dinheiro: "Dinheiro",
  pix: "Pix",
  credito: "Cartão de crédito",
  debito: "Cartão de débito",
  maquininha: "Maquininha",
  fiado: "Fiado / conta",
}
import { useEmpresa } from "@/contexts/empresa-context"

export const vendasIniciais = []

function statusDe(estoque) {
  if (estoque === 0) return "Esgotado"
  if (estoque <= 5) return "Estoque baixo"
  return "Em estoque"
}

export function clienteParaFront(row) {
  return {
    id: row.id,
    nome: row.nome,
    telefone: row.telefone,
    email: row.email,
    cidade: row.cidade,
    totalCompras: Number(row.total_compras),
    listaPrecoId: row.lista_preco_id ?? null,
  }
}

function produtoParaFront(row) {
  return {
    id: row.id,
    nome: row.nome,
    categoria: row.categoria,
    modelo: row.modelo,
    codigoBarras: row.codigo_barras ?? null,
    precoCusto: Number(row.preco_custo),
    preco: Number(row.preco),
    estoque: row.estoque,
    status: statusDe(row.estoque),
  }
}

export function vendaParaFront(row, clientesCarregados) {
  const cliente = clientesCarregados.find((c) => c.id === row.cliente_id)
  return {
    id: row.id,
    clienteId: row.cliente_id,
    clienteNome: cliente?.nome ?? "Cliente removido",
    itens: (row.venda_itens ?? []).map((item) => ({
      itemId: item.id,
      produtoId: item.produto_id,
      nome: item.nome_produto,
      preco: Number(item.preco_unitario),
      custoUnitario: item.custo_unitario !== null && item.custo_unitario !== undefined ? Number(item.custo_unitario) : 0,
      quantidade: item.quantidade,
    })),
    total: Number(row.total),
    formaPagamento: row.forma_pagamento,
    data: row.criado_em,
    ...camposExtrasDaVenda(row),
  }
}

function SituacaoBadge({ situacao }) {
  const s = SITUACOES_VENDA[situacao] ?? SITUACOES_VENDA.concluida
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ color: s.cor, background: `color-mix(in srgb, ${s.cor} 12%, transparent)` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: s.cor }} />
      {s.label}
    </span>
  )
}

// Lucro real de uma venda: soma (preço - custo) x quantidade de cada item
function lucroDaVenda(venda) {
  return venda.itens.reduce(
    (acc, item) => acc + (item.preco - (item.custoUnitario ?? 0)) * item.quantidade,
    0
  )
}

// Detecta se a venda veio de um conserto da Assistência (item avulso sem
// produto de estoque, nomeado "Conserto - ..." pelo assistencia.jsx).
function ehVendaDeConserto(venda) {
  return venda.itens?.some((item) => !item.produtoId && item.nome?.startsWith("Conserto"))
}

function chaveDia(iso) {
  const d = new Date(iso)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

function rotuloDia(chave) {
  const hoje = chaveDia(new Date().toISOString())
  const ontem = chaveDia(new Date(Date.now() - 86400000).toISOString())
  if (chave === hoje) return "Hoje"
  if (chave === ontem) return "Ontem"
  const [y, m, d] = chave.split("-").map(Number)
  const data = new Date(y, m - 1, d)
  const texto = data.toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "long" })
  return texto.charAt(0).toUpperCase() + texto.slice(1)
}

function formatarHora(iso) {
  return new Date(iso).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })
}

function SummaryMetric({ label, valor, detail }) {
  return (
    <div className="sales-summary-metric min-w-0">
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <p className="mt-1 font-display text-xl font-semibold tabular-nums">{valor}</p>
      <p className="mt-1.5 text-[11px] text-muted-foreground">{detail}</p>
    </div>
  )
}

function SaleEntry({ venda, onDelete, onPrint, linkZap, podeEditar, onDevolver, onCancelar, onEntregue }) {
  const [expandido, setExpandido] = useState(false)
  // Só monta os detalhes depois de abrir uma vez (lista mais leve)
  const [jaAbriu, setJaAbriu] = useState(false)
  if (expandido && !jaAbriu) setJaAbriu(true)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const { custoVisivel } = useCustoVisibility()
  const qtdItens = venda.itens.length

  return (
    <>
      <div className="sales-entry group">
        <div
          className="sales-entry-main flex cursor-pointer items-center gap-3"
          onClick={() => setExpandido((v) => !v)}
        >
          <span className="sales-entry-time shrink-0 font-mono text-[0.7rem] tabular-nums text-muted-foreground/75">
            {formatarHora(venda.data)}
          </span>

          <div className="flex min-w-0 flex-1 items-baseline gap-1.5">
            {ehVendaDeConserto(venda) && <Wrench className="h-3 w-3 shrink-0 translate-y-[1px] text-violet-400" />}
            <p className="truncate font-medium leading-tight">{venda.clienteNome}</p>
            <span className="sales-entry-items shrink-0 text-xs text-muted-foreground/80">
              · {qtdItens} {qtdItens === 1 ? "item" : "itens"}
            </span>
          </div>

          <div className="sales-entry-meta relative hidden h-6 shrink-0 items-center md:flex">
            <div className="sales-entry-badges flex items-center gap-1.5 transition-opacity duration-200 group-hover:opacity-0">
              <span className="sales-payment-badge">{LABEL_FORMA_PAGAMENTO[venda.formaPagamento] ?? "Não informado"}</span>
              <SituacaoBadge situacao={venda.situacao} />
            </div>
            <div className="sales-entry-actions pointer-events-none absolute inset-0 flex items-center gap-0.5 opacity-0 transition-opacity duration-200 group-hover:pointer-events-auto group-hover:opacity-100">
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10"
                onClick={(e) => {
                  e.stopPropagation()
                  onPrint()
                }}
              >
                <Printer className="h-3.5 w-3.5" />
              </Button>
              {linkZap && (
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-6 w-6 text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10"
                  asChild
                >
                  <a href={linkZap} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()}>
                    <MessageCircle className="h-3.5 w-3.5" />
                  </a>
                </Button>
              )}
              <Button
                variant="ghost"
                size="icon"
                className="h-6 w-6 text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                onClick={(e) => {
                  e.stopPropagation()
                  setConfirmOpen(true)
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <span className="sales-entry-value flex shrink-0 flex-col items-end whitespace-nowrap font-mono text-[0.92rem] font-semibold tabular-nums text-foreground">
            {venda.valorDevolvido > 0 && (
              <span className="text-[0.7rem] font-normal text-muted-foreground line-through">
                R$ {venda.totalOriginal.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </span>
            )}
            <span className={venda.situacao === "cancelada" ? "text-muted-foreground line-through" : ""}>
              R$ {(venda.situacao === "cancelada" ? venda.totalOriginal : venda.total).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </span>
          </span>

          <ChevronDown
            className={`h-3.5 w-3.5 shrink-0 text-muted-foreground/70 transition-transform duration-300 ${expandido ? "rotate-180" : ""}`}
          />
        </div>

        <div
          className={`sales-entry-details-wrap grid transition-[grid-template-rows] duration-350 [transition-timing-function:var(--ease-spring)] ${
            expandido ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
          }`}
        >
          <div className="overflow-hidden">
            {jaAbriu && (
            <div className="sales-entry-details space-y-1 pb-3.5">
              <div className="flex flex-wrap items-center gap-2 pb-1 md:hidden">
                <SituacaoBadge situacao={venda.situacao} />
              </div>
              {venda.itens.map((item, i) => (
                <div key={i} className="flex items-center justify-between text-xs text-muted-foreground font-mono">
                  <span>
                    {item.quantidade}x {item.nome}{" "}
                    <span className="opacity-60">
                      (custo {custoVisivel ? `R$ ${item.custoUnitario.toLocaleString("pt-BR")}` : "••••"})
                    </span>
                  </span>
                  <span className="tabular-nums">R$ {(item.preco * item.quantidade).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                </div>
              ))}
              {(venda.desconto > 0 || venda.valorDevolvido > 0) && (
                <div className="flex flex-wrap gap-x-4 pt-1 text-xs text-muted-foreground">
                  {venda.desconto > 0 && <span>Desconto: R$ {venda.desconto.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>}
                  {venda.valorDevolvido > 0 && <span>Devolvido: R$ {venda.valorDevolvido.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>}
                </div>
              )}
              {podeEditar && venda.situacao !== "cancelada" && venda.situacao !== "devolvida" && (
                <div className="flex flex-wrap items-center gap-1 pt-1.5">
                  {venda.situacao === "aguardando_entrega" && (
                    <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs text-muted-foreground" onClick={onEntregue}>
                      <PackageCheck className="h-3.5 w-3.5" />
                      Marcar como entregue
                    </Button>
                  )}
                  <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs text-muted-foreground" onClick={onDevolver}>
                    <Undo2 className="h-3.5 w-3.5" />
                    Devolução
                  </Button>
                  <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-red-500" onClick={onCancelar}>
                    <Ban className="h-3.5 w-3.5" />
                    Cancelar venda
                  </Button>
                </div>
              )}
              <div className="sales-entry-details-actions flex items-center gap-1 pt-1.5 md:hidden">
                <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs text-muted-foreground" onClick={onPrint}>
                  <Printer className="h-3.5 w-3.5" />
                  Imprimir
                </Button>
                {linkZap && (
                  <Button variant="ghost" size="sm" className="h-7 gap-1.5 px-2 text-xs text-muted-foreground" asChild>
                    <a href={linkZap} target="_blank" rel="noopener noreferrer">
                      <MessageCircle className="h-3.5 w-3.5" />
                      WhatsApp
                    </a>
                  </Button>
                )}
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-7 gap-1.5 px-2 text-xs text-muted-foreground hover:text-red-500"
                  onClick={() => setConfirmOpen(true)}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Excluir
                </Button>
              </div>
            </div>
            )}
          </div>
        </div>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir venda?</AlertDialogTitle>
            <AlertDialogDescription>
              Tem certeza que quer excluir a venda de "{venda.clienteNome}"? O estoque dos produtos
              vendidos volta e o valor sai do total gasto do cliente. Essa ação não pode ser desfeita.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              className="bg-red-500 hover:bg-red-600 text-white"
              onClick={() => onDelete(venda.id)}
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  )
}

export function Vendas({ clientes, setClientes, produtos, setProdutos, vendas, setVendas }) {
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [vendaParaCobranca, setVendaParaCobranca] = useState(null)
  const [configLoja, setConfigLoja] = useState(null)
  const [servicos, setServicos] = useState([])
  const { custoVisivel } = useCustoVisibility()
  const { empresaId } = useEmpresa()
  const [searchParams] = useSearchParams()
  const { operador } = useOperador()
  const podeEditar = usePermissao(MODULOS.VENDAS, "editar")
  const [limiteDesconto, setLimiteDesconto] = useState(0)
  const [devolucao, setDevolucao] = useState(null) // { venda, cancelamento }
  const [filtroSituacao, setFiltroSituacao] = useState("todas")
  // Mostra poucos dias por vez (com ~1000 vendas a tela travava)
  const DIAS_POR_VEZ = 7
  const [diasVisiveis, setDiasVisiveis] = useState(DIAS_POR_VEZ)
  useEffect(() => { setDiasVisiveis(DIAS_POR_VEZ) }, [busca, filtroSituacao])

  useEffect(() => {
    if (!operador) return
    meuLimiteDesconto({ empresaId, usuarioId: operador.id, papel: operador.papel }).then(setLimiteDesconto)
  }, [empresaId, operador?.id, operador?.papel])

  useEffect(() => {
    carregarTudo()
  }, [empresaId])

  // Preenche a busca quando se chega aqui a partir de um resultado da
  // busca global do topbar (/vendas?q=...).
  useEffect(() => {
    const q = searchParams.get("q")
    if (q) setBusca(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function carregarTudo() {
    setCarregando(true)

    if (!empresaId) {
      setCarregando(false)
      return
    }

    const [clientesRes, produtosRes, vendasRes, configRes, servicosRes] = await Promise.all([
      supabase.from("clientes").select("*"),
      supabase.from("produtos").select("*"),
      supabase
        .from("vendas")
        .select("*, venda_itens(*)")
        .order("criado_em", { ascending: false }),
      supabase
        .from("configuracoes")
        .select(
          "nome_loja, slogan, cidade, cnpj, chave_pix, logo_url, endereco, whatsapp, mensagem_recibo, forma_pagamento_padrao"
        )
        .eq("empresa_id", empresaId)
        .maybeSingle(),
      // Mão de obra (tabela servicos) — pra poder ser escolhida como item
      // na hora de montar uma venda. Papéis sem permissão de ver Mão de
      // Obra (Caixa/Estoquista) simplesmente recebem lista vazia aqui:
      // quem decide isso de verdade é a RLS de "servicos", igual a tudo
      // mais nessa página.
      supabase.from("servicos").select("id, nome, preco"),
    ])

    if (clientesRes.error || produtosRes.error || vendasRes.error) {
      setErro(
        clientesRes.error?.message ?? produtosRes.error?.message ?? vendasRes.error?.message
      )
      setCarregando(false)
      return
    }

    const clientesCarregados = clientesRes.data.map(clienteParaFront)
    const produtosCarregados = produtosRes.data.map(produtoParaFront)

    setClientes(clientesCarregados)
    setProdutos(produtosCarregados)
    setVendas(vendasRes.data.map((row) => vendaParaFront(row, clientesCarregados)))
    setServicos(
      servicosRes.error
        ? []
        : (servicosRes.data ?? []).map((s) => ({ id: s.id, nome: s.nome, preco: Number(s.preco) }))
    )

    if (!configRes.error && configRes.data) {
      setConfigLoja({
        nomeLoja: configRes.data.nome_loja,
        slogan: configRes.data.slogan,
        cidade: configRes.data.cidade,
        cnpj: configRes.data.cnpj,
        chavePix: configRes.data.chave_pix,
        logoUrl: configRes.data.logo_url,
        endereco: configRes.data.endereco,
        whatsapp: configRes.data.whatsapp,
        mensagemRecibo: configRes.data.mensagem_recibo,
        formaPagamentoPadrao: configRes.data.forma_pagamento_padrao,
      })
    }

    setErro(null)
    setCarregando(false)
  }

  async function handleAddSale(novaVenda) {
    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return
    }

    const { data: vendaCriada, error: erroVenda } = await supabase
      .from("vendas")
      .insert({
        cliente_id: novaVenda.clienteId,
        total: novaVenda.total,
        forma_pagamento: novaVenda.formaPagamento,
        empresa_id: empresaId,
        desconto: novaVenda.desconto ?? 0,
        situacao: novaVenda.situacao ?? "concluida",
      })
      .select()
      .single()

    if (erroVenda) {
      alert("Erro ao registrar venda: " + erroVenda.message)
      return
    }

    const itensParaBanco = novaVenda.itens.map((item) => ({
      venda_id: vendaCriada.id,
      produto_id: item.produtoId,
      nome_produto: item.nome,
      preco_unitario: item.preco,
      custo_unitario: item.custoUnitario,
      quantidade: item.quantidade,
      empresa_id: empresaId,
    }))

    const { data: itensSalvos, error: erroItens } = await supabase.from("venda_itens").insert(itensParaBanco).select("id")

    if (erroItens) {
      alert("Erro ao salvar itens da venda: " + erroItens.message)
      return
    }

    // gera automaticamente a receita/conta a receber no Financeiro
    // (Pago se foi recebido na hora, Pendente se for fiado). Não bloqueia
    // a venda se falhar — só registra no console.
    const { error: erroFinanceiro } = await criarLancamentoAutomatico({
      empresaId,
      tipo: "receita",
      descricao: `Venda #${vendaCriada.id}${novaVenda.clienteNome ? " — " + novaVenda.clienteNome : ""}`,
      valor: Number(vendaCriada.total),
      categoria: "Vendas",
      formaPagamento: LABEL_FORMA_PAGAMENTO[novaVenda.formaPagamento] ?? novaVenda.formaPagamento,
      status: novaVenda.formaPagamento === "fiado" ? "Pendente" : "Pago",
      origemTipo: "venda",
      origemId: vendaCriada.id,
    })
    if (erroFinanceiro) {
      console.error("Erro ao gerar receita no financeiro:", erroFinanceiro)
    }

    for (const item of novaVenda.itens) {
      if (!item.produtoId) continue // se for o item descritivo de troca, não mexe em estoque

      const { error: erroEstoque } = await registrarSaida({
        produtoId: item.produtoId,
        quantidade: item.quantidade,
        origemTipo: "venda",
        origemId: `${vendaCriada.id}:${item.produtoId}`,
        observacao: `Venda #${vendaCriada.id}`,
      })

      if (erroEstoque) {
        console.error("Erro ao movimentar estoque da venda:", erroEstoque)
        alert(`Venda registrada, mas o estoque não pôde ser atualizado para "${item.nome}": ${erroEstoque}`)
        continue
      }

      setProdutos((prev) =>
        prev.map((p) =>
          p.id === item.produtoId
            ? { ...p, estoque: p.estoque - item.quantidade, status: statusDe(p.estoque - item.quantidade) }
            : p
        )
      )
    }

    const clienteAtual = clientes.find((c) => c.id === novaVenda.clienteId)
    const novoTotalCompras = (clienteAtual?.totalCompras ?? 0) + novaVenda.total

    await supabase
      .from("clientes")
      .update({ total_compras: novoTotalCompras })
      .eq("id", novaVenda.clienteId)

    setClientes((prev) =>
      prev.map((c) => (c.id === novaVenda.clienteId ? { ...c, totalCompras: novoTotalCompras } : c))
    )

    setVendas((prev) => [
      {
        id: vendaCriada.id,
        clienteId: vendaCriada.cliente_id,
        clienteNome: clienteAtual?.nome ?? novaVenda.clienteNome,
        formaPagamento: novaVenda.formaPagamento,
        itens: novaVenda.itens.map((item, i) => ({ ...item, itemId: itensSalvos?.[i]?.id })),
        total: Number(vendaCriada.total),
        data: vendaCriada.criado_em,
        ...camposExtrasDaVenda(vendaCriada),
      },
      ...prev,
    ])

    setVendaParaCobranca({
      id: vendaCriada.id,
      total: Number(vendaCriada.total),
      clienteNome: clienteAtual?.nome ?? novaVenda.clienteNome,
      itens: novaVenda.itens,
      data: vendaCriada.criado_em,
    })
  }

  // Desconto passou do limite: salva como orçamento aguardando o gerente liberar.
  async function handlePedirLiberacao(dados) {
    const { data, erro } = await criarOrcamento({
      empresaId,
      clienteId: dados.clienteId,
      itens: dados.itens,
      subtotal: dados.subtotal,
      desconto: dados.desconto,
      total: dados.total,
      observacao: dados.situacao === "aguardando_entrega" ? "Entregar depois" : null,
      precisaLiberacao: true,
    })
    if (erro) {
      alert(erro)
      return
    }
    alert(`Orçamento #${data.id} enviado pro gerente liberar o desconto. Depois é só abrir Orçamentos e transformar em venda.`)
  }

  async function handleEntregue(venda) {
    const { erro } = await mudarSituacaoVenda(venda.id, "entregue")
    if (erro) {
      alert(erro)
      return
    }
    setVendas((prev) => prev.map((v) => (v.id === venda.id ? { ...v, situacao: "entregue" } : v)))
  }

  function handleDevolucaoConcluida(vendaAtualizada) {
    setVendas((prev) => prev.map((v) => (v.id === vendaAtualizada.id ? vendaAtualizada : v)))
    for (const item of devolucao?.venda?.itens ?? []) {
      const novo = vendaAtualizada.itens.find((i) => i.itemId === item.itemId)
      const voltou = Number(item.quantidade) - Number(novo?.quantidade ?? item.quantidade)
      if (!item.produtoId || voltou <= 0) continue
      setProdutos((prev) =>
        prev.map((p) => (p.id === item.produtoId ? { ...p, estoque: p.estoque + voltou, status: statusDe(p.estoque + voltou) } : p))
      )
    }
    const valor = Number(devolucao?.venda?.total ?? 0) - Number(vendaAtualizada.total)
    if (valor > 0) {
      setClientes((prev) =>
        prev.map((c) => (c.id === vendaAtualizada.clienteId ? { ...c, totalCompras: Math.max(0, c.totalCompras - valor) } : c))
      )
    }
  }

  async function handleDeleteSale(id) {
    const venda = vendas.find((v) => v.id === id)
    if (!venda) return

    const { error } = await supabase.from("vendas").delete().eq("id", id)
    if (error) {
      alert("Erro ao excluir venda: " + error.message)
      return
    }

    // remove a receita gerada automaticamente pra essa venda, se existir
    const { error: erroFinanceiro } = await excluirLancamentoPorOrigem("venda", id)
    if (erroFinanceiro) {
      console.error("Erro ao remover receita da venda excluída:", erroFinanceiro)
    }

    registrarAuditoria({
      acao: "excluir",
      entidade: "venda",
      entidadeId: id,
      entidadeNome: `Venda de ${venda.clienteNome} — R$ ${Number(venda.total).toLocaleString("pt-BR")}`,
    })

    for (const item of venda.itens) {
      if (!item.produtoId) continue

      const { error: erroEstoque } = await registrarEntrada({
        produtoId: item.produtoId,
        quantidade: item.quantidade,
        origemTipo: "devolucao",
        origemId: `${id}:${item.produtoId}`,
        observacao: `Estorno da venda #${id} (exclusão)`,
      })

      if (erroEstoque) {
        console.error("Erro ao estornar estoque da venda excluída:", erroEstoque)
        continue
      }

      setProdutos((prev) =>
        prev.map((p) =>
          p.id === item.produtoId
            ? { ...p, estoque: p.estoque + item.quantidade, status: statusDe(p.estoque + item.quantidade) }
            : p
        )
      )
    }

    const clienteAtual = clientes.find((c) => c.id === venda.clienteId)
    if (clienteAtual) {
      const novoTotalCompras = Math.max(0, clienteAtual.totalCompras - venda.total)
      await supabase.from("clientes").update({ total_compras: novoTotalCompras }).eq("id", venda.clienteId)
      setClientes((prev) =>
        prev.map((c) => (c.id === venda.clienteId ? { ...c, totalCompras: novoTotalCompras } : c))
      )
    }

    setVendas((prev) => prev.filter((v) => v.id !== id))
  }

  const vendasFiltradas = vendas.filter(
    (v) =>
      v.clienteNome.toLowerCase().includes(busca.toLowerCase()) &&
      (filtroSituacao === "todas" || (v.situacao ?? "concluida") === filtroSituacao)
  )

  const vendasValidas = vendas.filter(vendaConta)
  const totalVendido = vendasValidas.reduce((acc, v) => acc + v.total, 0)
  const lucroTotal = vendasValidas.reduce((acc, v) => acc + lucroDaVenda(v), 0)
  const ticketMedio = vendasValidas.length > 0 ? totalVendido / vendasValidas.length : 0
  const contagemSituacao = vendas.reduce((acc, v) => {
    const s = v.situacao ?? "concluida"
    acc[s] = (acc[s] ?? 0) + 1
    return acc
  }, {})

  const gruposMap = vendasFiltradas
    .slice()
    .sort((a, b) => new Date(b.data) - new Date(a.data))
    .reduce((acc, venda) => {
      const chave = chaveDia(venda.data)
      if (!acc[chave]) acc[chave] = []
      acc[chave].push(venda)
      return acc
    }, {})
  const chavesDias = Object.keys(gruposMap).sort((a, b) => b.localeCompare(a))
  const diasMostrados = chavesDias.slice(0, diasVisiveis)
  const vendasEscondidas = chavesDias.slice(diasVisiveis).reduce((s, k) => s + gruposMap[k].length, 0)

  if (carregando) {
    return <p className="text-muted-foreground">Carregando vendas...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar vendas: {erro}</p>
  }

  return (
    <div className="lg-canvas space-y-8 xl:space-y-9">
      <div className="sales-page-header flex flex-col justify-between gap-4 animate-in fade-in-0 slide-in-from-bottom-2 duration-500 sm:flex-row sm:items-end">
        <div>
          <p className="lg-eyebrow">Operação comercial</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Vendas</h1>
          <p className="mt-1 text-sm text-muted-foreground">Registre, acompanhe e resolva as vendas da loja.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground" asChild>
            <Link to="/orcamentos"><FileText className="h-4 w-4" />Orçamentos</Link>
          </Button>
          <TrocaDialog clientes={clientes} produtos={produtos} setProdutos={setProdutos} setVendas={setVendas} trigger={<Button variant="ghost" size="sm" className="text-muted-foreground">Troca</Button>} />
          <VendaRapidaDialog
            clientes={clientes}
            produtos={produtos}
            setVendas={setVendas}
            setProdutos={setProdutos}
            desativarAtalho
            trigger={
              <Button variant="outline" className="gap-2 border-border bg-card shadow-sm">
                <Zap className="h-4 w-4 fill-current" />
                Venda anônima
              </Button>
            }
          />
          <SaleFormDialog
            clientes={clientes}
            produtos={produtos}
            servicos={servicos}
            onAddSale={handleAddSale}
            onClienteCriado={(novoCliente) => setClientes((prev) => [...prev, novoCliente])}
            formaPagamentoPadrao={configLoja?.formaPagamentoPadrao}
            limiteDesconto={limiteDesconto}
            onPedirLiberacao={handlePedirLiberacao}
            trigger={<Button variant="signal" className="sales-new-sale gap-2"><ShoppingCart className="h-4 w-4" />Nova venda<ArrowUpRight className="h-3.5 w-3.5 opacity-70" /></Button>}
          />
        </div>
      </div>

      {/* resumo do período — um único painel flutuante: faturamento é o
          elemento dominante à esquerda, lucro e ticket médio são satélites
          menores à direita, ligados pela mesma superfície de vidro em vez
          de três blocos soltos ou quatro cards iguais */}
      <section
        className="sales-summary-panel lg-glass trace-line animate-in fade-in-0 slide-in-from-bottom-2 duration-500"
        style={{ animationDelay: "40ms" }}
        aria-label="Resumo de vendas"
      >
        <div className="sales-summary-hero-block">
          <p className="text-xs font-medium text-muted-foreground">Faturamento do período</p>
          <p className="sales-summary-hero font-display tabular-nums text-gradient-signal">
            R$ {totalVendido.toLocaleString("pt-BR")}
          </p>
          <span className="sales-summary-underline" />
          <p className="mt-2 text-[11px] text-muted-foreground">
            {vendasValidas.length} {vendasValidas.length === 1 ? "venda registrada" : "vendas registradas"}
          </p>
        </div>

        <div className="sales-summary-divider" />

        <div className="sales-summary-satellites">
          <SummaryMetric
            label="Lucro"
            valor={custoVisivel ? `R$ ${lucroTotal.toLocaleString("pt-BR")}` : "••••"}
            detail="visível conforme permissão"
          />
          <SummaryMetric
            label="Ticket médio"
            valor={`R$ ${ticketMedio.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`}
            detail="por venda registrada"
          />
        </div>
      </section>

      <div className="sales-filterbar lg-solid flex flex-col gap-3 px-4 py-3 sm:flex-row sm:items-center sm:px-5">
        <div className="relative w-full sm:max-w-md">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por cliente..."
          className="h-10 rounded-full border-transparent bg-muted/50 pl-9 shadow-none hover:bg-muted focus-visible:border-input focus-visible:bg-card"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
        </div>
        <span className="text-xs text-muted-foreground sm:ml-auto">{vendasFiltradas.length} {vendasFiltradas.length === 1 ? "resultado" : "resultados"}</span>
        {busca && <Button variant="ghost" size="sm" onClick={() => setBusca("")} className="gap-1.5 text-muted-foreground"><X className="h-3.5 w-3.5" />Limpar</Button>}
      </div>

      <div className="-mt-4 flex flex-wrap gap-1.5" role="group" aria-label="Filtrar por situação">
        {[["todas", "Todas", vendas.length], ...Object.entries(SITUACOES_VENDA).map(([id, s]) => [id, s.label, contagemSituacao[id] ?? 0])]
          .filter(([id, , n]) => id === "todas" || id === "concluida" || n > 0)
          .map(([id, label, n]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltroSituacao(id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filtroSituacao === id
                  ? "border-transparent bg-primary text-primary-foreground"
                  : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {label} <span className="opacity-70">{n}</span>
            </button>
          ))}
      </div>

      {/* livro-caixa: uma única superfície de vidro; os dias se sucedem como
          seções internas (hairline), não como cartões repetidos */}
      <div className="sales-ledger lg-glass animate-in fade-in-0 slide-in-from-bottom-2 duration-500" style={{ animationDelay: "90ms" }}>
        {chavesDias.length === 0 ? (
          <div className="sales-empty-state px-6 py-16 text-center"><ShoppingCart className="mx-auto mb-3 h-6 w-6 text-muted-foreground/55" /><p className="font-medium">Nenhuma venda encontrada</p><p className="mt-1 text-sm text-muted-foreground">Tente outra busca ou registre uma nova venda.</p></div>
        ) : (
          diasMostrados.map((chave) => {
            const vendasDoDia = gruposMap[chave]
            const totalDia = vendasDoDia.reduce((acc, v) => acc + v.total, 0)

            return (
              <div key={chave} className="sales-day-group px-5 py-1 sm:px-7">
                <div className="sales-day-header flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5">
                    <span className="flex h-6 w-6 items-center justify-center rounded-lg bg-[color-mix(in_srgb,var(--signal)_12%,transparent)]">
                      <Receipt className="h-3.5 w-3.5 text-[var(--signal)]" />
                    </span>
                    <span className="font-display text-[0.95rem] font-medium">{rotuloDia(chave)}</span>
                    <span className="text-xs text-muted-foreground">
                      · {vendasDoDia.length} venda{vendasDoDia.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  <span className="flex items-center gap-3">
                    <span className="text-sm font-mono tabular-nums font-semibold text-foreground">
                      R$ {totalDia.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </span>
                  </span>
                </div>

                <div className="pb-1">
                  {vendasDoDia.map((venda) => {
                    const clienteDaVenda = clientes.find((c) => c.id === venda.clienteId)
                    const linkZap = clienteDaVenda?.telefone
                      ? linkWhatsApp(
                          clienteDaVenda.telefone,
                          textoRecibo({
                            ...venda,
                            nomeLoja: configLoja?.nomeLoja,
                            cidade: configLoja?.cidade,
                            mensagemRecibo: configLoja?.mensagemRecibo,
                          })
                        )
                      : null

                    return (
                      <SaleEntry
                        key={venda.id}
                        venda={venda}
                        onDelete={handleDeleteSale}
                        onPrint={() =>
                          imprimirRecibo({
                            ...venda,
                            clienteTelefone: clienteDaVenda?.telefone,
                            ...configLoja,
                          })
                        }
                        linkZap={linkZap}
                        podeEditar={podeEditar}
                        onDevolver={() => setDevolucao({ venda, cancelamento: false })}
                        onCancelar={() => setDevolucao({ venda, cancelamento: true })}
                        onEntregue={() => handleEntregue(venda)}
                      />
                    )
                  })}
                </div>
              </div>
            )
          })
        )}
      </div>
      {vendasEscondidas > 0 && (
        <div className="flex flex-col items-center gap-1">
          <Button variant="outline" onClick={() => setDiasVisiveis((d) => d + DIAS_POR_VEZ)}>
            Mostrar mais {Math.min(DIAS_POR_VEZ, chavesDias.length - diasVisiveis)} dias
          </Button>
          <span className="text-xs text-muted-foreground">
            Faltam {vendasEscondidas} venda{vendasEscondidas > 1 ? "s" : ""} mais antiga{vendasEscondidas > 1 ? "s" : ""}. Pra achar uma venda velha, use a busca.
          </span>
        </div>
      )}
      <DevolucaoDialog
        venda={devolucao?.venda}
        cancelamento={devolucao?.cancelamento}
        open={!!devolucao}
        onOpenChange={(v) => !v && setDevolucao(null)}
        onConcluido={handleDevolucaoConcluida}
      />
      <PixCobrancaDialog
        venda={vendaParaCobranca}
        config={configLoja}
        clientes={clientes}
        onOpenChange={(v) => !v && setVendaParaCobranca(null)}
      />
    </div>
  )
}
