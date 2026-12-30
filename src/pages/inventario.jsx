import { useEffect, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { ClipboardList, Plus, Search, ArrowLeft, Save, CheckCheck, Ban, Trash2 } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { registrarAuditoria } from "@/lib/auditoria"
import {
  SITUACOES_INVENTARIO, listarInventarios, iniciarInventario, salvarContagem,
  cancelarInventario, finalizarInventario, resumoInventario,
} from "@/lib/inventario"

const TODAS = "__todas__"

function dataHora(iso) {
  return iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : ""
}

function Situacao({ situacao }) {
  const s = SITUACOES_INVENTARIO[situacao] ?? SITUACOES_INVENTARIO.em_contagem
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ color: s.cor, background: `color-mix(in srgb, ${s.cor} 12%, transparent)` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: s.cor }} />
      {s.label}
    </span>
  )
}

// Inventário: conta o que tem na prateleira e acerta o estoque do sistema.
export function Inventario() {
  const { empresaId } = useEmpresa()
  const { operador } = useOperador()
  const podeExcluir = operador?.papel === "Dono" || operador?.papel === "Gerente"

  const [inventarios, setInventarios] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [aberto, setAberto] = useState(null) // inventário na tela de contagem
  const [novo, setNovo] = useState(false)

  useEffect(() => {
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  async function carregar() {
    if (!empresaId) {
      setCarregando(false)
      return
    }
    setCarregando(true)
    const { data, erro: e } = await listarInventarios()
    setInventarios(data)
    setErro(e)
    setCarregando(false)
  }

  async function excluirRascunho(inv) {
    const { error } = await supabase.from("inventarios").delete().eq("id", inv.id)
    if (error) {
      alert("Erro ao excluir: " + error.message)
      return
    }
    setInventarios((prev) => prev.filter((i) => i.id !== inv.id))
  }

  if (aberto) {
    return (
      <Contagem
        inventario={aberto}
        operador={operador}
        empresaId={empresaId}
        onVoltar={(atualizado) => {
          if (atualizado) setInventarios((prev) => prev.map((i) => (i.id === atualizado.id ? atualizado : i)))
          setAberto(null)
        }}
      />
    )
  }

  if (carregando) return <p className="text-muted-foreground">Carregando inventários...</p>
  if (erro) return <p className="text-red-500">Erro ao carregar: {erro}</p>

  const emAndamento = inventarios.filter((i) => i.situacao === "em_contagem")

  return (
    <div className="lg-canvas space-y-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="lg-eyebrow">Suprimentos</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Inventário</h1>
          <p className="mt-1 text-sm text-muted-foreground">Conte o que tem na loja e acerte o estoque do sistema de uma vez.</p>
        </div>
        <Button variant="signal" className="gap-2" onClick={() => setNovo(true)}>
          <Plus className="h-4 w-4" />
          Nova contagem
        </Button>
      </div>

      {emAndamento.length > 0 && (
        <p className="text-sm text-muted-foreground">
          {emAndamento.length} contagem{emAndamento.length === 1 ? "" : "s"} em andamento. Dá pra parar e continuar depois.
        </p>
      )}

      <div className="lg-glass overflow-hidden rounded-2xl">
        {inventarios.length === 0 ? (
          <div className="px-6 py-16 text-center">
            <ClipboardList className="mx-auto mb-3 h-6 w-6 text-muted-foreground/55" />
            <p className="font-medium">Nenhum inventário feito ainda</p>
            <p className="mt-1 text-sm text-muted-foreground">Comece uma contagem com todos os produtos ou só uma categoria.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {inventarios.map((inv) => {
              const r = resumoInventario(inv)
              return (
                <div key={inv.id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs text-muted-foreground">#{inv.id}</span>
                      <p className="truncate font-medium">{inv.descricao || "Contagem de estoque"}</p>
                      <Situacao situacao={inv.situacao} />
                    </div>
                    <p className="mt-1 text-xs text-muted-foreground">
                      Começou {dataHora(inv.criadoEm)}
                      {inv.finalizadoEm ? ` · finalizado ${dataHora(inv.finalizadoEm)}` : ""}
                      {` · ${r.contados} de ${r.total} contados`}
                      {r.comDiferenca ? ` · ${r.comDiferenca} com diferença` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant={inv.situacao === "em_contagem" ? "default" : "ghost"} size="sm" className="h-8 text-xs" onClick={() => setAberto(inv)}>
                      {inv.situacao === "em_contagem" ? "Continuar contagem" : "Ver resultado"}
                    </Button>
                    {podeExcluir && inv.situacao !== "finalizado" && (
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-muted-foreground hover:bg-red-500/10 hover:text-red-500"
                        onClick={() => excluirRascunho(inv)}
                        aria-label="Excluir contagem"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <NovaContagemDialog
        open={novo}
        empresaId={empresaId}
        onOpenChange={setNovo}
        onCriado={(inv) => {
          setInventarios((prev) => [inv, ...prev])
          setNovo(false)
          setAberto(inv)
        }}
      />
    </div>
  )
}

function NovaContagemDialog({ open, empresaId, onOpenChange, onCriado }) {
  const [produtos, setProdutos] = useState([])
  const [categoria, setCategoria] = useState(TODAS)
  const [descricao, setDescricao] = useState("")
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!open) return
    setCategoria(TODAS)
    setDescricao("")
    supabase
      .from("produtos")
      .select("id, nome, categoria, estoque")
      .order("nome")
      .then(({ data }) => setProdutos(data ?? []))
  }, [open])

  const categorias = [...new Set(produtos.map((p) => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR"))
  const escolhidos = categoria === TODAS ? produtos : produtos.filter((p) => p.categoria === categoria)

  async function comecar() {
    setSalvando(true)
    const { data, erro } = await iniciarInventario({
      empresaId,
      descricao: descricao || (categoria === TODAS ? "Estoque completo" : `Categoria ${categoria}`),
      produtos: escolhidos,
    })
    setSalvando(false)
    if (erro) {
      alert(erro)
      return
    }
    onCriado(data)
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nova contagem</DialogTitle>
          <p className="text-sm text-muted-foreground">O sistema guarda o estoque de agora. Você conta e no fim ele acerta só o que estiver diferente.</p>
        </DialogHeader>
        <div className="space-y-2">
          <Label>O que contar</Label>
          <Select value={categoria} onValueChange={setCategoria}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODAS}>Todos os produtos</SelectItem>
              {categorias.map((c) => (
                <SelectItem key={c} value={c}>{c}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">{escolhidos.length} produto{escolhidos.length === 1 ? "" : "s"}</p>
        </div>
        <div className="space-y-2">
          <Label htmlFor="inv-desc">Nome da contagem (opcional)</Label>
          <Input id="inv-desc" placeholder="Ex: Balanço de fim de ano" value={descricao} onChange={(e) => setDescricao(e.target.value)} />
        </div>
        <DialogFooter className="gap-2 sm:gap-0">
          <Button variant="outline" onClick={() => onOpenChange(false)}>Voltar</Button>
          <Button variant="signal" disabled={salvando || escolhidos.length === 0} onClick={comecar}>
            {salvando ? "Começando..." : "Começar contagem"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}

function Contagem({ inventario, operador, empresaId, onVoltar }) {
  const [inv, setInv] = useState(inventario)
  const [busca, setBusca] = useState("")
  const [filtro, setFiltro] = useState("todos")
  const [salvando, setSalvando] = useState(false)
  const [sujo, setSujo] = useState(false)
  const [confirmar, setConfirmar] = useState(false)
  const editavel = inv.situacao === "em_contagem"
  const r = resumoInventario(inv)

  function mudarContado(produtoId, valor) {
    setInv((prev) => ({
      ...prev,
      itens: prev.itens.map((i) => (i.produtoId === produtoId ? { ...i, contado: valor === "" ? null : Math.max(0, Number(valor)) } : i)),
    }))
    setSujo(true)
  }

  async function salvar() {
    setSalvando(true)
    const { data, erro } = await salvarContagem(inv)
    setSalvando(false)
    if (erro) {
      alert(erro)
      return null
    }
    setSujo(false)
    return data
  }

  async function finalizar() {
    setSalvando(true)
    const { erro, avisos, ajustados } = await finalizarInventario({ inv, usuarioId: operador?.id })
    setSalvando(false)
    if (erro) {
      alert(erro)
      return
    }
    registrarAuditoria({
      acao: "finalizar",
      entidade: "inventario",
      entidadeId: inv.id,
      entidadeNome: `Inventário #${inv.id} — ${ajustados} produto${ajustados === 1 ? "" : "s"} ajustado${ajustados === 1 ? "" : "s"}`,
      empresaId,
    })
    alert(
      `Inventário finalizado. ${ajustados} produto${ajustados === 1 ? "" : "s"} com estoque acertado.` +
        (avisos?.length ? `\n\nAtenção: ${avisos.join("; ")}` : "")
    )
    onVoltar({ ...inv, situacao: "finalizado", finalizadoEm: new Date().toISOString() })
  }

  async function cancelar() {
    const { erro } = await cancelarInventario(inv.id)
    if (erro) {
      alert(erro)
      return
    }
    onVoltar({ ...inv, situacao: "cancelado" })
  }

  const q = busca.trim().toLowerCase()
  const lista = inv.itens.filter((i) => {
    const contado = i.contado !== null && i.contado !== undefined
    if (filtro === "faltam" && contado) return false
    if (filtro === "diferenca" && (!contado || Number(i.contado) === Number(i.sistema))) return false
    return !q || i.nome.toLowerCase().includes(q)
  })

  return (
    <div className="lg-canvas space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <button
            type="button"
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"
            onClick={async () => {
              if (editavel && sujo) {
                const salvo = await salvar()
                onVoltar(salvo ?? inv)
              } else {
                onVoltar(inv)
              }
            }}
          >
            <ArrowLeft className="h-3 w-3" /> Inventários
          </button>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{inv.descricao || "Contagem de estoque"}</h1>
            <Situacao situacao={inv.situacao} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {r.contados} de {r.total} contados · {r.comDiferenca} com diferença
            {r.sobra ? ` · sobrando ${r.sobra}` : ""}
            {r.falta ? ` · faltando ${r.falta}` : ""}
          </p>
        </div>
        {editavel && (
          <div className="flex flex-wrap gap-2">
            <Button variant="ghost" className="gap-2 text-muted-foreground" onClick={cancelar}>
              <Ban className="h-4 w-4" />Cancelar contagem
            </Button>
            <Button variant="outline" className="gap-2" disabled={salvando || !sujo} onClick={salvar}>
              <Save className="h-4 w-4" />{sujo ? "Salvar" : "Salvo"}
            </Button>
            <Button variant="signal" className="gap-2" disabled={salvando || r.contados === 0} onClick={() => setConfirmar(true)}>
              <CheckCheck className="h-4 w-4" />Finalizar
            </Button>
          </div>
        )}
      </div>

      <div className="h-1.5 overflow-hidden rounded-full bg-muted">
        <div className="h-full rounded-full bg-[var(--stock)] transition-all" style={{ width: `${r.total ? (r.contados / r.total) * 100 : 0}%` }} />
      </div>

      <div className="lg-solid flex flex-col gap-3 rounded-2xl px-4 py-3 sm:flex-row sm:items-center sm:px-5">
        <div className="relative w-full sm:max-w-md">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Buscar produto..."
            className="h-10 rounded-full border-transparent bg-muted/50 pl-9 shadow-none"
            value={busca}
            onChange={(e) => setBusca(e.target.value)}
          />
        </div>
        <div className="flex flex-wrap gap-1.5 sm:ml-auto">
          {[["todos", "Todos"], ["faltam", "Falta contar"], ["diferenca", "Com diferença"]].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setFiltro(id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium ${filtro === id ? "border-transparent bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground"}`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <div className="lg-glass overflow-hidden rounded-2xl">
        <div className="hidden grid-cols-[1fr_6rem_7rem_6rem] gap-3 border-b border-border px-5 py-2 text-[11px] font-medium uppercase text-muted-foreground sm:grid">
          <span>Produto</span>
          <span className="text-right">No sistema</span>
          <span className="text-right">Contado</span>
          <span className="text-right">Diferença</span>
        </div>
        <div className="divide-y divide-border">
          {lista.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted-foreground">Nenhum produto aqui.</p>}
          {lista.map((i) => {
            const contado = i.contado !== null && i.contado !== undefined
            const dif = contado ? Number(i.contado) - Number(i.sistema) : null
            return (
              <div key={i.produtoId} className="grid grid-cols-[1fr_auto] items-center gap-3 px-5 py-2.5 sm:grid-cols-[1fr_6rem_7rem_6rem]">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{i.nome}</p>
                  {i.categoria && <p className="truncate text-xs text-muted-foreground">{i.categoria}</p>}
                  <p className="text-xs text-muted-foreground sm:hidden">
                    Sistema: {i.sistema}
                    {dif ? ` · diferença ${dif > 0 ? "+" : ""}${dif}` : ""}
                  </p>
                </div>
                <span className="hidden text-right font-mono text-sm tabular-nums text-muted-foreground sm:block">{i.sistema}</span>
                <div className="flex justify-end">
                  {editavel ? (
                    <Input
                      type="number"
                      min="0"
                      inputMode="numeric"
                      className="h-8 w-24 text-right"
                      aria-label={`Quantidade contada de ${i.nome}`}
                      placeholder="—"
                      value={i.contado ?? ""}
                      onChange={(e) => mudarContado(i.produtoId, e.target.value)}
                    />
                  ) : (
                    <span className="font-mono text-sm tabular-nums">{contado ? i.contado : "—"}</span>
                  )}
                </div>
                <span
                  className="hidden text-right font-mono text-sm font-semibold tabular-nums sm:block"
                  style={{ color: !dif ? "var(--muted-foreground)" : dif > 0 ? "var(--success)" : "var(--destructive)" }}
                >
                  {dif === null ? "" : dif === 0 ? "ok" : `${dif > 0 ? "+" : ""}${dif}`}
                </span>
              </div>
            )
          })}
        </div>
      </div>

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Finalizar inventário?</AlertDialogTitle>
            <AlertDialogDescription>
              {r.comDiferenca} produto{r.comDiferenca === 1 ? "" : "s"} vão ter o estoque acertado pelo que foi contado.
              {r.total - r.contados > 0 ? ` ${r.total - r.contados} não contados ficam como estão.` : ""} Depois de finalizar não dá pra mudar a contagem.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={finalizar}>Finalizar e acertar estoque</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
