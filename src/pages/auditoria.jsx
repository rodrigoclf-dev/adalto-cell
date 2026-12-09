import { useState, useEffect, useCallback } from "react"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  ShieldCheck, Search, Plus, Pencil, Trash2, RefreshCw, ArrowRight,
} from "lucide-react"
import { buscarAuditoria } from "@/lib/auditoria"
import { useEmpresa } from "@/contexts/empresa-context"

const ACOES_CONFIG = {
  criar: { label: "Criou", icon: Plus, classes: "bg-emerald-500/10 text-emerald-400 border-emerald-500/20" },
  editar: { label: "Editou", icon: Pencil, classes: "bg-amber-500/10 text-amber-400 border-amber-500/20" },
  excluir: { label: "Excluiu", icon: Trash2, classes: "bg-red-500/10 text-red-400 border-red-500/20" },
  status: { label: "Mudou status", icon: RefreshCw, classes: "bg-blue-500/10 text-blue-400 border-blue-500/20" },
}

const ENTIDADES_LABEL = {
  produto: "Produto",
  venda: "Venda",
  cliente: "Cliente",
  ordem_servico: "Ordem de serviço",
}

function AcaoBadge({ acao }) {
  const config = ACOES_CONFIG[acao] ?? { label: acao, icon: Pencil, classes: "bg-slate-500/10 text-slate-400 border-slate-500/20" }
  const Icon = config.icon
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-medium ${config.classes}`}>
      <Icon className="h-3 w-3" />
      {config.label}
    </span>
  )
}

function formatarValor(valor) {
  if (valor === null || valor === undefined || valor === "") return "vazio"
  if (typeof valor === "number") return valor.toLocaleString("pt-BR")
  return String(valor)
}

function DetalhesAlteracao({ alteracoes }) {
  if (!alteracoes || Object.keys(alteracoes).length === 0) {
    return <span className="text-xs text-muted-foreground">—</span>
  }
  return (
    <div className="flex flex-col gap-1">
      {Object.entries(alteracoes).map(([campo, { de, para }]) => (
        <div key={campo} className="flex items-center gap-1.5 text-xs">
          <span className="text-muted-foreground capitalize">{campo}:</span>
          <span className="text-slate-300">{formatarValor(de)}</span>
          <ArrowRight className="h-3 w-3 text-muted-foreground" />
          <span className="font-medium text-foreground">{formatarValor(para)}</span>
        </div>
      ))}
    </div>
  )
}

function StatCard({ icon: Icon, label, valor, colorClasses, glowShadow, gradientClasses }) {
  return (
    <Card className="card-glow border-border shadow-md">
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-xs font-medium leading-snug text-muted-foreground sm:text-sm">{label}</CardTitle>
        <div className={`flex size-8 shrink-0 items-center justify-center rounded-xl sm:size-10 ${colorClasses} ${glowShadow}`}>
          <Icon className="h-5 w-5" />
        </div>
      </CardHeader>
      <CardContent>
        <p className={`text-xl font-bold sm:text-3xl ${gradientClasses}`}>{valor}</p>
      </CardContent>
    </Card>
  )
}

export function Auditoria() {
  const { empresaAtual } = useEmpresa()
  const [registros, setRegistros] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [erro, setErro] = useState(null)
  const [busca, setBusca] = useState("")
  const [acaoAtiva, setAcaoAtiva] = useState("Todos")
  const [entidadeAtiva, setEntidadeAtiva] = useState("Todos")

  const carregar = useCallback(async () => {
    setCarregando(true)
    const { data, error } = await buscarAuditoria({ empresaId: empresaAtual?.id, acao: acaoAtiva, entidade: entidadeAtiva })
    if (error) {
      setErro(error.message)
    } else {
      setErro(null)
      setRegistros(data)
    }
    setCarregando(false)
  }, [empresaAtual?.id, acaoAtiva, entidadeAtiva])

  useEffect(() => {
    if (empresaAtual?.id) {
      carregar()
    }
  }, [carregar, empresaAtual?.id])

  const registrosFiltrados = registros.filter((r) => {
    const alvo = `${r.entidade_nome ?? ""} ${r.usuario_email ?? ""} ${r.operador_nome ?? ""}`.toLowerCase()
    return alvo.includes(busca.toLowerCase())
  })

  const totalHoje = registros.filter((r) => {
    const hoje = new Date().toDateString()
    return new Date(r.criado_em).toDateString() === hoje
  }).length

  const totalExclusoes = registros.filter((r) => r.acao === "excluir").length
  const usuariosUnicos = new Set(registros.map((r) => r.operador_nome ?? r.usuario_email).filter(Boolean)).size

  if (erro) {
    return (
      <div className="space-y-4">
        <p className="text-red-500">Erro ao carregar auditoria: {erro}</p>
        <p className="text-sm text-muted-foreground">
          Se a tabela ainda não existe, rode o arquivo <code>auditoria_setup.sql</code> no SQL Editor do Supabase.
        </p>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-violet-500/10 text-violet-500 dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]">
            <ShieldCheck className="h-5 w-5" />
          </div>
          <div>
            <h1 className="text-2xl font-bold">Auditoria</h1>
            <p className="text-sm text-muted-foreground">Histórico de alterações feitas no sistema</p>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:gap-4 max-sm:[&>*:last-child:nth-child(odd)]:col-span-2 sm:grid-cols-3">
        <StatCard
          icon={ShieldCheck}
          label="Registros hoje"
          valor={totalHoje}
          colorClasses="bg-blue-500/10 text-blue-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(59,130,246,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-blue-400 dark:to-violet-400 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={Trash2}
          label="Exclusões"
          valor={totalExclusoes}
          colorClasses="bg-red-500/10 text-red-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(239,68,68,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-red-400 dark:to-orange-300 dark:bg-clip-text dark:text-transparent"
        />
        <StatCard
          icon={ShieldCheck}
          label="Usuários ativos"
          valor={usuariosUnicos}
          colorClasses="bg-violet-500/10 text-violet-500"
          glowShadow="dark:shadow-[0_0_20px_-2px_rgba(139,92,246,0.45)]"
          gradientClasses="dark:bg-gradient-to-r dark:from-violet-400 dark:to-fuchsia-400 dark:bg-clip-text dark:text-transparent"
        />
      </div>

      <Card className="card-glow border-border shadow-md border-t-2 border-t-violet-500">
        <CardContent className="pt-6 space-y-4">
          <div className="flex items-center justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-2 flex-wrap">
              <Select value={acaoAtiva} onValueChange={setAcaoAtiva}>
                <SelectTrigger className="h-9 w-44 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todas as ações</SelectItem>
                  <SelectItem value="criar">Criou</SelectItem>
                  <SelectItem value="editar">Editou</SelectItem>
                  <SelectItem value="excluir">Excluiu</SelectItem>
                  <SelectItem value="status">Mudou status</SelectItem>
                </SelectContent>
              </Select>
              <Select value={entidadeAtiva} onValueChange={setEntidadeAtiva}>
                <SelectTrigger className="h-9 w-48 text-sm">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Todos">Todas as áreas</SelectItem>
                  <SelectItem value="produto">Produto</SelectItem>
                  <SelectItem value="venda">Venda</SelectItem>
                  <SelectItem value="cliente">Cliente</SelectItem>
                  <SelectItem value="ordem_servico">Ordem de serviço</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="relative w-64">
              <Search className="absolute left-2 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Buscar por item ou funcionário..."
                className="pl-8"
                value={busca}
                onChange={(e) => setBusca(e.target.value)}
              />
            </div>
          </div>

          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Quando</TableHead>
                <TableHead>Funcionário</TableHead>
                <TableHead>Ação</TableHead>
                <TableHead>Área</TableHead>
                <TableHead>Item</TableHead>
                <TableHead>O que mudou</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {carregando ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                    Carregando...
                  </TableCell>
                </TableRow>
              ) : (
                <>
                  {registrosFiltrados.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                        {new Date(r.criado_em).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" })}
                      </TableCell>
                      <TableCell className="text-sm">
                        {r.operador_nome ?? r.usuario_email ?? <span className="text-muted-foreground">—</span>}
                      </TableCell>
                      <TableCell><AcaoBadge acao={r.acao} /></TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {ENTIDADES_LABEL[r.entidade] ?? r.entidade}
                      </TableCell>
                      <TableCell className="text-sm font-medium">
                        {r.entidade_nome ?? <span className="text-muted-foreground font-normal">—</span>}
                      </TableCell>
                      <TableCell><DetalhesAlteracao alteracoes={r.alteracoes} /></TableCell>
                    </TableRow>
                  ))}
                  {registrosFiltrados.length === 0 && (
                    <TableRow>
                      <TableCell colSpan={6} className="text-center text-muted-foreground py-6">
                        Nenhum registro encontrado.
                      </TableCell>
                    </TableRow>
                  )}
                </>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </div>
  )
}
