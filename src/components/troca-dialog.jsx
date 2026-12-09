import { useState, useRef, useEffect } from "react"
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
import { Plus, Trash2, Search, ChevronsUpDown, RefreshCw, PackagePlus, ArrowRightLeft } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"

const NOME_CLIENTE_AVULSO = "Avulsos"

// Combobox de cliente idêntico ao Nova Venda
function ComboboxCliente({
  clientes,
  value,
  onChange,
  placeholder,
  buscarPlaceholder,
}) {
  const [open, setOpen] = useState(false)
  const [busca, setBusca] = useState("")
  const containerRef = useRef(null)

  useEffect(() => {
    function handleClickFora(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
        setBusca("")
      }
    }
    document.addEventListener("mousedown", handleClickFora)
    return () => document.removeEventListener("mousedown", handleClickFora)
  }, [])

  const itemSelecionado = clientes.find((i) => String(i.id) === String(value))
  const itensFiltrados = clientes.filter((i) =>
    i.nome.toLowerCase().includes(busca.toLowerCase())
  )

  return (
    <div className="relative flex-1" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors hover:bg-accent/50"
      >
        <span className={`truncate text-left ${itemSelecionado ? "" : "text-muted-foreground"}`}>
          {itemSelecionado ? `${itemSelecionado.nome} ${itemSelecionado.telefone ? `(${itemSelecionado.telefone})` : ""}` : placeholder}
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-md border border-border bg-popover shadow-lg text-popover-foreground">
          <div className="flex items-center gap-2 border-b border-border px-3 bg-muted/30">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              placeholder={buscarPlaceholder}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="flex h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            <button
              type="button"
              onClick={() => {
                onChange("")
                setOpen(false)
                setBusca("")
              }}
              className="flex w-full items-center px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground text-muted-foreground"
            >
              Cliente padrão (Avulsos)
            </button>
            {itensFiltrados.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => {
                  onChange(String(c.id))
                  setOpen(false)
                  setBusca("")
                }}
                className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground ${
                  String(c.id) === String(value) ? "bg-accent/60" : ""
                }`}
              >
                <span className="truncate">{c.nome}</span>
                <span className="shrink-0 text-xs text-muted-foreground font-mono">{c.telefone}</span>
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

function ComboboxProduto({
  produtos,
  value,
  onChange,
  placeholder,
  buscarPlaceholder,
}) {
  const [open, setOpen] = useState(false)
  const [busca, setBusca] = useState("")
  const containerRef = useRef(null)

  useEffect(() => {
    function handleClickFora(e) {
      if (containerRef.current && !containerRef.current.contains(e.target)) {
        setOpen(false)
        setBusca("")
      }
    }
    document.addEventListener("mousedown", handleClickFora)
    return () => document.removeEventListener("mousedown", handleClickFora)
  }, [])

  const itemSelecionado = produtos.find((i) => String(i.id) === String(value))
  const itensFiltrados = produtos.filter((i) =>
    i.nome.toLowerCase().includes(busca.toLowerCase())
  )

  return (
    <div className="relative flex-1" ref={containerRef}>
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors hover:bg-accent/50"
      >
        <span className={`truncate text-left ${itemSelecionado ? "" : "text-muted-foreground"}`}>
          {itemSelecionado ? `${itemSelecionado.nome} (Est: ${itemSelecionado.estoque}) — R$ ${itemSelecionado.preco.toLocaleString("pt-BR")}` : placeholder}
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-md border border-border bg-popover shadow-lg text-popover-foreground">
          <div className="flex items-center gap-2 border-b border-border px-3 bg-muted/30">
            <Search className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            <input
              autoFocus
              placeholder={buscarPlaceholder}
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              className="flex h-9 w-full bg-transparent text-sm outline-none placeholder:text-muted-foreground"
            />
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {itensFiltrados.length === 0 ? (
              <p className="px-3 py-3 text-sm text-muted-foreground text-center">
                Nenhum produto encontrado.
              </p>
            ) : (
              itensFiltrados.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    onChange(String(p.id))
                    setOpen(false)
                    setBusca("")
                  }}
                  className={`flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground ${
                    String(p.id) === String(value) ? "bg-accent/60" : ""
                  }`}
                >
                  <span className="truncate">{p.nome} <span className="text-xs text-muted-foreground">(Est: {p.estoque})</span></span>
                  <span className="shrink-0 text-muted-foreground font-mono">
                    R$ {p.preco.toLocaleString("pt-BR")}
                  </span>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  )
}

export function TrocaDialog({ clientes, produtos, setProdutos, setVendas, trigger }) {
  const { empresaId } = useEmpresa()
  const [open, setOpen] = useState(false)
  const [clienteId, setClienteId] = useState("")

  // Produtos que saem da loja (com preço editável)
  const [itensSaida, setItensSaida] = useState([{ produtoId: "", quantidade: 1, precoUnitario: "" }])

  // Produto que ENTRA na loja (vai pro estoque)
  const [nomeEntrada, setNomeEntrada] = useState("")
  const [precoEntrada, setPrecoEntrada] = useState("")
  const [categoriaEntrada, setCategoriaEntrada] = useState("Outros")

  // Volta em dinheiro
  const [clientePagouVolta, setClientePagouVolta] = useState(false)
  const [valorVolta, setValorVolta] = useState("")

  const [salvando, setSalvando] = useState(false)

  const clienteAvulso = clientes.find(
    (c) => c.nome.trim().toLowerCase() === NOME_CLIENTE_AVULSO.toLowerCase()
  )
  const clientesParaEscolher = clientes.filter((c) => c.id !== clienteAvulso?.id)

  function resetForm() {
    setClienteId("")
    setItensSaida([{ produtoId: "", quantidade: 1, precoUnitario: "" }])
    setNomeEntrada("")
    setPrecoEntrada("")
    setCategoriaEntrada("Outros")
    setClientePagouVolta(false)
    setValorVolta("")
    setSalvando(false)
  }

  function addItem() {
    setItensSaida((prev) => [...prev, { produtoId: "", quantidade: 1, precoUnitario: "" }])
  }

  function removeItem(index) {
    setItensSaida((prev) => prev.filter((_, i) => i !== index))
  }

  function updateItem(index, field, value) {
    setItensSaida((prev) =>
      prev.map((item, i) => (i === index ? { ...item, [field]: value } : item))
    )
  }

  function precoEfetivo(item, produto) {
    if (item.precoUnitario !== "" && item.precoUnitario != null && !Number.isNaN(Number(item.precoUnitario))) {
      return Number(item.precoUnitario)
    }
    return produto?.preco ?? 0
  }

  const itensValidos = itensSaida.filter((i) => i.produtoId && i.quantidade > 0)

  // Total do que saiu da loja
  const totalSaida = itensValidos.reduce((acc, item) => {
    const produto = produtos.find((p) => String(p.id) === String(item.produtoId))
    return acc + precoEfetivo(item, produto) * Number(item.quantidade)
  }, 0)

  async function handleSubmit(e) {
    e.preventDefault()
    if (itensValidos.length === 0 || !nomeEntrada.trim() || salvando) return
    if (!empresaId) {
      alert("Não foi possível identificar a empresa do usuário logado.")
      return
    }

    setSalvando(true)

    let finalClienteId = clienteId
    let clienteNomeFinal = "Avulsos"

    if (!finalClienteId) {
      if (clienteAvulso) {
        finalClienteId = String(clienteAvulso.id)
      } else {
        const { data: novoAvulso } = await supabase
          .from("clientes")
          .insert({ nome: NOME_CLIENTE_AVULSO, telefone: "", total_compras: 0, empresa_id: empresaId })
          .select()
          .single()
        if (novoAvulso) finalClienteId = String(novoAvulso.id)
      }
    }

    const clienteObj = clientes.find((c) => String(c.id) === String(finalClienteId))
    if (clienteObj) clienteNomeFinal = clienteObj.nome

    // O preço de custo do produto que entrou é o valor dos itens que saíram da loja!
    const custoCalculado = totalSaida

    // 1. CADASTRAR O PRODUTO QUE ENTROU DIRETO NO ESTOQUE
    const { data: produtoCriado, error: erroProdEntrada } = await supabase
      .from("produtos")
      .insert({
        nome: nomeEntrada.trim(),
        categoria: categoriaEntrada,
        preco_custo: custoCalculado,
        preco: Number(precoEntrada) || 0,
        estoque: 1,
        empresa_id: empresaId,
      })
      .select()
      .single()

    if (erroProdEntrada) {
      alert("Erro ao cadastrar produto que entrou no estoque: " + erroProdEntrada.message)
      setSalvando(false)
      return
    }

    // 2. DAR BAIXA NO ESTOQUE DOS PRODUTOS QUE SAÍRAM
    for (const item of itensValidos) {
      const prodAtual = produtos.find((p) => String(p.id) === String(item.produtoId))
      if (!prodAtual) continue
      const novoEstoque = Math.max(0, prodAtual.estoque - Number(item.quantidade))

      await supabase.from("produtos").update({ estoque: novoEstoque }).eq("id", prodAtual.id)
    }

    // 3. SE O CLIENTE PAGOU VOLTA EM DINHEIRO
    const valorVoltaNum = Number(valorVolta) || 0
    if (clientePagouVolta && valorVoltaNum > 0) {
      const { data: vendaCriada } = await supabase
        .from("vendas")
        .insert({
          cliente_id: Number(finalClienteId),
          total: valorVoltaNum,
          forma_pagamento: "dinheiro",
          empresa_id: empresaId,
        })
        .select()
        .single()

      if (vendaCriada) {
        await supabase.from("venda_itens").insert({
          venda_id: vendaCriada.id,
          nome_produto: `Troca / Volta em dinheiro (${nomeEntrada.trim()})`,
          preco_unitario: valorVoltaNum,
          custo_unitario: 0,
          quantidade: 1,
          empresa_id: empresaId,
        })

        const novoTotal = (clienteObj?.totalCompras ?? 0) + valorVoltaNum
        await supabase.from("clientes").update({ total_compras: novoTotal }).eq("id", finalClienteId)
      }
    }

    // Atualiza estado local dos produtos
    if (setProdutos) {
      setProdutos((prev) => {
        let lista = prev.map((p) => {
          const match = itensValidos.find((i) => String(i.id) === String(p.id))
          if (match) {
            return { ...p, estoque: Math.max(0, p.estoque - Number(match.quantidade)) }
          }
          return p
        })
        return [
          {
            id: produtoCriado.id,
            nome: produtoCriado.nome,
            categoria: produtoCriado.categoria,
            precoCusto: Number(produtoCriado.preco_custo),
            preco: Number(produtoCriado.preco),
            estoque: produtoCriado.estoque,
            status: produtoCriado.estoque === 0 ? "Esgotado" : "Em estoque",
          },
          ...lista,
        ]
      })
    }

    setSalvando(false)
    resetForm()
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm() }}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="gap-2 bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 text-white shadow-sm font-medium">
            <ArrowRightLeft className="h-4 w-4" />
            🔄 Troca
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <ArrowRightLeft className="h-5 w-5 text-violet-400" />
            Registrar Troca de Mercadoria
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {/* Cliente (com combobox bonito em tema escuro) */}
          <div className="space-y-2">
            <Label>Cliente</Label>
            <ComboboxCliente
              clientes={clientesForChoices(clientes, clientesParaEscolher)}
              value={clienteId}
              onChange={setClienteId}
              placeholder="Cliente padrão (Avulsos)"
              buscarPlaceholder="Buscar cliente..."
            />
          </div>

          {/* O que SAIU da loja (com preço editável) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-violet-400 font-semibold">📤 O que SAIU da loja (Estoque)</Label>
              <span className="text-[11px] text-muted-foreground">Preço em branco = usa o de tabela</span>
            </div>
            <div className="space-y-2">
              {itensSaida.map((item, index) => {
                const produtoSelecionado = produtos.find((p) => String(p.id) === String(item.produtoId))
                return (
                  <div key={index} className="flex items-center gap-2">
                    <ComboboxProduto
                      produtos={produtos}
                      value={item.produtoId}
                      onChange={(v) => updateItem(index, "produtoId", v)}
                      placeholder="Selecione o produto que saiu"
                      buscarPlaceholder="Buscar produto..."
                    />

                    <div className="relative w-24 shrink-0">
                      <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                        R$
                      </span>
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        className="pl-6 text-sm"
                        placeholder={produtoSelecionado ? produtoSelecionado.preco.toLocaleString("pt-BR") : "0,00"}
                        value={item.precoUnitario}
                        onChange={(e) => updateItem(index, "precoUnitario", e.target.value)}
                      />
                    </div>

                    <Input
                      type="number"
                      min="1"
                      className="w-16 shrink-0 text-sm"
                      value={item.quantidade}
                      onChange={(e) => updateItem(index, "quantidade", e.target.value)}
                    />

                    {itensSaida.length > 1 && (
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10 shrink-0 h-9 w-9"
                        onClick={() => removeItem(index)}
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    )}
                  </div>
                )
              })}
            </div>

            <Button
              type="button"
              variant="outline"
              size="sm"
              className="gap-1 mt-1 text-xs"
              onClick={addItem}
            >
              <Plus className="h-3.5 w-3.5" />
              Adicionar outro produto que saiu
            </Button>
          </div>

          {/* O que ENTROU na loja (Vai para o estoque) */}
          <div className="rounded-xl border border-emerald-500/30 bg-gradient-to-r from-emerald-500/10 via-transparent to-transparent p-4 space-y-3">
            <div className="flex items-center gap-2">
              <PackagePlus className="h-4 w-4 text-emerald-400" />
              <Label className="text-emerald-400 font-semibold">📥 O que ENTROU na troca (Vai pra prateleira)</Label>
            </div>
            
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="nomeEntrada" className="text-xs text-muted-foreground">Nome do produto que o cliente deu</Label>
                <Input
                  id="nomeEntrada"
                  placeholder="Ex: PC Gamer / Samsung S20"
                  value={nomeEntrada}
                  onChange={(e) => setNomeEntrada(e.target.value)}
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs text-muted-foreground">Preço de Custo (Automático)</Label>
                  <div className="flex h-9 w-full items-center rounded-md border border-input bg-muted/40 px-3 text-sm font-mono text-muted-foreground">
                    R$ {totalSaida.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
                  </div>
                  <p className="text-[10px] text-muted-foreground">Calculado pelo valor dos itens que saíram.</p>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="precoEntrada" className="text-xs text-muted-foreground">Preço de Venda (Prateleira) R$</Label>
                  <Input
                    id="precoEntrada"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0,00"
                    className="font-mono font-medium"
                    value={precoEntrada}
                    onChange={(e) => setPrecoEntrada(e.target.value)}
                    required
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Volta em dinheiro */}
          <div className="rounded-xl border border-border bg-card/50 p-4 space-y-3">
            <div className="flex items-center justify-between">
              <Label className="text-sm font-medium">Cliente pagou volta em dinheiro?</Label>
              <input
                type="checkbox"
                checked={clientePagouVolta}
                onChange={(e) => setClientePagouVolta(e.target.checked)}
                className="h-4 w-4 rounded border-border accent-violet-500 cursor-pointer"
              />
            </div>

            {clientePagouVolta && (
              <div className="space-y-1.5 pt-1">
                <Label htmlFor="valorVolta" className="text-xs text-muted-foreground">Valor da volta paga pelo cliente (R$)</Label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">R$</span>
                  <Input
                    id="valorVolta"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0,00"
                    className="pl-7 font-mono font-medium"
                    value={valorVolta}
                    onChange={(e) => setValorVolta(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={itensValidos.length === 0 || !nomeEntrada.trim() || salvando}
              className="bg-gradient-to-r from-violet-600 to-indigo-600 hover:from-violet-700 hover:to-indigo-700 font-bold"
            >
              {salvando ? "Salvando troca..." : "Concluir Troca"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function clientesForChoices(clientes, clientesParaEscolher) {
  return clientes
}