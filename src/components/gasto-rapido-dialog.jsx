import { useState, useEffect } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Wallet, MinusCircle, Package, Search, X, CheckCircle2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { criarLancamentoAutomatico } from "@/lib/financeiro"

const CATEGORIAS_DESPESA = ["Estoque", "Contas", "Retirada", "Outros"]

function calcularStatus(estoqueNum) {
  if (estoqueNum === 0) return "Esgotado"
  if (estoqueNum <= 5) return "Estoque baixo"
  return "Em estoque"
}

// Botão único no rodapé (junto da Venda relâmpago) pra registrar rapidinho
// uma SAÍDA (despesa avulsa) ou uma COMPRA (reposição de estoque), sem
// precisar entrar em Agenda ou Compras. Criado porque o dono esquecia de
// lançar gasto/compra na correria do dia a dia, e isso bagunçava o lucro
// calculado no Dashboard/Relatórios.
export function GastoRapidoDialog({
  produtos,
  setProdutos,
  setCompras,
  setDespesas,
  open,
  onOpenChange,
}) {
  const [openInterno, setOpenInterno] = useState(false)
  const isControlled = open !== undefined
  const dialogAberto = isControlled ? open : openInterno
  const setDialogAberto = isControlled ? onOpenChange : (v) => setOpenInterno(v)
  const [modo, setModo] = useState("despesa") // "despesa" | "compra"
  const [salvando, setSalvando] = useState(false)
  const [confirmado, setConfirmado] = useState(null) // { tipo, valor }

  const { empresaId } = useEmpresa()

  // ---- campos: despesa ----
  const [valorDespesa, setValorDespesa] = useState("")
  const [descricaoDespesa, setDescricaoDespesa] = useState("")
  const [categoriaDespesa, setCategoriaDespesa] = useState("Estoque")

  // ---- campos: compra (reposição de produto existente) ----
  const [buscaProduto, setBuscaProduto] = useState("")
  const [mostrarBusca, setMostrarBusca] = useState(true)
  const [produtoSelecionado, setProdutoSelecionado] = useState(null)
  const [quantidade, setQuantidade] = useState("1")
  const [custoUnitario, setCustoUnitario] = useState("")
  const [fornecedor, setFornecedor] = useState("")

  // Atalho: tecla "G" abre o gasto rápido em qualquer tela (mesmo padrão da
  // Venda relâmpago, que usa "N"), desde que não esteja digitando em campo
  // nem já tenha outro dialog aberto.
  useEffect(() => {
    function handleKeyDown(e) {
      if (!e.key || typeof e.key !== "string" || e.key.toLowerCase() !== "g") return
      if (e.ctrlKey || e.metaKey || e.altKey) return

      const alvo = e.target
      const estaDigitando =
        alvo?.tagName === "INPUT" || alvo?.tagName === "TEXTAREA" || alvo?.isContentEditable

      const jaTemDialogAberto = document.querySelector('[role="dialog"]')

      if (estaDigitando || jaTemDialogAberto) return

      e.preventDefault()
      setDialogAberto(true)
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [])

  const produtosFiltrados = (produtos ?? []).filter((p) =>
    (p.nome ?? "").toLowerCase().includes(buscaProduto.toLowerCase())
  )

  const totalCompra = (Number(quantidade) || 0) * (Number(custoUnitario) || 0)

  function resetForm() {
    setModo("despesa")
    setSalvando(false)
    setConfirmado(null)
    setValorDespesa("")
    setDescricaoDespesa("")
    setCategoriaDespesa("Estoque")
    setBuscaProduto("")
    setMostrarBusca(true)
    setProdutoSelecionado(null)
    setQuantidade("1")
    setCustoUnitario("")
    setFornecedor("")
  }

  function selecionarProduto(produto) {
    setProdutoSelecionado(produto)
    setMostrarBusca(false)
    setBuscaProduto("")
    if (!custoUnitario) setCustoUnitario(String(produto.precoCusto ?? ""))
  }

  async function handleSubmitDespesa(e) {
    e.preventDefault()
    const valorNum = Number(valorDespesa)
    if (!valorNum || valorNum <= 0 || salvando) return

    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return
    }

    setSalvando(true)

    const { data, error } = await supabase
      .from("despesas")
      .insert({
        descricao: descricaoDespesa.trim() || "Saída rápida",
        valor: valorNum,
        categoria: categoriaDespesa,
        empresa_id: empresaId,
      })
      .select()
      .single()

    if (error) {
      alert("Erro ao registrar saída: " + error.message)
      setSalvando(false)
      return
    }

    if (setDespesas) {
      setDespesas((prev) => [
        {
          id: data.id,
          descricao: data.descricao,
          valor: Number(data.valor),
          categoria: data.categoria,
          data: data.criado_em,
        },
        ...prev,
      ])
    }

    setSalvando(false)
    setConfirmado({ tipo: "despesa", valor: valorNum })

    setTimeout(() => {
      setDialogAberto(false)
      resetForm()
    }, 1200)
  }

  async function handleSubmitCompra(e) {
    e.preventDefault()
    const qtdNum = Number(quantidade)
    const custoNum = Number(custoUnitario)
    if (!produtoSelecionado || !qtdNum || qtdNum <= 0 || !custoNum || custoNum <= 0 || salvando) return

    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return
    }

    setSalvando(true)

    const novoEstoque = (produtoSelecionado.estoque ?? 0) + qtdNum

    const { error: erroUpdate } = await supabase
      .from("produtos")
      .update({ estoque: novoEstoque, preco_custo: custoNum })
      .eq("id", produtoSelecionado.id)

    if (erroUpdate) {
      alert("Erro ao atualizar estoque do produto: " + erroUpdate.message)
      setSalvando(false)
      return
    }

    if (setProdutos) {
      setProdutos((prev) =>
        prev.map((p) =>
          p.id === produtoSelecionado.id
            ? { ...p, estoque: novoEstoque, precoCusto: custoNum, status: calcularStatus(novoEstoque) }
            : p
        )
      )
    }

    const { data: compraCriada, error: erroCompra } = await supabase
      .from("compras")
      .insert({
        produto_id: produtoSelecionado.id,
        produto_nome: produtoSelecionado.nome,
        fornecedor: fornecedor.trim() || "Não informado",
        quantidade: qtdNum,
        custo_unitario: custoNum,
        total: totalCompra,
        empresa_id: empresaId,
      })
      .select()
      .single()

    if (erroCompra) {
      alert("Erro ao registrar compra: " + erroCompra.message)
      setSalvando(false)
      return
    }

    // gera automaticamente a despesa/conta a pagar no Financeiro
    const { error: erroFinanceiro } = await criarLancamentoAutomatico({
      empresaId,
      tipo: "despesa",
      descricao: `Compra: ${qtdNum}x ${produtoSelecionado.nome} — ${fornecedor.trim() || "Não informado"}`,
      valor: totalCompra,
      categoria: "Estoque",
      status: "Pendente",
      origemTipo: "compra",
      origemId: compraCriada.id,
    })
    if (erroFinanceiro) {
      console.error("Erro ao gerar despesa no financeiro:", erroFinanceiro)
    }

    if (setCompras) {
      setCompras((prev) => [
        {
          id: compraCriada.id,
          produtoId: compraCriada.produto_id,
          produtoNome: compraCriada.produto_nome,
          fornecedor: compraCriada.fornecedor,
          quantidade: compraCriada.quantidade,
          custoUnitario: Number(compraCriada.custo_unitario),
          total: Number(compraCriada.total),
          data: new Date(compraCriada.criado_em).toLocaleDateString("pt-BR"),
        },
        ...prev,
      ])
    }

    setSalvando(false)
    setConfirmado({ tipo: "compra", valor: totalCompra })

    setTimeout(() => {
      setDialogAberto(false)
      resetForm()
    }, 1200)
  }

  return (
    <Dialog open={dialogAberto} onOpenChange={(v) => { setDialogAberto(v); if (!v) resetForm() }}>
      {!isControlled && (
        <DialogTrigger asChild>
          <button
            type="button"
            aria-label="Gasto rápido (atalho: tecla G)"
            className="group relative flex h-11 w-11 items-center justify-center rounded-full text-orange-400 transition-colors hover:bg-orange-500/15 hover:text-orange-300"
          >
            <Wallet className="h-5 w-5" />
            <span className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100">
              Gasto rápido <kbd className="ml-1 text-muted-foreground">G</kbd>
            </span>
          </button>
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-sm">
        {confirmado != null ? (
          <div className="py-8 text-center space-y-3">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-orange-500/10 text-orange-400 shadow-[0_0_24px_-4px_rgba(249,115,22,0.5)]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <p className="text-2xl font-bold dark:bg-gradient-to-r dark:from-orange-400 dark:to-rose-400 dark:bg-clip-text dark:text-transparent">
              R$ {confirmado.valor.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
            <p className="text-sm font-medium">
              {confirmado.tipo === "despesa" ? "Saída registrada!" : "Compra registrada!"}
            </p>
            <p className="text-xs text-muted-foreground px-4">
              Você pode completar os detalhes depois, na aba {confirmado.tipo === "despesa" ? "Agenda" : "Compras"}.
            </p>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-orange-500/15 text-orange-400">
                  <Wallet className="h-4 w-4" />
                </span>
                Gasto rápido
              </DialogTitle>
            </DialogHeader>

            <div className="flex rounded-lg border border-border bg-muted/30 p-1">
              <button
                type="button"
                onClick={() => setModo("despesa")}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  modo === "despesa"
                    ? "bg-orange-500/15 text-orange-400"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <MinusCircle className="h-3.5 w-3.5" />
                Saída / despesa
              </button>
              <button
                type="button"
                onClick={() => setModo("compra")}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition-colors ${
                  modo === "compra"
                    ? "bg-orange-500/15 text-orange-400"
                    : "text-muted-foreground hover:text-foreground"
                }`}
              >
                <Package className="h-3.5 w-3.5" />
                Compra de estoque
              </button>
            </div>

            {modo === "despesa" ? (
              <form onSubmit={handleSubmitDespesa} className="space-y-4 pt-1">
                <div className="space-y-1.5">
                  <Label htmlFor="valorDespesaRapida" className="text-xs text-muted-foreground">
                    Quanto saiu?
                  </Label>
                  <div className="relative rounded-xl border border-orange-500/20 bg-orange-500/[0.04] transition-colors focus-within:border-orange-500/50 focus-within:bg-orange-500/[0.06]">
                    <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-medium text-muted-foreground">
                      R$
                    </span>
                    <Input
                      id="valorDespesaRapida"
                      autoFocus
                      type="number"
                      min="0"
                      step="0.01"
                      placeholder="0,00"
                      className="h-16 border-0 bg-transparent pl-11 text-3xl font-bold shadow-none focus-visible:ring-0"
                      value={valorDespesa}
                      onChange={(e) => setValorDespesa(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <Input
                  placeholder="Com o que foi (opcional)"
                  className="h-9 text-sm"
                  value={descricaoDespesa}
                  onChange={(e) => setDescricaoDespesa(e.target.value)}
                />

                <Select value={categoriaDespesa} onValueChange={setCategoriaDespesa}>
                  <SelectTrigger className="h-9 text-sm">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {CATEGORIAS_DESPESA.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <DialogFooter className="gap-2 sm:gap-2">
                  <Button type="button" variant="outline" onClick={() => setDialogAberto(false)}>
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={!valorDespesa || Number(valorDespesa) <= 0 || salvando}
                    className="gap-1.5 bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 shadow-[0_0_16px_-4px_rgba(249,115,22,0.6)]"
                  >
                    <MinusCircle className="h-4 w-4" />
                    {salvando ? "Registrando..." : "Registrar"}
                  </Button>
                </DialogFooter>
              </form>
            ) : (
              <form onSubmit={handleSubmitCompra} className="space-y-4 pt-1">
                {!produtoSelecionado ? (
                  <div className="space-y-2">
                    <Label className="text-xs text-muted-foreground">Qual produto chegou?</Label>
                    <div className="overflow-hidden rounded-lg border border-border bg-popover shadow-sm">
                      <div className="flex items-center gap-2 border-b border-border px-2.5 bg-muted/30">
                        <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
                        <input
                          autoFocus
                          placeholder="Buscar produto..."
                          value={buscaProduto}
                          onChange={(e) => setBuscaProduto(e.target.value)}
                          className="flex h-9 w-full bg-transparent text-xs outline-none placeholder:text-muted-foreground"
                        />
                      </div>
                      <div className="max-h-36 overflow-y-auto overflow-x-hidden py-1">
                        {produtosFiltrados.length === 0 ? (
                          <p className="px-3 py-3 text-xs text-muted-foreground text-center">
                            Nada encontrado. Produto novo? Cadastre primeiro na aba Produtos.
                          </p>
                        ) : (
                          produtosFiltrados.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => selecionarProduto(p)}
                              className="flex w-full min-w-0 items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors hover:bg-orange-500/10"
                            >
                              <span className="min-w-0 flex-1 truncate text-foreground/90">{p.nome}</span>
                              <span className="shrink-0 font-mono tabular-nums text-muted-foreground">
                                estoque: {p.estoque}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                ) : (
                  <div className="flex items-center justify-between rounded-lg border border-orange-500/30 bg-gradient-to-r from-orange-500/10 via-orange-500/5 to-transparent px-3 py-2.5">
                    <span className="flex items-center gap-2 min-w-0 flex-1">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-orange-500/15 text-orange-400">
                        <Package className="h-3.5 w-3.5" />
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{produtoSelecionado.nome}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => { setProdutoSelecionado(null); setMostrarBusca(true) }}
                      className="shrink-0 text-muted-foreground transition-colors hover:text-red-400"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Quantidade</Label>
                    <Input
                      type="number"
                      min="1"
                      step="1"
                      className="h-9 text-sm"
                      value={quantidade}
                      onChange={(e) => setQuantidade(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">Custo unitário (R$)</Label>
                    <Input
                      type="number"
                      min="0"
                      step="0.01"
                      className="h-9 text-sm"
                      value={custoUnitario}
                      onChange={(e) => setCustoUnitario(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <Input
                  placeholder="Fornecedor (opcional)"
                  className="h-9 text-sm"
                  value={fornecedor}
                  onChange={(e) => setFornecedor(e.target.value)}
                />

                {totalCompra > 0 && (
                  <p className="text-xs text-muted-foreground">
                    Total: <span className="font-semibold text-foreground">R$ {totalCompra.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
                  </p>
                )}

                <DialogFooter className="gap-2 sm:gap-2">
                  <Button type="button" variant="outline" onClick={() => setDialogAberto(false)}>
                    Cancelar
                  </Button>
                  <Button
                    type="submit"
                    disabled={!produtoSelecionado || !quantidade || !custoUnitario || salvando}
                    className="gap-1.5 bg-gradient-to-r from-orange-500 to-rose-500 hover:from-orange-600 hover:to-rose-600 shadow-[0_0_16px_-4px_rgba(249,115,22,0.6)]"
                  >
                    <Package className="h-4 w-4" />
                    {salvando ? "Registrando..." : "Registrar"}
                  </Button>
                </DialogFooter>
              </form>
            )}
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}
