import { useState, useEffect } from "react"
import { supabase } from "@/lib/supabase"
import { useAuth } from "@/contexts/auth-context"
import { useEmpresa } from "@/contexts/empresa-context"
import { 
  Building2, 
  CheckCircle2, 
  Clock, 
  XCircle, 
  AlertCircle, 
  Search, 
  ShieldCheck, 
  LogOut, 
  RefreshCcw, 
  Info,
  Calendar,
  Phone,
  User as UserIcon,
  Trash2
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
  DialogDescription,
} from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"

export function PlataformaAdmin() {
  const { usuario, sair } = useAuth()
  const { emAcessoSuperAdmin, empresaId } = useEmpresa()
  const [empresas, setEmpresas] = useState([])
  const [carregando, setCarregando] = useState(true)
  const [busca, setBusca] = useState("")
  const [filtroStatus, setFiltroStatus] = useState("Todos")
  
  // Estados para ações
  const [empresaSelecionada, setEmpresaSelecionada] = useState(null)
  const [modalDetalhes, setModalDetalhes] = useState(false)
  const [modalRejeicao, setModalRejeicao] = useState(false)
  const [motivoRejeicao, setMotivoRejeicao] = useState("")
  const [processandoAcao, setProcessandoAcao] = useState(false)

  // Estados para exclusão permanente
  const [modalExclusao, setModalExclusao] = useState(false)
  const [empresaExclusao, setEmpresaExclusao] = useState(null)
  const [confirmacaoNome, setConfirmacaoNome] = useState("")
  const [excluindo, setExcluindo] = useState(false)

  async function carregarEmpresas() {
    setCarregando(true)
    try {
      const { data, error } = await supabase.rpc("superadmin_listar_empresas")

      if (error) throw error
      setEmpresas(data || [])
    } catch (err) {
      console.error("Erro ao carregar empresas:", err.message)
    } finally {
      setCarregando(false)
    }
  }

  async function handleAcessarEmpresa(targetEmpresaId) {
    if (processandoAcao) return
    setProcessandoAcao(true)
    try {
      const { error } = await supabase.rpc("superadmin_iniciar_acesso_empresa", {
        p_empresa_id: targetEmpresaId
      })
      if (error) throw error
      // Sucesso: recarrega a página completamente para atualizar o EmpresaContext
      window.location.href = "/"
    } catch (err) {
      alert("Erro ao acessar empresa: " + err.message)
      setProcessandoAcao(false)
    }
  }

  useEffect(() => {
    carregarEmpresas()
  }, [])

  const estatisticas = {
    total: empresas.length,
    pendentes: empresas.filter(e => e.status === "pendente").length,
    ativas: empresas.filter(e => e.status === "ativa").length,
    bloqueadas: empresas.filter(e => e.status === "bloqueada").length
  }

  const empresasFiltradas = empresas.filter(e => {
    const bateNome = e.nome.toLowerCase().includes(busca.toLowerCase())
    const bateStatus = filtroStatus === "Todos" || e.status === filtroStatus.toLowerCase()
    return bateNome && bateStatus
  })

  async function handleUpdateStatus(empresaId, novoStatus, motivo = null) {
    if (processandoAcao) return
    setProcessandoAcao(true)

    try {
      const { error } = await supabase.rpc("superadmin_atualizar_status_empresa", {
        p_empresa_id: empresaId,
        p_novo_status: novoStatus,
        p_motivo: motivo
      })

      if (error) throw error

      // Sucesso: atualiza localmente
      await carregarEmpresas()
      setModalRejeicao(false)
      setModalDetalhes(false)
      setMotivoRejeicao("")
    } catch (err) {
      alert("Erro ao atualizar status: " + err.message)
    } finally {
      setProcessandoAcao(false)
    }
  }

  function abrirModalExclusao(empresa) {
    setEmpresaExclusao(empresa)
    setConfirmacaoNome("")
    setModalExclusao(true)
  }

  async function handleExcluirEmpresa() {
    if (excluindo || !empresaExclusao) return

    // Proteção adicional: impede excluir a empresa que o SuperAdmin
    // está acessando neste momento (precisa voltar ao Painel RodrisDev).
    if (emAcessoSuperAdmin && empresaId === empresaExclusao.id) {
      alert("Você está acessando esta empresa. Volte ao Painel RodrisDev antes de excluí-la.")
      setModalExclusao(false)
      return
    }

    setExcluindo(true)
    try {
      // Exclusão exclusivamente via RPC SECURITY DEFINER no banco.
      const { error } = await supabase.rpc("superadmin_excluir_empresa", {
        p_empresa_id: empresaExclusao.id
      })

      if (error) throw error

      setModalExclusao(false)
      setEmpresaExclusao(null)
      setConfirmacaoNome("")
      await carregarEmpresas()
    } catch (err) {
      alert("Erro ao excluir empresa: " + err.message)
    } finally {
      setExcluindo(false)
    }
  }

  const statusConfig = {
    pendente: { color: "bg-amber-500/10 text-amber-500 border-amber-500/20", label: "Pendente", icon: <Clock className="h-3 w-3" /> },
    ativa: { color: "bg-emerald-500/10 text-emerald-500 border-emerald-500/20", label: "Ativa", icon: <CheckCircle2 className="h-3 w-3" /> },
    rejeitada: { color: "bg-red-500/10 text-red-500 border-red-500/20", label: "Rejeitada", icon: <XCircle className="h-3 w-3" /> },
    bloqueada: { color: "bg-zinc-500/10 text-zinc-400 border-zinc-500/20", label: "Bloqueada", icon: <AlertCircle className="h-3 w-3" /> }
  }

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col font-sans">
      {/* Header Fixo */}
      <header className="sticky top-0 z-40 border-b border-border/60 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-600 to-cyan-500 shadow-lg shadow-blue-500/20">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div>
              <h1 className="text-lg font-bold tracking-tight">RodrisDev</h1>
              <p className="text-[10px] uppercase tracking-widest text-muted-foreground font-semibold">Plataforma Admin</p>
            </div>
          </div>

          <div className="flex items-center gap-4">
            <div className="hidden sm:block text-right">
              <p className="text-xs font-medium">{usuario?.email}</p>
              <p className="text-[10px] text-emerald-500 font-bold uppercase tracking-tighter">SuperAdmin</p>
            </div>
            <Button variant="ghost" size="icon" onClick={() => sair()} title="Sair da plataforma">
              <LogOut className="h-5 w-5 text-muted-foreground" />
            </Button>
          </div>
        </div>
      </header>

      <main className="flex-1 py-8">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 space-y-8">
          {/* Cards de Resumo */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <StatCard label="Total de Empresas" value={estatisticas.total} icon={<Building2 />} color="blue" />
            <StatCard label="Pendentes" value={estatisticas.pendentes} icon={<Clock />} color="amber" />
            <StatCard label="Ativas" value={estatisticas.ativas} icon={<CheckCircle2 />} color="emerald" />
            <StatCard label="Bloqueadas" value={estatisticas.bloqueadas} icon={<AlertCircle />} color="zinc" />
          </div>

          {/* Área de Filtros e Tabela */}
          <div className="rounded-3xl border border-border/60 bg-card/30 shadow-2xl backdrop-blur-sm overflow-hidden">
            <div className="p-6 border-b border-border/60 flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div className="relative flex-1 max-w-md">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <Input 
                  placeholder="Buscar empresa por nome..." 
                  className="pl-10 h-11 bg-background/50" 
                  value={busca}
                  onChange={(e) => setBusca(e.target.value)}
                />
              </div>

              <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 no-scrollbar">
                {["Todos", "Pendente", "Ativa", "Rejeitada", "Bloqueada"].map(status => (
                  <button
                    key={status}
                    onClick={() => setFiltroStatus(status)}
                    className={`whitespace-nowrap px-4 py-2 rounded-full text-xs font-semibold transition-all ${
                      filtroStatus === status 
                        ? "bg-foreground text-background shadow-lg" 
                        : "bg-muted/50 text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    {status}
                  </button>
                ))}
              </div>
            </div>

            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow className="hover:bg-transparent border-border/40">
                    <TableHead>Empresa</TableHead>
                    <TableHead className="hidden sm:table-cell">Categoria</TableHead>
                    <TableHead className="hidden lg:table-cell">Responsável</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Plano</TableHead>
                    <TableHead className="hidden md:table-cell">Cadastro</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {carregando ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-64 text-center">
                        <div className="flex flex-col items-center gap-3">
                          <RefreshCcw className="h-8 w-8 animate-spin text-blue-500" />
                          <p className="text-sm text-muted-foreground font-medium">Carregando empresas...</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : empresasFiltradas.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="h-64 text-center">
                        <div className="flex flex-col items-center gap-2">
                          <Building2 className="h-10 w-10 text-muted-foreground/30" />
                          <p className="text-sm text-muted-foreground font-medium">Nenhuma empresa encontrada.</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    empresasFiltradas.map((empresa) => (
                      <TableRow key={empresa.id} className="group border-border/40 cursor-default">
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-muted/50 border border-border/50 text-muted-foreground">
                              <Building2 className="h-5 w-5" />
                            </div>
                            <div className="flex flex-col min-w-0">
                              <span className="font-bold text-sm truncate">{empresa.nome}</span>
                              <span className="text-[10px] text-muted-foreground font-mono truncate uppercase">{empresa.id.split('-')[0]}...</span>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden sm:table-cell">
                          {empresa.categoria ? (
                            <span className="inline-flex items-center rounded-full border border-border/60 bg-muted/40 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                              {empresa.categoria}
                            </span>
                          ) : (
                            <span className="text-xs text-muted-foreground/60">—</span>
                          )}
                        </TableCell>
                        <TableCell className="hidden lg:table-cell">
                          <div className="flex flex-col text-xs">
                            <span className="font-medium">{empresa.dados_responsavel?.nome || "Não informado"}</span>
                            <span className="text-muted-foreground">{empresa.email_responsavel || empresa.dados_responsavel?.email || "Sem e-mail"}</span>
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge variant="outline" className={`gap-1.5 py-1 px-3 ${statusConfig[empresa.status]?.color || ""}`}>
                            {statusConfig[empresa.status]?.icon}
                            {statusConfig[empresa.status]?.label || empresa.status}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground/80">{empresa.plano}</span>
                        </TableCell>
                        <TableCell className="hidden md:table-cell text-xs text-muted-foreground">
                          {new Date(empresa.criado_em).toLocaleDateString("pt-BR")}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-2">
                            <Button 
                              variant="ghost" 
                              size="sm" 
                              className="h-8 w-8 p-0"
                              onClick={() => {
                                setEmpresaSelecionada(empresa)
                                setModalDetalhes(true)
                              }}
                            >
                              <Info className="h-4 w-4" />
                            </Button>
                            
                            {empresa.status === "pendente" && (
                              <>
                                <Button 
                                  size="sm" 
                                  className="h-8 px-3 bg-emerald-600 hover:bg-emerald-700 text-[10px] font-bold uppercase tracking-tighter"
                                  onClick={() => handleUpdateStatus(empresa.id, "ativa")}
                                  disabled={processandoAcao}
                                >
                                  Aprovar
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="destructive"
                                  className="h-8 px-3 text-[10px] font-bold uppercase tracking-tighter"
                                  onClick={() => {
                                    setEmpresaSelecionada(empresa)
                                    setModalRejeicao(true)
                                  }}
                                  disabled={processandoAcao}
                                >
                                  Rejeitar
                                </Button>
                              </>
                            )}

                            {empresa.status === "ativa" && (
                              <>
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  className="h-8 px-3 border-blue-500/30 text-blue-500 hover:bg-blue-500/10 text-[10px] font-bold uppercase tracking-tighter"
                                  onClick={() => handleAcessarEmpresa(empresa.id)}
                                  disabled={processandoAcao}
                                >
                                  Acessar
                                </Button>
                                <Button 
                                  size="sm" 
                                  variant="outline"
                                  className="h-8 px-3 border-red-500/30 text-red-500 hover:bg-red-500/10 text-[10px] font-bold uppercase tracking-tighter"
                                  onClick={() => {
                                    if(confirm(`Tem certeza que deseja BLOQUEAR a empresa ${empresa.nome}?`)) {
                                      handleUpdateStatus(empresa.id, "bloqueada")
                                    }
                                  }}
                                  disabled={processandoAcao}
                                >
                                  Bloquear
                                </Button>
                              </>
                            )}

                            {(empresa.status === "bloqueada" || empresa.status === "rejeitada") && (
                              <Button 
                                size="sm" 
                                className="h-8 px-3 bg-blue-600 hover:bg-blue-700 text-[10px] font-bold uppercase tracking-tighter"
                                onClick={() => handleUpdateStatus(empresa.id, "ativa")}
                                disabled={processandoAcao}
                              >
                                Reativar
                              </Button>
                            )}

                            <Button 
                              size="sm" 
                              variant="ghost"
                              className="h-8 px-3 text-red-500/80 hover:text-red-500 hover:bg-red-500/10 text-[10px] font-bold uppercase tracking-tighter"
                              onClick={() => abrirModalExclusao(empresa)}
                              disabled={processandoAcao || (emAcessoSuperAdmin && empresaId === empresa.id)}
                              title={
                                emAcessoSuperAdmin && empresaId === empresa.id
                                  ? "Você está acessando esta empresa — volte ao Painel RodrisDev"
                                  : "Excluir permanentemente"
                              }
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              Excluir
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    ))
                  )}
                </TableBody>
              </Table>
            </div>
          </div>
        </div>
      </main>

      {/* Modal Detalhes */}
      <Dialog open={modalDetalhes} onOpenChange={setModalDetalhes}>
        <DialogContent className="sm:max-w-md bg-card/95 backdrop-blur-2xl border-border/40">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <Building2 className="h-5 w-5 text-blue-500" />
              Detalhes da Empresa
            </DialogTitle>
          </DialogHeader>

          {empresaSelecionada && (
            <div className="space-y-6 py-4">
              <div className="grid grid-cols-2 gap-4">
                <DetailItem label="Status" value={
                  <Badge variant="outline" className={`gap-1.5 ${statusConfig[empresaSelecionada.status]?.color}`}>
                    {statusConfig[empresaSelecionada.status]?.label}
                  </Badge>
                } />
                <DetailItem label="Categoria" value={empresaSelecionada.categoria || "Não informado"} />
                <DetailItem label="Plano" value={empresaSelecionada.plano.toUpperCase()} />
                <DetailItem label="Criada em" value={new Date(empresaSelecionada.criado_em).toLocaleDateString("pt-BR")} icon={<Calendar className="h-3 w-3" />} />
                <DetailItem label="Vencimento" value={empresaSelecionada.data_vencimento ? new Date(empresaSelecionada.data_vencimento).toLocaleDateString("pt-BR") : "Indeterminado"} />
              </div>

              <div className="space-y-3 pt-4 border-t border-border/40">
                <h4 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Responsável</h4>
                <div className="grid grid-cols-1 gap-3">
                  <DetailItem label="Nome" value={empresaSelecionada.dados_responsavel?.nome || "Não informado"} icon={<UserIcon className="h-3 w-3" />} />
                  <DetailItem label="E-mail" value={empresaSelecionada.email_responsavel || empresaSelecionada.dados_responsavel?.email || "Não informado"} />
                  <DetailItem label="WhatsApp/Telefone" value={empresaSelecionada.dados_responsavel?.telefone || "Não informado"} icon={<Phone className="h-3 w-3" />} />
                </div>
              </div>

              {empresaSelecionada.motivo_rejeicao && (
                <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-4 space-y-1">
                  <p className="text-[10px] font-bold uppercase text-red-500 flex items-center gap-1.5">
                    <AlertCircle className="h-3 w-3" />
                    Motivo da Rejeição / Observação
                  </p>
                  <p className="text-xs italic text-red-200/80">{empresaSelecionada.motivo_rejeicao}</p>
                </div>
              )}
            </div>
          )}
          
          <DialogFooter>
            <Button variant="outline" onClick={() => setModalDetalhes(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Rejeição */}
      <Dialog open={modalRejeicao} onOpenChange={setModalRejeicao}>
        <DialogContent className="sm:max-w-md bg-card border-border/40">
          <DialogHeader>
            <DialogTitle className="text-red-500 flex items-center gap-2">
              <XCircle className="h-5 w-5" />
              Rejeitar Solicitação
            </DialogTitle>
            <DialogDescription className="text-xs">
              Informe o motivo da rejeição para a empresa <strong>{empresaSelecionada?.nome}</strong>.
            </DialogDescription>
          </DialogHeader>

          <div className="py-4">
            <Label htmlFor="motivo" className="text-xs font-medium mb-2 block text-muted-foreground">Mensagem interna / Motivo</Label>
            <Textarea 
              id="motivo"
              placeholder="Ex.: Cadastro incompleto, dados inválidos..."
              className="resize-none min-h-[100px] bg-background/50 text-sm"
              value={motivoRejeicao}
              onChange={(e) => setMotivoRejeicao(e.target.value)}
            />
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setModalRejeicao(false); setMotivoRejeicao(""); }}>Cancelar</Button>
            <Button 
              variant="destructive" 
              onClick={() => handleUpdateStatus(empresaSelecionada.id, "rejeitada", motivoRejeicao)}
              disabled={!motivoRejeicao.trim() || processandoAcao}
            >
              {processandoAcao ? "Processando..." : "Confirmar Rejeição"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Modal Exclusão Permanente */}
      <Dialog open={modalExclusao} onOpenChange={(aberto) => {
        if (!aberto) {
          setConfirmacaoNome("")
          setEmpresaExclusao(null)
        }
        setModalExclusao(aberto)
      }}>
        <DialogContent className="sm:max-w-md bg-card border-border/40">
          <DialogHeader>
            <DialogTitle className="text-red-500 flex items-center gap-2">
              <Trash2 className="h-5 w-5" />
              Excluir empresa permanentemente?
            </DialogTitle>
            <DialogDescription className="text-xs">
              Todos os dados de <strong>{empresaExclusao?.nome}</strong> — produtos, clientes, vendas,
              compras, despesas, ordens de serviço, notas promissórias, pagamentos, auditoria e
              configurações — serão removidos permanentemente. <strong>Não há como desfazer.</strong>
            </DialogDescription>
          </DialogHeader>

          <div className="py-4 space-y-4">
            <div className="rounded-xl bg-red-500/10 border border-red-500/20 p-4">
              <p className="text-xs text-red-200/80">
                Esta ação é irreversível e afeta somente a empresa <strong>{empresaExclusao?.nome}</strong>.
                Digite o nome exato abaixo para confirmar.
              </p>
            </div>

            <div>
              <Label htmlFor="confirmar-exclusao" className="text-xs font-medium mb-2 block text-muted-foreground">
                Digite {empresaExclusao?.nome} para confirmar
              </Label>
              <Input
                id="confirmar-exclusao"
                placeholder={empresaExclusao?.nome}
                className="bg-background/50 text-sm"
                value={confirmacaoNome}
                onChange={(e) => setConfirmacaoNome(e.target.value)}
              />
            </div>
          </div>

          <DialogFooter className="gap-2">
            <Button variant="outline" onClick={() => { setModalExclusao(false); setConfirmacaoNome(""); setEmpresaExclusao(null); }}>
              Cancelar
            </Button>
            <Button 
              variant="destructive"
              className="gap-2"
              onClick={handleExcluirEmpresa}
              disabled={confirmacaoNome.trim() !== (empresaExclusao?.nome || "") || excluindo}
            >
              {excluindo ? <RefreshCcw className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              {excluindo ? "Excluindo..." : "Excluir permanentemente"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

function StatCard({ label, value, icon, color }) {
  const colors = {
    blue: "from-blue-600/20 to-blue-600/5 text-blue-500 border-blue-500/20",
    amber: "from-amber-600/20 to-amber-600/5 text-amber-500 border-amber-500/20",
    emerald: "from-emerald-600/20 to-emerald-600/5 text-emerald-500 border-emerald-500/20",
    zinc: "from-zinc-600/20 to-zinc-600/5 text-muted-foreground border-zinc-500/20",
  }

  return (
    <div className={`flex flex-col gap-1 p-6 rounded-3xl border bg-gradient-to-br ${colors[color]} shadow-xl`}>
      <div className="flex items-center justify-between">
        <span className="text-[10px] font-bold uppercase tracking-widest opacity-70">{label}</span>
        <div className="opacity-40">{icon}</div>
      </div>
      <span className="text-3xl font-black tracking-tighter">{value}</span>
    </div>
  )
}

function DetailItem({ label, value, icon }) {
  return (
    <div className="space-y-1">
      <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground/60 block">{label}</span>
      <div className="flex items-center gap-1.5">
        {icon && <span className="opacity-50">{icon}</span>}
        <div className="text-sm font-bold text-foreground/90">{value}</div>
      </div>
    </div>
  )
}
