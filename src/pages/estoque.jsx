import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
  Search, Boxes, AlertTriangle, PackageX, ArrowUpCircle, ArrowDownCircle, SlidersHorizontal, History,
} from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { usePermissao } from "@/contexts/operador-context"
import { MODULOS } from "@/lib/permissoes"
import { listarMovimentacoes } from "@/lib/estoque"
import { MovimentacaoEstoqueDialog } from "@/components/movimentacao-estoque-dialog"

function StatCard({ icon: Icon, label, valor, colorClasses, glowShadow }) {
  return (
    <Card className="card-glow border-border shadow-md">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium leading-snug text-muted-foreground sm:text-sm">{label}</CardTitle>
        <div className={`flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-10 ${colorClasses} ${glowShadow}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-xl font-bold sm:text-3xl">{valor}</p>
      </CardContent>
    </Card>
  )
}

const TIPO_BADGE = {
  entrada: { label: "Entrada", variant: "outline", classes: "border-emerald-500/30 text-emerald-400 bg-emerald-500/10" },
  saida: { label: "Saída", variant: "outline", classes: "border-red-500/30 text-red-400 bg-red-500/10" },
  ajuste: { label: "Ajuste", variant: "outline", classes: "border-amber-500/30 text-amber-400 bg-amber-500/10" },
}

export function Estoque() {
  const { empresaId } = useEmpresa()
  const podeMovimentar = usePermissao(MODULOS.ESTOQUE, "criar")

  const [produtos, setProdutos] = useState([])
  const [movimentacoes, setMovimentacoes] = useState([])
  const [equipe, setEquipe] = useState([])
  const [estoqueMinimo, setEstoqueMinimo] = useState(5)
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)

  const [busca, setBusca] = useState("")
  const [filtroStatus, setFiltroStatus] = useState("todos") // todos | baixo | zerado
  const [dialogAberto, setDialogAberto] = useState(false)
  const [modoDialog, setModoDialog] = useState("entrada")
  const [produtoSelecionado, setProdutoSelecionado] = useState(null)

  useEffect(() => {
    if (empresaId) carregarTudo()
  }, [empresaId])

  async function carregarTudo() {
    setCarregando(true)
    await Promise.all([carregarProdutos(), carregarMovimentacoes(), carregarEquipe(), carregarConfig()])
    setCarregando(false)
  }

  async function carregarProdutos() {
    const { data, error } = await supabase
      .from("produtos")
      .select("id, nome, categoria, marca, modelo, estoque")
      .order("nome")

    if (error) {
      setErro(error.message)
    } else {
      setProdutos(data ?? [])
      setErro(null)
    }
  }

  async function carregarMovimentacoes() {
    const { data, error } = await listarMovimentacoes({ limite: 200 })
    if (error) {
      // Não sobrescreve erro de produtos se já houver um; histórico é
      // secundário (ex.: Estoquista sem permissão de ver, RLS já barra).
      setErro((atual) => atual ?? error)
    } else {
      setMovimentacoes(data)
    }
  }

  async function carregarEquipe() {
    const { data } = await supabase.rpc("listar_equipe_empresa")
    setEquipe(data ?? [])
  }

  async function carregarConfig() {
    const { data } = await supabase
      .from("configuracoes")
      .select("estoque_minimo")
      .eq("empresa_id", empresaId)
      .maybeSingle()
    setEstoqueMinimo(data?.estoque_minimo ?? 5)
  }

  const nomePorUsuarioId = useMemo(() => {
    const mapa = new Map()
    for (const membro of equipe) {
      mapa.set(membro.usuario_id, membro.nome_exibicao?.trim() || membro.email)
    }
    return mapa
  }, [equipe])

  const nomePorProdutoId = useMemo(() => {
    const mapa = new Map()
    for (const p of produtos) mapa.set(p.id, p.nome)
    return mapa
  }, [produtos])

  function statusDe(estoque) {
    if (estoque === 0) return "zerado"
    if (estoque <= estoqueMinimo) return "baixo"
    return "ok"
  }

  const produtosFiltrados = produtos.filter((p) => {
    const buscaOk =
      !busca ||
      p.nome.toLowerCase().includes(busca.toLowerCase()) ||
      p.modelo?.toLowerCase().includes(busca.toLowerCase())
    const status = statusDe(p.estoque)
    const statusOk =
      filtroStatus === "todos" ||
      (filtroStatus === "baixo" && status === "baixo") ||
      (filtroStatus === "zerado" && status === "zerado")
    return buscaOk && statusOk
  })

  const totalProdutos = produtos.length
  const totalBaixo = produtos.filter((p) => statusDe(p.estoque) === "baixo").length
  const totalZerado = produtos.filter((p) => statusDe(p.estoque) === "zerado").length

  function abrirDialog(produto, modo) {
    setProdutoSelecionado(produto)
    setModoDialog(modo)
    setDialogAberto(true)
  }

  async function aoConfirmarMovimentacao() {
    // Recarrega produtos + histórico pra refletir o novo estoque.
    await Promise.all([carregarProdutos(), carregarMovimentacoes()])
  }

  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Estoque</h1>
          <p className="text-sm text-muted-foreground">Controle de entradas, saídas e ajustes do estoque</p>
        </div>
      </div>

      {erro && (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 px-4 py-3 text-sm text-red-400">
          {erro}
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-3">
        <StatCard
          icon={Boxes}
          label="Produtos cadastrados"
          valor={totalProdutos}
          colorClasses="bg-violet-500/10 text-violet-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]"
        />
        <StatCard
          icon={AlertTriangle}
          label="Estoque baixo"
          valor={totalBaixo}
          colorClasses="bg-amber-500/10 text-amber-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(245,158,11,0.45)]"
        />
        <StatCard
          icon={PackageX}
          label="Zerados"
          valor={totalZerado}
          colorClasses="bg-red-500/10 text-red-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(239,68,68,0.45)]"
        />
      </div>

      <Card className="card-glow border-border shadow-md border-t-2 border-t-violet-500">
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex gap-2 flex-wrap">
              {[
                { id: "todos", label: `Todos (${totalProdutos})` },
                { id: "baixo", label: `Estoque baixo (${totalBaixo})` },
                { id: "zerado", label: `Zerados (${totalZerado})` },
              ].map((op) => (
                <button key={op.id} onClick={() => setFiltroStatus(op.id)}>
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-sm font-medium transition-all ${
                      filtroStatus === op.id
                        ? "bg-violet-500/15 text-violet-400 border-violet-500/30 ring-2 ring-violet-500/50"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {op.label}
                  </span>
                </button>
              ))}
            </div>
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

          <Table className="mobile-table">
            <TableHeader>
              <TableRow>
                <TableHead>Produto</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Estoque atual</TableHead>
                <TableHead>Status</TableHead>
                {podeMovimentar && <TableHead className="text-right">Ações</TableHead>}
              </TableRow>
            </TableHeader>
            <TableBody>
              {produtosFiltrados.map((produto) => {
                const status = statusDe(produto.estoque)
                return (
                  <TableRow key={produto.id}>
                    <TableCell data-label="Produto" className="font-medium">
                      {produto.nome}
                      {produto.modelo && (
                        <p className="text-xs text-muted-foreground font-normal mt-0.5">{produto.modelo}</p>
                      )}
                    </TableCell>
                    <TableCell data-label="Categoria" className="text-sm text-muted-foreground">{produto.categoria}</TableCell>
                    <TableCell data-label="Em estoque" className="tabular-nums font-medium">{produto.estoque} un.</TableCell>
                    <TableCell data-label="Status">
                      {status === "zerado" && <Badge className="border-red-500/30 text-red-400 bg-red-500/10" variant="outline">Zerado</Badge>}
                      {status === "baixo" && <Badge className="border-amber-500/30 text-amber-400 bg-amber-500/10" variant="outline">Estoque baixo</Badge>}
                      {status === "ok" && <Badge className="border-emerald-500/30 text-emerald-400 bg-emerald-500/10" variant="outline">Em estoque</Badge>}
                    </TableCell>
                    {podeMovimentar && (
                      <TableCell data-label="Ações" className="text-right space-x-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Entrada"
                          className="text-muted-foreground hover:text-emerald-400 hover:bg-emerald-500/10"
                          onClick={() => abrirDialog(produto, "entrada")}
                        >
                          <ArrowUpCircle className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Saída"
                          className="text-muted-foreground hover:text-red-400 hover:bg-red-500/10"
                          onClick={() => abrirDialog(produto, "saida")}
                        >
                          <ArrowDownCircle className="h-4 w-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title="Ajustar"
                          className="text-muted-foreground hover:text-amber-400 hover:bg-amber-500/10"
                          onClick={() => abrirDialog(produto, "ajuste")}
                        >
                          <SlidersHorizontal className="h-4 w-4" />
                        </Button>
                      </TableCell>
                    )}
                  </TableRow>
                )
              })}
              {!carregando && produtosFiltrados.length === 0 && (
                <TableRow>
                  <TableCell colSpan={podeMovimentar ? 5 : 4} className="text-center text-muted-foreground py-6">
                    Nenhum produto encontrado.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="card-glow border-border shadow-md">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <History className="h-4 w-4 text-muted-foreground" />
            Histórico de movimentações
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table className="mobile-table">
            <TableHeader>
              <TableRow>
                <TableHead>Data</TableHead>
                <TableHead>Produto</TableHead>
                <TableHead>Tipo</TableHead>
                <TableHead>Quantidade</TableHead>
                <TableHead>Origem</TableHead>
                <TableHead>Usuário</TableHead>
                <TableHead>Observação</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {movimentacoes.map((mov) => {
                const badge = TIPO_BADGE[mov.tipo] ?? TIPO_BADGE.ajuste
                return (
                  <TableRow key={mov.id}>
                    <TableCell data-label="Data" className="text-sm text-muted-foreground whitespace-nowrap">
                      {new Date(mov.criado_em).toLocaleString("pt-BR")}
                    </TableCell>
                    <TableCell data-label="Produto" className="font-medium">{nomePorProdutoId.get(mov.produto_id) ?? `#${mov.produto_id}`}</TableCell>
                    <TableCell data-label="Tipo">
                      <Badge variant="outline" className={badge.classes}>{badge.label}</Badge>
                    </TableCell>
                    <TableCell data-label="Quantidade" className="tabular-nums">{mov.quantidade}</TableCell>
                    <TableCell data-label="Origem" className="text-sm text-muted-foreground capitalize">{mov.origem_tipo}</TableCell>
                    <TableCell data-label="Usuário" className="text-sm text-muted-foreground">{nomePorUsuarioId.get(mov.usuario_id) ?? "—"}</TableCell>
                    <TableCell data-label="Observação" className="text-sm text-muted-foreground">{mov.observacao ?? "—"}</TableCell>
                  </TableRow>
                )
              })}
              {!carregando && movimentacoes.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground py-6">
                    Nenhuma movimentação registrada ainda.
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <MovimentacaoEstoqueDialog
        produto={produtoSelecionado}
        modo={modoDialog}
        open={dialogAberto}
        onOpenChange={setDialogAberto}
        onSucesso={aoConfirmarMovimentacao}
      />
    </div>
  )
}
