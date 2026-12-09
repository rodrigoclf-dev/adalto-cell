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
import { Zap, Package, Search, X, CheckCircle2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { criarLancamentoAutomatico } from "@/lib/financeiro"

const NOME_CLIENTE_AVULSO = "Avulsos"

// Venda relâmpago: valor é o único campo obrigatório, sem escolher cliente
// (cai em "Avulsos" automaticamente). Vincular a um produto do estoque é
// OPCIONAL — só aparece se o usuário tocar em "Vincular produto". Isso
// mantém a venda de serviço/conserto em 1 campo só, mas permite descontar
// o estoque certo quando for um item físico de verdade.
export function VendaRapidaDialog({
  clientes,
  produtos,
  setVendas,
  setProdutos,
  open,
  onOpenChange,
  trigger,
  desativarAtalho = false,
}) {
  const [openInterno, setOpenInterno] = useState(false)
  const isControlled = open !== undefined
  const dialogAberto = isControlled ? open : openInterno
  const setDialogAberto = isControlled ? onOpenChange : (v) => setOpenInterno(v)
  const [valor, setValor] = useState("")
  const [descricao, setDescricao] = useState("")
  const { empresaId } = useEmpresa()
  const [salvando, setSalvando] = useState(false)
  const [confirmado, setConfirmado] = useState(null)

  const [mostrarBuscaProduto, setMostrarBuscaProduto] = useState(false)
  const [buscaProduto, setBuscaProduto] = useState("")
  const [produtoSelecionado, setProdutoSelecionado] = useState(null)

  // Garante que o cliente coringa "Avulsos" existe no banco. Sem isso a venda
  // relâmpago não tinha pra quem apontar quando a lista de clientes ainda não
  // tinha carregado (ou quando o cliente nunca tinha sido criado) e travava.
  async function garantirClienteAvulso() {
    const encontrado = (clientes ?? []).find(
      (c) => (c.nome ?? "").trim().toLowerCase() === NOME_CLIENTE_AVULSO.toLowerCase()
    )
    if (encontrado) return { data: encontrado, criado: false }

    const { data, error } = await supabase
      .from("clientes")
      .insert({ nome: NOME_CLIENTE_AVULSO, telefone: "", email: null, cidade: null, empresa_id: empresaId })
      .select()
      .single()

    if (error) return { data: null, criado: false, error }
    return { data, criado: true }
  }

  // Atalho: aperta "N" em qualquer tela pra abrir a venda relâmpago,
  // sem precisar clicar no botão flutuante. Não dispara se o usuário
  // estiver digitando em algum campo de texto (input/textarea/select)
  // nem se já tiver outro dialog aberto (evita atalho por cima de atalho).
  useEffect(() => {
    if (desativarAtalho) return

    function handleKeyDown(e) {
      if (!e.key || typeof e.key !== "string" || e.key.toLowerCase() !== "n") return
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
  }, [desativarAtalho])

  const produtosFiltrados = (produtos ?? []).filter((p) =>
    (p.nome ?? "").toLowerCase().includes(buscaProduto.toLowerCase())
  )

  function resetForm() {
    setValor("")
    setDescricao("")
    setConfirmado(null)
    setMostrarBuscaProduto(false)
    setBuscaProduto("")
    setProdutoSelecionado(null)
  }

  function selecionarProduto(produto) {
    setProdutoSelecionado(produto)
    setMostrarBuscaProduto(false)
    setBuscaProduto("")
    if (!valor) setValor(String(produto.preco))
  }

  async function handleSubmit(e) {
    e.preventDefault()
    const valorNum = Number(valor)
    if (!valorNum || valorNum <= 0 || salvando) return

    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return
    }

    const clienteResultado = await garantirClienteAvulso()
    const clienteAvulso = clienteResultado.data

    if (!clienteAvulso) {
      alert("Erro ao garantir o cliente 'Avulsos': " + (clienteResultado.error?.message ?? "erro desconhecido"))
      setSalvando(false)
      return
    }

    setSalvando(true)

    const { data: vendaCriada, error: erroVenda } = await supabase
      .from("vendas")
      .insert({ cliente_id: clienteAvulso.id, total: valorNum, empresa_id: empresaId })
      .select()
      .single()

    if (erroVenda) {
      alert("Erro ao registrar venda: " + erroVenda.message)
      setSalvando(false)
      return
    }

    const nomeItem = produtoSelecionado ? produtoSelecionado.nome : descricao.trim() || "Venda relâmpago"
    const custoItem = produtoSelecionado ? produtoSelecionado.precoCusto : 0

    const { error: erroItem } = await supabase.from("venda_itens").insert({
      venda_id: vendaCriada.id,
      produto_id: produtoSelecionado?.id ?? null,
      nome_produto: nomeItem,
      preco_unitario: valorNum,
      custo_unitario: custoItem,
      quantidade: 1,
      empresa_id: empresaId,
    })

    if (erroItem) {
      alert("Erro ao salvar a venda: " + erroItem.message)
      setSalvando(false)
      return
    }

    // gera automaticamente a receita no Financeiro (venda relâmpago é
    // sempre recebida na hora, sem opção de fiado)
    const { error: erroFinanceiro } = await criarLancamentoAutomatico({
      empresaId,
      tipo: "receita",
      descricao: `Venda relâmpago #${vendaCriada.id}`,
      valor: valorNum,
      categoria: "Vendas",
      status: "Pago",
      origemTipo: "venda",
      origemId: vendaCriada.id,
    })
    if (erroFinanceiro) {
      console.error("Erro ao gerar receita no financeiro:", erroFinanceiro)
    }

    if (produtoSelecionado) {
      const novoEstoque = produtoSelecionado.estoque - 1
      await supabase.from("produtos").update({ estoque: novoEstoque }).eq("id", produtoSelecionado.id)
      if (setProdutos) {
        setProdutos((prev) =>
          prev.map((p) => (p.id === produtoSelecionado.id ? { ...p, estoque: novoEstoque } : p))
        )
      }
    }

    const novoTotalCompras = (clienteAvulso.totalCompras ?? 0) + valorNum
    await supabase.from("clientes").update({ total_compras: novoTotalCompras }).eq("id", clienteAvulso.id)

    if (setVendas) {
      setVendas((prev) => [
        {
          id: vendaCriada.id,
          clienteId: vendaCriada.cliente_id,
          clienteNome: clienteAvulso.nome,
          itens: [
            {
              produtoId: produtoSelecionado?.id ?? null,
              nome: nomeItem,
              preco: valorNum,
              custoUnitario: custoItem,
              quantidade: 1,
            },
          ],
          total: Number(vendaCriada.total),
          data: vendaCriada.criado_em,
        },
        ...prev,
      ])
    }

    setSalvando(false)
    setConfirmado(valorNum)
    setValor("")
    setDescricao("")
    setProdutoSelecionado(null)

    setTimeout(() => {
      setDialogAberto(false)
      setConfirmado(null)
    }, 1200)
  }

  return (
    <Dialog open={dialogAberto} onOpenChange={(v) => { setDialogAberto(v); if (!v) resetForm() }}>
      {!isControlled && (
        <DialogTrigger asChild>
          {trigger ?? (
            <button
              type="button"
              aria-label="Venda relâmpago (atalho: tecla N)"
              className="group relative flex h-11 w-11 items-center justify-center rounded-full text-violet-400 transition-colors hover:bg-violet-500/15 hover:text-violet-300"
            >
              <Zap className="h-5 w-5 fill-current" />
              <span className="pointer-events-none absolute right-full top-1/2 mr-3 -translate-y-1/2 whitespace-nowrap rounded-md border border-border bg-popover px-2 py-1 text-xs text-popover-foreground opacity-0 shadow-md transition-opacity group-hover:opacity-100">
                Venda relâmpago <kbd className="ml-1 text-muted-foreground">N</kbd>
              </span>
            </button>
          )}
        </DialogTrigger>
      )}

      <DialogContent className="sm:max-w-xs">
        {confirmado != null ? (
          <div className="py-8 text-center space-y-3">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-emerald-500/10 text-emerald-400 shadow-[0_0_24px_-4px_rgba(16,185,129,0.5)]">
              <CheckCircle2 className="h-7 w-7" />
            </div>
            <p className="text-2xl font-bold dark:bg-gradient-to-r dark:from-emerald-400 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent">
              R$ {confirmado.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
            </p>
            <p className="text-sm font-medium">Venda registrada!</p>
            <p className="text-xs text-muted-foreground px-4">
              Você pode completar os detalhes depois, na aba Vendas.
            </p>
          </div>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2.5">
                <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-500/15 text-violet-400">
                  <Zap className="h-4 w-4" />
                </span>
                Venda anônima
              </DialogTitle>
            </DialogHeader>

            <form onSubmit={handleSubmit} className="space-y-4 pt-1">
              <div className="space-y-1.5">
                <Label htmlFor="valorRapido" className="text-xs text-muted-foreground">
                  Quanto entrou? <span className="text-muted-foreground/60">(sem cliente, sem burocracia)</span>
                </Label>
                <div className="relative rounded-xl border border-violet-500/20 bg-violet-500/[0.04] transition-colors focus-within:border-violet-500/50 focus-within:bg-violet-500/[0.06]">
                  <span className="pointer-events-none absolute left-4 top-1/2 -translate-y-1/2 text-lg font-medium text-muted-foreground">
                    R$
                  </span>
                  <Input
                    id="valorRapido"
                    autoFocus
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0,00"
                    className="h-16 border-0 bg-transparent pl-11 text-3xl font-bold shadow-none focus-visible:ring-0"
                    value={valor}
                    onChange={(e) => setValor(e.target.value)}
                    required
                  />
                </div>
              </div>

              {!produtoSelecionado ? (
                <div className="space-y-2">
                  <Input
                    id="descricaoRapida"
                    placeholder="O que foi (opcional)"
                    className="h-9 text-sm"
                    value={descricao}
                    onChange={(e) => setDescricao(e.target.value)}
                  />

                  {!mostrarBuscaProduto ? (
                    <button
                      type="button"
                      onClick={() => setMostrarBuscaProduto(true)}
                      className="flex items-center gap-1.5 text-xs font-medium text-violet-400 transition-colors hover:text-violet-300"
                    >
                      <Package className="h-3.5 w-3.5" />
                      Vincular produto do estoque
                    </button>
                  ) : (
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
                        <button
                          type="button"
                          onClick={() => { setMostrarBuscaProduto(false); setBuscaProduto("") }}
                          className="shrink-0 text-muted-foreground transition-colors hover:text-foreground"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      <div className="max-h-36 overflow-y-auto overflow-x-hidden py-1">
                        {produtosFiltrados.length === 0 ? (
                          <p className="px-3 py-3 text-xs text-muted-foreground text-center">
                            Nada encontrado.
                          </p>
                        ) : (
                          produtosFiltrados.map((p) => (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => selecionarProduto(p)}
                              className="flex w-full min-w-0 items-center justify-between gap-2 px-3 py-1.5 text-left text-xs transition-colors hover:bg-violet-500/10"
                            >
                              <span className="min-w-0 flex-1 truncate text-foreground/90">{p.nome}</span>
                              <span className="shrink-0 font-mono tabular-nums text-emerald-400">
                                R$ {p.preco.toLocaleString("pt-BR")}
                              </span>
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-lg border border-violet-500/30 bg-gradient-to-r from-violet-500/10 via-violet-500/5 to-transparent px-3 py-2.5">
                  <span className="flex items-center gap-2 min-w-0 flex-1">
                    <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-md bg-violet-500/15 text-violet-400">
                      <Package className="h-3.5 w-3.5" />
                    </span>
                    <span className="min-w-0 flex-1 truncate text-sm font-medium">{produtoSelecionado.nome}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setProdutoSelecionado(null)}
                    className="shrink-0 text-muted-foreground transition-colors hover:text-red-400"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <DialogFooter className="gap-2 sm:gap-2">
                <Button type="button" variant="outline" onClick={() => setDialogAberto(false)}>
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  disabled={!valor || Number(valor) <= 0 || salvando}
                  className="gap-1.5 bg-gradient-to-r from-violet-500 to-fuchsia-500 hover:from-violet-600 hover:to-fuchsia-600 shadow-[0_0_16px_-4px_rgba(139,92,246,0.6)]"
                >
                  <Zap className="h-4 w-4" />
                  {salvando ? "Registrando..." : "Registrar"}
                </Button>
              </DialogFooter>
            </form>
          </>
        )}
      </DialogContent>
    </Dialog>
  )
}