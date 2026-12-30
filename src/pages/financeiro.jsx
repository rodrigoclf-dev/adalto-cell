import { useState, useEffect, useMemo } from "react"
import { Link } from "react-router-dom"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import {
  ArrowDownCircle, ArrowUpCircle, CheckCircle2, Trash2, FileSignature, Search, Pencil,
  Undo2, Wallet, BarChart3, AlertTriangle, CalendarClock, Scale,
} from "lucide-react"
import { useEmpresa } from "@/contexts/empresa-context"
import { usePermissao, useOperador } from "@/contexts/operador-context"
import { MODULOS, podeVerCustoLucro } from "@/lib/permissoes"
import {
  listarLancamentos,
  marcarLancamentoComoPago,
  excluirLancamento,
  listarParcelasAReceber,
  criarLancamentosRecorrentes,
  editarLancamento,
  desfazerPagamento,
} from "@/lib/financeiro"
import { LancamentoFormDialog } from "@/components/lancamento-form-dialog"

function formatarMoeda(valor) {
  return (Number(valor) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

function formatarData(iso) {
  if (!iso) return "Sem vencimento"
  return new Date(iso.slice(0, 10) + "T00:00:00").toLocaleDateString("pt-BR")
}

function hojeISO(somarDias = 0) {
  const d = new Date(Date.now() + somarDias * 86400000)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`
}

const COR_STATUS = {
  Pendente: "var(--stock)",
  Pago: "var(--success)",
  Vencido: "var(--destructive)",
}

function StatusBadge({ status, tipo }) {
  const cor = COR_STATUS[status] ?? COR_STATUS.Pendente
  const label = status === "Pago" && tipo === "receita" ? "Recebido" : status
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-medium"
      style={{ color: cor, background: `color-mix(in srgb, ${cor} 12%, transparent)` }}
    >
      <span className="size-1.5 rounded-full" style={{ background: cor }} />
      {label}
    </span>
  )
}

const ABAS = [
  { id: "despesa", label: "Contas a pagar", icon: ArrowDownCircle },
  { id: "receita", label: "Contas a receber", icon: ArrowUpCircle },
  { id: "parcela", label: "Parcelas de clientes", icon: FileSignature },
]

const FILTROS = [
  { id: "abertos", label: "Em aberto" },
  { id: "vencidos", label: "Vencidas" },
  { id: "semana", label: "Vence em 7 dias" },
  { id: "pagos", label: "Pagas" },
  { id: "todos", label: "Todas" },
]

const POR_PAGINA = 50

export function Financeiro() {
  const { empresaId } = useEmpresa()
  const podeCriar = usePermissao(MODULOS.FINANCEIRO, "criar")
  const podeEditar = usePermissao(MODULOS.FINANCEIRO, "editar")
  const podeExcluir = usePermissao(MODULOS.FINANCEIRO, "excluir")
  const { operador } = useOperador()
  const podeVerCaixa = ["Dono", "Gerente", "Caixa"].includes(operador?.papel)
  const podeVerDre = podeVerCustoLucro(operador?.papel)

  const [lancamentos, setLancamentos] = useState([])
  const [parcelas, setParcelas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)

  const [aba, setAba] = useState("despesa")
  const [filtro, setFiltro] = useState("abertos")
  const [busca, setBusca] = useState("")
  const [dataInicio, setDataInicio] = useState("")
  const [dataFim, setDataFim] = useState("")
  const [limite, setLimite] = useState(POR_PAGINA)
  const [editando, setEditando] = useState(null)

  useEffect(() => {
    carregarTudo()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  useEffect(() => setLimite(POR_PAGINA), [aba, filtro, busca, dataInicio, dataFim])

  async function carregarTudo() {
    setCarregando(true)
    const [resLancamentos, resParcelas] = await Promise.all([listarLancamentos(), listarParcelasAReceber()])
    if (resLancamentos.error || resParcelas.error) {
      setErro(resLancamentos.error ?? resParcelas.error)
      setCarregando(false)
      return
    }
    setLancamentos(resLancamentos.data)
    setParcelas(resParcelas.data)
    setErro(null)
    setCarregando(false)
  }

  async function handleCriar(dados) {
    const { data, error } = await criarLancamentosRecorrentes({ empresaId, ...dados })
    if (data?.length) setLancamentos((prev) => [...data, ...prev])
    if (error) alert("Erro ao registrar lançamento: " + error)
  }

  async function handleSalvarEdicao(lancamento, dados) {
    const { data, error } = await editarLancamento(lancamento.id, dados)
    if (error) {
      alert("Erro ao salvar: " + error)
      return
    }
    setLancamentos((prev) => prev.map((l) => (l.id === data.id ? data : l)))
  }

  async function handleMarcarPago(id) {
    const { data, error } = await marcarLancamentoComoPago(id)
    if (error) {
      alert("Erro ao marcar como pago: " + error)
      return
    }
    setLancamentos((prev) => prev.map((l) => (l.id === id ? data : l)))
  }

  async function handleDesfazer(id) {
    const { data, error } = await desfazerPagamento(id)
    if (error) {
      alert("Erro: " + error)
      return
    }
    setLancamentos((prev) => prev.map((l) => (l.id === id ? data : l)))
  }

  async function handleExcluir(l) {
    const automatico = l.origemTipo && l.origemTipo !== "manual"
    const aviso = automatico
      ? "Esse lançamento foi criado automaticamente por uma venda/compra. Excluir aqui não desfaz a venda/compra. Excluir mesmo assim?"
      : "Excluir este lançamento? Não dá pra desfazer."
    if (!confirm(aviso)) return
    const { error } = await excluirLancamento(l.id)
    if (error) {
      alert("Erro ao excluir: " + error)
      return
    }
    setLancamentos((prev) => prev.filter((x) => x.id !== l.id))
  }

  const hoje = hojeISO()
  const daqui7 = hojeISO(7)

  const despesas = useMemo(() => lancamentos.filter((l) => l.tipo === "despesa"), [lancamentos])
  const receitas = useMemo(() => lancamentos.filter((l) => l.tipo === "receita"), [lancamentos])

  const resumo = useMemo(() => {
    const abertos = (lista) => lista.filter((i) => i.statusEfetivo !== "Pago")
    const soma = (lista) => lista.reduce((s, i) => s + i.valor, 0)
    const aPagar = abertos(despesas)
    const aReceber = [...abertos(receitas), ...abertos(parcelas)]
    return {
      vencidoPagar: soma(aPagar.filter((i) => i.statusEfetivo === "Vencido")),
      qtdVencidoPagar: aPagar.filter((i) => i.statusEfetivo === "Vencido").length,
      semanaPagar: soma(aPagar.filter((i) => i.dataVencimento && i.dataVencimento >= hoje && i.dataVencimento <= daqui7)),
      aReceber: soma(aReceber),
      vencidoReceber: soma(aReceber.filter((i) => i.statusEfetivo === "Vencido")),
      saldoPrevisto: soma(aReceber) - soma(aPagar),
      aPagar: soma(aPagar),
    }
  }, [despesas, receitas, parcelas, hoje, daqui7])

  const listaDaAba = aba === "despesa" ? despesas : aba === "receita" ? receitas : parcelas

  const filtrados = useMemo(() => {
    const q = busca.trim().toLowerCase()
    return listaDaAba
      .filter((i) => {
        if (filtro === "abertos" && i.statusEfetivo === "Pago") return false
        if (filtro === "vencidos" && i.statusEfetivo !== "Vencido") return false
        if (filtro === "semana" && (i.statusEfetivo === "Pago" || !i.dataVencimento || i.dataVencimento < hoje || i.dataVencimento > daqui7)) return false
        if (filtro === "pagos" && i.statusEfetivo !== "Pago") return false
        const data = (i.dataVencimento || i.dataPagamento || i.criadoEm || "").slice(0, 10)
        if (dataInicio && data && data < dataInicio) return false
        if (dataFim && data && data > dataFim) return false
        if (q && !`${i.descricao} ${i.categoria ?? ""}`.toLowerCase().includes(q)) return false
        return true
      })
      .sort((a, b) => {
        // Em aberto: o que vence primeiro em cima. Pagas: a mais recente em cima.
        if (filtro === "pagos" || filtro === "todos") {
          return String(b.dataPagamento || b.dataVencimento || b.criadoEm || "").localeCompare(String(a.dataPagamento || a.dataVencimento || a.criadoEm || ""))
        }
        return String(a.dataVencimento || "9999").localeCompare(String(b.dataVencimento || "9999"))
      })
  }, [listaDaAba, filtro, busca, dataInicio, dataFim, hoje, daqui7])

  const totalFiltrado = filtrados.reduce((s, i) => s + i.valor, 0)
  const contagemAba = (id) => {
    const lista = id === "despesa" ? despesas : id === "receita" ? receitas : parcelas
    return lista.filter((i) => i.statusEfetivo !== "Pago").length
  }

  if (carregando) return <div className="p-6 text-muted-foreground">Carregando financeiro...</div>
  if (erro) return <div className="p-6 text-red-400">Erro ao carregar financeiro: {erro}</div>

  return (
    <div className="lg-canvas space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end sm:justify-between">
        <div>
          <p className="lg-eyebrow">Finanças</p>
          <h1 className="mt-1 text-3xl font-bold tracking-tight sm:text-4xl">Financeiro</h1>
          <p className="mt-1 text-sm text-muted-foreground">O que tem pra pagar, o que tem pra receber e o que já foi.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {podeVerCaixa && (
            <Button variant="outline" className="gap-2" asChild>
              <Link to="/caixa"><Wallet className="h-4 w-4" />Caixa</Link>
            </Button>
          )}
          {podeVerDre && (
            <Button variant="outline" className="gap-2" asChild>
              <Link to="/dre"><BarChart3 className="h-4 w-4" />DRE</Link>
            </Button>
          )}
          {podeCriar && <LancamentoFormDialog onCriar={handleCriar} />}
        </div>
      </div>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="lg-solid rounded-2xl p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><AlertTriangle className="h-3.5 w-3.5 text-[var(--destructive)]" />Contas vencidas</p>
          <p className="mt-1 font-display text-xl font-semibold tabular-nums sm:text-2xl">{formatarMoeda(resumo.vencidoPagar)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{resumo.qtdVencidoPagar} conta{resumo.qtdVencidoPagar === 1 ? "" : "s"} atrasada{resumo.qtdVencidoPagar === 1 ? "" : "s"}</p>
        </div>
        <div className="lg-solid rounded-2xl p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><CalendarClock className="h-3.5 w-3.5 text-[var(--stock)]" />Pagar nos próximos 7 dias</p>
          <p className="mt-1 font-display text-xl font-semibold tabular-nums sm:text-2xl">{formatarMoeda(resumo.semanaPagar)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">total em aberto {formatarMoeda(resumo.aPagar)}</p>
        </div>
        <div className="lg-solid rounded-2xl p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><ArrowUpCircle className="h-3.5 w-3.5 text-[var(--success)]" />A receber</p>
          <p className="mt-1 font-display text-xl font-semibold tabular-nums sm:text-2xl">{formatarMoeda(resumo.aReceber)}</p>
          <p className="mt-1 text-[11px] text-muted-foreground">{formatarMoeda(resumo.vencidoReceber)} atrasado</p>
        </div>
        <div className="lg-solid rounded-2xl p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground"><Scale className="h-3.5 w-3.5 text-[var(--signal)]" />Saldo previsto</p>
          <p className="mt-1 font-display text-xl font-semibold tabular-nums sm:text-2xl" style={{ color: resumo.saldoPrevisto < 0 ? "var(--destructive)" : undefined }}>
            {formatarMoeda(resumo.saldoPrevisto)}
          </p>
          <p className="mt-1 text-[11px] text-muted-foreground">a receber menos a pagar</p>
        </div>
      </section>

      <div className="flex gap-1 overflow-x-auto rounded-2xl border border-border bg-card p-1" role="tablist">
        {ABAS.map((a) => {
          const Icon = a.icon
          const n = contagemAba(a.id)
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
              {n > 0 && <span className="rounded-full bg-black/10 px-1.5 text-[11px] tabular-nums dark:bg-white/10">{n}</span>}
            </button>
          )
        })}
      </div>

      <div className="lg-solid flex flex-col gap-3 rounded-2xl px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
          <div className="relative w-full lg:max-w-sm">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Buscar por descrição ou categoria..."
              className="h-10 rounded-full border-transparent bg-muted/50 pl-9 shadow-none"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
            />
          </div>
          <div className="flex items-center gap-2">
            <Input type="date" aria-label="De" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} className="h-9 w-full sm:w-40" />
            <span className="text-xs text-muted-foreground">até</span>
            <Input type="date" aria-label="Até" value={dataFim} onChange={(e) => setDataFim(e.target.value)} className="h-9 w-full sm:w-40" />
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-1.5">
          {FILTROS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFiltro(f.id)}
              className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${
                filtro === f.id ? "border-transparent bg-primary text-primary-foreground" : "border-border bg-card text-muted-foreground hover:text-foreground"
              }`}
            >
              {f.label}
            </button>
          ))}
          <span className="ml-auto text-xs text-muted-foreground">
            {filtrados.length} lançamento{filtrados.length === 1 ? "" : "s"} · <strong className="text-foreground">{formatarMoeda(totalFiltrado)}</strong>
          </span>
        </div>
      </div>

      {aba === "parcela" && (
        <p className="text-sm text-muted-foreground">
          Parcelas de vendas a prazo. Pra marcar uma parcela como paga, use{" "}
          <Link to="/notas-promissorias" className="underline">Notas promissórias</Link>.
        </p>
      )}

      <div className="lg-glass overflow-hidden rounded-2xl">
        {filtrados.length === 0 ? (
          <p className="px-6 py-14 text-center text-sm text-muted-foreground">Nada aqui com esse filtro.</p>
        ) : (
          <div className="divide-y divide-border">
            {filtrados.slice(0, limite).map((l) => {
              const ehParcela = aba === "parcela"
              const pago = l.statusEfetivo === "Pago"
              return (
                <div key={`${aba}-${l.id}`} className="flex flex-col gap-2 px-5 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-medium">{l.descricao}</p>
                      <StatusBadge status={l.statusEfetivo} tipo={l.tipo ?? "receita"} />
                      {l.origemTipo && l.origemTipo !== "manual" && (
                        <span className="rounded-full bg-muted px-2 py-0.5 text-[10px] text-muted-foreground">automático</span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {pago && l.dataPagamento ? `${l.tipo === "receita" || ehParcela ? "Recebido" : "Pago"} em ${formatarData(l.dataPagamento)}` : `Vence ${formatarData(l.dataVencimento)}`}
                      {l.categoria ? ` · ${l.categoria}` : ""}
                      {l.formaPagamento ? ` · ${l.formaPagamento}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2 sm:justify-end">
                    <span className="font-mono text-base font-semibold tabular-nums">{formatarMoeda(l.valor)}</span>
                    {!ehParcela && (
                      <div className="flex items-center">
                        {!pago && podeCriar && (
                          <Button size="icon" variant="ghost" className="h-8 w-8" title={l.tipo === "receita" ? "Marcar como recebido" : "Marcar como pago"} onClick={() => handleMarcarPago(l.id)}>
                            <CheckCircle2 className="h-4 w-4 text-[var(--success)]" />
                          </Button>
                        )}
                        {pago && podeEditar && (
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Voltar pra em aberto" onClick={() => handleDesfazer(l.id)}>
                            <Undo2 className="h-4 w-4 text-muted-foreground" />
                          </Button>
                        )}
                        {podeEditar && (
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Editar" onClick={() => setEditando(l)}>
                            <Pencil className="h-3.5 w-3.5 text-muted-foreground" />
                          </Button>
                        )}
                        {podeExcluir && (
                          <Button size="icon" variant="ghost" className="h-8 w-8" title="Excluir" onClick={() => handleExcluir(l)}>
                            <Trash2 className="h-3.5 w-3.5 text-[var(--destructive)]" />
                          </Button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
        {filtrados.length > limite && (
          <div className="border-t border-border p-3 text-center">
            <Button variant="ghost" size="sm" onClick={() => setLimite((n) => n + POR_PAGINA)}>
              Mostrar mais ({filtrados.length - limite} restantes)
            </Button>
          </div>
        )}
      </div>

      <LancamentoFormDialog
        lancamento={editando}
        open={!!editando}
        onOpenChange={(v) => !v && setEditando(null)}
        onSalvar={handleSalvarEdicao}
      />
    </div>
  )
}
