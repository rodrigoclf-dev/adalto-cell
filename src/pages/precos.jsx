import { useEffect, useMemo, useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Tags, Percent, History, Plus, Pencil, Trash2, Search, ArrowRight } from "lucide-react"
import { supabase } from "@/lib/supabase"
import { useEmpresa } from "@/contexts/empresa-context"
import { useOperador } from "@/contexts/operador-context"
import { useCustoVisibility } from "@/contexts/custo-visibility"
import { podeVerCustoLucro } from "@/lib/permissoes"
import { registrarAuditoria } from "@/lib/auditoria"
import { listarFornecedores } from "@/lib/fornecedores"
import {
  listarListasPreco, salvarListaPreco, excluirListaPreco, salvarPrecoFixo, precoNaLista,
  ARREDONDAMENTOS, calcularPrecoNovo, aplicarReajuste, listarHistoricoPrecos,
} from "@/lib/precos"

const moeda = (v) => (v == null ? "—" : (Number(v) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" }))
const dataHora = (iso) => (iso ? new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" }) : "")
const TODOS = "__todos__"

const ABAS = [
  { id: "listas", label: "Listas de preço", icon: Tags },
  { id: "reajuste", label: "Reajuste em massa", icon: Percent },
  { id: "historico", label: "Histórico", icon: History },
]

function produtoParaFront(r) {
  return {
    id: r.id,
    nome: r.nome,
    categoria: r.categoria ?? "",
    marca: r.marca ?? "",
    modelo: r.modelo ?? "",
    fornecedorId: r.fornecedor_id ?? null,
    preco: Number(r.preco) || 0,
    precoCusto: Number(r.preco_custo) || 0,
  }
}

export function Precos() {
  const { empresaId } = useEmpresa()
  const { operador, equipe } = useOperador()
  const { custoVisivel } = useCustoVisibility()
  const papel = operador?.papel
  const pode = papel === "Dono" || papel === "Gerente"
  const veCusto = podeVerCustoLucro(papel) && custoVisivel

  const [aba, setAba] = useState("listas")
  const [produtos, setProdutos] = useState([])
  const [listas, setListas] = useState([])
  const [fornecedores, setFornecedores] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)

  useEffect(() => {
    if (!empresaId || !pode) return
    carregar()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId, pode])

  async function carregar() {
    setCarregando(true)
    const [resProd, resListas, resForn] = await Promise.all([
      supabase.from("produtos").select("id, nome, categoria, marca, modelo, fornecedor_id, preco, preco_custo").order("nome"),
      listarListasPreco(),
      listarFornecedores(),
    ])
    const e = resProd.error?.message ?? resListas.error
    setErro(e ?? null)
    setProdutos((resProd.data ?? []).map(produtoParaFront))
    setListas(resListas.data)
    setFornecedores(resForn.data ?? [])
    setCarregando(false)
  }

  if (!pode) return <p className="text-muted-foreground">Só o Dono e o Gerente mexem nos preços.</p>
  if (carregando) return <p className="text-muted-foreground">Carregando preços...</p>
  if (erro) return <p className="text-red-500">Erro ao carregar: {erro}</p>

  return (
    <div className="lg-canvas space-y-6">
      <div>
        <p className="lg-eyebrow">Vendas</p>
        <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Preços</h1>
        <p className="mt-1 text-sm text-muted-foreground">Preço de atacado e revenda, reajuste de vários produtos de uma vez e histórico de mudanças.</p>
      </div>

      <div className="flex gap-1 overflow-x-auto rounded-2xl border border-border bg-card p-1" role="tablist">
        {ABAS.map((a) => {
          const Icon = a.icon
          return (
            <button
              key={a.id}
              type="button"
              role="tab"
              aria-selected={aba === a.id}
              onClick={() => setAba(a.id)}
              className={`flex flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl px-3 py-2 text-sm font-medium transition-colors ${
                aba === a.id ? "bg-primary text-primary-foreground" : "text-muted-foreground hover:text-foreground"
              }`}
            >
              <Icon className="h-4 w-4" />
              {a.label}
            </button>
          )
        })}
      </div>

      {aba === "listas" && <AbaListas empresaId={empresaId} listas={listas} setListas={setListas} produtos={produtos} />}
      {aba === "reajuste" && (
        <AbaReajuste
          empresaId={empresaId}
          produtos={produtos}
          fornecedores={fornecedores}
          veCusto={veCusto}
          onAplicado={(mudancas) => {
            const mapa = new Map(mudancas.map((m) => [m.id, m.preco]))
            setProdutos((prev) => prev.map((p) => (mapa.has(p.id) ? { ...p, preco: mapa.get(p.id) } : p)))
          }}
        />
      )}
      {aba === "historico" && <AbaHistorico veCusto={veCusto} equipe={equipe} />}
    </div>
  )
}

// ============================================================
// Listas de preço
// ============================================================

function AbaListas({ empresaId, listas, setListas, produtos }) {
  const [editando, setEditando] = useState(null) // {} = nova
  const [excluindo, setExcluindo] = useState(null)
  const [aberta, setAberta] = useState(null) // lista com tabela de produtos aberta

  async function excluir() {
    const l = excluindo
    setExcluindo(null)
    const { error } = await excluirListaPreco(l.id)
    if (error) {
      alert(error)
      return
    }
    registrarAuditoria({ acao: "excluir", entidade: "lista_preco", entidadeId: l.id, entidadeNome: l.nome, empresaId })
    setListas((prev) => prev.filter((x) => x.id !== l.id))
    if (aberta?.id === l.id) setAberta(null)
  }

  if (aberta) {
    const atual = listas.find((l) => l.id === aberta.id) ?? aberta
    return (
      <PrecosDaLista
        empresaId={empresaId}
        lista={atual}
        produtos={produtos}
        onVoltar={() => setAberta(null)}
        onMudou={(nova) => setListas((prev) => prev.map((l) => (l.id === nova.id ? nova : l)))}
      />
    )
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <p className="text-sm text-muted-foreground">
          Cada lista tem um ajuste em cima do preço normal e, se quiser, um preço fixo pra alguns produtos. Na venda você escolhe a lista, ou ela vem sozinha pelo cliente.
        </p>
        <Button variant="signal" className="shrink-0 gap-2" onClick={() => setEditando({})}>
          <Plus className="h-4 w-4" />Nova lista
        </Button>
      </div>

      <div className="lg-glass overflow-hidden rounded-2xl">
        {listas.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <Tags className="mx-auto mb-3 h-6 w-6 text-muted-foreground/55" />
            <p className="font-medium">Nenhuma lista ainda</p>
            <p className="mt-1 text-sm text-muted-foreground">Exemplo: "Atacado" com -10%, ou "Revenda" com -15%.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {listas.map((l) => {
              const fixos = Object.keys(l.itens).length
              return (
                <div key={l.id} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <p className="font-medium">{l.nome}</p>
                      {!l.ativo && <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">desativada</span>}
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {l.ajustePercentual === 0 ? "Preço normal" : `${l.ajustePercentual > 0 ? "+" : ""}${l.ajustePercentual}% no preço normal`}
                      {fixos ? ` · ${fixos} produto${fixos === 1 ? "" : "s"} com preço fixo` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <Button variant="outline" size="sm" className="h-8 text-xs" onClick={() => setAberta(l)}>Ver preços</Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Editar" onClick={() => setEditando(l)}>
                      <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" title="Excluir" onClick={() => setExcluindo(l)}>
                      <Trash2 className="h-3.5 w-3.5 text-[var(--destructive)]" />
                    </Button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <ListaDialog
        lista={editando}
        empresaId={empresaId}
        onOpenChange={(v) => !v && setEditando(null)}
        onSalvo={(l, nova) => {
          setListas((prev) => (nova ? [...prev, l] : prev.map((x) => (x.id === l.id ? l : x))).sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR")))
          setEditando(null)
        }}
      />

      <AlertDialog open={!!excluindo} onOpenChange={(v) => !v && setExcluindo(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir a lista "{excluindo?.nome}"?</AlertDialogTitle>
            <AlertDialogDescription>
              Os preços fixos dela somem e os clientes que usavam essa lista voltam pro preço normal. As vendas já feitas não mudam. Não dá pra desfazer.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={excluir}>Excluir</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

function ListaDialog({ lista, empresaId, onOpenChange, onSalvo }) {
  const [nome, setNome] = useState("")
  const [ajuste, setAjuste] = useState("")
  const [ativo, setAtivo] = useState(true)
  const [salvando, setSalvando] = useState(false)

  useEffect(() => {
    if (!lista) return
    setNome(lista.nome ?? "")
    setAjuste(lista.ajustePercentual != null ? String(lista.ajustePercentual) : "")
    setAtivo(lista.ativo !== false)
  }, [lista])

  async function salvar(e) {
    e.preventDefault()
    if (!nome.trim()) return
    const aj = Number(ajuste) || 0
    if (aj < -90 || aj > 500) {
      alert("O ajuste tem que ficar entre -90% e +500%.")
      return
    }
    setSalvando(true)
    const nova = !lista.id
    const { data, error } = await salvarListaPreco({ empresaId, lista: { ...lista, nome, ajustePercentual: aj, ativo } })
    setSalvando(false)
    if (error) {
      alert(error)
      return
    }
    registrarAuditoria({ acao: nova ? "criar" : "editar", entidade: "lista_preco", entidadeId: data.id, entidadeNome: `${data.nome} (${aj}%)`, empresaId })
    onSalvo(data, nova)
  }

  const aj = Number(ajuste) || 0
  return (
    <Dialog open={!!lista} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{lista?.id ? "Editar lista" : "Nova lista de preço"}</DialogTitle>
        </DialogHeader>
        <form onSubmit={salvar} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="lista-nome">Nome</Label>
            <Input id="lista-nome" placeholder="Ex: Atacado" autoFocus value={nome} onChange={(e) => setNome(e.target.value)} />
          </div>
          <div className="space-y-2">
            <Label htmlFor="lista-ajuste">Ajuste no preço normal (%)</Label>
            <Input id="lista-ajuste" type="number" step="0.1" placeholder="Ex: -10" value={ajuste} onChange={(e) => setAjuste(e.target.value)} />
            <p className="text-xs text-muted-foreground">
              {aj < 0 ? `${-aj}% mais barato. Um produto de R$ 100,00 sai por ${moeda(100 * (1 + aj / 100))}.` : aj > 0 ? `${aj}% mais caro. Um produto de R$ 100,00 sai por ${moeda(100 * (1 + aj / 100))}.` : "Número negativo deixa mais barato. Ex: -10 = 10% de desconto."}
            </p>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" className="size-4 accent-[var(--signal)]" checked={ativo} onChange={(e) => setAtivo(e.target.checked)} />
            Lista ativa (aparece na venda)
          </label>
          <DialogFooter>
            <Button type="submit" variant="signal" className="w-full" disabled={salvando || !nome.trim()}>
              {salvando ? "Salvando..." : "Salvar"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

function PrecosDaLista({ empresaId, lista, produtos, onVoltar, onMudou }) {
  const [busca, setBusca] = useState("")
  const [limite, setLimite] = useState(60)
  const [rascunho, setRascunho] = useState({}) // produtoId -> texto digitado
  const [salvando, setSalvando] = useState(null)

  const q = busca.trim().toLowerCase()
  const filtrados = produtos.filter((p) => !q || `${p.nome} ${p.categoria} ${p.marca} ${p.modelo}`.toLowerCase().includes(q))

  async function salvar(p) {
    const texto = rascunho[p.id]
    if (texto === undefined) return
    const valor = texto.trim() === "" ? null : Number(texto.replace(",", "."))
    if (valor != null && (Number.isNaN(valor) || valor < 0)) {
      alert("Preço inválido.")
      return
    }
    if (valor === (lista.itens[p.id] ?? null)) {
      setRascunho(({ [p.id]: _, ...resto }) => resto)
      return
    }
    setSalvando(p.id)
    const { error } = await salvarPrecoFixo({ empresaId, listaId: lista.id, produtoId: p.id, preco: valor })
    setSalvando(null)
    if (error) {
      alert(error)
      return
    }
    const itens = { ...lista.itens }
    if (valor == null) delete itens[p.id]
    else itens[p.id] = Math.round(valor * 100) / 100
    onMudou({ ...lista, itens })
    setRascunho(({ [p.id]: _, ...resto }) => resto)
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-end">
        <div>
          <button type="button" className="text-xs text-muted-foreground hover:text-foreground" onClick={onVoltar}>← Listas</button>
          <h2 className="mt-1 text-xl font-semibold">{lista.nome}</h2>
          <p className="text-sm text-muted-foreground">
            {lista.ajustePercentual === 0 ? "Preço normal" : `${lista.ajustePercentual > 0 ? "+" : ""}${lista.ajustePercentual}% no preço normal`}. Digite um preço fixo só onde quiser algo diferente. Deixe em branco pra usar o %.
          </p>
        </div>
        <div className="relative w-full sm:max-w-xs">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input placeholder="Buscar produto..." className="h-10 rounded-full pl-9" value={busca} onChange={(e) => { setBusca(e.target.value); setLimite(60) }} />
        </div>
      </div>

      <div className="lg-glass overflow-hidden rounded-2xl">
        <div className="hidden grid-cols-[1fr_7rem_7rem_8rem] gap-3 border-b border-border px-5 py-2 text-[11px] font-medium uppercase text-muted-foreground sm:grid">
          <span>Produto</span>
          <span className="text-right">Preço normal</span>
          <span className="text-right">Na lista</span>
          <span className="text-right">Preço fixo</span>
        </div>
        <div className="divide-y divide-border">
          {filtrados.slice(0, limite).map((p) => {
            const fixo = lista.itens[p.id]
            const valorCampo = rascunho[p.id] ?? (fixo != null ? String(fixo) : "")
            return (
              <div key={p.id} className="grid grid-cols-[1fr_auto] items-center gap-3 px-5 py-2 sm:grid-cols-[1fr_7rem_7rem_8rem]">
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium">{p.nome}</p>
                  <p className="truncate text-xs text-muted-foreground">
                    {[p.categoria, p.modelo].filter(Boolean).join(" · ")}
                    <span className="sm:hidden"> · normal {moeda(p.preco)} · lista {moeda(precoNaLista(p, lista))}</span>
                  </p>
                </div>
                <span className="hidden text-right font-mono text-sm tabular-nums text-muted-foreground sm:block">{moeda(p.preco)}</span>
                <span className="hidden text-right font-mono text-sm font-semibold tabular-nums sm:block">{moeda(precoNaLista(p, lista))}</span>
                <Input
                  type="number"
                  step="0.01"
                  min="0"
                  inputMode="decimal"
                  aria-label={`Preço fixo de ${p.nome}`}
                  placeholder="—"
                  className="h-8 w-28 justify-self-end text-right"
                  disabled={salvando === p.id}
                  value={valorCampo}
                  onChange={(e) => setRascunho((r) => ({ ...r, [p.id]: e.target.value }))}
                  onBlur={() => salvar(p)}
                  onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                />
              </div>
            )
          })}
          {filtrados.length === 0 && <p className="px-5 py-10 text-center text-sm text-muted-foreground">Nenhum produto encontrado.</p>}
        </div>
        {filtrados.length > limite && (
          <div className="border-t border-border p-3 text-center">
            <Button variant="ghost" size="sm" onClick={() => setLimite((n) => n + 60)}>Mostrar mais ({filtrados.length - limite})</Button>
          </div>
        )}
      </div>
    </div>
  )
}

// ============================================================
// Reajuste em massa
// ============================================================

function AbaReajuste({ empresaId, produtos, fornecedores, veCusto, onAplicado }) {
  const [categoria, setCategoria] = useState(TODOS)
  const [marca, setMarca] = useState(TODOS)
  const [fornecedor, setFornecedor] = useState(TODOS)
  const [busca, setBusca] = useState("")
  const [modo, setModo] = useState("percentual")
  const [valor, setValor] = useState("")
  const [arredondamento, setArredondamento] = useState("nenhum")
  const [desmarcados, setDesmarcados] = useState(new Set())
  const [confirmar, setConfirmar] = useState(false)
  const [progresso, setProgresso] = useState(null)

  const categorias = useMemo(() => [...new Set(produtos.map((p) => p.categoria).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")), [produtos])
  const marcas = useMemo(() => [...new Set(produtos.map((p) => p.marca).filter(Boolean))].sort((a, b) => a.localeCompare(b, "pt-BR")), [produtos])

  const q = busca.trim().toLowerCase()
  const escolhidos = produtos.filter(
    (p) =>
      (categoria === TODOS || p.categoria === categoria) &&
      (marca === TODOS || p.marca === marca) &&
      (fornecedor === TODOS || String(p.fornecedorId) === fornecedor) &&
      (!q || `${p.nome} ${p.modelo}`.toLowerCase().includes(q))
  )

  const temValor = valor !== "" && !Number.isNaN(Number(valor))
  const previa = escolhidos.map((p) => {
    const novo = temValor ? calcularPrecoNovo(p, { modo, valor, arredondamento }) : null
    return { ...p, novo }
  })
  const mudancas = previa.filter((p) => p.novo != null && p.novo !== p.preco && !desmarcados.has(p.id))
  const semCusto = modo !== "percentual" ? previa.filter((p) => p.novo == null && temValor).length : 0

  function alternar(id) {
    setDesmarcados((prev) => {
      const n = new Set(prev)
      if (n.has(id)) n.delete(id)
      else n.add(id)
      return n
    })
  }

  async function aplicar() {
    setConfirmar(false)
    const lista = mudancas.map((p) => ({ id: p.id, preco: p.novo }))
    setProgresso(0)
    const { ok, falhas } = await aplicarReajuste(lista, setProgresso)
    setProgresso(null)
    const okLista = lista.filter((a) => !falhas.includes(a.id))
    onAplicado(okLista)
    const desc = modo === "percentual" ? `${valor}% no preço` : modo === "margem" ? `margem de ${valor}%` : `markup de ${valor}%`
    registrarAuditoria({
      acao: "reajuste",
      entidade: "produto",
      entidadeNome: `Reajuste em massa: ${ok} produto${ok === 1 ? "" : "s"} (${desc}, ${ARREDONDAMENTOS[arredondamento].label.toLowerCase()})`,
      empresaId,
    })
    setDesmarcados(new Set())
    setValor("")
    alert(falhas.length ? `${ok} preços mudados. ${falhas.length} não deu pra mudar.` : `${ok} preço${ok === 1 ? "" : "s"} mudado${ok === 1 ? "" : "s"}.`)
  }

  const modos = [["percentual", "Aumentar ou baixar %"], ...(veCusto ? [["margem", "Margem sobre o custo"], ["markup", "Markup sobre o custo"]] : [])]

  return (
    <div className="space-y-4">
      <div className="lg-solid grid gap-4 rounded-2xl p-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="space-y-1.5">
          <Label>Categoria</Label>
          <Select value={categoria} onValueChange={setCategoria}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todas</SelectItem>
              {categorias.map((c) => <SelectItem key={c} value={c}>{c}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Marca</Label>
          <Select value={marca} onValueChange={setMarca}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todas</SelectItem>
              {marcas.map((m) => <SelectItem key={m} value={m}>{m}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label>Fornecedor</Label>
          <Select value={fornecedor} onValueChange={setFornecedor}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value={TODOS}>Todos</SelectItem>
              {fornecedores.map((f) => <SelectItem key={f.id} value={String(f.id)}>{f.nome}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reaj-busca">Nome contém</Label>
          <Input id="reaj-busca" placeholder="Ex: capinha" value={busca} onChange={(e) => setBusca(e.target.value)} />
        </div>

        <div className="space-y-1.5">
          <Label>Como mudar</Label>
          <Select value={modo} onValueChange={setModo}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {modos.map(([id, label]) => <SelectItem key={id} value={id}>{label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="reaj-valor">{modo === "percentual" ? "Quanto (%)" : modo === "margem" ? "Margem desejada (%)" : "Markup (%)"}</Label>
          <Input id="reaj-valor" type="number" step="0.1" placeholder={modo === "percentual" ? "Ex: 10 ou -5" : "Ex: 40"} value={valor} onChange={(e) => setValor(e.target.value)} />
        </div>
        <div className="space-y-1.5 sm:col-span-2">
          <Label>Arredondar</Label>
          <Select value={arredondamento} onValueChange={setArredondamento}>
            <SelectTrigger className="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              {Object.entries(ARREDONDAMENTOS).map(([id, a]) => <SelectItem key={id} value={id}>{a.label}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>
        <p className="text-xs text-muted-foreground sm:col-span-2 lg:col-span-4">
          {modo === "percentual" && "Ex: 10 = tudo 10% mais caro. -5 = 5% mais barato."}
          {modo === "margem" && "Margem = quanto do preço de venda é lucro. Custo R$ 60 com margem 40% = vende por R$ 100."}
          {modo === "markup" && "Markup = quanto põe em cima do custo. Custo R$ 60 com markup 40% = vende por R$ 84."}
          {semCusto > 0 && ` ${semCusto} produto${semCusto === 1 ? "" : "s"} sem custo cadastrado ficam como estão.`}
        </p>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm text-muted-foreground">
          {escolhidos.length} produto{escolhidos.length === 1 ? "" : "s"} no filtro
          {temValor ? ` · ${mudancas.length} vão mudar` : " · digite o valor pra ver a prévia"}
        </p>
        <Button variant="signal" disabled={mudancas.length === 0 || progresso != null} onClick={() => setConfirmar(true)}>
          {progresso != null ? `Mudando ${progresso} de ${mudancas.length}...` : `Aplicar em ${mudancas.length} produto${mudancas.length === 1 ? "" : "s"}`}
        </Button>
      </div>

      {temValor && (
        <div className="lg-glass overflow-hidden rounded-2xl">
          <div className="max-h-[32rem] divide-y divide-border overflow-y-auto">
            {previa.slice(0, 300).map((p) => {
              const muda = p.novo != null && p.novo !== p.preco
              const marcado = muda && !desmarcados.has(p.id)
              const dif = muda ? ((p.novo - p.preco) / (p.preco || 1)) * 100 : 0
              return (
                <label key={p.id} className={`flex cursor-pointer items-center gap-3 px-5 py-2 ${muda ? "" : "opacity-50"}`}>
                  <input type="checkbox" className="size-4 accent-[var(--signal)]" disabled={!muda} checked={marcado} onChange={() => alternar(p.id)} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-medium">{p.nome}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {[p.categoria, p.marca].filter(Boolean).join(" · ")}
                      {veCusto && p.precoCusto ? ` · custo ${moeda(p.precoCusto)}` : ""}
                    </p>
                  </div>
                  <span className="font-mono text-sm tabular-nums text-muted-foreground">{moeda(p.preco)}</span>
                  <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  <span className="w-24 text-right font-mono text-sm font-semibold tabular-nums">{p.novo == null ? "sem custo" : moeda(p.novo)}</span>
                  <span className="hidden w-14 text-right text-xs tabular-nums sm:block" style={{ color: dif > 0 ? "var(--success)" : dif < 0 ? "var(--destructive)" : "var(--muted-foreground)" }}>
                    {muda ? `${dif > 0 ? "+" : ""}${dif.toFixed(0)}%` : ""}
                  </span>
                </label>
              )
            })}
          </div>
          {previa.length > 300 && <p className="border-t border-border px-5 py-2 text-xs text-muted-foreground">Mostrando 300 de {previa.length}. Todos os marcados vão mudar.</p>}
        </div>
      )}

      <AlertDialog open={confirmar} onOpenChange={setConfirmar}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Mudar o preço de {mudancas.length} produto{mudancas.length === 1 ? "" : "s"}?</AlertDialogTitle>
            <AlertDialogDescription>
              O preço novo vale pras próximas vendas. Vendas já feitas não mudam. O preço antigo fica guardado no Histórico.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Voltar</AlertDialogCancel>
            <AlertDialogAction onClick={aplicar}>Mudar preços</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}

// ============================================================
// Histórico
// ============================================================

function AbaHistorico({ veCusto, equipe }) {
  const [linhas, setLinhas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")

  useEffect(() => {
    listarHistoricoPrecos({ limite: 300 }).then(({ data, error }) => {
      setLinhas(data)
      setErro(error)
      setCarregando(false)
    })
  }, [])

  const nomeDe = (id) => equipe?.find((m) => m.usuario_id === id)?.nome_exibicao || ""
  const q = busca.trim().toLowerCase()
  const visiveis = linhas
    .filter((l) => veCusto || l.precoAntes !== l.precoDepois)
    .filter((l) => !q || l.produtoNome.toLowerCase().includes(q))

  if (carregando) return <p className="text-muted-foreground">Carregando histórico...</p>
  if (erro) return <p className="text-red-500">Erro: {erro}</p>

  return (
    <div className="space-y-4">
      <div className="relative w-full sm:max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
        <Input placeholder="Buscar produto..." className="h-10 rounded-full pl-9" value={busca} onChange={(e) => setBusca(e.target.value)} />
      </div>
      <div className="lg-glass overflow-hidden rounded-2xl">
        {visiveis.length === 0 ? (
          <div className="px-6 py-14 text-center">
            <History className="mx-auto mb-3 h-6 w-6 text-muted-foreground/55" />
            <p className="font-medium">Nenhuma mudança de preço ainda</p>
            <p className="mt-1 text-sm text-muted-foreground">A partir de agora, toda vez que um preço mudar, fica guardado aqui.</p>
          </div>
        ) : (
          <div className="divide-y divide-border">
            {visiveis.map((l) => (
              <div key={l.id} className="flex flex-col gap-1 px-5 py-2.5 sm:flex-row sm:items-center">
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-medium">{l.produtoNome}</p>
                  <p className="text-xs text-muted-foreground">{dataHora(l.alteradoEm)}{nomeDe(l.alteradoPor) ? ` · ${nomeDe(l.alteradoPor)}` : ""}</p>
                </div>
                <div className="space-y-0.5 text-right font-mono text-xs tabular-nums">
                  {l.precoAntes !== l.precoDepois && (
                    <p>Preço {moeda(l.precoAntes)} → <strong className="text-sm">{moeda(l.precoDepois)}</strong></p>
                  )}
                  {veCusto && l.custoAntes !== l.custoDepois && (
                    <p className="text-muted-foreground">Custo {moeda(l.custoAntes)} → {moeda(l.custoDepois)}</p>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
