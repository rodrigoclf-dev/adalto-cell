import { useEffect, useState } from "react"
import { useNavigate } from "react-router-dom"
import { useEmpresa } from "@/contexts/empresa-context"
import { useAuth } from "@/contexts/auth-context"
import { Button } from "@/components/ui/button"
import { 
  Clock, 
  LogOut, 
  RefreshCcw, 
  XCircle, 
  AlertCircle, 
  Building2
} from "lucide-react"

export function EmpresaPendente() {
  const { empresa, recarregarEmpresa, carregando } = useEmpresa()
  const { usuario, sair } = useAuth()
  const navigate = useNavigate()
  const [atualizando, setAtualizando] = useState(false)
  const [saindo, setSaindo] = useState(false)

  // Ao aprovar, redireciona automaticamente para o painel.
  useEffect(() => {
    if (empresa?.status === "ativa") {
      navigate("/", { replace: true })
    }
  }, [empresa?.status, navigate])

  // Sessão encerrada (botão Sair ou login expirado): vai para /login.
  useEffect(() => {
    if (!usuario) {
      navigate("/login", { replace: true })
    }
  }, [usuario, navigate])

  async function handleAtualizar() {
    if (atualizando) return
    setAtualizando(true)
    try {
      // Reaproveita o contexto — sem consulta duplicada ao banco.
      await recarregarEmpresa()
    } catch (err) {
      console.error("Erro ao verificar status da empresa:", err.message)
    } finally {
      setAtualizando(false)
    }
  }

  async function handleSair() {
    if (saindo) return
    setSaindo(true)
    try {
      await sair()
    } finally {
      // O useEffect de `usuario` redireciona para /login.
      setSaindo(false)
    }
  }

  const status = empresa?.status || "pendente"

  const configStatus = {
    pendente: {
      icon: <Clock className="h-12 w-12 text-amber-400" />,
      titulo: "Cadastro recebido!",
      subtitulo: `Olá, ${empresa?.nome || "sua empresa"}.`,
      descricao: "Sua solicitação está em análise. Em breve, nossa equipe entrará em contato ou liberará seu acesso.",
      bg: "bg-amber-500/10",
      border: "border-amber-500/20"
    },
    rejeitada: {
      icon: <XCircle className="h-12 w-12 text-destructive" />,
      titulo: "Solicitação rejeitada",
      subtitulo: "Infelizmente não pudemos aprovar seu cadastro.",
      descricao: "Para mais informações ou contestação, entre em contato com o suporte.",
      bg: "bg-destructive/10",
      border: "border-destructive/20"
    },
    bloqueada: {
      icon: <AlertCircle className="h-12 w-12 text-red-500" />,
      titulo: "Acesso bloqueado",
      subtitulo: "Sua conta foi suspensa temporariamente.",
      descricao: "Entre em contato com a administração para regularizar sua situação.",
      bg: "bg-red-500/10",
      border: "border-red-500/20"
    }
  }

  const info = configStatus[status] || configStatus.pendente

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-background p-4 text-foreground">
      {/* Efeitos de fundo consistentes */}
      <div className="pointer-events-none absolute -top-40 -left-40 h-96 w-96 rounded-full bg-[color-mix(in_srgb,var(--signal)_15%,transparent)] blur-[120px]" />
      <div className="pointer-events-none absolute -bottom-40 -right-40 h-96 w-96 rounded-full bg-[color-mix(in_srgb,var(--people)_14%,transparent)] blur-[120px]" />

      <div className="relative w-full max-w-md">
        <div className="trace-line overflow-hidden rounded-3xl border border-border bg-card/50 shadow-2xl backdrop-blur-md">
          <div className={`flex flex-col items-center p-8 text-center ${info.bg} border-b ${info.border}`}>
            <div className="mb-6 flex h-24 w-24 items-center justify-center rounded-2xl bg-background/50 shadow-inner">
              {info.icon}
            </div>
            <h1 className="text-2xl font-bold tracking-tight">{info.titulo}</h1>
            <p className="mt-2 font-medium text-foreground/80">{info.subtitulo}</p>
          </div>

          <div className="space-y-6 p-8">
            <p className="text-sm leading-relaxed text-muted-foreground">
              {info.descricao}
            </p>

            <div className="rounded-xl bg-muted/30 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-background border border-border">
                  <Building2 className="h-5 w-5 text-muted-foreground" />
                </div>
                <div className="text-left">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/60">Sua Empresa</p>
                  <p className="text-sm font-bold">{empresa?.nome || "Carregando..."}</p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 pt-2">
              <Button 
                variant="outline" 
                className="h-11 gap-2"
                onClick={handleSair}
                disabled={saindo}
              >
                {saindo ? <RefreshCcw className="h-4 w-4 animate-spin" /> : <LogOut className="h-4 w-4" />}
                Sair
              </Button>
              
              <Button 
                className="h-11 gap-2 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-700 hover:to-cyan-600 shadow-lg shadow-blue-500/20"
                onClick={handleAtualizar}
                disabled={atualizando || carregando}
              >
                {atualizando || carregando ? (
                  <RefreshCcw className="h-4 w-4 animate-spin" />
                ) : (
                  <RefreshCcw className="h-4 w-4" />
                )}
                Atualizar
              </Button>
            </div>

            <p className="text-center text-[10px] text-muted-foreground/60">
              Precisa de ajuda? suporte@lojacell.com
            </p>
          </div>
        </div>
      </div>
    </div>
  )
}
