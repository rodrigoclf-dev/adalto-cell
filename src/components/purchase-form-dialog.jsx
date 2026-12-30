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
import { Plus, Search } from "lucide-react"
import { listarFornecedores, acharFornecedorPorNome } from "@/lib/fornecedores"

export function PurchaseFormDialog({ produtos, onAddCompra }) {
  const [open, setOpen] = useState(false)
  const [modo, setModo] = useState("existente") // "existente" | "novo"

  const [produtoId, setProdutoId] = useState("")
  const [buscaProduto, setBuscaProduto] = useState("")
  const [nomeNovo, setNomeNovo] = useState("")
  const [categoriaNova, setCategoriaNova] = useState("Smartphone")
  const [precoVendaNovo, setPrecoVendaNovo] = useState("")

  const [fornecedor, setFornecedor] = useState("")
  const [quantidade, setQuantidade] = useState("")
  const [custoUnitario, setCustoUnitario] = useState("")
  const [dataCompra, setDataCompra] = useState(() => hojeISO())
  // Fornecedores cadastrados viram sugestão no campo (dá pra digitar outro nome também).
  const [fornecedores, setFornecedores] = useState([])

  useEffect(() => {
    if (!open) return
    listarFornecedores().then(({ data }) => setFornecedores((data ?? []).filter((f) => f.ativo)))
  }, [open])

  function hojeISO() {
    const d = new Date()
    const tz = d.getTimezoneOffset() * 60000
    return new Date(d - tz).toISOString().slice(0, 10)
  }

  const produtosFiltrados = produtos.filter((p) =>
    p.nome.toLowerCase().includes(buscaProduto.toLowerCase())
  )

  function resetForm() {
    setModo("existente")
    setProdutoId("")
    setBuscaProduto("")
    setNomeNovo("")
    setCategoriaNova("Smartphone")
    setPrecoVendaNovo("")
    setFornecedor("")
    setQuantidade("")
    setCustoUnitario("")
    setDataCompra(hojeISO())
  }

  function handleSubmit(e) {
    e.preventDefault()

    if (!fornecedor.trim() || !quantidade || !custoUnitario) return

    const quantidadeNum = Number(quantidade)
    const custoUnitarioNum = Number(custoUnitario)

    // combina a data escolhida com o horário atual, pra manter a ordenação
    // do dia coerente mesmo quando a compra é lançada com atraso
    const agora = new Date()
    const [ano, mes, dia] = dataCompra.split("-").map(Number)
    const criadoEm = new Date(
      ano,
      mes - 1,
      dia,
      agora.getHours(),
      agora.getMinutes(),
      agora.getSeconds()
    ).toISOString()

    if (modo === "existente") {
      if (!produtoId) return
      const produto = produtos.find((p) => String(p.id) === produtoId)
      if (!produto) return

      onAddCompra({
        id: Date.now(),
        produtoId: produto.id,
        produtoNome: produto.nome,
        produtoNovo: null,
        fornecedor: fornecedor.trim(),
        fornecedorId: acharFornecedorPorNome(fornecedores, fornecedor)?.id ?? null,
        quantidade: quantidadeNum,
        custoUnitario: custoUnitarioNum,
        total: quantidadeNum * custoUnitarioNum,
        data: new Date(criadoEm).toLocaleDateString("pt-BR"),
        criadoEm,
      })
    } else {
      if (!nomeNovo.trim() || !precoVendaNovo) return
      const novoProdutoId = Date.now()

      onAddCompra({
        id: Date.now() + 1,
        produtoId: novoProdutoId,
        produtoNome: nomeNovo.trim(),
        produtoNovo: {
          id: novoProdutoId,
          nome: nomeNovo.trim(),
          categoria: categoriaNova,
          preco: Number(precoVendaNovo),
        },
        fornecedor: fornecedor.trim(),
        fornecedorId: acharFornecedorPorNome(fornecedores, fornecedor)?.id ?? null,
        quantidade: quantidadeNum,
        custoUnitario: custoUnitarioNum,
        total: quantidadeNum * custoUnitarioNum,
        data: new Date(criadoEm).toLocaleDateString("pt-BR"),
        criadoEm,
      })
    }

    resetForm()
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={(v) => { setOpen(v); if (!v) resetForm() }}>
      <DialogTrigger asChild>
        <Button className="gap-2">
          <Plus className="h-4 w-4" />
          Nova compra
        </Button>
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Registrar compra</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-2 rounded-lg bg-muted p-1">
          <button
            type="button"
            onClick={() => setModo("existente")}
            className={`rounded-md py-1.5 text-sm font-medium transition-colors ${
              modo === "existente"
                ? "bg-background shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Produto existente
          </button>
          <button
            type="button"
            onClick={() => setModo("novo")}
            className={`rounded-md py-1.5 text-sm font-medium transition-colors ${
              modo === "novo"
                ? "bg-background shadow-sm"
                : "text-muted-foreground hover:text-foreground"
            }`}
          >
            Produto novo
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {modo === "existente" ? (
            <div className="space-y-2">
              <Label htmlFor="produto">Produto</Label>
              <div className="relative">
                <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Buscar produto..."
                  className="pl-8"
                  value={buscaProduto}
                  onChange={(e) => setBuscaProduto(e.target.value)}
                />
              </div>
              <Select value={produtoId} onValueChange={setProdutoId}>
                <SelectTrigger id="produto">
                  <SelectValue placeholder="Selecione um produto" />
                </SelectTrigger>
                <SelectContent>
                  {produtosFiltrados.length === 0 ? (
                    <p className="px-2 py-1.5 text-sm text-muted-foreground">
                      Nenhum produto encontrado.
                    </p>
                  ) : (
                    produtosFiltrados.map((produto) => (
                      <SelectItem key={produto.id} value={String(produto.id)}>
                        {produto.nome}
                      </SelectItem>
                    ))
                  )}
                </SelectContent>
              </Select>
              {produtos.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Nenhum produto cadastrado ainda — use "Produto novo".
                </p>
              )}
            </div>
          ) : (
            <>
              <div className="space-y-2">
                <Label htmlFor="nomeNovo">Nome do produto</Label>
                <Input
                  id="nomeNovo"
                  placeholder="Ex: iPhone 14 128GB"
                  value={nomeNovo}
                  onChange={(e) => setNomeNovo(e.target.value)}
                  required
                />
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <Label htmlFor="categoriaNova">Categoria</Label>
                  <Select value={categoriaNova} onValueChange={setCategoriaNova}>
                    <SelectTrigger id="categoriaNova">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Smartphone">Smartphone</SelectItem>
                      <SelectItem value="Acessório">Acessório</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="precoVendaNovo">Preço de venda (R$)</Label>
                  <Input
                    id="precoVendaNovo"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="0,00"
                    value={precoVendaNovo}
                    onChange={(e) => setPrecoVendaNovo(e.target.value)}
                    required
                  />
                </div>
              </div>
            </>
          )}

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="fornecedor">Fornecedor</Label>
              <Input
                id="fornecedor"
                placeholder="Ex: Distribuidora XYZ"
                list="lista-fornecedores"
                autoComplete="off"
                value={fornecedor}
                onChange={(e) => setFornecedor(e.target.value)}
                required
              />
              <datalist id="lista-fornecedores">
                {fornecedores.map((f) => (
                  <option key={f.id} value={f.nome} />
                ))}
              </datalist>
            </div>
            <div className="space-y-2">
              <Label htmlFor="dataCompra">Data da compra</Label>
              <Input
                id="dataCompra"
                type="date"
                value={dataCompra}
                onChange={(e) => setDataCompra(e.target.value)}
                max={hojeISO()}
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="quantidade">Quantidade</Label>
              <Input
                id="quantidade"
                type="number"
                min="1"
                placeholder="0"
                value={quantidade}
                onChange={(e) => setQuantidade(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="custoUnitario">Custo unitário (R$)</Label>
              <Input
                id="custoUnitario"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={custoUnitario}
                onChange={(e) => setCustoUnitario(e.target.value)}
                required
              />
            </div>
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">Registrar compra</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}