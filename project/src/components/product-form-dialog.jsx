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

const NOVA_CATEGORIA = "__nova__"

function calcularStatus(estoqueNum) {
  if (estoqueNum === 0) return "Esgotado"
  if (estoqueNum <= 5) return "Estoque baixo"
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
  const [categoria, setCategoria] = useState("")
  const [criandoCategoria, setCriandoCategoria] = useState(false)
  const [novaCategoria, setNovaCategoria] = useState("")
  const [marca, setMarca] = useState("")
  const [precoCusto, setPrecoCusto] = useState("")
  const [preco, setPreco] = useState("")
  const [estoque, setEstoque] = useState("")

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
      setMarca(produtoEditando.marca ?? "")
      setPrecoCusto(String(produtoEditando.precoCusto ?? ""))
      setPreco(String(produtoEditando.preco))
      setEstoque(String(produtoEditando.estoque))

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
    setCategoria(opcoesCategoria[0] ?? "")
    setCriandoCategoria(opcoesCategoria.length === 0)
    setNovaCategoria("")
    setMarca("")
    setPrecoCusto("")
    setPreco("")
    setEstoque("")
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
    const status = calcularStatus(estoqueNum)

    const dadosProduto = {
      nome: nome.trim(),
      modelo: modelo.trim(),
      categoria: categoriaFinal,
      marca: marca.trim(),
      precoCusto: Number(precoCusto),
      preco: Number(preco),
      estoque: estoqueNum,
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