import { useState, useEffect } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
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
import { Search, ShoppingCart, DollarSign, TrendingUp, ChevronDown, Trash2, Receipt, Flame, Printer, Wrench, MessageCircle, Zap, UserRound } from "lucide-react"
import { SaleFormDialog } from "@/components/sale-form-dialog"
import { VendaRapidaDialog } from "@/components/venda-rapida-dialog"
import { TrocaDialog } from "@/components/troca-dialog"
import { PixCobrancaDialog } from "@/components/pix-cobranca-dialog"
import { supabase } from "@/lib/supabase"
import { imprimirRecibo, textoRecibo } from "@/lib/recibo"
import { linkWhatsApp } from "@/lib/whatsapp"
import { useCustoVisibility } from "@/contexts/custo-visibility"
import { registrarAuditoria } from "@/lib/auditoria"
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
  }
}

function produtoParaFront(row) {
  return {
    id: row.id,
    nome: row.nome,
    categoria: row.categoria,
    modelo: row.modelo,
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
      produtoId: item.produto_id,
      nome: item.nome_produto,
      preco: Number(item.preco_unitario),
      custoUnitario: item.custo_unitario !== null && item.custo_unitario !== undefined ? Number(item.custo_unitario) : 0,
      quantidade: item.quantidade,
    })),
    total: Number(row.total),
    data: row.criado_em,
  }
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

