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
import { Textarea } from "@/components/ui/textarea"
import { Plus, Trash2, Search, ChevronsUpDown, UserRound, Users, UserPlus, ArrowLeft, RefreshCcw } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"

const NOME_CLIENTE_AVULSO = "Avulsos"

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
          {itemSelecionado ? `${itemSelecionado.nome} — R$ ${itemSelecionado.preco.toLocaleString("pt-BR")}` : placeholder}
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 opacity-50" />
      </button>

      {open && (
        <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-md border border-border bg-popover shadow-lg">
          <div className="flex items-center gap-2 border-b border-border px-3">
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
                  <span className="truncate">{p.nome}</span>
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

export function RoloDialog({ clientes, produtos, onAddRolo, trigger }) {
  const { empresaId } = useEmpresa()
  const [open, setOpen] = useState(false)
  const [clienteId, setClienteId] = useState("")
  
  // Itens que saem da loja (estoque)
  const [itensSaida, setItensSaida] = useState([{ produtoId: "", quantidade: 1, precoUnitario: "" }])
  
  // O que entrou do cliente na troca
  const [descricaoEntrada, setDescricaoEntrada] = useState("")
  const [valorEntrada, setValorEntrada] = useState("")
  
  // Diferença em dinheiro (volta)
  const [voltaDinheiro, setVoltaDinheiro] = useState("")
  const [salvando, setSalvando] = useState(false)

  const clienteAvulso = clientes.find(
    (c) => c.nome.trim().toLowerCase() === NOME_CLIENTE_AVULSO.toLowerCase()
  )
  const clientesParaEscolher = clientes.filter((c) => c.id !== clienteAvulso?.id)

  function resetForm() {
    setClienteId("")
    setItensSaida([{ produtoId: "", quantidade: 1, precoUnitario: "" }])
    setDescricaoEntrada("")
    setValorEntrada("")
    setVoltaDinheiro("")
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

  const totalSaida = itensValidos.reduce((acc, item) => {
    const produto = produtos.find((p) => String(p.id) === String(item.produtoId))
    return acc + precoEfetivo(item, produto) * Number(item.quantidade)
  }, 0)

  const valorEntradaNum = Number(valorEntrada) || 0
  const diferenca = totalSaida - valorEntradaNum

  async function handleSubmit(e) {
    e.preventDefault()
    if (salvando) return

    if (!empresaId) {
      alert("Empresa não identificada. Faça login novamente.")
      return
    }

    let finalClienteId = clienteId
    let clienteNomeFinal = "Avulsos"

    if (!finalClienteId) {
      if (clienteAvulso) {
        finalClienteId = String(clienteAvulso.id)
      } else {
        // Se não tiver o cliente Avulso, tenta achar ou criar
        const { data: novoAvulso } = await supabase
          .from("clientes")
          .insert({ nome: NOME_CLIENTE_AVULSO, telefone: "", total_compras: 0, empresa_id: empresaId })
          .select()
          .single()
        if (novoAvulso) {
          finalClienteId = String(novoAvulso.id)
        }
      }
    }

    const clienteObj = clientes.find((c) => String(c.id) === String(finalClienteId))
    if (clienteObj) clienteNomeFinal = clienteObj.nome

    setSalvando(true)

    const itensCompletos = itensValidos.map((item) => {
      const produto = produtos.find((p) => String(p.id) === String(item.produtoId))
      return {
        produtoId: produto.id,
        nome: produto.nome,
        preco: precoEfetivo(item, produto),
        custoUnitario: produto.precoCusto,
        quantidade: Number(item.quantidade),
      }
    })

    // Adiciona o item de entrada como um item descritivo no rolo se houver
    if (descricaoEntrada.trim()) {
      itensCompletos.push({
        produtoId: null,
        nome: `[TROCA/ENTROU] ${descricaoEntrada.trim()} (Avaliado em R$ ${valorEntradaNum.toLocaleString("pt-BR")})`,
        preco: -valorEntradaNum, // abate do total do rolo
        custoUnitario: 0,
        quantidade: 1,
      })
    }

    // O total líquido da venda do rolo é a diferença ou o valor da volta
    const totalLiquido = Math.max(0, diferenca)

    onAddRolo({
      id: Date.now(),
      clienteId: Number(finalClienteId),
      clienteNome: clienteNomeFinal,
      itens: itensCompletos,
      total: totalLiquido,
      descricaoRolo: `Rolo: Saiu mercadoria e entrou "${descricaoEntrada || 'Produto'}" avaliado em R$ ${valorEntradaNum.toFixed(2)}`,
      data: new Date().toISOString(),
    })

    setSalvando(false)
    resetForm()
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm() }}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button variant="outline" className="gap-2 border-violet-500/30 text-violet-400 hover:bg-violet-500/10 hover:text-violet-300">
            <RefreshCcw className="h-4 w-4" />
            🔁 Rolo / Troca
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <RefreshCcw className="h-5 w-5 text-violet-400" />
            Registrar Rolo / Troca de Mercadoria
          </DialogTitle>
        </DialogHeader>

        <form onSubmit={handleSubmit} className="space-y-5 pt-2">
          {/* Cliente */}
          <div className="space-y-2">
            <Label>Cliente</Label>
            <div className="relative">
              <select
                value={clienteId}
                onChange={(e) => setClienteId(e.target.value)}
                className="flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              >
                <option value="">Cliente padrão (Avulsos)</option>
                {clientesParaEscolher.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.nome} {c.telefone ? `(${c.telefone})` : ""}
                  </option>
                ))}
              </select>
            </div>
            <p className="text-[11px] text-muted-foreground">
              Se não escolher ninguém, será registrado automaticamente em <span className="font-medium text-foreground">Avulsos</span>.
            </p>
          </div>

          {/* O que SAIU da loja (Estoque) */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <Label className="text-violet-400 font-semibold">📤 O que SAIU da loja (Estoque)</Label>
              <span className="text-[11px] text-muted-foreground">Baixa o estoque e calcula o custo</span>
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
                        placeholder={produtoSelecionado ? produtoSelecionado.preco.toLocaleString("pt-BR") : "Preço"}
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

          {/* O que ENTROU na troca (Cliente ofereceu) */}
          <div className="rounded-xl border border-border bg-card/50 p-4 space-y-3">
            <Label className="text-emerald-400 font-semibold">📥 O que ENTROU na troca (Do cliente)</Label>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div className="sm:col-span-2 space-y-1.5">
                <Label htmlFor="descEntrada" className="text-xs text-muted-foreground">O que o cliente deu (Ex: PC Gamer, iPhone 11)</Label>
                <Input
                  id="descEntrada"
                  placeholder="Ex: PC Gamer completo com i5"
                  value={descricaoEntrada}
                  onChange={(e) => setDescricaoEntrada(e.target.value)}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="valEntrada" className="text-xs text-muted-foreground">Avaliado em (R$)</Label>
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">R$</span>
                  <Input
                    id="valEntrada"
                    type="number"
                    min="0"
                    step="0.01"
                    placeholder="0,00"
                    className="pl-7 font-mono font-medium"
                    value={valorEntrada}
                    onChange={(e) => setValorEntrada(e.target.value)}
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Resumo do Rolo */}
          <div className="rounded-xl border border-violet-500/30 bg-gradient-to-r from-violet-500/10 via-transparent to-emerald-500/5 p-4 space-y-2">
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Total da saída (Loja):</span>
              <span className="font-mono font-semibold">R$ {totalSaida.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="flex justify-between text-sm">
              <span className="text-muted-foreground">Avaliação da entrada (Cliente):</span>
              <span className="font-mono font-semibold text-emerald-400">- R$ {valorEntradaNum.toLocaleString("pt-BR", { minimumFractionDigits: 2 })}</span>
            </div>
            <div className="border-t border-border/60 pt-2 flex items-center justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wider text-violet-400">Diferença / Volta</p>
                <p className="text-[11px] text-muted-foreground">
                  {diferenca > 0 ? "Cliente pagou a volta em dinheiro" : diferenca < 0 ? "Loja voltou troco ao cliente" : "Troca pau a pau (sem volta)"}
                </p>
              </div>
              <span className="text-2xl font-black font-mono tabular-nums text-emerald-400">
                R$ {Math.abs(diferenca).toLocaleString("pt-BR", { minimumFractionDigits: 2 })}
              </span>
            </div>
          </div>

          <DialogFooter className="gap-2 sm:gap-0 pt-2">
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button
              type="submit"
              disabled={itensValidos.length === 0 || salvando}
              className="bg-gradient-to-r from-violet-600 to-fuchsia-600 hover:from-violet-700 hover:to-fuchsia-700 font-bold"
            >
              {salvando ? "Salvando rolo..." : "Registrar Rolo / Troca"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}