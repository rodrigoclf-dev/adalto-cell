import { StatCard } from "@/components/stat-card"
import { useState, useEffect } from "react"
import { useSearchParams } from "react-router-dom"
import { Card, CardContent } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Search, Boxes, AlertTriangle, Wallet2, TrendingUp, Trash2, Pencil,
  Smartphone, Shield, Layers, BatteryCharging, Headphones, Cable, Package, Coins,
} from "lucide-react"
import { ProductFormDialog } from "@/components/product-form-dialog"
import { VitrineDialog } from "@/components/vitrine-dialog"
import { GerenciarCategoriasDialog } from "@/components/gerenciar-categorias-dialog"
import { supabase } from "@/lib/supabase"
import { useCustoVisibility } from "@/contexts/custo-visibility"
import { useEmpresa } from "@/contexts/empresa-context"
import { registrarAuditoria, diffCampos } from "@/lib/auditoria"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

export const produtosIniciais = []

const CATEGORIAS_CONFIG = {
  Smartphone: { icon: Smartphone, classes: "bg-violet-500/10 text-violet-400 border-violet-500/20" },
  Capinha: { icon: Shield, classes: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
  Película: { icon: Layers, classes: "bg-cyan-500/10 text-cyan-400 border-cyan-500/20" },
  Carregador: { icon: BatteryCharging, classes: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  Fone: { icon: Headphones, classes: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  Cabo: { icon: Cable, classes: "bg-pink-500/10 text-pink-400 border-pink-500/20" },
}
const CATEGORIA_PADRAO = { icon: Package, classes: "bg-slate-500/10 text-slate-400 border-slate-500/20" }

function configDe(categoria) {
  return CATEGORIAS_CONFIG[categoria] ?? CATEGORIA_PADRAO
}

function calcularMargem(preco, precoCusto) {
  if (!preco) return 0
  return (((preco - precoCusto) / preco) * 100).toFixed(0)
}

// minimo = estoque mínimo do produto (vazio = 5, o padrão antigo)
function statusDe(estoque, minimo) {
  if (estoque === 0) return "Esgotado"
  if (estoque <= (minimo ?? 5)) return "Estoque baixo"
  return "Em estoque"
}

function paraFront(row) {
  return {
    id: row.id,
    nome: row.nome,
    categoria: row.categoria,
    marca: row.marca ?? null,
    modelo: row.modelo,
    codigoBarras: row.codigo_barras ?? null,
    ncm: row.ncm ?? null,
    cest: row.cest ?? null,
    cfop: row.cfop ?? null,
    origem: row.origem ?? null,
    unidade: row.unidade ?? null,
    csosn: row.csosn ?? null,
    precoCusto: Number(row.preco_custo),
    preco: Number(row.preco),
    estoque: row.estoque,
    estoqueMinimo: row.estoque_minimo ?? null,
    fornecedorId: row.fornecedor_id ?? null,
    status: statusDe(row.estoque, row.estoque_minimo),
  }
}

function paraBanco(produto) {
  return {
    nome: produto.nome,
    categoria: produto.categoria,
    marca: produto.marca ?? null,
    modelo: produto.modelo,
    codigo_barras: produto.codigoBarras || null,
    // Só manda os campos fiscais quando vieram do formulário (não apaga sem querer)
    ...(produto.ncm !== undefined && {
      ncm: produto.ncm,
      cest: produto.cest,
      cfop: produto.cfop,
      origem: produto.origem,
      unidade: produto.unidade,
      csosn: produto.csosn,
    }),
    preco_custo: produto.precoCusto,
    preco: produto.preco,
    estoque: produto.estoque,
    estoque_minimo: produto.estoqueMinimo ?? null,
    fornecedor_id: produto.fornecedorId ?? null,
  }
}

function CategoriaTag({ categoria, size = "sm", active = false, count }) {
  const { icon: Icon, classes } = configDe(categoria)
  const padding = size === "lg" ? "pl-3 pr-3.5 py-1.5 text-sm" : "pl-2.5 pr-2.5 py-1 text-xs"

  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border font-medium whitespace-nowrap transition-all ${padding} ${classes} ${
        active ? "chip-ativo-anel" : ""
      }`}
    >
      <Icon className={size === "lg" ? "h-3.5 w-3.5" : "h-3 w-3"} />
      {categoria}
      {count !== undefined && <span className="opacity-60">({count})</span>}
    </span>
  )
}

// Margem com cor: verde boa, amarela apertada, vermelha ruim
function MargemChip({ margem }) {
  const tom = margem >= 30 ? "var(--etapa-pronto)" : margem >= 15 ? "var(--etapa-peca)" : "var(--etapa-cancelado)"
  return (
    <span className="margem-chip font-mono-num" style={{ "--tom": tom }}>
      {margem}%
    </span>
  )
}

function EstoqueGauge({ estoque, minimo }) {
  const CAPACIDADE_VISUAL = 60
  const pct = Math.min(100, Math.round((estoque / CAPACIDADE_VISUAL) * 100))
  const limite = minimo ?? 5
  const cor = estoque === 0 ? "#ef4444" : estoque <= limite ? "#f59e0b" : "#10b981"
  const rotulo = estoque === 0 ? "Esgotado" : estoque <= limite ? "Estoque baixo" : "Em estoque"

  return (
    <div className="flex flex-col gap-1 w-32">
      <span className="text-sm tabular-nums font-medium">{estoque} un.</span>
      <div className="h-1.5 rounded-full bg-muted overflow-hidden">
        <div
          className="h-full rounded-full transition-all"
          style={{
            width: `${Math.max(pct, estoque > 0 ? 4 : 0)}%`,
            background: cor,
            boxShadow: `0 0 8px -1px ${cor}`,
          }}
        />
      </div>
      <span className="text-[11px]" style={{ color: cor }}>{rotulo}</span>
    </div>
  )
}

export function Produtos({ produtos, setProdutos }) {
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [categoriaAtiva, setCategoriaAtiva] = useState("Todos")
  const [marcaAtiva, setMarcaAtiva] = useState("Todos")
  const [categorias, setCategorias] = useState([])
  const [ordenacao, setOrdenacao] = useState("nome")
  // Mostra 50 por vez: cada linha tem menu e janela de excluir, 400 de uma vez travava a tela
  const POR_VEZ = 50
  const [limite, setLimite] = useState(POR_VEZ)
  useEffect(() => { setLimite(POR_VEZ) }, [busca, categoriaAtiva, marcaAtiva, ordenacao])
  const { custoVisivel } = useCustoVisibility()
  const { empresaId } = useEmpresa()
  const [searchParams] = useSearchParams()

  useEffect(() => {
    carregarProdutos()
    carregarCategorias()
    // A página pode continuar montada quando um SuperAdmin troca de empresa.
    // Nesse caso, as duas listas precisam ser buscadas novamente sob a nova RLS.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  // Preenche a busca quando se chega aqui a partir de um resultado da
  // busca global do topbar (/produtos?q=...).
  useEffect(() => {
    const q = searchParams.get("q")
    if (q) setBusca(q)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  async function carregarProdutos() {
    setCarregando(true)
    const { data, error } = await supabase
      .from("produtos")
      .select("*")
      .order("criado_em", { ascending: false })

    if (error) {
      setErro(error.message)
    } else {
      setProdutos(data.map(paraFront))
      setErro(null)
    }
    setCarregando(false)
  }

  async function carregarCategorias() {
    const { data, error } = await supabase.from("categorias").select("nome").order("nome")
    if (!error) setCategorias(data.map((c) => c.nome))
  }

  async function handleNovaCategoria(nome) {
    if (!nome || categorias.includes(nome) || !empresaId) return
    const { error } = await supabase.from("categorias").insert({ nome, empresa_id: empresaId })
    if (!error) {
      setCategorias((prev) => [...prev, nome].sort((a, b) => a.localeCompare(b, "pt-BR")))
    }
  }

  async function handleDeleteCategoria(nome) {
    const { error } = await supabase.from("categorias").delete().eq("nome", nome)
    if (error) {
      alert("Erro ao excluir categoria: " + error.message)
      return
    }
    setCategorias((prev) => prev.filter((c) => c !== nome))
  }

  async function handleAddProduct(novoProduto) {
    if (!empresaId) {
      alert("Não foi possível identificar a empresa do usuário logado.")
      return
    }
    const { data, error } = await supabase
      .from("produtos")
      .insert({ ...paraBanco(novoProduto), empresa_id: empresaId })
      .select()
      .single()

    if (error) {
      alert(error.code === "23505" ? "Já existe outro produto com esse código de barras." : "Erro ao salvar produto: " + error.message)
      return
    }
    setProdutos((prev) => [paraFront(data), ...prev])
    registrarAuditoria({
      acao: "criar",
      entidade: "produto",
      entidadeId: data.id,
      entidadeNome: data.nome,
    })
  }

  async function handleEditProduct(produtoAtualizado) {
    const produtoAnterior = produtos.find((p) => p.id === produtoAtualizado.id)

    const { data, error } = await supabase
      .from("produtos")
      .update(paraBanco(produtoAtualizado))
      .eq("id", produtoAtualizado.id)
      .select()
      .single()

    if (error) {
      alert(error.code === "23505" ? "Já existe outro produto com esse código de barras." : "Erro ao editar produto: " + error.message)
      return
    }
    const produtoNovo = paraFront(data)
    setProdutos((prev) =>
      prev.map((p) => (p.id === data.id ? produtoNovo : p))
    )
    registrarAuditoria({
      acao: "editar",
      entidade: "produto",
      entidadeId: data.id,
      entidadeNome: data.nome,
      alteracoes: diffCampos(produtoAnterior, produtoNovo, [
        "nome", "categoria", "marca", "modelo", "precoCusto", "preco", "estoque",
      ]),
    })
  }

  async function handleDeleteProduct(id) {
    const produto = produtos.find((p) => p.id === id)
    const { error } = await supabase.from("produtos").delete().eq("id", id)

    if (error) {
      alert("Erro ao excluir produto: " + error.message)
      return
    }
    setProdutos((prev) => prev.filter((p) => p.id !== id))
    registrarAuditoria({
      acao: "excluir",
      entidade: "produto",
      entidadeId: id,
      entidadeNome: produto?.nome,
    })
  }

  const categoriasPresentes = [...new Set(produtos.map((p) => p.categoria))]
  const marcasPresentes = [...new Set(produtos.map((p) => p.marca).filter(Boolean))]

  const contagemPorCategoria = (cat) =>
    cat === "Todos" ? produtos.length : produtos.filter((p) => p.categoria === cat).length

  const contagemPorMarca = (marca) =>
    marca === "Todos" ? produtos.length : produtos.filter((p) => p.marca === marca).length

  const produtosFiltrados = produtos
    .filter((p) => categoriaAtiva === "Todos" || p.categoria === categoriaAtiva)
    .filter((p) => marcaAtiva === "Todos" || p.marca === marcaAtiva)
    .filter((p) =>
      (p.nome + " " + (p.modelo ?? "") + " " + (p.codigoBarras ?? "") + " 2" + String(p.id).padStart(11, "0")).toLowerCase().includes(busca.toLowerCase().trim())
    )
    .sort((a, b) => {
      if (ordenacao === "nome") return a.nome.localeCompare(b.nome, "pt-BR")
      if (ordenacao === "categoria") return a.categoria.localeCompare(b.categoria, "pt-BR") || a.nome.localeCompare(b.nome, "pt-BR")
      if (ordenacao === "estoque-asc") return a.estoque - b.estoque
      if (ordenacao === "estoque-desc") return b.estoque - a.estoque
      if (ordenacao === "preco-asc") return a.preco - b.preco
      if (ordenacao === "preco-desc") return b.preco - a.preco
      return 0
    })

  const valorEstoque = produtos.reduce((acc, p) => acc + p.preco * p.estoque, 0)
  const custoEstoque = produtos.reduce((acc, p) => acc + p.precoCusto * p.estoque, 0)
  const lucroEstoque = produtos.reduce((acc, p) => acc + (p.preco - p.precoCusto) * p.estoque, 0)
  const estoqueBaixo = produtos.filter((p) => p.status === "Estoque baixo" || p.status === "Esgotado").length

  if (carregando) {
    return <p className="text-muted-foreground">Carregando produtos...</p>
  }

  if (erro) {
    return <p className="text-red-500">Erro ao carregar produtos: {erro}</p>
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div>
            <p className="lg-eyebrow">Catálogo</p>
            <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Produtos</h1>
            <p className="text-sm text-muted-foreground">Catálogo de celulares e acessórios</p>
          </div>
        </div>
        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <VitrineDialog />
          <GerenciarCategoriasDialog
            categorias={categorias}
            categoriasEmUso={categoriasPresentes}
            onDeleteCategoria={handleDeleteCategoria}
          />
          <ProductFormDialog
            onAddProduct={handleAddProduct}
            categoriasExistentes={categoriasPresentes}
            categoriasSugestao={categorias}
            onNovaCategoria={handleNovaCategoria}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 lg:grid-cols-3 xl:grid-cols-5">
        <StatCard
          icon={Boxes}
          label="Total de produtos"
          valor={produtos.length}
          colorClasses="bg-blue-500/10 text-blue-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(59,130,246,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-blue-400 dark:to-violet-400 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={AlertTriangle}
          label="Precisam de atenção"
          valor={estoqueBaixo}
          colorClasses="bg-amber-500/10 text-amber-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(245,158,11,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-amber-400 dark:to-orange-300 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={Coins}
          label="Custo em estoque"
          valor={custoVisivel ? `R$ ${custoEstoque.toLocaleString("pt-BR")}` : "••••"}
          colorClasses="bg-rose-500/10 text-rose-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(244,63,94,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-rose-400 dark:to-orange-300 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={Wallet2}
          label="Valor em estoque"
          valor={`R$ ${valorEstoque.toLocaleString("pt-BR")}`}
          colorClasses="bg-violet-500/10 text-violet-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={TrendingUp}
          label="Lucro potencial"
          valor={custoVisivel ? `R$ ${lucroEstoque.toLocaleString("pt-BR")}` : "••••"}
          colorClasses="bg-emerald-500/10 text-emerald-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(16,185,129,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-emerald-400 dark:to-emerald-300 dark:bg-clip-text dark:text-transparent"
        />
      </div>

      <Card className="prod-painel border-border">
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex min-w-0 flex-col gap-2 max-sm:w-full">
              <div className="flex gap-2 max-sm:-mx-4 max-sm:overflow-x-auto max-sm:px-4 max-sm:py-1 max-sm:[scrollbar-width:none] sm:flex-wrap [&>button]:shrink-0">
                <button onClick={() => setCategoriaAtiva("Todos")}>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all ${
                      categoriaAtiva === "Todos"
                        ? "chip-ativo"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Todos <span className="opacity-60">({contagemPorCategoria("Todos")})</span>
                  </span>
                </button>
                {categoriasPresentes.map((cat) => (
                  <button key={cat} onClick={() => setCategoriaAtiva(cat)}>
                    <CategoriaTag
                      categoria={cat}
                      size="lg"
                      active={categoriaAtiva === cat}
                      count={contagemPorCategoria(cat)}
                    />
                  </button>
                ))}
              </div>

              {marcasPresentes.length > 0 && (
                <div className="flex items-center gap-2">
                  <span className="text-xs text-muted-foreground">Marca:</span>
                  <Select value={marcaAtiva} onValueChange={setMarcaAtiva}>
                    <SelectTrigger className="h-8 w-56 text-sm">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="Todos">
                        Todas as marcas ({contagemPorMarca("Todos")})
                      </SelectItem>
                      {marcasPresentes.map((marca) => (
                        <SelectItem key={marca} value={marca}>
                          {marca} ({contagemPorMarca(marca)})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              )}
            </div>
            <div className="flex items-center gap-2 flex-wrap w-full sm:w-auto">
              <Select value={ordenacao} onValueChange={setOrdenacao}>
                <SelectTrigger className="h-9 w-full sm:w-48 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="nome">Nome (A-Z)</SelectItem>
                  <SelectItem value="categoria">Categoria</SelectItem>
                  <SelectItem value="estoque-asc">Estoque (menor primeiro)</SelectItem>
                  <SelectItem value="estoque-desc">Estoque (maior primeiro)</SelectItem>
                  <SelectItem value="preco-asc">Preço (menor primeiro)</SelectItem>
                  <SelectItem value="preco-desc">Preço (maior primeiro)</SelectItem>
                </SelectContent>
              </Select>
              <div className="relative w-full sm:w-64">
                <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Buscar produto ou modelo..."
                  className="pl-8"
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
              </div>
            </div>
          </div>

          <Table className="mobile-table">
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Marca</TableHead>
                <TableHead>Custo</TableHead>
                <TableHead>Preço</TableHead>
                <TableHead>Margem</TableHead>
                <TableHead>Estoque</TableHead>
                <TableHead className="text-right">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {produtosFiltrados.slice(0, limite).map((produto) => (
                <TableRow key={produto.id}>
                  <TableCell data-label="Produto" className="font-medium">
                    {produto.nome}
                    {produto.modelo && (
                      <p className="text-xs text-muted-foreground font-normal mt-0.5">{produto.modelo}</p>
                    )}
                  </TableCell>
                  <TableCell data-label="Categoria"><CategoriaTag categoria={produto.categoria} /></TableCell>
                  <TableCell data-label="Marca">
                    {produto.marca ? (
                      <span className="text-sm text-foreground/80">{produto.marca}</span>
                    ) : (
                      <span className="text-xs text-muted-foreground">—</span>
                    )}
                  </TableCell>
                  <TableCell data-label="Custo" className="font-mono-num text-muted-foreground">
                    {custoVisivel ? `R$ ${produto.precoCusto.toLocaleString("pt-BR")}` : "••••"}
                  </TableCell>
                  <TableCell data-label="Preço" className="font-mono-num font-semibold">R$ {produto.preco.toLocaleString("pt-BR")}</TableCell>
                  <TableCell data-label="Margem">
                    {custoVisivel ? <MargemChip margem={Number(calcularMargem(produto.preco, produto.precoCusto))} /> : "••••"}
                  </TableCell>
                  <TableCell data-label="Estoque"><EstoqueGauge estoque={produto.estoque} minimo={produto.estoqueMinimo} /></TableCell>
                  <TableCell className="text-right space-x-1">
                    <ProductFormDialog
                      onEditProduct={handleEditProduct}
                      produtoEditando={produto}
                      categoriasExistentes={categoriasPresentes}
                      categoriasSugestao={categorias}
                      onNovaCategoria={handleNovaCategoria}
                      trigger={
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:bg-accent hover:text-foreground"
                        >
                          <Pencil className="h-4 w-4" />
                        </Button>
                      }
                    />
                    <AlertDialog>
                      <AlertDialogTrigger asChild>
                        <Button
                          variant="ghost"
                          size="icon"
                          className="text-muted-foreground hover:text-red-500 hover:bg-red-500/10"
                        >
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </AlertDialogTrigger>
                      <AlertDialogContent>
                        <AlertDialogHeader>
                          <AlertDialogTitle>Excluir produto?</AlertDialogTitle>
                          <AlertDialogDescription>
                            Tem certeza que quer excluir "{produto.nome}"? Essa ação não pode ser desfeita.
                          </AlertDialogDescription>
                        </AlertDialogHeader>
                        <AlertDialogFooter>
                          <AlertDialogCancel>Cancelar</AlertDialogCancel>
                          <AlertDialogAction
                            className="bg-red-500 hover:bg-red-600 text-white"
                            onClick={() => handleDeleteProduct(produto.id)}
                          >
                            Excluir
                          </AlertDialogAction>
                        </AlertDialogFooter>
                      </AlertDialogContent>
                    </AlertDialog>
                  </TableCell>
                </TableRow>
              ))}
              {produtosFiltrados.length === 0 && (
                <TableRow>
                  <TableCell colSpan={8} className="text-center text-muted-foreground py-6">
                    Nenhum produto encontrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
          {produtosFiltrados.length > limite && (
            <div className="flex flex-col items-center gap-1 border-t border-border py-4">
              <Button variant="outline" onClick={() => setLimite((l) => l + POR_VEZ * 2)}>
                Mostrar mais {Math.min(POR_VEZ * 2, produtosFiltrados.length - limite)} produtos
              </Button>
              <span className="text-xs text-muted-foreground">
                Mostrando {limite} de {produtosFiltrados.length}. Pra achar um produto, use a busca ou as categorias.
              </span>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
