import { useState, useEffect, useMemo } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  ArrowDownCircle, ArrowUpCircle, CheckCircle2, Clock, Trash2, CircleCheck, FileSignature,
} from "lucide-react"
import { useEmpresa } from "@/contexts/empresa-context"
import { usePermissao } from "@/contexts/operador-context"
import { MODULOS } from "@/lib/permissoes"
import {
  listarLancamentos,
  criarLancamento,
  marcarLancamentoComoPago,
  excluirLancamento,
  listarParcelasAReceber,
  filtrarPorPeriodoEStatus,
  calcularResumo,
} from "@/lib/financeiro"
import { LancamentoFormDialog } from "@/components/lancamento-form-dialog"

function formatarMoeda(valor) {
  return (Number(valor) || 0).toLocaleString("pt-BR", { style: "currency", currency: "BRL" })
}

function formatarData(iso) {
  if (!iso) return "—"
  return new Date(iso + "T00:00:00").toLocaleDateString("pt-BR")
}

function StatCard({ icon: Icon, label, valor, colorClasses }) {
  return (
    <Card className="card-glow border-border shadow-md">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium leading-snug text-muted-foreground sm:text-sm">{label}</CardTitle>
        <div className={`flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-10 ${colorClasses}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardHeader>
      <CardContent>
        <p className="text-xl font-bold sm:text-3xl">{valor}</p>
      </CardContent>
    </Card>
  )
}

const STATUS_BADGE = {
  Pendente: { classes: "border-amber-500/30 text-amber-400 bg-amber-500/10" },
  Pago: { classes: "border-emerald-500/30 text-emerald-400 bg-emerald-500/10" },
  Vencido: { classes: "border-red-500/30 text-red-400 bg-red-500/10" },
}

function StatusBadge({ status }) {
  const cfg = STATUS_BADGE[status] ?? STATUS_BADGE.Pendente
  return <Badge variant="outline" className={cfg.classes}>{status}</Badge>
}

export function Financeiro() {
  const { empresaId } = useEmpresa()
  const podeCriar = usePermissao(MODULOS.FINANCEIRO, "criar")
  const podeExcluir = usePermissao(MODULOS.FINANCEIRO, "excluir")

  const [lancamentos, setLancamentos] = useState([])
  const [parcelas, setParcelas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)

  const [dataInicio, setDataInicio] = useState("")
  const [dataFim, setDataFim] = useState("")
  const [filtroStatus, setFiltroStatus] = useState("todos")

  useEffect(() => {
    carregarTudo()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [empresaId])

  async function carregarTudo() {
    setCarregando(true)
    const [resLancamentos, resParcelas] = await Promise.all([
      listarLancamentos(),
      listarParcelasAReceber(),
    ])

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
    const { data, error } = await criarLancamento({ empresaId, ...dados })
    if (error) {
      alert("Erro ao registrar lançamento: " + error)
      return
    }
    setLancamentos((prev) => [data, ...prev])
  }

  async function handleMarcarPago(id) {
    const { data, error } = await marcarLancamentoComoPago(id)
    if (error) {
      alert("Erro ao marcar como pago: " + error)
      return
    }
    setLancamentos((prev) => prev.map((l) => (l.id === id ? data : l)))
  }

  async function handleExcluir(id) {
    if (!confirm("Excluir este lançamento?")) return
    const { error } = await excluirLancamento(id)
    if (error) {
      alert("Erro ao excluir: " + error)
      return
    }
    setLancamentos((prev) => prev.filter((l) => l.id !== id))
  }

  const despesas = useMemo(() => lancamentos.filter((l) => l.tipo === "despesa"), [lancamentos])
  const receitas = useMemo(() => lancamentos.filter((l) => l.tipo === "receita"), [lancamentos])

  const filtro = useMemo(
    () => ({ dataInicio, dataFim, status: filtroStatus }),
    [dataInicio, dataFim, filtroStatus]
  )
  const despesasFiltradas = useMemo(() => filtrarPorPeriodoEStatus(despesas, filtro), [despesas, filtro])
  const receitasFiltradas = useMemo(() => filtrarPorPeriodoEStatus(receitas, filtro), [receitas, filtro])
  const parcelasFiltradas = useMemo(() => filtrarPorPeriodoEStatus(parcelas, filtro), [parcelas, filtro])

  const resumo = useMemo(
    () => calcularResumo({ despesas: despesasFiltradas, receitas: receitasFiltradas, parcelas: parcelasFiltradas }),
    [despesasFiltradas, receitasFiltradas, parcelasFiltradas]
  )

  if (carregando) {
    return <div className="p-6 text-muted-foreground">Carregando financeiro...</div>
  }

  if (erro) {
    return <div className="p-6 text-red-400">Erro ao carregar financeiro: {erro}</div>
  }

  return (
    <div className="space-y-6 py-1 sm:p-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Financeiro</h1>
          <p className="text-sm text-muted-foreground">Contas a pagar, contas a receber e fluxo de caixa</p>
        </div>
        {podeCriar && <LancamentoFormDialog onCriar={handleCriar} />}
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
        <StatCard icon={ArrowDownCircle} label="Total a pagar" valor={formatarMoeda(resumo.totalAPagar)} colorClasses="bg-red-500/10 text-red-400" />
        <StatCard icon={ArrowUpCircle} label="Total a receber" valor={formatarMoeda(resumo.totalAReceber)} colorClasses="bg-emerald-500/10 text-emerald-400" />
        <StatCard icon={CircleCheck} label="Pago/recebido" valor={formatarMoeda(resumo.totalPago)} colorClasses="bg-sky-500/10 text-sky-400" />
        <StatCard icon={Clock} label="Pendente" valor={formatarMoeda(resumo.totalPendente)} colorClasses="bg-amber-500/10 text-amber-400" />
      </div>

      <Card className="border-border">
        <CardContent className="flex flex-wrap items-end gap-4 pt-6">
          <div className="space-y-2">
            <Label htmlFor="dataInicio">De</Label>
            <Input id="dataInicio" type="date" value={dataInicio} onChange={(e) => setDataInicio(e.target.value)} className="w-full sm:w-40" />
          </div>
          <div className="space-y-2">
            <Label htmlFor="dataFim">Até</Label>
            <Input id="dataFim" type="date" value={dataFim} onChange={(e) => setDataFim(e.target.value)} className="w-full sm:w-40" />
          </div>
          <div className="space-y-2">
            <Label>Status</Label>
            <Select value={filtroStatus} onValueChange={setFiltroStatus}>
              <SelectTrigger className="w-full sm:w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="todos">Todos</SelectItem>
                <SelectItem value="Pendente">Pendente</SelectItem>
                <SelectItem value="Pago">Pago</SelectItem>
                <SelectItem value="Vencido">Vencido</SelectItem>
              </SelectContent>
            </Select>
          </div>
          {(dataInicio || dataFim || filtroStatus !== "todos") && (
            <Button variant="ghost" onClick={() => { setDataInicio(""); setDataFim(""); setFiltroStatus("todos") }}>
              Limpar filtros
            </Button>
          )}
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ArrowDownCircle className="h-4 w-4 text-red-400" />
            Contas a pagar
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table className="financeiro-table">
            <TableHeader>
              <TableRow>
                <TableHead>Descrição</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Forma de pagamento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {despesasFiltradas.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">Nenhuma conta a pagar no período/status selecionado.</TableCell>
                </TableRow>
              )}
              {despesasFiltradas.map((l) => (
                <TableRow key={l.id}>
                  <TableCell data-label="Descrição" className="font-medium">{l.descricao}</TableCell>
                  <TableCell data-label="Categoria" className="text-muted-foreground">{l.categoria}</TableCell>
                  <TableCell data-label="Vencimento">{formatarData(l.dataVencimento)}</TableCell>
                  <TableCell data-label="Pagamento" className="text-muted-foreground">{l.formaPagamento ?? "—"}</TableCell>
                  <TableCell data-label="Status"><StatusBadge status={l.statusEfetivo} /></TableCell>
                  <TableCell data-label="Valor" className="text-right font-medium">{formatarMoeda(l.valor)}</TableCell>
                  <TableCell data-label="Ações" className="flex justify-end gap-1">
                    {l.statusEfetivo !== "Pago" && podeCriar && (
                      <Button size="icon" variant="ghost" title="Marcar como pago" onClick={() => handleMarcarPago(l.id)}>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      </Button>
                    )}
                    {podeExcluir && (
                      <Button size="icon" variant="ghost" title="Excluir" onClick={() => handleExcluir(l.id)}>
                        <Trash2 className="h-4 w-4 text-red-400" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <ArrowUpCircle className="h-4 w-4 text-emerald-400" />
            Contas a receber — lançamentos manuais
          </CardTitle>
        </CardHeader>
        <CardContent>
          <Table className="financeiro-table">
            <TableHeader>
              <TableRow>
                <TableHead>Descrição</TableHead>
                <TableHead>Categoria</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Forma de pagamento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Valor</TableHead>
                <TableHead className="w-24"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {receitasFiltradas.length === 0 && (
                <TableRow>
                  <TableCell colSpan={7} className="text-center text-muted-foreground">Nenhuma conta a receber manual no período/status selecionado.</TableCell>
                </TableRow>
              )}
              {receitasFiltradas.map((l) => (
                <TableRow key={l.id}>
                  <TableCell data-label="Descrição" className="font-medium">{l.descricao}</TableCell>
                  <TableCell data-label="Categoria" className="text-muted-foreground">{l.categoria}</TableCell>
                  <TableCell data-label="Vencimento">{formatarData(l.dataVencimento)}</TableCell>
                  <TableCell data-label="Pagamento" className="text-muted-foreground">{l.formaPagamento ?? "—"}</TableCell>
                  <TableCell data-label="Status"><StatusBadge status={l.statusEfetivo} /></TableCell>
                  <TableCell data-label="Valor" className="text-right font-medium">{formatarMoeda(l.valor)}</TableCell>
                  <TableCell data-label="Ações" className="flex justify-end gap-1">
                    {l.statusEfetivo !== "Pago" && podeCriar && (
                      <Button size="icon" variant="ghost" title="Marcar como recebido" onClick={() => handleMarcarPago(l.id)}>
                        <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                      </Button>
                    )}
                    {podeExcluir && (
                      <Button size="icon" variant="ghost" title="Excluir" onClick={() => handleExcluir(l.id)}>
                        <Trash2 className="h-4 w-4 text-red-400" />
                      </Button>
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Card className="border-border">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <FileSignature className="h-4 w-4 text-muted-foreground" />
            Contas a receber — parcelas de clientes (notas promissórias)
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="mb-3 text-sm text-muted-foreground">
            Somatório de todas as parcelas vendidas a prazo. Para editar ou marcar parcelas individuais como pagas, use a página{" "}
            <a href="/notas-promissorias" className="underline">Notas Promissórias</a>.
          </p>
          <Table className="financeiro-table">
            <TableHeader>
              <TableRow>
                <TableHead>Descrição</TableHead>
                <TableHead>Vencimento</TableHead>
                <TableHead>Forma de pagamento</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Valor</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {parcelasFiltradas.length === 0 && (
                <TableRow>
                  <TableCell colSpan={5} className="text-center text-muted-foreground">Nenhuma parcela no período/status selecionado.</TableCell>
                </TableRow>
              )}
              {parcelasFiltradas.map((p) => (
                <TableRow key={p.id}>
                  <TableCell data-label="Descrição" className="font-medium">{p.descricao}</TableCell>
                  <TableCell data-label="Vencimento">{formatarData(p.dataVencimento)}</TableCell>
                  <TableCell data-label="Pagamento" className="text-muted-foreground">{p.formaPagamento ?? "—"}</TableCell>
                  <TableCell data-label="Status"><StatusBadge status={p.statusEfetivo} /></TableCell>
                  <TableCell data-label="Valor" className="text-right font-medium">{formatarMoeda(p.valor)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
