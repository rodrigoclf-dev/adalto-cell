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
import { Plus, ArrowLeft } from "lucide-react"
import { ORIGENS, CSOSNS, CFOPS, UNIDADES, NCMS_SUGERIDOS } from "@/lib/fiscal"
import { listarFornecedores } from "@/lib/fornecedores"

const NOVA_CATEGORIA = "__nova__"
const SEM_FORNECEDOR = "__nenhum__"

function calcularStatus(estoqueNum, minimo) {
  if (estoqueNum === 0) return "Esgotado"
  if (estoqueNum <= (minimo ?? 5)) return "Estoque baixo"
  return "Em estoque"
}

export function ProductFormDialog({
  onAddProduct,
  onEditProduct,
  produtoEditando,
  trigger,
  categoriasExistentes = [],
  categoriasSugestao = [],
  onNovaCategoria,
}) {
  const [open, setOpen] = useState(false)
  const [nome, setNome] = useState("")
  const [modelo, setModelo] = useState("")
  const [codigoBarras, setCodigoBarras] = useState("")
  const [fiscal, setFiscal] = useState({ ncm: "", cest: "", cfop: "", origem: "", unidade: "", csosn: "" })
  const mudarFiscal = (campo, valor) => setFiscal((f) => ({ ...f, [campo]: valor }))
  const [categoria, setCategoria] = useState("")
  const [criandoCategoria, setCriandoCategoria] = useState(false)
  const [novaCategoria, setNovaCategoria] = useState("")
  const [marca, setMarca] = useState("")
  const [precoCusto, setPrecoCusto] = useState("")
  const [preco, setPreco] = useState("")
  const [estoque, setEstoque] = useState("")
  const [estoqueMinimo, setEstoqueMinimo] = useState("")
  const [fornecedorId, setFornecedorId] = useState(SEM_FORNECEDOR)
  const [fornecedores, setFornecedores] = useState([])

  useEffect(() => {
    if (!open) return
    listarFornecedores().then(({ data }) => setFornecedores(data ?? []))
  }, [open])

  const isEditMode = !!produtoEditando

  // Junta as categorias já cadastradas na tabela "categorias" com as que já
  // existem em produtos (caso alguma tenha ficado de fora), sem duplicar
  const opcoesCategoria = [...new Set([...categoriasSugestao, ...categoriasExistentes])].sort((a, b) =>
    a.localeCompare(b, "pt-BR")
  )

  useEffect(() => {
    if (open && produtoEditando) {
      setNome(produtoEditando.nome)
      setModelo(produtoEditando.modelo ?? "")
      setCodigoBarras(produtoEditando.codigoBarras ?? "")
      setFiscal({
        ncm: produtoEditando.ncm ?? "",
        cest: produtoEditando.cest ?? "",
        cfop: produtoEditando.cfop ?? "",
        origem: produtoEditando.origem != null ? String(produtoEditando.origem) : "",
        unidade: produtoEditando.unidade ?? "",
        csosn: produtoEditando.csosn ?? "",
      })
      setMarca(produtoEditando.marca ?? "")
      setPrecoCusto(String(produtoEditando.precoCusto ?? ""))
      setPreco(String(produtoEditando.preco))
      setEstoque(String(produtoEditando.estoque))
      setEstoqueMinimo(produtoEditando.estoqueMinimo != null ? String(produtoEditando.estoqueMinimo) : "")
      setFornecedorId(produtoEditando.fornecedorId != null ? String(produtoEditando.fornecedorId) : SEM_FORNECEDOR)

      // Se a categoria do produto não estiver na lista de sugestões, abre
      // direto no modo "digitar categoria" já preenchido com o valor atual
      if (opcoesCategoria.includes(produtoEditando.categoria)) {
        setCategoria(produtoEditando.categoria)
        setCriandoCategoria(false)
        setNovaCategoria("")
      } else {
        setCriandoCategoria(true)
        setNovaCategoria(produtoEditando.categoria)
      }
    } else if (open && !produtoEditando) {
      resetForm()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, produtoEditando])

  function resetForm() {
    setNome("")
    setModelo("")
    setCodigoBarras("")
    setFiscal({ ncm: "", cest: "", cfop: "", origem: "", unidade: "", csosn: "" })
    setCategoria(opcoesCategoria[0] ?? "")
    setCriandoCategoria(opcoesCategoria.length === 0)
    setNovaCategoria("")
    setMarca("")
    setPrecoCusto("")
    setPreco("")
    setEstoque("")
    setEstoqueMinimo("")
    setFornecedorId(SEM_FORNECEDOR)
  }

  function handleCategoriaChange(valor) {
    if (valor === NOVA_CATEGORIA) {
      setCriandoCategoria(true)
      setNovaCategoria("")
    } else {
      setCategoria(valor)
    }
  }

  function handleSubmit(e) {
    e.preventDefault()

    const categoriaFinal = criandoCategoria ? novaCategoria.trim() : categoria

    if (!nome.trim() || !preco || !precoCusto || estoque === "" || !categoriaFinal) return

    // Se a categoria foi digitada na mão e ainda não existe na lista, salva
    // ela na tabela "categorias" pra virar sugestão pra todo mundo depois
    if (criandoCategoria && !opcoesCategoria.includes(categoriaFinal)) {
      onNovaCategoria?.(categoriaFinal)
    }

    const estoqueNum = Number(estoque)
    const minimoNum = estoqueMinimo === "" ? null : Math.max(0, Number(estoqueMinimo))
    const status = calcularStatus(estoqueNum, minimoNum)

    const dadosProduto = {
      nome: nome.trim(),
      modelo: modelo.trim(),
      codigoBarras: codigoBarras.replace(/\s+/g, "") || null,
      ncm: fiscal.ncm.replace(/\D/g, "") || null,
      cest: fiscal.cest.replace(/\D/g, "") || null,
      cfop: fiscal.cfop || null,
      origem: fiscal.origem === "" ? null : Number(fiscal.origem),
      unidade: fiscal.unidade || null,
      csosn: fiscal.csosn || null,
      categoria: categoriaFinal,
      marca: marca.trim(),
      precoCusto: Number(precoCusto),
      preco: Number(preco),
      estoque: estoqueNum,
      estoqueMinimo: minimoNum,
      fornecedorId: fornecedorId === SEM_FORNECEDOR ? null : Number(fornecedorId),
      status,
    }

    if (isEditMode) {
      onEditProduct({ ...produtoEditando, ...dadosProduto })
    } else {
      onAddProduct({ id: Date.now(), ...dadosProduto })
    }

    resetForm()
    setOpen(false)
  }

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="gap-2">
            <Plus className="h-4 w-4" />
            Novo produto
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{isEditMode ? "Editar produto" : "Novo produto"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="nome">Nome do produto</Label>
            <Input
              id="nome"
              placeholder="Ex: Capinha transparente"
              value={nome}
              onChange={(e) => setNome(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="categoria">Categoria</Label>
              {criandoCategoria ? (
                <div className="flex gap-1">
                  <Input
                    id="categoria"
                    placeholder="Digite a categoria"
                    value={novaCategoria}
                    onChange={(e) => setNovaCategoria(e.target.value)}
                    autoFocus
                    required
                  />
                  {opcoesCategoria.length > 0 && (
                    <Button
                      type="button"
                      variant="outline"
                      size="icon"
                      title="Voltar para a lista"
                      onClick={() => {
                        setCriandoCategoria(false)
                        setNovaCategoria("")
                        setCategoria(opcoesCategoria[0])
                      }}
                    >
                      <ArrowLeft className="h-4 w-4" />
                    </Button>
                  )}
                </div>
              ) : (
                <Select value={categoria} onValueChange={handleCategoriaChange}>
                  <SelectTrigger id="categoria">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {opcoesCategoria.map((c) => (
                      <SelectItem key={c} value={c}>{c}</SelectItem>
                    ))}
                    <SelectItem value={NOVA_CATEGORIA}>+ Digitar nova categoria...</SelectItem>
                  </SelectContent>
                </Select>
              )}
            </div>
            <div className="space-y-2">
              <Label htmlFor="marca">Marca</Label>
              <Input
                id="marca"
                placeholder="Ex: Samsung"
                value={marca}
                onChange={(e) => setMarca(e.target.value)}
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="modelo">Modelo / compatibilidade</Label>
            <Input
              id="modelo"
              placeholder="Ex: A02, iPhone 13..."
              value={modelo}
              onChange={(e) => setModelo(e.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="codigoBarras">Código de barras (opcional)</Label>
            <Input
              id="codigoBarras"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Bipe o código da caixa ou deixe em branco"
              value={codigoBarras}
              onChange={(e) => setCodigoBarras(e.target.value)}
              onKeyDown={(e) => {
                // Leitor de código aperta Enter no fim: não deixa salvar o formulário sem querer
                if (e.key === "Enter") e.preventDefault()
              }}
            />
            <p className="text-[11px] text-muted-foreground">Em branco, o sistema usa um código interno na etiqueta.</p>
          </div>

          <details className="group rounded-md border border-border px-3 py-2" open={!!fiscal.ncm || undefined}>
            <summary className="cursor-pointer select-none text-sm font-medium">
              Dados fiscais <span className="font-normal text-muted-foreground">(pra nota fiscal — opcional)</span>
            </summary>
            <div className="mt-3 space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="ncm">NCM</Label>
                  <Input id="ncm" list="ncms-sugeridos" inputMode="numeric" maxLength={10} placeholder="8 números" value={fiscal.ncm} onChange={(e) => mudarFiscal("ncm", e.target.value)} />
                  <datalist id="ncms-sugeridos">
                    {NCMS_SUGERIDOS.map((n) => <option key={n.ncm} value={n.ncm}>{n.nome}</option>)}
                  </datalist>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cest">CEST</Label>
                  <Input id="cest" inputMode="numeric" maxLength={9} placeholder="Se tiver" value={fiscal.cest} onChange={(e) => mudarFiscal("cest", e.target.value)} />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="cfop">CFOP</Label>
                  <select id="cfop" value={fiscal.cfop} onChange={(e) => mudarFiscal("cfop", e.target.value)} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
                    <option value="">—</option>
                    {CFOPS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="csosn">CSOSN / CST</Label>
                  <select id="csosn" value={fiscal.csosn} onChange={(e) => mudarFiscal("csosn", e.target.value)} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
                    <option value="">—</option>
                    {CSOSNS.map((c) => <option key={c.id} value={c.id}>{c.nome}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-[1fr_7rem] gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="origem">Origem</Label>
                  <select id="origem" value={fiscal.origem} onChange={(e) => mudarFiscal("origem", e.target.value)} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
                    <option value="">—</option>
                    {ORIGENS.map((o) => <option key={o.id} value={o.id}>{o.nome}</option>)}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="unidade">Unidade</Label>
                  <select id="unidade" value={fiscal.unidade} onChange={(e) => mudarFiscal("unidade", e.target.value)} className="h-9 w-full rounded-md border border-input bg-transparent px-2 text-sm">
                    <option value="">UN</option>
                    {UNIDADES.filter((u) => u !== "UN").map((u) => <option key={u} value={u}>{u}</option>)}
                  </select>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">Na dúvida, pergunte pro contador. Dá pra preencher vários de uma vez em Dados fiscais.</p>
            </div>
          </details>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="precoCusto">Preço de custo (R$)</Label>
              <Input
                id="precoCusto"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={precoCusto}
                onChange={(e) => setPrecoCusto(e.target.value)}
                required
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="preco">Preço de venda (R$)</Label>
              <Input
                id="preco"
                type="number"
                step="0.01"
                min="0"
                placeholder="0,00"
                value={preco}
                onChange={(e) => setPreco(e.target.value)}
                required
              />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="estoque">Estoque</Label>
            <Input
              id="estoque"
              type="number"
              min="0"
              placeholder="0"
              value={estoque}
              onChange={(e) => setEstoque(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label htmlFor="estoqueMinimo">Estoque mínimo</Label>
              <Input
                id="estoqueMinimo"
                type="number"
                min="0"
                placeholder="Padrão: 5"
                value={estoqueMinimo}
                onChange={(e) => setEstoqueMinimo(e.target.value)}
              />
            </div>
            <div className="space-y-2">
              <Label htmlFor="fornecedorProduto">Fornecedor preferido</Label>
              <Select value={fornecedorId} onValueChange={setFornecedorId}>
                <SelectTrigger id="fornecedorProduto" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={SEM_FORNECEDOR}>Nenhum</SelectItem>
                  {fornecedores.map((f) => (
                    <SelectItem key={f.id} value={String(f.id)}>{f.nome}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
          <p className="-mt-2 text-xs text-muted-foreground">Quando o estoque chegar no mínimo, o produto aparece em Reposição.</p>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setOpen(false)}>
              Cancelar
            </Button>
            <Button type="submit">{isEditMode ? "Salvar alterações" : "Salvar produto"}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}