function StatCard({ icon: Icon, label, valor, colorClasses, glowShadow, gradientClasses }) {
  return (
    <Card className="card-glow border-border shadow-md">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium text-muted-foreground">{label}</CardTitle>
        <div className={`flex h-10 w-10 items-center justify-center rounded-xl ${colorClasses} ${glowShadow}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardHeader>
      <CardContent>
        <p className={`text-3xl font-bold ${gradientClasses}`}>{valor}</p>
      </CardContent>
    </Card>
  )
}

function SaleEntry({ venda, onDelete, onPrint, linkZap }) {
  const [expandido, setExpandido] = useState(false)
  const [confirmOpen, setConfirmOpen] = useState(false)
  const { custoVisivel } = useCustoVisibility()
  const lucro = lucroDaVenda(venda)

  return (
    <>
      <div className="border-t border-dashed border-border first:border-t-0">
        <div
          className="flex items-center justify-between gap-3 py-3 cursor-pointer group"
          onClick={() => setExpandido((v) => !v)}
        >
          <div className="flex items-center gap-3 min-w-0">
            <span className="text-xs font-mono tabular-nums text-muted-foreground shrink-0 w-11">
              {formatarHora(venda.data)}
            </span>
            {ehVendaDeConserto(venda) && <Wrench className="h-3.5 w-3.5 text-violet-400 shrink-0" />}
            <p className="font-medium truncate">{venda.clienteNome}</p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <span className="font-mono tabular-nums text-xs text-violet-400">
              lucro {custoVisivel ? `R$ ${lucro.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "••••"}
            </span>
            <span className="font-mono tabular-nums font-semibold text-emerald-400">
              R$ {venda.total.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-violet-400 hover:bg-violet-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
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
                className="h-7 w-7 text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
                asChild
              >
                <a
                  href={linkZap}
                  target="_blank"
                  rel="noopener noreferrer"
                  onClick={(e) => e.stopPropagation()}
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                </a>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon"
              className="h-7 w-7 text-muted-foreground hover:text-red-500 hover:bg-red-500/10 opacity-0 group-hover:opacity-100 transition-opacity"
              onClick={(e) => {
                e.stopPropagation()
                setConfirmOpen(true)
              }}
            >
              <Trash2 className="h-3.5 w-3.5" />
            </Button>
            <ChevronDown
              className={`h-4 w-4 text-muted-foreground transition-transform ${expandido ? "rotate-180" : ""}`}
            />
          </div>
        </div>

        {expandido && (
          <div className="pb-3 pl-14 space-y-1">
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
          </div>
        )}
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
  const { custoVisivel } = useCustoVisibility()
  const { empresaId } = useEmpresa()

  useEffect(() => {
    carregarTudo()
  }, [])

  async function carregarTudo() {
    setCarregando(true)

    const [clientesRes, produtosRes, vendasRes, configRes] = await Promise.all([
      supabase.from("clientes").select("*"),
      supabase.from("produtos").select("*"),
      supabase
        .from("vendas")
        .select("*, venda_itens(*)")
        .order("criado_em", { ascending: false }),
      supabase.from("configuracoes").select("*").eq("id", 1).single(),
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

    if (!configRes.error) {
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
      alert("Não foi possível identificar a empresa do usuário logado.")
      return
    }

    const { data: vendaCriada, error: erroVenda } = await supabase
      .from("vendas")
      .insert({
        cliente_id: novaVenda.clienteId,
        total: novaVenda.total,
        forma_pagamento: novaVenda.formaPagamento,
        empresa_id: empresaId,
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

    const { error: erroItens } = await supabase.from("venda_itens").insert(itensParaBanco)

    if (erroItens) {
      alert("Erro ao salvar itens da venda: " + erroItens.message)
      return
    }

    for (const item of novaVenda.itens) {
      if (!item.produtoId) continue // se for o item descritivo de troca, não mexe em estoque
      const produtoAtual = produtos.find((p) => p.id === item.produtoId)
      if (!produtoAtual) continue
      const novoEstoque = produtoAtual.estoque - item.quantidade

      await supabase.from("produtos").update({ estoque: novoEstoque }).eq("id", item.produtoId)
      setProdutos((prev) =>
        prev.map((p) =>
          p.id === item.produtoId ? { ...p, estoque: novoEstoque, status: statusDe(novoEstoque) } : p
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
        itens: novaVenda.itens,
        total: Number(vendaCriada.total),
        data: vendaCriada.criado_em,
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

  async function handleDeleteSale(id) {
    const venda = vendas.find((v) => v.id === id)
    if (!venda) return

    const { error } = await supabase.from("vendas").delete().eq("id", id)
    if (error) {
      alert("Erro ao excluir venda: " + error.message)
      return
    }
    registrarAuditoria({
      acao: "excluir",
      entidade: "venda",
      entidadeId: id,
      entidadeNome: `Venda de ${venda.clienteNome} — R$ ${Number(venda.total).toLocaleString("pt-BR")}`,
    })

    for (const item of venda.itens) {
      const produtoAtual = produtos.find((p) => p.id === item.produtoId)
      if (!produtoAtual) continue
      const novoEstoque = produtoAtual.estoque + item.quantidade

      await supabase.from("produtos").update({ estoque: novoEstoque }).eq("id", item.produtoId)
      setProdutos((prev) =>
        prev.map((p) =>
          p.id === item.produtoId ? { ...p, estoque: novoEstoque, status: statusDe(novoEstoque) } : p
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

  const vendasFiltradas = vendas.filter((v) =>
    v.clienteNome.toLowerCase().includes(busca.toLowerCase())
  )

  const totalVendido = vendas.reduce((acc, v) => acc + v.total, 0)
  const lucroTotal = vendas.reduce((acc, v) => acc + lucroDaVenda(v), 0)
  const ticketMedio = vendas.length > 0 ? totalVendido / vendas.length : 0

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

  const totalPorDiaGeral = vendas.reduce((acc, v) => {
    const chave = chaveDia(v.data)
    acc[chave] = (acc[chave] ?? 0) + v.total
    return acc
  }, {})
  const chaveMelhorDia = Object.keys(totalPorDiaGeral).sort(
    (a, b) => totalPorDiaGeral[b] - totalPorDiaGeral[a]
  )[0]

  if (carregando) {
    return <p className="text-muted-foreground">Carregando vendas...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar vendas: {erro}</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold">Vendas</h1>
          <p className="text-sm text-muted-foreground">Histórico e registro de vendas</p>
        </div>
        <div className="flex items-center gap-3">
          <TrocaDialog clientes={clientes} produtos={produtos} setProdutos={setProdutos} setVendas={setVendas} />
          <VendaRapidaDialog
            clientes={clientes}
            produtos={produtos}
            setVendas={setVendas}
            setProdutos={setProdutos}
            desativarAtalho
            trigger={
              <Button className="gap-2 bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 shadow-[0_0_16px_-4px_rgba(139,92,246,0.6)]">
                <Zap className="h-4 w-4 fill-current" />
                Venda anônima
              </Button>
            }
          />
          <SaleFormDialog
            clientes={clientes}
            produtos={produtos}
            onAddSale={handleAddSale}
            onClienteCriado={(novoCliente) => setClientes((prev) => [...prev, novoCliente])}
            formaPagamentoPadrao={configLoja?.formaPagamentoPadrao}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 md:grid-cols-4">
        <StatCard
          icon={ShoppingCart}
          label="Total de vendas"
          valor={vendas.length}
          colorClasses="bg-blue-500/10 text-blue-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(59,130,246,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-blue-400 dark:to-violet-400 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={DollarSign}
          label="Faturamento total"
          valor={`R$ ${totalVendido.toLocaleString("pt-BR")}`}
          colorClasses="bg-emerald-500/10 text-emerald-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(16,185,129,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-emerald-400 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={TrendingUp}
          label="Lucro total"
          valor={custoVisivel ? `R$ ${lucroTotal.toLocaleString("pt-BR")}` : "••••"}
          colorClasses="bg-violet-500/10 text-violet-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={TrendingUp}
          label="Ticket médio"
          valor={`R$ ${ticketMedio.toLocaleString("pt-BR", { maximumFractionDigits: 0 })}`}
          colorClasses="bg-amber-500/10 text-amber-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(245,158,11,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-amber-400 dark:to-orange-300 dark:bg-clip-text dark:text-transparent"
        />
      </div>

      {chaveMelhorDia && (
        <div className="relative overflow-hidden rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-500/10 via-violet-500/5 to-transparent p-5">
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-violet-500/15 text-violet-400 shadow-[0_0_20px_-2px_rgba(139,92,246,0.5)]">
              <Flame className="h-6 w-6" />
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-xs text-violet-400 font-medium uppercase tracking-wide">Melhor dia</p>
              <p className="font-bold text-lg truncate">{rotuloDia(chaveMelhorDia)}</p>
            </div>
            <div className="text-right shrink-0">
              <p className="text-xs text-muted-foreground">Faturou</p>
              <p className="text-xl font-bold dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent">
                R$ {totalPorDiaGeral[chaveMelhorDia].toLocaleString("pt-BR")}
              </p>
            </div>
          </div>
        </div>
      )}

      <div className="relative w-full max-w-sm">
        <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          placeholder="Buscar por cliente..."
          className="pl-8"
          value={busca}
          onChange={(e) => setBusca(e.target.value)}
        />
      </div>

      <div className="space-y-4">
        {chavesDias.length === 0 ? (
          <p className="text-center text-muted-foreground py-10">Nenhuma venda encontrada.</p>
        ) : (
          chavesDias.map((chave) => {
            const vendasDoDia = gruposMap[chave]
            const totalDia = vendasDoDia.reduce((acc, v) => acc + v.total, 0)
            const lucroDia = vendasDoDia.reduce((acc, v) => acc + lucroDaVenda(v), 0)

            return (
              <div key={chave} className="rounded-xl border-2 border-dashed border-border bg-card/50 px-4 pt-3 pb-1">
                <div className="flex items-center justify-between mb-1">
                  <div className="flex items-center gap-2">
                    <Receipt className="h-3.5 w-3.5 text-violet-400" />
                    <span className="text-sm font-semibold">{rotuloDia(chave)}</span>
                    <span className="text-xs text-muted-foreground">
                      · {vendasDoDia.length} venda{vendasDoDia.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  <span className="flex items-center gap-3">
                    <span className="text-xs font-mono tabular-nums text-violet-400">
                      lucro {custoVisivel ? `R$ ${lucroDia.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}` : "••••"}
                    </span>
                    <span className="text-sm font-mono tabular-nums font-semibold text-emerald-400">
                      R$ {totalDia.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                    </span>
                  </span>
                </div>

                <div>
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
                      />
                    )
                  })}
                </div>
              </div>
            )
          })
        )}
      </div>
      <PixCobrancaDialog
        venda={vendaParaCobranca}
        config={configLoja}
        clientes={clientes}
        onOpenChange={(v) => !v && setVendaParaCobranca(null)}
      />
    </div>
  )
}